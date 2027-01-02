import * as T from 'three'
import {garments} from './wardrobe.js'

const format='SpriteStudio-Piece-1'
const groups=[0,4,7,10,13,16]
const key=(x,y,z)=>((y+64)*128+x+64)*128+z+64
const offsets=[-128,128,-16384,16384,-1,1]
const names=['Body','Helmet','Top','Sleeves','Bottom','Boots','Rear']
const rgb=c=>Number.isInteger(c)&&c>=0&&c<=0xffffff

// Serialized in the rest pose. Only geometry and paint are exchanged.
// All joint indices, bind matrices and skin weights come from the wearer.
export function validPiece(asset){
 if(asset?.format!==format||!Number.isInteger(asset.slot)||asset.slot<1||asset.slot>=garments.length||
    typeof asset.name!=='string'||asset.name.length>96||!Array.isArray(asset.cells)||
    !asset.cells.length||asset.cells.length>100000)return false
 const seen=new Set()
 for(const row of asset.cells){
  if(!Array.isArray(row)||![5,11].includes(row.length))return false
  const [x,y,z,g,c]=row
  if(![x,y,z].every(v=>Number.isInteger(v)&&Math.abs(v)<=56)||y<0||!groups.includes(g)||
     !rgb(c)||row.slice(5).some(v=>v!==null&&!rgb(v)))return false
  const id=key(x,y,z)*32+g
  if(seen.has(id))return false
  seen.add(id)
 }
 return true
}

export function originals(model,name){
 const {expanded,group,paint}=model.volume
 const pieces=garments.map((_,slot)=>({format,name:name.slice(0,96),slot,cells:[]}))
 for(const v of expanded){
  const faces=paint.get(v),ink=faces?.find(c=>c!==null)??v.ink
  if(ink===undefined)continue
  const p=new T.Vector3(v.x+.5,v.y+.5,v.z+.5).multiplyScalar(model.scale)
  const slot=model.classify({part:v.part,p},(ink|0xff000000)>>>0)
  const row=[v.x,v.y,v.z,group(v.bone),ink&0xffffff]
  if(faces)row.push(...faces)
  pieces[slot].cells.push(row)
 }
 return pieces
}

function bounds(rows){
 const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity]
 for(const v of rows)for(let k=0;k<3;k++){
  lo[k]=Math.min(lo[k],v[k]);hi[k]=Math.max(hi[k],v[k])
 }
 return {lo,size:lo.map((x,k)=>hi[k]-x+1)}
}

// Resample each articulated segment separately. Preserve the contact
// surface of the wearer and allow one voxel of extra relief on exposed
// sides. A nearest occupied donor fills differences between silhouettes.
function fit(source,target,occupied){
 const result=[]
 for(const g of groups){
  const dst=target.cells.filter(v=>v[3]===g)
  if(!dst.length)continue
  const src=source.cells.filter(v=>v[3]===g)
  if(!src.length){result.push(...dst);continue}
  const a=bounds(src),b=bounds(dst)
  const donor=new Map(src.map(v=>[key(...v),v]))
  const candidates=new Map(dst.map(v=>[key(...v),v]))
  for(const v of dst)for(let i=0;i<6;i++){
   const k=key(...v)+offsets[i]
   if(occupied.has(k)||candidates.has(k))continue
   const q=v.slice(0,3)
   q[i>>1]+=i%2?1:-1
   if(q.every((x,j)=>x>=b.lo[j]&&x<b.lo[j]+b.size[j]))candidates.set(k,q)
  }
  const fitted=new Map(),queue=[]
  for(const [id,v] of candidates){
   const q=a.lo.map((x,j)=>x+Math.floor((v[j]-b.lo[j]+.5)*a.size[j]/b.size[j]))
   const sample=donor.get(key(...q))
   if(sample){fitted.set(id,sample);queue.push(id)}
  }
  // Propagate within the target only. Never copy paint across limbs.
  const inside=new Set(dst.map(v=>key(...v)))
  for(let i=0;i<queue.length;i++)for(const d of offsets){
   const k=queue[i]+d
   if(inside.has(k)&&!fitted.has(k)){fitted.set(k,fitted.get(queue[i]));queue.push(k)}
  }
  for(const [id,v] of candidates){
   const sample=fitted.get(id)
   if(sample)result.push([...v.slice(0,3),g,...sample.slice(4)])
   else if(inside.has(id))result.push(v)
  }
 }
 return result
}

export function compatible(piece,base){
 const limbs=new Set(base.cells.map(v=>v[3]))
 return piece.slot===base.slot&&piece.cells.some(v=>limbs.has(v[3]))
}

function build(model,slot,rows){
 const positions=[],colors=[],indices=[],weights=[],triangles=[]
 const cells=new Set(rows.map(v=>key(...v)*32+v[3]))
 const color=new T.Color()
 for(const row of rows){
  const [x,y,z,g,c]=row
  for(let i=0;i<6;i++){
   if(cells.has((key(x,y,z)+offsets[i])*32+g))continue
   const axis=i>>1,origin=[x,y,z],start=positions.length/3
   origin[axis]+=i%2
   const paint=row[5+i]??c
   color.setRGB((paint&255)/255,((paint>>8)&255)/255,(paint>>16)/255,T.SRGBColorSpace)
   for(let j=0;j<4;j++){
    const q=origin.slice()
    if(j===1||j===2)q[(axis+1)%3]++
    if(j>=2)q[(axis+2)%3]++
    positions.push(...q.map(v=>v*model.scale))
    colors.push(color.r,color.g,color.b)
    const [a,b,t]=model.volume.skin(q,g)
    indices.push(a,b,0,0);weights.push(1-t,t,0,0)
   }
   for(const j of i%2?[0,1,2,0,2,3]:[0,2,1,0,3,2])triangles.push(start+j)
  }
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4))
 geo.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
 geo.setIndex(triangles);geo.computeVertexNormals()
 const mesh=new T.SkinnedMesh(geo,model.mesh.material)
 mesh.bind(model.mesh.skeleton,model.mesh.bindMatrix)
 mesh.name=names[slot];mesh.userData={slot,layer:garments[slot]}
 // Shared cut surfaces can tie in depth. Keep the same draw order
 // after save/reload even if meshes were created in a different pose.
 mesh.renderOrder=slot+1
 mesh.frustumCulled=false
 return mesh
}

export function assemble(model,base,imports){
 const occupied=new Set(base.flatMap(piece=>piece.cells.map(v=>key(...v))))
 const root=new T.Group()
 root.name='Outfit'
 for(const piece of base){
  if(!piece.cells.length)continue
  const source=imports[piece.slot]
  const rows=source&&compatible(source,piece)?fit(source,piece,occupied):piece.cells
  root.add(build(model,piece.slot,rows))
 }
 return root
}
