import nn from './front-model.json'

const clamp=(x,a,b)=>Math.max(a,Math.min(x,b))
const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)]
function predict(rows,h){
 let x=Array.from({length:32},(_,i)=>rows[Math.floor((i+.5)*h/32)].w/(2*h))
 x=x.map((v,i)=>clamp((v-nn.mean[i])/nn.scale[i],-3,3))
 nn.layers.forEach(({w,b},i)=>{
  x=w.map((weights,j)=>{
   const y=weights.reduce((sum,k,q)=>sum+x[q]*k,b[j])
   return i===nn.layers.length-1?y:Math.max(0,y)
  })
 })
 return x.map((v,i)=>v*nn.std[i]+nn.target[i])
}
function common(colors,fallback){
 let best=0,result=fallback,counts=new Map()
 for(const c of colors){
  const n=1+(counts.get(c)||0);counts.set(c,n)
  if(n>best){best=n;result=c}
 }
 return result
}

// The estimator consumes only the front image. Coordinates are normalized
// around the upper silhouette to keep tails and held objects off the axis.
export function estimate(front){
 const n=front.width,bytes=front.getContext('2d').getImageData(0,0,n,n).data
 const data=new Uint32Array(bytes.buffer)
 const rows=[],edges=[],inner=[]
 for(let y=0;y<n;y++){
  let spans=[],start=-1
  for(let x=0;x<=n;x++){
   if(x<n&&bytes[4*(y*n+x)+3]>=110){if(start<0)start=x}
   else if(start>=0){
    spans.push([start,x]);edges.push(data[n*y+start],data[n*y+x-1])
    start=-1
   }
  }
  let l=spans[0]?.[0]??0,r=spans.at(-1)?.[1]??0
  rows.push({spans,l,r,w:r-l,y})
 }
 const top=rows.findIndex(r=>r.w),bottom=rows.findLastIndex(r=>r.w)+1,h=bottom-top
 if(h<9)throw Error('La silhouette doit mesurer au moins 9 pixels de haut.')
 const body=rows.slice(top,bottom)
 const center=median(body.slice(Math.floor(h*.12),Math.ceil(h*.34)).filter(r=>r.w).map(r=>(r.l+r.r)/2))??n/2
 const output=predict(body,h)
 const [head,shoulder,hip,wrist,skull,chest,arm,offset,headZ,chestZ]=output
 const outline=common(edges,0)
 const lined=edges.filter(c=>c===outline).length>=edges.length*.42
 for(let row of body)for(let [l,r] of row.spans)for(let x=l+1;x<r-1;x++)if(data[row.y*n+x]!==outline)inner.push(data[row.y*n+x])
 const base=common(inner,outline)
 // A compact dark patch inside a contrasting lower face can indicate
 // a projecting nose. Reject full-width helmet bands and open eye pairs.
 const headRows=body.slice(0,Math.round(h*clamp(head,.21,.56)))
 const noseRows=[]
 for(const row of headRows.slice(Math.floor(headRows.length*.55),-1)){
  const x=Math.floor(center),i=row.y*n+x
  if(!lined||data[i]!==outline||row.w<8)continue
  let left=x,right=x+1
  while(left>row.l&&data[row.y*n+left-1]===outline)left--
  while(right<row.r&&data[row.y*n+right]===outline)right++
  const fill=data[row.y*n+left-1]
  if(right-left<=row.w*.28&&left>row.l+1&&right<row.r-1&&
     fill===data[row.y*n+right]&&fill!==outline&&fill)noseRows.push({y:row.y,fill})
 }
 const ears=headRows.slice(0,Math.ceil(headRows.length*.3)).some(row=>row.spans.length===2)
 const nose=noseRows.length?{...noseRows[Math.floor(noseRows.length/2)],length:noseRows.length}:null
 const relief=nose&&ears&&nose.length>=2?.16:0
 return {nose,relief,n,h,center,top,bottom,body,data,output,outline,lined,base,neck:clamp(head,.21,.56),shoulder,hip,wrist,skull,chest,arm,offset,headZ,chestZ}
}

export function synthesize(src,{depth=1,neck=src.neck,rear=null,accessory=true,relief=src.relief,reach=.34,guides={}}={}){
 const {n,h,center,body,data,hip,wrist,arm,outline,lined,base}=src
 const torso=clamp(src.chest,.075,.22)*h
 const hand=clamp(wrist,neck+.1,.88)
 const leg=clamp(hip,.52,.86)
 const at=(x,y)=>data[y*n+x]
 const crown=[]
 for(const {spans,y} of body.slice(0,Math.ceil(h*neck*.78))){
  for(const [a,b] of spans)for(let x=a;x<b;x++)if(at(x,y)!==outline)crown.push(at(x,y))
 }
 const back=rear??common(crown,base)
 const muzzleY=src.nose?.y??src.top+Math.floor(h*neck*.76)
 const muzzleColor=src.nose?.fill||at(Math.floor(center),muzzleY)||base
 const muzzleHeight=Math.max(1,Math.round(neck*h*.115))
 const headRadius=relief?Math.min(src.skull*h*.94,Math.max(src.headZ*h,src.skull*h*.83)):Math.max(src.headZ*h,src.skull*h*.88)
 const muzzleDepth=Math.min(relief*h,Math.max(0,Math.min(center,n-center)-headRadius*.81-2))
 // Register supplied profile/back drawings by head axis and foot line.
 // Keep the surface already inferred from the front. Only transfer ink
 // where the guide sees the outward-facing side of this cross section.
 const maps={}
 for(const d of [2,4,6]){
  if(!guides[d])continue
  const cv=guides[d],bytes=cv.getContext('2d').getImageData(0,0,n,n).data
  const axis=[]
  let top=n,bottom=0
  for(let y=0;y<n;y++){
   let l=n,r=-1
   for(let x=0;x<n;x++)if(bytes[(y*n+x)*4+3]>=110){l=Math.min(l,x);r=x}
   if(l<=r){top=Math.min(top,y);bottom=y+1;axis[y]=(l+r+1)/2}
  }
  if(bottom<=top)continue
  const scale=(bottom-top)/h
  maps[d]={axis:median(axis.slice(top+Math.floor(.12*h*scale),top+Math.ceil(.36*h*scale)).filter(Number.isFinite))??n/2,
           pixels:new Uint32Array(bytes.buffer),bytes,scale,top}
 }
 const views=[]
 for(let d=1;d<8;d++){
  const t=d*Math.PI/4,c=Math.cos(t),s=Math.sin(t)
  const output=new Uint32Array(n*n)
  const zbuffer=new Float32Array(n*n).fill(-Infinity)
  const edge=new Uint8Array(n*n)
  for(const {spans,l,r,w,y} of body){
   if(!w)continue
   const level=(y-src.top+.5)/h
   const head=level<neck
   const parts=[]
   function part(a,b,kind,z,radius){
    // Allow room for the shoulders and sleeves on profile views.
    if(b>a)parts.push({a,b,kind,z,rz:Math.max(.5,(kind==='arm'||kind==='body'?radius*1.15:radius)*depth)})
   }
   for(let [a,b] of spans){
    const split=(a,b)=>{
     if(b<=a)return
     if(head){
      const size=b-a,ear=spans.length>1&&size<h*.24&&level<neck*.55
      part(a,b,ear?'ear':'head',ear?-h*.025:0,ear?size*.44:Math.min(size*.48,headRadius)*(relief>0?.81:1))
      return
     }
     if(level>=leg&&level>hand-.02){
      const shoe=level>.89
      let divide=clamp(Math.round(center),a,b)
      for(const [x1,x2] of [[a,divide],[divide,b]]){
       if(x2<=x1)continue
       const width=x2-x1
       part(x1,x2,'leg',shoe?h*.035:0,Math.min(width*.72,(shoe?.135:.097)*h))
      }
      return
     }
     const limit=Math.max(1,Math.round(torso))
     const left=clamp(Math.round(center-limit),a,b),right=clamp(Math.round(center+limit),a,b)
     const wide=level<=hand+.02&&(a<center-limit-1||b>center+limit+1)
     if(!wide){part(a,b,'body',0,Math.min((b-a)*.49,src.chestZ*h));return}
     part(a,left,'arm',0,Math.min((left-a)*.55,arm*h*1.25))
     part(left,right,'body',0,src.chestZ*h)
     part(right,b,'arm',0,Math.min((b-right)*.55,arm*h*1.25))
    }
    const limit=Math.ceil(h*Math.min(.36,src.chest+2.35*arm))
    let start=a,end=b
    if(accessory&&!head&&level>.45){
     // Move the free end backwards in profile and taper towards its root.
     const trailing=-h*reach*s*s*Math.abs(s)*(1-.38*clamp((level-.65)/.14,0,1))
     const distL=center-l,distR=r-center
     const cap=Math.min(limit,Math.round(Math.min(distL,distR)+.025*h))
     if(distL-distR>h*.08&&a<center-cap){
      start=Math.min(b,Math.round(center-cap))
      part(a,start,'gear',trailing,Math.min(.13*h,(start-a)*.55))
     }
     if(distR-distL>h*.08&&b>center+cap){
      end=Math.max(a,Math.round(center+cap))
      part(end,b,'gear',trailing,Math.min(.13*h,(b-end)*.55))
     }
    }
    split(start,end)
   }
   for(const {a,b,kind,z,rz} of parts){
    // Orthographic ray / elliptical cross section. Only the nearest surface
    // of each part contributes to the final pixel.
    const rx=(b-a)/2,m=(b+a)/2-center
    const u0=m*c+z*s,z0=z*c-m*s
    const radius=Math.sqrt((rx*c)**2+(rz*s)**2)
    // Keep broad, flat crowns from collapsing into a narrow diagonal.
    // Stretch the sampled section without duplicating face features.
    const projected=kind==='head'&&d%2?Math.min(rx*1.03,radius*1.14):radius
    const width=Math.max(1,Math.round(projected*2)),start=Math.round(center+u0-width/2)
    const profile=Math.abs(c)<.01
    const frontEdge=s>0?start+width-1:start
    const colors=[]
    for(let i=a;i<b;i++)if(!lined||at(i,y)!==outline)colors.push(at(i,y))
    const primary=common(colors,at(a,y)||base)
    const face=kind==='head',hidden=face||kind==='body'
    let shade=back
    // Carry broad crown stripes around the skull. Limit to the upper
    // part so eyes and muzzle never get mirrored onto the back.
    if(face&&rear===null&&level<neck*.44&&colors.length>.55*(b-a)&&
       colors.filter(x=>x===primary).length>colors.length*.61)shade=primary
    if(face&&rear===null&&level>neck*.64&&level<neck*.95&&relief){
     const shadows=[]
     for(let yy=Math.max(src.top,y-Math.round(h*.16));yy<y;yy++)
      for(const x of [a+1,b-2])if(at(x,yy)&&at(x,yy)!==outline&&at(x,yy)!==muzzleColor)shadows.push(at(x,yy))
     shade=common(shadows,back)
    }
    for(let j=0;j<width;j++){
     let x=start+j
     if(x<0||x>=n)continue
     const du=((j+.5)/width*2-1)*radius
     const dz=du*s*c*(rz*rz-rx*rx)/(radius*radius)+rx*rz/radius*Math.sqrt(Math.max(0,1-(du/radius)**2))
     const px=du*c-dz*s,pz=du*s+dz*c
     const k=y*n+x,front=z0+dz
     if(zbuffer[k]>=front)continue
     const ix=clamp(Math.floor(a+rx+px),a,b-1)
     let color=at(ix,y)
     // Only carry eyes and chest details around the front half. Keep the
     // back in the input palette; no guess about hidden insignia or hair.
     if(hidden&&(pz/rz<.24||c<-.25)){
      color=face&&primary!==outline?shade:primary
     }
     else if(face&&profile){
      const towards=s>0?j:width-1-j
      const sample=clamp(Math.floor(a+((towards+.5)/width-.5)*(b-a)*1.5),a,b-1)
      color=towards<width*.5?back:at(s>0?sample:a+b-1-sample,y)
      if(!relief&&width<=8&&towards>=width*.5&&towards<width-1){
       const col=Math.floor((a+b)/2)+(s>0?0:-1)
       color=at(col,y)
      }
     }
     if(!hidden&&lined&&color===outline&&j>0&&j<width-1&&colors.length)color=primary
     if(d%2&&kind!=='gear'){
      const side=s>0?2:6
      const towardSide=-px*Math.sign(s)/rx,towardRear=-pz/rz
      const useRear=!!maps[4]&&c<0&&towardRear>.26&&(!maps[side]||towardRear>=towardSide)
      const guide=useRear?maps[4]:towardSide>.44?maps[side]:null
      if(guide){
       const u=useRear?-(m+px):(z+pz)*Math.sign(s)
       const gx=Math.floor(guide.axis+u*guide.scale)
       const gy=Math.floor(guide.top+(y-src.top+.5)*guide.scale)
       const q=gy*n+gx
       if(gx>=0&&gx<n&&guide.bytes[q*4+3]>=110)color=guide.pixels[q]
      }
     }
     if(lined&&width>2&&(j===0||j===width-1))color=outline
     if(face&&profile&&!relief&&width<=8&&level>neck*.38&&level<neck*.95){
      const towards=s>0?j:width-1-j
      if(towards>=width*.60)color=at(Math.floor((a+b)/2),y)
     }
     output[k]=color;zbuffer[k]=front;edge[k]=kind==='gear'?2:1
    }
    // Project the muzzle as a cap in front of the skull. The cap narrows
    // towards the chin and vanishes on rear views.
    if(face&&muzzleDepth>0&&profile&&Math.abs(y-muzzleY)<=muzzleHeight){
     const dy=(y-muzzleY)/muzzleHeight
     const extension=Math.round(muzzleDepth*(1-.28*dy*dy))
     const inset=Math.round(width*.24)
     const sign=Math.sign(s)
     for(let q=-inset;q<=extension;q++){
      const x=frontEdge+q*sign
      if(x<0||x>=n)continue
      const k=y*n+x
      const rim=lined&&(q===extension||Math.abs(dy)===1&&q>=0)
      const tip=dy<=0&&dy>-.85&&q>=extension-Math.max(1,Math.round(h*.06))
      output[k]=rim||tip?outline:muzzleColor
      edge[k]=1
     }
    }
   }
  }
  // Join small gaps where a rear accessory meets the torso.
  if(accessory)for(const {y} of body){
   if(y<src.top+h*.60||y>src.top+h*.8)continue
   let prev=-1
   for(let x=0;x<n;x++){
    const k=y*n+x
    if(!edge[k])continue
    if(prev>=0&&(edge[y*n+prev]===2||edge[k]===2)&&x-prev<=1+h*.16&&Math.abs((prev+x)/2-center)>h*.09){
     for(let q=prev+1;q<x;q++){
      output[y*n+q]=output[y*n+prev];edge[y*n+q]=1
     }
    }
    prev=x
   }
  }
  if(lined)for(let k=n;k<n*(n-1);k++){
   if(edge[k]&&(!edge[k-n]||!edge[k+n])&&edge[k-1]&&edge[k+1])output[k]=outline
  }
  const cv=document.createElement('canvas');cv.width=cv.height=n
  cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(output.buffer),n,n),0,0)
  views[d]=cv
 }
 return views
}
