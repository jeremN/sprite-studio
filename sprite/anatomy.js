// Stable row order for the eight-direction layer atlas.
export const parts=['Torse et bassin','Tête','Bras droit','Main droite','Bras gauche','Main gauche',
 'Jambe droite','Pied droit','Jambe gauche','Pied gauche','Accessoire arrière']
export const partOf=[0,0,0,1,2,2,3,4,4,5,6,6,7,8,8,9,10]
export const swatches=['#61ddbd','#f2bf75','#719cfc','#a2d4ff','#c082f4','#eac3ff',
 '#e76991','#ffadc6','#3cb7c9','#84f1ff','#fc894d']

// Rasterize each bind-pose voxel once per camera. A buried cell cannot
// contribute its occluder's color to either segmentation or texture fill.
export function segment({cells,id},joints,obs,h){
 const list=Array.from(cells.values())
 const images=obs.map(o=>{
  const n=Math.sqrt(o.data.length/4),depth=new Float32Array(n*n).fill(-Infinity)
  const owner=new Int32Array(n*n).fill(-1)
  list.forEach(({x,y,z},i)=>{
   const u=(x+.5)*o.c+(z+.5)*o.s,k=o.pixel(u,y+.5)
   if(k<0)return
   const d=(z+.5)*o.c-(x+.5)*o.s
   if(d>depth[k/4]){depth[k/4]=d;owner[k/4]=i}
  })
  return {owner,depth,colors:new Uint32Array(o.data.buffer,o.data.byteOffset,n*n)}
 })
 const samples=list.map(()=>[])
 for(const {owner,colors} of images)owner.forEach((v,k)=>{
  if(v>=0)samples[v].push(colors[k])
 })
 const offsets=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]
 const neighbors=list.map(({x,y,z})=>offsets.map(([dx,dy,dz])=>cells.get(id(x+dx,y+dy,z+dz))).filter(Boolean))
 const at=i=>joints[i].pos
 const choices=[]
 // Refine uncertain seams using distance to the joint chain, the initial
 // anatomical label and shared colors at neighboring visible voxels.
 list.forEach((v,i)=>{
  v.slot=i
  v.part=partOf[v.bone]
  if(v.bone===16||v.bone===3)return
  const x=v.x+.5,y=v.y+.5,z=v.z+.5,arm=x>0?7:4,leg=arm+6
  const options=[]
  const add=(bone,cost)=>options.push({bone,cost:cost+(partOf[bone]===v.part?0:.45)})
  const torso=y<at(1).y?0:y<at(2).y-.06*h?1:2
  add(torso,Math.abs(x)/(.15*h)+Math.max(0,at(leg).y-y)/(.04*h))
  for(const root of [arm,leg]){
   const upper=root===arm
   const top=at(root),mid=at(root+1),tip=at(root+2)
   const gap=Math.max(0,y-top.y,upper?tip.y-y:0)
   if(gap>.055*h||upper&&y<at(0).y-.025*h&&Math.abs(x)<.20*h)continue
   const a=y>mid.y?top:mid,b=y>mid.y?mid:tip
   const t=Math.max(0,Math.min(1,(a.y-y)/Math.max(.01,a.y-b.y)))
   const dx=x-(a.x+t*(b.x-a.x)),dz=z-(a.z+t*(b.z-a.z))
   const distance=Math.hypot(dx,dz*.65)/(.095*h)+gap/(.035*h)
   const cut=tip.y+(upper?.048:.04)*h
   add(y<cut?root+2:y<mid.y?root+1:root,distance)
  }
  if(options.length>1)choices.push({v,i,options})
 })
 for(let pass=0;pass<3;pass++){
  const changes=[]
  for(const {v,i,options} of choices){
   let best=Infinity,label=v.bone
   for(const {bone,cost} of options){
    let energy=cost
    for(const q of neighbors[i]){
     if(q.part===partOf[bone]||q.prop||q.part===1)continue
     energy+=samples[i].some(c=>samples[q.slot].includes(c))?.32:.11
    }
    if(energy<best){best=energy;label=bone}
   }
   if(label!==v.bone)changes.push([v,label])
  }
  for(const [v,bone] of changes){v.bone=bone;v.part=partOf[bone]}
  if(!changes.length)break
 }
 // Multi-source flood constrained to the same part. Prefer same-height
 // donors to keep the bands of clothes and boots at the correct height.
 const queue=[]
 list.forEach((v,i)=>{
  v.ink=undefined;v.distance=Infinity
  if(!samples[i].length)return
  v.distance=0;queue.push(v)
 })
 for(let k=0;k<queue.length;k++){
  const v=queue[k]
  for(const q of neighbors[v.slot]){
   if(q.part!==v.part)continue
   const d=v.distance+(v.y===q.y?1:3)
   if(d<q.distance){q.distance=d;queue.push(q)}
  }
 }
 // Paint once per voxel, independent of the direction being rendered.
 // An observed voxel votes only for its own colors. Break ties with
 // adjacent observations on the same part, favoring horizontal bands.
 const ordered=list.filter(v=>Number.isFinite(v.distance)).sort((a,b)=>a.distance-b.distance)
 for(const v of ordered){
  const tally=new Map()
  function vote(c,w){tally.set(c,(tally.get(c)||0)+w)}
  for(const c of samples[v.slot])vote(c,32)
  for(const q of neighbors[v.slot]){
   if(q.part!==v.part)continue
   const level=q.y===v.y
   if(!v.distance){
    const colors=samples[q.slot]
    for(const c of colors)if(tally.has(c))vote(c,(level?2:1)/colors.length)
   }else if(q.distance<v.distance){
    const slack=q.distance+(level?1:3)-v.distance
    vote(q.ink,(level?2:1)/(1+slack))
   }
  }
  let best=0
  for(const [color,w] of tally)if(w>best){best=w;v.ink=color}
 }
 // Disconnected pieces cannot be reached by the flood. Use the most
 // frequent observed color of this part, never a neighboring occluder.
 if(list.some(v=>v.ink===undefined)){
  const counts=parts.map(()=>new Map())
  list.forEach((v,i)=>{
   const bucket=counts[v.part]
   for(const c of samples[i])bucket.set(c,(bucket.get(c)||0)+1)
  })
  const common=counts.map(bucket=>[...bucket].sort((a,b)=>b[1]-a[1])[0]?.[0])
  for(const v of list)v.ink??=common[v.part]
 }
 return {images,list}
}

// One layer for each body part. The foreground always wins over a sample
// inferred underneath it, even at shared skinning boundaries.
export function layers(surface){
 const {cloud,n,o}=surface
 const source=new Uint32Array(o.data.buffer,o.data.byteOffset,n*n)
 const rows=parts.map(()=>({visible:new Uint32Array(n*n),full:new Uint32Array(n*n),observed:new Uint8Array(n*n)}))
 for(const s of cloud){
  const k=s.color/4,row=rows[s.part]
  if(s.hidden){if(!row.visible[k]){row.full[k]=s.ink;row.observed[k]=+s.observed}}
  else row.full[k]=row.visible[k]=source[k]
 }
 return rows
}

// Give articulated pieces a small overlap inside the captured hull. Only
// six-sided interior cells qualify. All proposals use the original volume,
// so a reconstructed seam can never grow into the next one.
export function overlaps({cells,id},group){
 const shells=new Map(),extra=[]
 const axes=[[1,0,0],[0,1,0],[0,0,1]]
 for(const v of cells.values()){
  const {x,y,z}=v,own=group(v.bone)
  const sides=axes.flatMap(([a,b,c])=>[cells.get(id(x+a,y+b,z+c)),cells.get(id(x-a,y-b,z-c))])
  if(sides.some(q=>!q)||sides.every(q=>group(q.bone)===own))continue
  const donors=new Map()
  for(const q of sides){
   const limb=group(q.bone)
   if(limb===own||q.part===1||q.ink===undefined)continue
   if(!donors.has(limb))donors.set(limb,[])
   donors.get(limb).push(q)
  }
  for(const [limb,near] of donors){
   const donor=near.sort((a,b)=>Math.abs(a.y-y)-Math.abs(b.y-y)||a.distance-b.distance)[0]
   if(near.length===1){
    const support=axes.flatMap(([a,b,c])=>[-1,1].map(s=>cells.get(id(donor.x+a*s,donor.y+b*s,donor.z+c*s))))
    if(support.filter(q=>q?.part===donor.part).length<4)continue
   }
   const layer={x,y,z,bone:donor.bone,ink:donor.ink,part:donor.part,inferred:true}
   extra.push(layer)
   shells.set(id(x,y,z)*32+limb,layer)
  }
 }
 return {extra,shells}
}
