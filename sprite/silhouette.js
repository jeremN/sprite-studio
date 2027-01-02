// Orthographic coverage of a unit cube at the source pixel pitch.
// A diagonal spans sqrt(2) voxels. Its center alone misses edge pixels.
function footprint(o,x,z){
 const center=o.center+((x+.5)*o.c+(z+.5)*o.s)*o.factor
 const radius=(Math.abs(o.c)+Math.abs(o.s))*o.factor*.5
 // Half-open intervals resolve exact pixel-center ties consistently.
 return [Math.ceil(center-radius-.50001),Math.ceil(center+radius-.50001)]
}
function vertical(o,y){
 return [Math.ceil(o.bottom-(y+1)*o.factor-.50001),Math.ceil(o.bottom-y*o.factor-.50001)]
}
function slice(obs,y){
 const rays=new Map()
 function ray(i,u){
  const key=i*4096+u
  if(!rays.has(key)){
   const o=obs[i]
   const [top,bottom]=vertical(o,y)
   const n=Math.sqrt(o.data.length/4)
   let hits=0
   if(u>=0&&u<n)for(let v=top;v<bottom;v++)if(o.data[(v*n+u)*4+3]>100)hits++
   rays.set(key,{hits,empty:bottom-top-hits,owners:new Set()})
  }
  return rays.get(key)
 }
 function trace(x,z){
  const out=[]
  for(let i=0;i<obs.length;i++){
   const [l,r]=footprint(obs[i],x,z)
   for(let u=l;u<r;u++)out.push(ray(i,u))
  }
  return out
 }
 return {rays,trace}
}

// Trim complete sets of occluding voxels, never just the nearest one.
// Require a net improvement, counting every lost foreground pixel.
export function fitHull(cells,id,obs,h,pitch,connected){
 const rows=Array.from({length:h},()=>[])
 for(const cell of cells.values())rows[cell.y].push(cell)
 const offsets=[1,-1,pitch,-pitch,pitch*pitch,-pitch*pitch]
 for(let y=0;y<h;y++){
  const {rays,trace}=slice(obs,y),row=new Map()
  for(const {x,z} of rows[y]){
   const k=id(x,y,z),list=trace(x,z)
   row.set(k,list)
   for(const ray of list)ray.owners.add(k)
  }
  for(const ray of rays.values()){
   if(ray.hits||!ray.owners.size||ray.owners.size===row.size)continue
   const lost=new Map()
   for(const k of ray.owners)for(const r of row.get(k))lost.set(r,(lost.get(r)||0)+1)
   let gain=0
   for(const [r,count] of lost)if(r.owners.size===count)gain+=r.empty-3*r.hits
   if(gain<=0)continue
   for(const k of ray.owners){
    for(const r of row.get(k))r.owners.delete(k)
    cells.delete(k);row.delete(k)
   }
  }
 }
 // Evaluate neighbors only after all layers have been trimmed.
 if(connected)for(const k of cells.keys()){
  const neighbors=offsets.filter(d=>cells.has(k+d))
  if(neighbors.length>1)continue
  if(neighbors.length&&offsets.some(d=>d!==-neighbors[0]&&cells.has(k+neighbors[0]+d)))continue
  cells.delete(k)
 }
 for(let y=0;y<h;y++){
  const {trace}=slice(obs,y),row=new Set()
  for(const {x,z} of rows[y]){
   const k=id(x,y,z)
   if(!cells.has(k))continue
   row.add(k)
   for(const ray of trace(x,z))ray.owners.add(k)
  }
  // A pair of floating cells can explain a profile but leave a detached
  // sliver between the feet. Refit its rays from the adjacent shell.
  const candidates=new Set()
  for(const k of row.keys())for(const delta of offsets.slice(0,4))if(!cells.has(k+delta))candidates.add(k+delta)
  const ranked=[]
  for(const k of candidates){
   const radius=(pitch-2)/2
   const x=k%pitch-radius,z=Math.floor(k/pitch)%pitch-radius
   if(Math.abs(x+.5)>radius||Math.abs(z+.5)>radius)continue
   const list=trace(x,z)
   const strength=offsets.filter(d=>cells.has(k+d)).length
   if(strength<4&&!list.some(r=>r.hits&&!r.owners.size))continue
   ranked.push({x,y,z,k,list,strength})
  }
  for(const {x,z,k,list,strength} of ranked.sort((a,b)=>b.strength-a.strength)){
   let gain=0
   for(const r of list)if(!r.owners.size)gain+=r.hits-r.empty
   // An enclosed notch can be closed if all eight projections stay
   // identical. Use only neighbors from before this fill pass.
   if(gain<=0&&!(strength>=4&&list.every(r=>r.owners.size)))continue
   cells.set(k,{x,y,z})
   for(const r of list)r.owners.add(k)
  }
 }
}

// Orthographic depth at the pixel center, in model grid units. Intersect
// the line of sight with both horizontal slabs of each occupied cube.
export function coverage(cells,obs){
 return obs.map((o,i)=>{
  const n=Math.sqrt(o.data.length/4)
  const depth=new Map()
  let expected=0,both=0,pad=0
  for(let i=3;i<o.data.length;i+=4)if(o.data[i]>100)expected++
  for(const {x,y,z} of cells.values()){
   const [l,r]=footprint(o,x,z),[t,b]=vertical(o,y)
   const center=(x+.5)*o.c+(z+.5)*o.s,front=(z+.5)*o.c-(x+.5)*o.s
   for(let v=t;v<b;v++)for(let u=l;u<r;u++){
    const k=v*4096+u,du=(u+.5-o.center)/o.factor-center
    const a=Math.abs(o.s)<1e-8?Infinity:(.5+Math.sign(o.s)*du*o.c)/Math.abs(o.s)
    const bnd=Math.abs(o.c)<1e-8?Infinity:(.5-Math.sign(o.c)*du*o.s)/Math.abs(o.c)
    const d=front+Math.min(a,bnd)
    if(depth.has(k)){
     if(depth.get(k)<d)depth.set(k,d)
     continue
    }
    pad=Math.max(pad,-u,u-n+1,-v,v-n+1)
    depth.set(k,d)
    if(u>=0&&u<n&&v>=0&&v<n&&o.data[(v*n+u)*4+3]>100)both++
   }
  }
  const iou=both/Math.max(1,expected+depth.size-both)
  // Compare only coincident pixel grids. A half-pixel translation
  // would turn a registration difference into false contradictions.
  const back=obs[(i+4)%8],sum=o.center+back.center
  let conflicts=null
  if(o.factor===back.factor&&Number.isInteger(sum)){
   conflicts=new Map()
   for(let v=0;v<n;v++)for(let u=0;u<n;u++){
    if(o.data[4*(v*n+u)+3]>100)conflicts.set(v*4096+u,true)
   }
   for(let v=0;v<n;v++)for(let u=0;u<n;u++){
    if(back.data[4*(v*n+u)+3]<=100)continue
    const x=sum-1-u,y=v+o.bottom-back.bottom,k=y*4096+x
    if(!conflicts.delete(k))conflicts.set(k,false)
    pad=Math.max(pad,-x,x-n+1,-y,y-n+1)
   }
  }
  return {depth,pad,iou,conflicts,missing:expected-both,excess:depth.size-both}
 })
}
