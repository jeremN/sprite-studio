import {partOf} from './anatomy.js'
import * as T from 'three'

// A single pixel or adjacent pair with no other neighbor in eight
// directions. Preserve these features if the source itself contains any.
function speck(alpha,w,k){
 function onlyNeighbor(i){
  let found=-1
  const x=i%w,y=Math.floor(i/w)
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
   if((!dx&&!dy)||x+dx<0||x+dx>=w||y+dy<0||y+dy>=w)continue
   const j=i+dy*w+dx
   if(!alpha[j])continue
   if(found!==-1)return -2
   found=j
  }
  return found
 }
 const next=onlyNeighbor(k)
 return next===-1||(next>=0&&onlyNeighbor(next)===k)
}

// Label eight-connected islands, including diagonal joins on pixel outlines.
// Only repair one-pixel seams on drawings that originally had no islands.
export function islands(pixels,w,repair=false,seams=[]){
 const ids=new Uint32Array(pixels.length),stack=[]
 let count=0
 for(let k=0;k<pixels.length;k++){
  if(!pixels[k]||ids[k])continue
  if(!repair&&count)return false
  ids[k]=++count
  stack.push(k)
  while(stack.length){
   const i=stack.pop(),x=i%w
   for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
    const j=i+dy*w+dx
    if(x+dx<0||x+dx>=w||!pixels[j]||ids[j])continue
    ids[j]=count;stack.push(j)
   }
  }
 }
 if(!repair||count<2)return true
 const parent=Array.from({length:count+1},(_,i)=>i)
 function root(i){
  while(parent[i]!==i)i=parent[i]
  return i
 }
 // Join one facing pair per split. Never fill a gap within the same
 // connected outline, such as the space between the two legs.
 for(let k=0;k<ids.length;k++){
  if(!ids[k])continue
  for(const step of [1,w]){
   if(step===1&&k%w>=w-2)continue
   const other=k+2*step
   if(!ids[other]||ids[k]===ids[other])continue
   const a=root(ids[k]),b=root(ids[other])
   if(a===b)continue
   pixels[k+step]=pixels[k]
   parent[b]=a
   if(--count===1)return true
  }
 }
 // At full stride, the hip can uncover several pixels of an attachment.
 // Bridge only neighboring source texels from still disconnected pieces.
 const links=new Map()
 for(const [i,j,d] of seams){
  if(!ids[i]||!ids[j]||root(ids[i])===root(ids[j]))continue
  const a=root(ids[i]),b=root(ids[j])
  const key=Math.min(a,b)*parent.length+Math.max(a,b)
  if(!links.has(key))links.set(key,[])
  links.get(key).push([i,j,d])
 }
 // Keep one compact contact per pair. A second distant join would
 // outline a transparent hole when a hand moves past the hip.
 for(const group of links.values()){
  const [a,b]=group.sort((x,y)=>x[2]-y[2])[0]
  const cx=a%w+b%w,cy=Math.floor(a/w)+Math.floor(b/w)
  for(const [i,j,d] of group){
   if(Math.hypot(i%w+j%w-cx,Math.floor(i/w)+Math.floor(j/w)-cy)>4)continue
   const dx=j%w-i%w,dy=Math.floor(j/w)-Math.floor(i/w)
   for(let t=1;t<d;t++){
    const k=i+Math.round(dx*t/d)+w*Math.round(dy*t/d)
    if(!pixels[k])pixels[k]=pixels[t*2<d?i:j]
   }
  }
 }
 return links.size>0
}

// Small enclosed color islands (eyes, rivets, buckles) should win
// close depth ties at their projected center, never on an outer edge.
function accents(colors,n){
 const seen=new Uint8Array(colors.length),mask=new Uint8Array(colors.length)
 for(let k=0;k<colors.length;k++){
  if(seen[k]||!(colors[k]>>>24))continue
  let inside=true
  const queue=[k]
  seen[k]=1
  for(let i=0;i<queue.length;i++){
   const j=queue[i]
   if(!(j%n)||j%n===n-1)inside=false
   for(const at of [j-1,j+1,j-n,j+n]){
    if(!(colors[at]>>>24))inside=false
    if(!seen[at]&&colors[at]===colors[k]){queue.push(at);seen[at]=1}
   }
  }
  if(inside&&queue.length<=Math.max(3,n*n*.006))for(const j of queue)mask[j]=1
 }
 return mask
}

// Backproject the reference pixels onto the first visible cells of the
// reconstructed surface. A surfel stores a 3D bind position and its skin.
export function makeSurface(cells,observations,height,scale,skin,atlas){
 const cache=[],maps=[]
 function visibility(index){
  if(maps[index])return maps[index]
  const {owner,depth,colors}=atlas.images[index]
  const rays=Array.from(owner,(id,k)=>id<0?null:{depth:depth[k],bone:atlas.list[id].bone})
  return maps[index]={rays,colors}
 }
 return function surface(index){
  if(cache[index])return cache[index]
  const o=observations[index],n=Math.sqrt(o.data.length/4),cloud=[]
  const {rays,colors}=visibility(index),accent=accents(colors,n)
  function lookup(x,y){
   const radius=Math.ceil(o.factor*3)
   for(let r=0;r<=radius;r++){
    let best=null,dist=Infinity
    for(let i=Math.max(0,y-r);i<=Math.min(y+r,n-1);i++)for(let j=Math.max(0,x-r);j<=Math.min(x+r,n-1);j++){
     const ray=rays[i*n+j],d=2*(i-y)**2+(j-x)**2
     if(ray&&d<dist){best=ray;dist=d}
    }
    if(best)return best
   }
   return {depth:0,bone:y<o.bottom-o.factor*height*.55?3:1}
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   const k=y*n+x
   if(o.data[4*k+3]<120)continue
   const {depth,bone}=lookup(x,y)
   const u=(x+.5-o.center)/o.factor,v=(o.bottom-y-.5)/o.factor
   const p=new T.Vector3(o.c*u-o.s*depth,v,o.s*u+o.c*depth).multiplyScalar(scale)
   const [a,b,t]=skin([p.x/scale,v,p.z/scale],bone)
   cloud.push({p,a,b,t,color:k*4,accent:accent[k],part:partOf[bone]})
  }
  // Keep the closest layer behind the visible limb for disocclusion.
  const hidden=new Map()
  for(const v of cells.values()){
   const u=(v.x+.5)*o.c+(v.z+.5)*o.s,z=(v.z+.5)*o.c-(v.x+.5)*o.s
   const x=Math.floor(o.center+u*o.factor),y=Math.floor(o.bottom-(v.y+.5)*o.factor)
   const k=y*n+x
   if(x<0||x>=n||y<0||y>=n||!rays[k]||o.data[k*4+3]<120)continue
   const id=k*16+v.part
   if(v.part===partOf[rays[k].bone]||z<=(hidden.get(id)?.depth??-Infinity))continue
   const p=new T.Vector3(v.x+.5,v.y+.5,v.z+.5)
   const [a,b,t]=skin(p.toArray(),v.bone)
   hidden.set(id,{p:p.multiplyScalar(scale),a,b,t,color:k*4,depth:z,bone:v.bone,part:v.part,cell:v,hidden:true})
  }
  for(const layer of hidden.values()){
   const {ink,distance}=layer.cell
   layer.observed=distance===0
   delete layer.cell
   if(ink!==undefined){layer.ink=ink;cloud.push(layer)}
  }
  const mask=new Uint8Array(n*n)
  for(let i=0;i<mask.length;i++)mask[i]=o.data[4*i+3]>=120
  const preserve=mask.some((a,i)=>a&&speck(mask,n,i))
  return cache[index]={cloud,o,n,preserve,connected:islands(mask,n)}
 }
}

// Reproject the animated samples using a depth buffer. Snap small head
// rotations to a whole-pixel translation so a single eye cannot flicker.
// Render neighboring azimuths at the same pose. Where both agree and
// their color is already present locally, suppress a one-heading glitch.
// Never change alpha, invent intermediate colors or touch an anchor.
function stabilize(frame,left,right){
 const details=headMasks.get(frame)
 const w=frame.width,src=new Uint32Array(frame.data.buffer)
 const a=new Uint32Array(left.data.buffer),b=new Uint32Array(right.data.buffer)
 const data=frame.data.slice(),out=new Uint32Array(data.buffer)
 for(let y=1;y<w-1;y++)for(let x=1;x<w-1;x++){
  const i=y*w+x,color=a[i]
  if(!src[i]||!color||color!==b[i]||color===src[i])continue
  const support=+(src[i-1]===color)+(src[i+1]===color)+(src[i-w]===color)+(src[i+w]===color)
  if(details?.[i]===2&&support<3)continue
  if(support>=2)out[i]=color
 }
 return new ImageData(data,w,w)
}
// The first pass may move a flicker to an adjacent heading (A-B-A-B).
// Resolve the middle sample first, then its two neighbors. Protect thin
// features that travel across the pixel instead of appearing for one view.
const headMasks=new WeakMap()
const materialMasks=new WeakMap()
export function isolate(frame,original,layer){
 const mask=materialMasks.get(original)
 const pixels=new Uint32Array(frame.data.buffer)
 for(let i=0;i<pixels.length;i++)if(mask[i]!==layer+1)pixels[i]=0
}
function refine(frame,left,right,original,angular=true){
 const head=headMasks.get(original)
 const w=frame.width,src=new Uint32Array(frame.data.buffer)
 const a=new Uint32Array(left.data.buffer),b=new Uint32Array(right.data.buffer)
 const data=frame.data.slice(),out=new Uint32Array(data.buffer)
 const shifts=[1,w,w-1,w+1,2,-1,-w,1-w,-w-1,-2]
 for(let y=1;y<w-1;y++)for(let x=1;x<w-1;x++){
  const i=y*w+x,c=src[i],target=a[i]
  if((head?.[i]&&(!angular||head[i]===2))||!c||!target||target!==b[i]||target===c)continue
  if(head?.[i]){
   // Only absorb a head speck into a continuous band of the same ink.
   // Preserve open outlines and moving eyes even at the camera switch.
   if(!src[i-1]||!src[i+1]||!src[i-w]||!src[i+w])continue
  }
  let moving=false,near=false
  for(const d of shifts){
   if(Math.abs(d)===2&&(x<2||x>=w-2))continue
   if(a[i-d]===c&&b[i+d]===c){moving=true;break}
   if(src[i+d]===target)near=true
  }
  if(near&&!moving)out[i]=target
 }
 const result=new ImageData(data,w,w)
 if(head)headMasks.set(result,head)
 return result
}
// Track rare colors shared by the two endpoint drawings. Only bridge a
// disappearance between nearby samples, on an existing opaque surface.
function retainDetails(frames){
 const w=frames[0].width,pixels=frames.map(f=>new Uint32Array(f.data.buffer))
 const locations=pixels.map(data=>{
  const map=new Map()
  data.forEach((c,i)=>{
   if(!c)return
   if(!map.has(c))map.set(c,[])
   const list=map.get(c)
   if(list.length<=16)list.push(i)
  })
  return map
 })
 for(const [color,start] of locations[0]){
  const end=locations[4].get(color)
  if(!end||start.length>16||end.length>16)continue
  for(let f=1;f<4;f++){
   if(locations[f].has(color))continue
   let l=f-1,r=f+1
   while(!locations[l].has(color))l--
   while(!locations[r].has(color))r++
   const t=(f-l)/(r-l),data=pixels[f]
   let best=Infinity,at=-1
   for(const a of locations[l].get(color))for(const b of locations[r].get(color)){
    const dx=b%w-a%w,dy=Math.floor(b/w)-Math.floor(a/w)
    const dist=Math.hypot(dx,dy)
    if(dist>w*.055*(r-l))continue
    const x=a%w+t*dx,y=Math.floor(a/w)+t*dy
    for(let v=Math.floor(y);v<=Math.ceil(y);v++)for(let u=Math.floor(x);u<=Math.ceil(x);u++){
     const k=v*w+u,c=data[k]
     if(!c||locations[f].get(c).length<3)continue
     const support=+(data[k-1]===c)+ +(data[k+1]===c)+ +(data[k-w]===c)+ +(data[k+w]===c)
     if(!support)continue
     const score=(u-x)**2+(v-y)**2+dist*.12-support*.06
     if(score<best){best=score;at=k}
    }
   }
   if(at>=0){
    const old=locations[f].get(data[at])
    locations[f].set(data[at],old.filter(k=>k!==at))
    locations[f].set(color,[at])
    data[at]=color
   }
  }
 }
}
function sector(rawFrames,details=true){
 const [a,b,c,d,e]=rawFrames
 const l=stabilize(b,a,c),m=stabilize(c,b,d),r=stabilize(d,c,e)
 const center=refine(m,l,r,c)
 const frames=[a,refine(l,a,center,b),center,refine(r,center,e,d),e]
 if(details)retainDetails(frames)
 return frames.slice(0,4)
}
export function renderRing(model,pad,neutral,details=true){
 const frames=Array.from({length:32},(_,i)=>raw(model,Math.round(i/4)%8,pad,neutral,8+i/4))
 frames.push(frames[0])
 return Array.from({length:8},(_,i)=>sector(frames.slice(4*i,4*i+5),details)).flat()
}
export function renderPixels(model,index,pad=0,neutral=false,angle=index){
 if(Number.isInteger(angle))return raw(model,index,pad,neutral,angle)
 const neighbor=t=>raw(model,Math.round(t)%8,pad,neutral,t===16?8:t)
 if(Number.isInteger(angle*4)){
  const start=Math.floor(angle)
  return sector(Array.from({length:5},(_,i)=>neighbor(start+i/4)))[(angle-start)*4]
 }
 const [a,b,c,d,e]=[-.5,-.25,0,.25,.5].map(off=>neighbor(angle+off))
 return refine(stabilize(c,b,d),stabilize(b,a,c),stabilize(d,c,e),c)
}
function raw(model,index,pad,neutral,angle){
 const {cloud,o,n,preserve,connected}=model.surface(index)
 const matrices=model.bones.map((bone,i)=>new T.Matrix4().multiplyMatrices(bone.matrixWorld,model.mesh.skeleton.boneInverses[i]))
 const turning=angle!==index
 const cos=turning?Math.cos(angle*Math.PI/4):o.c,sin=turning?Math.sin(angle*Math.PI/4):o.s
 // Register in whole pixels. A half-pixel translation duplicates one
 // contour column when the source head has an odd pixel width.
 const origin=turning?o.center+Math.round(n/2-o.center):o.center
 const px=o.factor/model.scale
 const p=new T.Vector3(),q=new T.Vector3()
 const head=model.joints[3].pos.clone().multiplyScalar(model.scale)
 const offset=head.clone().applyMatrix4(matrices[3]).sub(head)
 const lock=new T.Quaternion().setFromRotationMatrix(matrices[3]).angleTo(new T.Quaternion())<.29
 const w=n+2*pad
 const data=new Uint8ClampedArray(w*w*4),priority=new Float32Array(w*w).fill(-Infinity)
 const pixels=new Uint32Array(data.buffer)
 const headMask=new Uint8Array(w*w)
 const labels=!turning&&cloud[0]?.garment!==undefined?new Uint8Array(w*w):null
 const locations=new Int32Array(n*n).fill(-1)
 if(neutral&&Number.isInteger(angle)){
  const src=new Uint32Array(o.data.buffer,o.data.byteOffset,n*n)
  const dx=pad+Math.round(origin-o.center),dy=pad+(turning?Math.floor(n*.90)-o.bottom:0)
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   if(x+dx>=0&&x+dx<w&&y+dy>=0&&y+dy<w)pixels[(y+dy)*w+x+dx]=src[y*n+x]
  }
  return new ImageData(data,w,w)
 }
 // Project adjacent source layers into the same camera. The secondary view
 // supplies newly visible surfaces without averaging the palette.
 function project(layer,penalty,secondary=false){
 const colors=new Uint32Array(layer.o.data.buffer,layer.o.data.byteOffset,n*n)
 for(let sample of layer.cloud){
  const {a,b,t,color}=sample
  if(sample.hidden&&neutral)continue
  if(lock&&a===3)p.copy(sample.p).add(offset)
  else{
   p.copy(sample.p).applyMatrix4(matrices[a])
   if(t>0)p.lerp(q.copy(sample.p).applyMatrix4(matrices[b]),t)
  }
  let u=(p.x*cos+p.z*sin)*px+origin-.5+pad
  let v=(turning?Math.floor(n*.90):o.bottom)-p.y*px-.5+pad
  if(lock&&a===3){
   // Move the entire face on a common pixel grid. Preserve eye width even
   // when the body is halfway between two pixel rows.
   const tx=(offset.x*cos+offset.z*sin)*px
   u+=Math.round(tx)-tx
   v=Math.round(v)
  }
  const depth=(p.z*cos-p.x*sin)*px
  if(!secondary&&!sample.hidden){
   const x=Math.round(u),y=Math.round(v)
   if(x>=0&&x<w&&y>=0&&y<w)locations[color/4]=y*w+x
  }
  // Small disks cover half-pixel gaps after bending. Prefer exact centers.
  for(let y=Math.max(0,Math.floor(v));y<=Math.min(w-1,Math.ceil(v));y++){
   for(let x=Math.max(0,Math.floor(u));x<=Math.min(w-1,Math.ceil(u));x++){
    const d=(u-x)**2+(v-y)**2
    if(d>.63)continue
    const k=y*w+x
    // Keep eyes, helmet edges and mouths from a single drawing. The
    // second camera fills gaps but never alternates face pixels.
    const extra=secondary?(a===3?100:1.5):0
    const detail=sample.part===1&&!secondary&&sample.accent&&d<=.32&&turning&&!Number.isInteger(angle)
    const score=(detail?.35:0)+depth*(a===3?.16:.35)-d*4-penalty-extra-(sample.hidden?200:0)
    if(score>priority[k]){
     pixels[k]=(sample.ink??colors[color/4])|0xff000000
     if(labels)labels[k]=sample.garment+1
     headMask[k]=detail?2:Number(sample.part===1)
     priority[k]=score
    }
   }
  }
 }
 }
 project({o,cloud},0)
 let keepTiny=preserve,repair=connected
 if(turning){
  const delta=angle-Math.round(angle)
  if(Math.abs(delta)>.001){
   const other=model.surface((index+Math.sign(delta)+8)%8)
   keepTiny ||= other.preserve
   repair &&= other.connected
   project(other,10*(.5-Math.abs(delta)),true)
  }
 }
 // Close short cracks between neighboring texels. Only draw across
 // a seam if both samples were opaque and the 3D deformation kept them
 // within two screen pixels. Leave real gaps and separate objects alone.
 const ink=new Uint32Array(o.data.buffer,o.data.byteOffset,n*n)
 const seams=[]
 function join(i,j){
  const first=locations[i],last=locations[j]
  if(first<0||last<0)return
  const dx=last%w-first%w,dy=Math.floor(last/w)-Math.floor(first/w)
  const d=Math.max(Math.abs(dx),Math.abs(dy))
  if(d>=2&&d<=Math.ceil(n*.13))seams.push([first,last,d])
  if(d!==2)return
  const mid=first+Math.round(dx/2)+w*Math.round(dy/2)
  if(!pixels[mid])pixels[mid]=ink[i]|0xff000000
 }
 for(const sample of cloud){
  if(sample.hidden)continue
  const i=sample.color/4
  if(i%n)join(i,i-1)
  if(i>=n)join(i,i-n)
 }
 // Treat isolated rasterization gaps and specks from the same snapshot.
 // Keep one-pixel diagonal contours, fingers and the exact neutral anchors.
 const before=pixels.slice()
 for(let y=1;(!neutral||turning)&&y<w-1;y++)for(let x=1;x<w-1;x++){
  const k=y*w+x
  const l=before[k-1],r=before[k+1],up=before[k-w],down=before[k+w]
  if(!before[k]&&l&&r&&up&&down)pixels[k]=l===r||l===up||l===down?l:up
  if(!keepTiny&&before[k]&&!(l&&r)&&!(up&&down)&&speck(before,w,k))pixels[k]=0
 }
 if(repair)islands(pixels,w,true,seams)
 const frame=new ImageData(data,w,w)
 headMasks.set(frame,headMask)
 if(labels){
  // Cracks repaired after rasterization inherit their closest layer.
  const queue=[]
  for(let i=0;i<pixels.length;i++)if(pixels[i]&&labels[i])queue.push(i)
  for(let i=0;i<queue.length;i++){
   const k=queue[i]
   for(const j of [k-1,k+1,k-w,k+w,k-w-1,k-w+1,k+w-1,k+w+1]){
    if(!pixels[j]||labels[j]||Math.abs(j%w-k%w)>1)continue
    labels[j]=labels[k];queue.push(j)
   }
  }
  materialMasks.set(frame,labels)
 }
 return frame
}

// Compare simultaneous directions across time. Work on immutable poses,
// including the seam between the last and first frame of the loop.
export function stabilizeLoop(frames){
 return frames.map((frame,i)=>{
  const left=frames[(i+frames.length-1)%frames.length],right=frames[(i+1)%frames.length]
  return refine(frame,left,right,frame,false)
 })
}

// Accept a shared temporal correction across adjacent headings, but
// reject a new isolated change in an otherwise uniform angular region.
export function stabilizeCycle(cycle){
 const filtered=cycle[0].map((_,d)=>stabilizeLoop(cycle.map(row=>row[d])))
 const pixels=im=>new Uint32Array(im.data.buffer)
 const guarded=filtered.map((frames,d)=>frames.map((frame,i)=>{
  const left=(d+31)%32,right=(d+1)%32
  const prev=pixels(cycle[i][left]),next=pixels(cycle[i][right])
  const a=pixels(filtered[left][i]),b=pixels(filtered[right][i])
  const src=pixels(cycle[i][d]),data=frame.data.slice(),out=new Uint32Array(data.buffer)
  for(let j=0;j<out.length;j++){
   if(out[j]!==src[j]&&src[j]===prev[j]&&src[j]===next[j]&&a[j]===b[j]&&out[j]!==a[j])out[j]=src[j]
  }
  return new ImageData(data,frame.width,frame.height)
 }))
 // The neighboring poses may have changed both sides of a diagonal.
 // Recheck its center before the two flanks, using the original head mask.
 for(const parity of [0,1]){
  for(let d=1;d<32;d++){
   if(d%4===0||d%2!==parity)continue
   guarded[d]=guarded[d].map((frame,i)=>refine(frame,guarded[d-1][i],guarded[(d+1)%32][i],cycle[i][d]))
  }
 }
 // At a camera change, an interior pixel can briefly borrow another
 // color. Require agreement across angles AND time. Never modify the
 // source headings, silhouette, or a marked facial detail.
 for(const parity of [0,1])for(let d=1;d<32;d++){
  if(d%4===0||d%2!==parity)continue
  const frames=guarded[d].map(pixels),n=frames.length,w=guarded[d][0].width
  for(let f=0;f<n;f++){
   const here=frames[f],left=pixels(guarded[d-1][f]),right=pixels(guarded[(d+1)%32][f])
   const prev=frames[(f+n-1)%n],next=frames[(f+1)%n],head=headMasks.get(cycle[f][d])
   for(let j=w+1;j<here.length-w-1;j++){
    const c=here[j],target=left[j]
    if(!c||!target||target===c||right[j]!==target||head?.[j]===2)continue
    if(prev[j]!==target||next[j]!==target)continue
    if(!here[j-1]||!here[j+1]||!here[j-w]||!here[j+w])continue
    const support=+(here[j-1]===target)+ +(here[j+1]===target)+ +(here[j-w]===target)+ +(here[j+w]===target)
    if(support>=2)here[j]=target
   }
  }
 }
 for(let d=0;d<32;d+=4)for(let f=0;f<cycle.length;f++){
  retainDetails(Array.from({length:5},(_,i)=>guarded[(d+i)%32][f]))
 }
 return guarded
}
