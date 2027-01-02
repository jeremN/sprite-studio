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
export function fitHull(cells,id,obs,h,pitch){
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
  const candidates=new Set()
  for(const k of row.keys())for(const delta of offsets.slice(0,4))if(!cells.has(k+delta))candidates.add(k+delta)
  const ranked=[]
  for(const k of candidates){
   const radius=(pitch-2)/2
   const x=k%pitch-radius,z=Math.floor(k/pitch)%pitch-radius
   if(Math.abs(x+.5)>radius||Math.abs(z+.5)>radius)continue
   const list=trace(x,z)
   if(!list.some(r=>r.hits&&!r.owners.size))continue
   const strength=offsets.filter(d=>cells.has(k+d)).length
   ranked.push({x,y,z,k,list,strength})
  }
  for(const {x,z,k,list} of ranked.sort((a,b)=>b.strength-a.strength)){
   let gain=0
   for(const r of list)if(!r.owners.size)gain+=r.hits-r.empty
   if(gain<=0)continue
   cells.set(k,{x,y,z})
   for(const r of list)r.owners.add(k)
  }
 }
}

// Use the same projection at the image's native resolution for the UI.
export function coverage(cells,obs){
 return obs.map(o=>{
  const n=Math.sqrt(o.data.length/4)
  const seen=new Set()
  let expected=0,both=0
  for(let i=3;i<o.data.length;i+=4)if(o.data[i]>100)expected++
  for(const {x,y,z} of cells.values()){
   const [l,r]=footprint(o,x,z),[t,b]=vertical(o,y)
   for(let v=t;v<b;v++)for(let u=l;u<r;u++){
    const k=v*4096+u
    if(seen.has(k))continue
    seen.add(k)
    if(u>=0&&u<n&&v>=0&&v<n&&o.data[(v*n+u)*4+3]>100)both++
   }
  }
  return Math.round(100*both/Math.max(1,expected+seen.size-both))
 })
}
