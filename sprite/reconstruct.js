import {fitHull,coverage} from './silhouette.js'
import {estimate} from './front.js'
import {segment,overlaps} from './anatomy.js'
import {makeSurface,islands} from './pixel-surface.js'
import {predict} from './pose-ai.js'
import * as T from 'three'

const rad=Math.PI/180
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b))
const median=values=>values.sort((a,b)=>a-b)[values.length>>1]
const V=(...a)=>new T.Vector3(...a)

// Camera azimuth is negative: the actor faces screen right in the east sprite.
function observations(views,rigs,h){
 return views.map((view,i)=>{
  const {a,bones}=rigs[i],n=view.width,data=view.getContext('2d').getImageData(0,0,n,n).data
  const factor=a.h/h,c=Math.cos(i*Math.PI/4),s=Math.sin(i*Math.PI/4)
  // Register each head separately so asymmetric gear does not shift the body.
  const centers=[]
  for(let y=a.t+Math.floor(a.h*.12);y<a.t+Math.ceil(a.h*.36);y++){
   let l=n,r=-1
   for(let x=0;x<n;x++)if(data[(y*n+x)*4+3]>127){l=Math.min(l,x);r=Math.max(r,x)}
   if(r>=0)centers.push((l+r+1)/2)
  }
  const center=centers.length?median(centers):a.l+a.w/2
  function pixel(u,y){
   const col=Math.floor(center+u*factor),row=Math.floor(a.t+a.h-y*factor)
   if(col<0||row<0||col>=n||row>=n)return -1
   const j=4*(row*n+col)
   return data[j+3]>100?j:-1
  }
  return {c,s,data,pixel,center,factor,bottom:a.t+a.h,bones}
 })
}

// Solve the overdetermined equations u = x cos(theta) + z sin(theta).
// Mirrored back views swap screen-side labels. Side views constrain depth only.
function triangulate(obs,k,point,h){
 const side=k%2?1:-1,arm=k<2
 const samples=[]
 for(const o of obs){
  const profile=Math.abs(o.c)<.1
  const src=profile?[arm?0:2,arm?1:3]:[o.c<0?k^1:k]
  const pts=src.map(i=>o.bones[i]?.[point]).filter(Boolean)
  if(!pts.length)continue
  let u=pts.reduce((a,p)=>a+p[0]-o.center,0)/pts.length/o.factor
  let y=pts.reduce((a,p)=>a+o.bottom-p[1],0)/pts.length/o.factor
  samples.push({u,y,c:o.c,s:o.s,weight:profile?.7:Math.abs(o.c)>.95?2:1})
 }
 const fallbackY=(arm?{root:.60,joint:.46,tip:.32}:{root:.33,joint:.18,tip:0})[point]*h
 const by=samples.length?median(samples.map(p=>p.y)):fallbackY
 let xx=.3,xz=0,zz=1.6,xu=.3*side*h*(arm?.22:.09),zu=0
 for(const {u,y,c,s,weight} of samples){
  let w=weight/(1+Math.pow((y-by)/(.1*h),2))
  xx+=w*c*c;xz+=w*c*s;zz+=w*s*s;xu+=w*c*u;zu+=w*s*u
 }
 let det=xx*zz-xz*xz
 let x=side*clamp(side*(xu*zz-zu*xz)/det,h*(arm?.115:.04),h*(arm?.43:.19))
 let z=clamp((zu*xx-xu*xz)/det,-h*.13,h*.13)
 return V(x,by,z)
}

function infer(obs,h,prior,blend){
 const limbs=[0,1,2,3].map(k=>{
  let [root,mid,end]=['root','joint','tip'].map(p=>triangulate(obs,k,p,h))
  let arm=k<2
  // Clamp predictions to the neighborhood of triangulated joints.
  ;[root,mid,end].forEach((p,j)=>{
   const estimate=arm?prior[j]:[prior[3],prior[4],.945][j]
   p.y+=blend*clamp((1-estimate)*h-p.y,-.115*h,.115*h)
   const x=prior[arm?5:6]*h*(k%2?1:-1)
   p.x+=blend*clamp(x-p.x,-.075*h,.075*h)
  })
  root.y=clamp(root.y,h*(arm?.37:.16),h*(arm?.82:.48))
  end.y=arm?clamp(end.y,.08*h,root.y-.12*h):.055*h
  mid.y=clamp(mid.y,end.y+.38*(root.y-end.y),root.y-.38*(root.y-end.y))
  // Keep the bind pose close to vertical when a profile hides one limb.
  mid.x=mid.x*.45+root.x*.55;end.x=end.x*.35+mid.x*.65
  mid.z=mid.z*.55+root.z*.45;end.z=arm?(mid.z+end.z)/2:mid.z+.02*h
  return [root,mid,end]
 })
 const hip=(limbs[2][0].y+limbs[3][0].y)/2,shoulder=Math.max(hip+.09*h,(limbs[0][0].y+limbs[1][0].y)/2)
 const joints=[]
 function add(name,label,parent,pos){
  joints.push({name,label,parent,pos});return joints.length-1
 }
 add('Hips','Bassin',-1,V(0,hip,0))
 add('Spine','Colonne',0,V(0,hip+(shoulder-hip)*.36,0))
 add('Chest','Thorax',1,V(0,shoulder,0))
 add('Head','Tête',2,V(0,shoulder+.048*h,0))
 limbs.forEach(([a,b,c],i)=>{
  let arm=i<2,side=i%2?'L':'R',suffix=i%2?' gauche':' droit'
  let j=add((arm?'UpperArm':'Thigh')+'_'+side,(arm?'Épaule':'Hanche')+suffix+'e',arm?2:0,a)
  add((arm?'Forearm':'Shin')+'_'+side,(arm?'Coude':'Genou')+suffix,j,b)
  add((arm?'Hand':'Foot')+'_'+side,(arm?'Main':'Pied')+suffix+(arm?'e':''),j+1,c)
 })
 return joints
}

// Treat the eight silhouettes as an inconsistent set of orthographic constraints.
// A cut is accepted only if it reduces the number of incorrect projected pixels.
function refine(cells,id,obs,h,r,pitch){
 const dirs=[1,-1,pitch,-pitch,pitch*pitch,-pitch*pitch]
 for(let y=0;y<h;y++){
  const hits=obs.map(o=>Array.from({length:2*h},(_,i)=>o.pixel(i-h+.5,y+.5)>=0))
  const rays=obs.map(()=>Array.from({length:2*h},()=>new Set()))
  const row=new Map()
  function project(x,z){
   return obs.map(o=>Math.floor(o.c*(x+.5)+o.s*(z+.5))+h)
  }
  for(let x=-r;x<r;x++)for(let z=-r;z<r;z++){
   const k=id(x,y,z)
   if(!cells.has(k))continue
   const uv=project(x,z)
   row.set(k,uv)
   uv.forEach((u,d)=>rays[d][u]?.add(k))
  }
  for(let d=0;d<8;d++)for(let u=0;u<2*h;u++){
   const ray=rays[d][u]
   if(hits[d][u]||!ray.size)continue
   const counts=new Map()
   for(let k of ray)row.get(k).forEach((col,j)=>{
    if(!rays[j][col])return
    const code=j*2*h+col
    counts.set(code,1+(counts.get(code)||0))
   })
   let delta=0
   for(let [code,count] of counts){
    const j=Math.floor(code/(2*h)),col=code%(2*h)
    if(rays[j][col].size===count)delta+=hits[j][col]?-1:1
   }
   if(delta<=0||row.size<=ray.size)continue
   for(let k of Array.from(ray)){
    cells.delete(k)
    row.get(k).forEach((col,j)=>rays[j][col]?.delete(k))
    row.delete(k)
   }
  }
  // Recover thin features that agree with at least five cameras and
  // connect to the existing body. Prefer candidates supported on several sides.
  const candidates=new Set()
  for(let k of row.keys())for(let off of dirs.slice(0,4))if(!row.has(k+off))candidates.add(k+off)
  const ranked=[]
  for(let k of candidates){
   const x=k%pitch-r,z=Math.floor(k/pitch)%pitch-r
   if(x< -r||x>=r||z< -r||z>=r)continue
   const uv=project(x,z),votes=uv.reduce((a,u,i)=>a+Number(!!hits[i][u]),0)
   if(votes<5)continue
   const neighbors=dirs.filter(s=>cells.has(k+s)).length
   ranked.push({x,y,z,k,uv,rank:votes+neighbors})
  }
  for(const {x,z,k,uv} of ranked.sort((a,b)=>b.rank-a.rank)){
   let delta=0
   uv.forEach((u,i)=>{if(!rays[i][u]?.size)delta+=hits[i][u]?1:-1})
   if(delta<=0)continue
   cells.set(k,{x,y,z})
   uv.forEach((u,i)=>rays[i][u]?.add(k))
  }
 }
}

function volume(obs,h){
 const cells=new Map(),r=Math.ceil(h*.73),pitch=r*2+2
 const id=(x,y,z)=>((y*pitch+z+r)*pitch+x+r)
 for(let y=0;y<h;y++)for(let x=-r;x<r;x++)for(let z=-r;z<r;z++){
  let votes=0,front=false,profile=false
  for(let i=0;i<8;i++){
   let o=obs[i],u=o.c*(x+.5)+o.s*(z+.5)
   let hit=o.pixel(u,y+.5)>=0
   if(hit){votes++;if(i===0||i===4)front=true;if(i===2||i===6)profile=true}
   if(votes+7-i<6)break
  }
  if(votes>=6&&front&&profile)cells.set(id(x,y,z),{x,y,z})
 }
 if(cells.size<h*2)throw Error('Volume insuffisant. Vérifie le centrage des huit silhouettes et la transparence.')
 // Disconnected drawings may intentionally carry floating accessories.
 const connected=obs.every(o=>{
  const n=Math.sqrt(o.data.length/4)
  const mask=Uint8Array.from({length:n*n},(_,k)=>o.data[k*4+3]>100)
  return islands(mask,n)
 })
 if(connected)for(let [key] of cells)if(![1,-1,pitch,-pitch,pitch*pitch,-pitch*pitch].some(k=>cells.has(key+k)))cells.delete(key)
 refine(cells,id,obs,h,r,pitch)
 fitHull(cells,id,obs,h,pitch,connected)
 return {cells,id}
}

// Estimate the symmetric arm envelope from both frontal silhouettes.
// A persistent one-sided excess below the shoulders can be a rear prop.
function separateProp(obs,h,joints,cells){
 const excess=[],widths=[]
 for(let y=Math.ceil(.19*h);y<.48*h;y++){
  for(const i of [0,4]){
   const o=obs[i],s=i?-1:1
   let left=0,right=0
   for(let x=0;x<.64*h;x++){
    if(o.pixel(-s*(x+.5),y+.5)>=0)left=x+1
    if(o.pixel(s*(x+.5),y+.5)>=0)right=x+1
   }
   if(Math.min(left,right)<h*.13)continue
   widths.push(Math.min(left,right))
   if(Math.abs(left-right)>h*.115)excess.push(right-left)
  }
 }
 if(excess.length<h*.19)return
 const side=Math.sign(median(excess)),limit=median(widths)
 if(excess.filter(x=>x*side>0).length<.78*excess.length)return
 const part=[]
 for(const v of cells.values()){
  const x=(v.x+.5)*side,z=v.z+.5,y=(v.y+.5)/h
  if(y>.14&&y<.49&&x>limit*.54&&z<.065*h&&
     (x>limit||z<-.15*h))part.push(v)
 }
 if(part.length<.002*h**3||!part.some(v=>v.z<-.10*h))return
 for(const v of part)v.prop=true
 for(let k=4;k<10;k++){
  const p=joints[k].pos
  p.x=Math.sign(k<7?-1:1)*Math.min(Math.abs(p.x),limit*.81)
  p.z*=.32
 }
 joints.push({name:'RearProp',label:'Accessoire arrière',parent:0,pos:V(side*limit*.63,joints[0].pos.y,-.11*h)})
 // Locate a bend inside the lateral extension, ignoring isolated tips.
 const root=joints[16].pos
 const reach=part.map(v=>side*(v.x+.5-root.x)).sort((a,b)=>a-b)
 const length=reach[Math.floor(.95*reach.length)]
 if(length<.16*h)return
 const band=part.filter(v=>Math.abs(side*(v.x+.5-root.x)-length*.56)<=Math.max(1,.08*length))
 if(!band.length)return
 const center=band.reduce((p,v)=>p.add(V(v.x+.5,v.y+.5,v.z+.5)),V()).divideScalar(band.length)
 const pivot=band.map(v=>V(v.x+.5,v.y+.5,v.z+.5)).sort((a,b)=>a.distanceToSquared(center)-b.distanceToSquared(center))[0]
 joints.push({name:'RearTip',label:'Extrémité arrière',parent:16,pos:pivot})
}

// A wide face and a long accessory can bias the endpoints obtained
// from limb masks. Anchor the collar and wrists before applying user pins.
function alignEnds(views,joints,h,prior,blend){
 if(!blend||views[0].height<9)return
 let front
 try{front=estimate(views[0])}catch{return}
 const at=i=>joints[i].pos
 const neck=(1-front.neck)*h
 const adjust=clamp(neck-at(3).y,-.1*h,.1*h)
 at(3).y+=adjust
 at(2).y=Math.max(at(0).y+.09*h,at(3).y-.045*h)
 at(1).y=at(0).y+(at(2).y-at(0).y)*.36
 for(const i of [4,7]){
  const shoulder=at(i),wrist=at(i+2)
  shoulder.y=Math.min(shoulder.y,at(2).y)
  const target=(1-(prior[2]+front.wrist)/2)*h
  wrist.y=clamp(Math.max(wrist.y,target),at(0).y-.03*h,shoulder.y-.1*h)
  at(i+1).y=.48*shoulder.y+.52*wrist.y
 }
}

function assign(v,joints,h){
 let x=v.x+.5,y=v.y+.5,z=v.z+.5,side=x>0?1:0
 let a=4+3*side,b=10+3*side,at=i=>joints[i].pos
 if(y>=at(3).y||y>at(3).y-.055*h&&z>.18*h)return 3
 if(joints[16]&&y>h*.10&&y<at(3).y&&
   (z<-.177*h||z<-.07*h&&v.prop||x*Math.sign(at(16).x)>.32*h&&z<.035*h))return 16
 const armDist=Math.abs(x-at(a).x)
 if(y<at(a).y+.04*h&&y>=at(a+2).y-.035*h&&armDist<.115*h&&
    Math.abs(x)>.65*Math.abs(at(a).x)&&Math.abs(z-at(a).z)<.16*h){
  return y<at(a+2).y+.048*h?a+2:y<at(a+1).y?a+1:a
 }
 if(y<=at(b).y&&Math.abs(z)<.21*h&&Math.abs(x)<.245*h)
  return y<at(b+2).y+.04*h?b+2:y<at(b+1).y?b+1:b
 return y<at(1).y?0:y<at(2).y-.06*h?1:2
}

function materialize(vol,joints,obs,h){
 const {cells,id}=vol,positions=[],colors=[],indices=[],weights=[],triangles=[]
 const scale=1.6/h,faces=[],paint=new Map()
 for(const v of cells.values())v.bone=assign(v,joints,h)
 const atlas=segment(vol,joints,obs,h)
 const linear=Array.from({length:256},(_,i)=>new T.Color().setRGB(i/255,0,0,T.SRGBColorSpace).r)
 // Faces in the same limb share skin weights at every coincident vertex.
 // Only boundaries between separate limbs retain their closing surfaces.
 function group(id){
  if(id===undefined)return -1
  if(id<=3)return 0
  return 4+Math.floor((id-4)/3)*3
 }
 const bend=joints[17]?.pos.clone().sub(joints[16].pos)
 const span=bend?.length()
 bend?.normalize()
 function skin(q,bone){
  if(bone===16){
   const delta=V(...q).sub(joints[16].pos),distance=delta.length()
   if(span>0&&distance>=h*.12){
    const t=clamp(.5+(delta.dot(bend)-span)/(.14*h),0,1)*clamp((distance/h-.12)/.08,0,1)
    return [16,17,t*t*(3-2*t)]
   }
   return [16,0,clamp(1-distance/(h*.12),0,1)]
  }
  const g=group(bone),y=q[1]
  let a,b,t
  if(!g){
   const heights=[joints[1].pos.y,joints[2].pos.y-.06*h,joints[3].pos.y]
   let k=0
   for(let i=1;i<3;i++)if(Math.abs(y-heights[i])<Math.abs(y-heights[k]))k=i
   a=k;b=k+1;t=.5+(y-heights[k])/(.068*h)
  }else{
   // Keep the inside seam anchored to the rib cage while the upper arm
   // rotates. Without this collar a raised hand can pull the sleeve away.
   const root=joints[g].pos
   const inner=(Math.abs(root.x)-Math.abs(q[0]))/h
   if(g<10&&y>root.y-.12*h&&inner>-.015){
    const attach=clamp((inner+.015)/.068,0,1)*clamp((y-root.y+.12*h)/(.07*h),0,1)
    if(attach>.01)return [g,2,attach]
   }
   if(g>=10&&y>root.y-.065*h){
    return [g,0,clamp((y-root.y+.065*h)/(.075*h),0,1)]
   }
   const middle=joints[g+1].pos.y,tip=joints[g+2].pos.y+(g<10?.048:.04)*h
   const hinge=y>(middle+tip)/2
   a=hinge?g:g+1;b=a+1
   t=.5+((hinge?middle:tip)-y)/Math.max(1.6,h*(hinge?.105:.065))
   // A long boot extends well beyond the shin. Keep the toe rigid so
   // bending the knee cannot swing the toe through the ground plane.
   if(g>=10&&!hinge){
    const extension=Math.abs(q[2]-joints[g+2].pos.z)
    t=Math.max(t,clamp((extension/h-.065)/.08,0,1)*clamp((tip+.06*h-y)/(.04*h),0,1))
   }
  }
  t=clamp(t,0,1);t=t*t*(3-2*t)
  if(t>.5){[a,b]=[b,a];t=1-t}
  return [a,b,t]
 }
 const {extra,shells}=overlaps(vol,group)
 const expanded=atlas.list.concat(extra)
 let ymin=h,ymax=0
 for(const cell of expanded){
  const {x,y,z,bone,part,ink,inferred}=cell
  // Estimate the local surface normal over several voxels. All faces of
  // a stepped diagonal sample a common reference instead of alternating stripes.
  let nx=0,nz=0,estimated=false
  ymin=Math.min(y,ymin);ymax=Math.max(y+1,ymax)
  for(let axis=0;axis<3;axis++)for(let sign of [-1,1]){
   let p=[x,y,z];p[axis]+=sign
   const neighbor=cells.get(id(...p))
   if(group(neighbor?.bone)===group(bone)||shells.has(id(...p)*32+group(bone)))continue
   p[axis]=[x,y,z][axis]+(sign>0?1:0)
   if(!estimated){
    estimated=true
    for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
     if(cells.has(id(x+i,y,z+j))){nx-=i;nz-=j}
    }
    const length=Math.hypot(nx,nz)||1
    nx/=length;nz/=length
   }
   let best=-Infinity,o=null,colorIndex
   for(let camera=0;!inferred&&camera<obs.length;camera++){
    const view=obs[camera]
    let u=(x+.5)*view.c+(z+.5)*view.s
    let j=view.pixel(u,y+.5);if(j<0)continue
    const visible=atlas.list[atlas.images[camera].owner[j/4]]
    if(visible?.part!==part)continue
    let score=.28*sign*(axis===0?-view.s:axis===2?view.c:0)+.8*(nz*view.c-nx*view.s)+.65*((z+.5)*view.c-(x+.5)*view.s)/h
    if(score>best){best=score;colorIndex=j;o=view}
   }
   // Faces exposed when an adjacent limb moves need their own paint.
   const fill=neighbor&&ink!==undefined?ink:undefined
   const rgb=fill??(o?new Uint32Array(o.data.buffer,o.data.byteOffset+colorIndex,1)[0]:ink)
   if(rgb===undefined)continue
   if(!paint.has(cell))paint.set(cell,Array(6).fill(null))
   paint.get(cell)[2*axis+(sign>0?1:0)]=rgb&0xffffff
   faces.push([x+.5,y+.5,z+.5,part])
   let start=positions.length/3
   for(let i=0;i<4;i++){
    let q=p.slice();q[(axis+1)%3]+=i===1||i===2?1:0;q[(axis+2)%3]+=i>1?1:0
    positions.push(...q.map(v=>v*scale))
    colors.push(linear[rgb&255],linear[(rgb>>>8)&255],linear[(rgb>>>16)&255])
    const [a,b,t]=skin(q,bone)
    indices.push(a,b,0,0);weights.push(1-t,t,0,0)
   }
   for(let v of sign===1?[0,1,2,0,2,3]:[0,2,1,0,3,2])triangles.push(start+v)
  }
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4))
 geo.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
 geo.setIndex(triangles);geo.computeVertexNormals()
 let mesh=new T.SkinnedMesh(geo,new T.MeshStandardMaterial({vertexColors:true,roughness:1}))
 mesh.frustumCulled=false;mesh.name='Sprite'
 let bones=joints.map(j=>{let b=new T.Bone();b.name=j.name;return b})
 joints.forEach(({parent,pos},i)=>{
  let b=bones[i]
  b.position.copy(pos)
  if(parent>=0)b.position.sub(joints[parent].pos)
  b.position.multiplyScalar(scale)
  ;(parent<0?mesh:bones[parent]).add(b)
 })
 mesh.updateMatrixWorld(true)
 mesh.bind(new T.Skeleton(bones))
 const color=geo.getAttribute('color'),base=color.array.slice()
 // Visibility maps prevent the foreground arm from being stamped onto the
 // torso when it swings away. Cache the eight source samples for each face.
 const samples=obs.map((o,camera)=>{
  const depths=new Float32Array(h*h*2).fill(-Infinity)
  function ray(x,y,z){return Math.floor(y)*2*h+h+Math.floor(x*o.c+z*o.s)}
  for(const [x,y,z] of faces){
   const key=ray(x,y,z)
   depths[key]=Math.max(depths[key],z*o.c-x*o.s)
  }
  const lookup=new Int32Array(faces.length).fill(-1)
  faces.forEach(([x,y,z,part],i)=>{
   const u=x*o.c+z*o.s,behind=depths[ray(x,y,z)]-(z*o.c-x*o.s)
   if(behind>Math.max(1.5,h*.075))return
   let j=o.pixel(u,y)
   if(j<0){
    for(let r=1;r<=2&&j<0;r++){
     j=o.pixel(u-r,y)
     if(j<0)j=o.pixel(u+r,y)
    }
   }
   if(j>=0&&atlas.list[atlas.images[camera].owner[j/4]]?.part===part)lookup[i]=j
  })
  return lookup
 })
 let lastView=-1
 function project(index){
  if(index===lastView)return
  lastView=index
  color.array.set(base)
  if(index>=0){
   const left=Math.floor(index)%8,right=(left+1)%8
   const f=index-Math.floor(index),t=f*f*(3-2*f)
   const A=obs[left].data,B=obs[right].data
   for(let i=0;i<faces.length;i++){
    const l=samples[left][i],r=samples[right][i]
    if(l<0&&r<0)continue
    for(let k=0;k<3;k++){
     const offset=i*12+k
     const a=l>=0?linear[A[l+k]]:base[offset],b=r>=0?linear[B[r+k]]:base[offset]
     const c=a+(b-a)*t
     for(let v=0;v<4;v++)color.array[offset+3*v]=c
    }
   }
  }
  color.needsUpdate=true
 }
 // Sample contour landmarks on the reconstructed surface, attached to
 // their local bone. These are inspection points, not extra deformers.
 const markers=[]
 function mark(bone,axis,sign,level){
  let best=-Infinity,point
  for(const v of cells.values())if(v.bone===bone){
   const score=sign*(v[axis]+.5)-2*Math.abs(v.y+.5-level)
   if(score>best){best=score;point=V(v.x+.5,v.y+.5,v.z+.5)}
  }
  if(point)markers.push({bone,local:point.sub(joints[bone].pos).multiplyScalar(scale)})
 }
 const neck=joints[3].pos.y
 for(const sign of [-1,1]){
  for(const t of [.22,.63,.94])mark(3,'x',sign,neck+(h-neck)*t)
  for(const t of [.32,.71])mark(3,'z',sign,neck+(h-neck)*t)
  mark(1,'x',sign,joints[1].pos.y)
  mark(sign<0?4:7,'x',sign,joints[2].pos.y-.04*h)
  mark(sign<0?12:15,'z',1,.04*h)
 }
 return {mesh,bones,markers,project,volume:{expanded,group,skin,paint},overlapCount:extra.length,surface:makeSurface(expanded,obs,h,scale,skin,atlas),rest:bones.map(b=>b.position.clone()),joints,scale,count:cells.size,ymin,ymax}
}

export function reconstruct(views,rigs,pins={},blend=.56){
 const h=clamp(median(rigs.map(r=>r.a.h)),16,56)
 const obs=observations(views,rigs,h)
 const prior=predict(obs,h),joints=infer(obs,h,prior,blend),vol=volume(obs,h)
 separateProp(obs,h,joints,vol.cells)
 alignEnds(views,joints,h,prior,blend)
 // Offsets are percentages of standing height in model space.
 // Rebuild skin assignments at the new rest position, not just the overlay.
 function withPins(pins){
  const adjusted=joints.map((j,i)=>{
   const v=pins[i]||[0,0,0]
   return {...j,pos:j.pos.clone().addScaledVector(V(...v),h/100)}
  })
  return materialize(vol,adjusted,obs,h)
 }
 const model=withPins(pins)
 model.withPins=withPins
 model.height=h;model.prior=prior
 model.projections=coverage(vol.cells,obs)
 model.scores=model.projections.map(p=>Math.round(p.iou*100))
 return model
}
export const clips=['Marche','Course','Repos','Saut']
// Per-joint cyclic interpolation. Preserve the frame-local corrections of
// the four procedural actions, including projects saved before custom clips.
export function correction(keys,m,f,i){
 if(!Number.isInteger(f)){
  const a=Math.floor(f),p=correction(keys,m,a,i),q=correction(keys,m,(a+1)%8,i)
  return p.map((v,k)=>v+(q[k]-v)*(f-a))
 }
 const here=keys[[m,f,i]]
 if(here)return here
 if(m>=4){
  let a=1,b=1
  while(a<8&&!keys[[m,(f+8-a)%8,i]])a++
  if(a<8){
   while(b<8&&!keys[[m,(f+b)%8,i]])b++
   const prev=keys[[m,(f+8-a)%8,i]],next=keys[[m,(f+b)%8,i]]
   const t=a/(a+b),ease=t*t*(3-2*t)
   return prev.map((v,k)=>v+ease*(next[k]-v))
  }
 }
 return [0,0,0]
}
// Distance along +Z per animation frame, in model units. Both feet
// share the shorter leg's stride, even with asymmetric joint edits.
export function travel(model,m,amp){
 const len=k=>model.rest[k+1].length()+model.rest[k+2].length()
 return Math.min(len(10),len(13))*(m===1?.39:.22)*Math.min(1.2,amp)
}

// Solve both legs against one pelvis height. During contact the ankle
// travels linearly backwards. The recovery arc clears the ground and
// meets the next stance at the same velocity.
function plant(model,m,f,amp){
 if(!amp)return
 const {bones,rest}=model,hips=bones[0].quaternion
 const inverse=hips.clone().invert(),speed=travel(model,m,amp)
 const support=m===1?1.15:2
 const weight=Math.min(1,amp*3)
 const legs=[]
 // Leave the knees flexed at mid-stance. Otherwise the geometric
 // reach limit creates a second vertical bounce before takeoff.
 const mid=Math.cos(f*Math.PI/4)**2
 const length=Math.min(...[10,13].map(k=>rest[k+1].length()+rest[k+2].length()))
 let drop=-length*(m===1?.125*mid**2:.098-.016*mid)*Math.min(amp,1.2)
 for(const k of [10,13]){
  const phase=(f+(k===10?4:0)+8)%8-4
  const u=clamp((Math.abs(phase)-support)/(4-support),0,1)
  const lift=Math.sin(u*Math.PI/2)**2
  const z=Math.sign(phase)*speed*(4*u*u-Math.abs(phase))
  const a=rest[k+1].length(),b=rest[k+2].length()
  if(Math.min(a,b)<.001)return
  const hip=rest[k].clone().applyQuaternion(hips)
  const goal=rest[k].clone().add(rest[k+1]).add(rest[k+2])
  goal.z=rest[k].z+z
  goal.y+=lift*(a+b)*(m===1?.46:.26)*Math.min(amp,1.2)
  goal.sub(hip)
  const reach=((a+b)*.995)**2-goal.x**2-goal.z**2
  if(reach<=0)return
  drop=Math.min(drop,goal.y+Math.sqrt(reach))
  legs.push({k,a,b,goal})
 }
 for(const {k,a,b,goal} of legs){
  goal.y-=drop
  const d=goal.length()
  if(d<.001)continue
  const along=clamp((a*a-b*b+d*d)/(2*d),-a,a)
  const axis=goal.clone().normalize()
  const pole=V(0,0,1).addScaledVector(axis,-axis.z).normalize()
  const knee=axis.multiplyScalar(along).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along)))
  const aim=(v,w)=>new T.Quaternion().setFromUnitVectors(v.clone().normalize(),w.normalize())
  const lower=aim(rest[k+2],goal.sub(knee))
  const upper=aim(rest[k+1],knee)
  bones[k].quaternion.slerp(inverse.clone().multiply(upper),weight)
  bones[k+1].quaternion.slerp(upper.invert().multiply(lower),weight)
  bones[k+2].quaternion.slerp(lower.invert(),weight)
 }
}
export function pose(model,m,f,amp,corrections){
 const {bones,rest,mesh}=model
 const t=f*Math.PI/4,s=Math.sin(t),c=Math.cos(t),jump=(1-c)*.5
 for(let i=0;i<bones.length;i++){
  bones[i].position.copy(rest[i]);bones[i].rotation.set(0,0,0)
 }
 function rot(i,x=0,y=0,z=0){bones[i].rotation.set(x*amp*rad,y*amp*rad,z*amp*rad)}
 if(m===0||m===1){
  let run=m===1
  rot(0,0,6*s,2*c);rot(1,run?9:2,-9*s,-2*c);rot(2,0,-5*s);rot(3,run?-7:-2,7*s)
  for(let side of [0,1]){
   let k=4+3*side,leg=10+3*side,p=side?1:-1
   // The support foot moves backward at near constant speed. The other
   // leg recovers with a flexed knee, then extends before heel strike.
   let bend=Math.max(0,p*c)
   let swing=p*c<0?2*Math.asin(p*s)/Math.PI:p*s
   const impact=Math.max(0,-p*c)
   let knee=(run?86:51)*bend+5+(run?22:9)*impact
   let thigh=-(run?46:28)*swing-knee*.48
   rot(leg,thigh);rot(leg+1,knee);rot(leg+2,-thigh-knee+(run?47:22)*bend-7*Math.max(0,swing))
   let elbow=run?-76+15*swing:-21+13*swing
   rot(k,(run?45:30)*p*s-elbow*.42,0,p*(5+3*bend))
   rot(k+1,elbow)
  }
  plant(model,m,f,amp)
 }else if(m===2){
  rot(1,2*s);rot(3,-2*s,6*s)
  rot(4,3*s,0,-4-3*c);rot(7,3*s,0,4+3*c)
  rot(5,-9-5*s);rot(8,-9-5*s)
  for(let k of [10,13]){rot(k,-8*jump);rot(k+1,16*jump);rot(k+2,-8*jump)}
 }else if(m===3){
  const crouch=Math.max(0,1-Math.abs(f-1))*.85+Math.max(0,1-Math.abs(f-7))
  rot(1,9*jump+16*crouch);rot(3,-8*jump-12*crouch)
  rot(4,0,0,-82*jump);rot(7,0,0,82*jump)
  rot(5,-34*jump);rot(8,-34*jump)
  rot(10,-44*jump-31*crouch);rot(11,58*jump+62*crouch);rot(12,-31*crouch)
  rot(13,-15*jump-31*crouch);rot(14,48*jump+62*crouch);rot(15,-31*crouch)
 }
 if(m>=0&&bones[16]){
  const follow=m===1?17:m===0?10:4
  rot(16,m===3?22*jump:follow*.5*Math.sin(2*t-.7),follow*Math.sin(t-.8),follow*.48*c)
  if(bones[17]&&m<4){
   const delayed=t-1.6
   rot(17,m===3?10*(1-Math.cos(t-.7)):follow*.34*Math.sin(2*delayed),follow*.68*Math.sin(delayed),follow*.32*Math.cos(delayed))
  }
 }
 if(m>=0)bones.forEach((b,i)=>{
  let v=correction(corrections,m,f,i)
  if(v){b.rotation.x+=v[0]*rad;b.rotation.y+=v[1]*rad;b.rotation.z+=v[2]*rad}
 })
 mesh.updateMatrixWorld(true)
 // Align the lowest skinned vertex with the floor before adding flight.
 if(!model.solids){
  const pos=mesh.geometry.attributes.position,skin=mesh.geometry.attributes.skinIndex
  model.solids=bones.map(()=>new Map())
  for(let i=0;i<pos.count;i++){
   let p=V().fromBufferAttribute(pos,i),id=skin.getX(i)
   const key=p.toArray().join()+','+skin.getY(i)
   if(model.solids[id].has(key))continue
   const other=skin.getY(i)
   const weight=mesh.geometry.attributes.skinWeight.getY(i)
   const second=weight?p.clone().applyMatrix4(mesh.skeleton.boneInverses[other]):null
   model.solids[id].set(key,{local:p.applyMatrix4(mesh.skeleton.boneInverses[id]),second,other,weight})
  }
 }
 let low=Infinity
 forEachPoint(model,v=>{low=Math.min(low,v.y)})
 bones[0].position.y+=(m===3?.32*Math.max(0,1-((f-4)/2.75)**2)*amp:m===1?.07*Math.max(0,(Math.abs(s)-.8)*5)*amp:0)-low
 mesh.updateMatrixWorld(true);mesh.skeleton.update()
}

export function animations(model,amp,fps,keys){
 return clips.map((name,m)=>{
  const frames=[],times=[]
  const step=m<2?.25:1
  for(let f=0;f<=8;f+=step){
   pose(model,m,f%8,amp,keys);times.push(f/fps)
   frames.push(model.bones.map(b=>({q:b.quaternion.toArray(),p:b.position.toArray()})))
  }
  let tracks=model.bones.map((b,i)=>new T.QuaternionKeyframeTrack(b.name+'.quaternion',times,frames.flatMap(frame=>frame[i].q)))
  tracks.push(new T.VectorKeyframeTrack('Hips.position',times,frames.flatMap(frame=>frame[0].p)))
  return new T.AnimationClip(name,8/fps,tracks)
 })
}


export function forEachPoint(model,fn){
 const p=V(),q=V()
 model.solids.forEach((list,k)=>{
  for(let {local,second,other,weight} of list.values()){
   p.copy(local).applyMatrix4(model.bones[k].matrixWorld)
   if(second)p.lerp(q.copy(second).applyMatrix4(model.bones[other].matrixWorld),weight)
   fn(p)
  }
 })
}
