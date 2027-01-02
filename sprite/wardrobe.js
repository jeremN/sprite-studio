// Costumes are independent of skeletal weights. A sleeve can span several
// joints and the same ink can belong to a helmet, glove or boot.
export const garments=['Corps et visage','Casque','Haut et col','Manches et gants','Bas','Bottes','Accessoire arrière']
export const zones=['Tête','Torse','Bras','Mains','Jambes','Pieds','Arrière']
function region(part){
 return [1,0,2,3,2,3,4,5,4,5,6][part]
}
export const keyFor=(part,color)=>region(part)+'-'+color

export function wardrobe(model,rules){
 const surfaces=Array.from({length:8},(_,d)=>model.surface(d))
 const counts=new Map()
 const level=i=>model.joints[i].pos.y/model.height
 const waist=level(0),neck=level(3),ankle=(level(12)+level(15))/2
 const helmetColors=new Set()
 let metal=0,head=0
 for(const {cloud,o} of surfaces){
  const pixels=new Uint32Array(o.data.buffer,o.data.byteOffset,o.data.byteLength/4)
  for(const s of cloud){
   if(s.hidden)continue
   const c=pixels[s.color/4]
   if(!counts.has(c))counts.set(c,new Uint32Array(7))
   counts.get(c)[region(s.part)]++
  }
 }
 for(const [color,freq] of counts){
  const rgb=[color&255,color>>>8&255,color>>>16&255]
  head+=freq[0]
  if(Math.max(...rgb)-Math.min(...rgb)<32&&freq[1]+freq[2]>0){
   metal+=freq[0]
   helmetColors.add(color)
  }
 }
 const armored=metal>head*.67
 function predict(s,c){
  const z=region(s.part),h=s.p.y/1.6
  const f=counts.get(c)
  const shared=f&&f[1]+f[2]>2*f[0]&&f[1]+f[2]>f[6]
  const lateral=Math.abs(s.p.x)/1.6
  const rear=model.bones.length>16
  // Anatomy can place a projecting prop in the wrist region. Follow its
  // surface palette outside the shoulder span, but not a shared outline.
  if(rear&&z!==0&&f&&f[6]>f[1]+f[2]+f[3]+f[4]+f[5]&&
     (lateral>.24||s.p.z<-.18))return 6
  if(z===6&&!shared)return 6
  if(z===0){
   if(h<neck+.075&&shared)return 2
   return armored&&helmetColors.has(c)?1:0
  }
  if(z===1&&lateral>.13&&h>waist-.055&&h<neck-.055)return 3
  if(z===3&&f&&f[0]>0&&!helmetColors.has(c)&&!shared)return 0
  if(z===2||z===3)return 3
  if(z===5||z===4&&h<ankle+.07)return 5
  if(h<waist-.025&&z!==6)return 4
  return 2
 }
 model.classify=(s,c)=>rules[keyFor(s.part,c)]??predict(s,c)
 const layers=surfaces.map(({cloud,o,n})=>{
  const pixels=new Uint32Array(o.data.buffer,o.data.byteOffset,n*n)
  const rows=garments.map(()=>({visible:new Uint32Array(n*n),full:new Uint32Array(n*n),observed:new Uint8Array(n*n),keys:new Set()}))
  const depth=rows.map(()=>new Float32Array(n*n).fill(-Infinity))
  for(const s of cloud){
   const k=s.color/4,c=s.ink??pixels[k],key=keyFor(s.part,c)
   const label=model.classify(s,c)
   s.garment=label
   const row=rows[label]
   row.keys.add(key)
   if(!s.hidden)row.full[k]=row.visible[k]=c
   else if(!row.visible[k]&&s.depth>depth[label][k]){
    row.full[k]=c;row.observed[k]=+s.observed
    depth[label][k]=s.depth
   }
  }
  return rows
 })
 return layers
}
