import {originals,validPiece,compatible,assemble} from './equipment.js'
import {wardrobe,garments,zones} from './wardrobe.js'
import {layers,parts,swatches} from './anatomy.js'
import playground from './playground.html'
import {isolate,renderPixels,renderRing,stabilizeLoop,stabilizeCycle} from './pixel-surface.js'
import * as T from 'three'
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {reconstruct,pose,travel,animations,clips,forEachPoint,correction} from './reconstruct.js'

const el=id=>document.getElementById(id),click=(id,fn)=>el(id).onclick=fn
const view=el('view3'),panel=el('volume'),PI=Math.PI,angles=['x','y','z']
let pins,editing=false
let renderer,controls,scene,camera,model,state,keys,helpers,grid,links=[],dots=[]
let step=0,motion=0,running=true,neutral=false,dirty=true,last=0,turning=false,selected=4,near=-1,epoch=0
const activeKey=()=>[motion,step,selected].join()
const amp=()=>state.settings.amp/100
const fps=()=>state.settings.fps
const status=s=>el('change3').textContent=s
const active=(id,value)=>el(id).classList.toggle('active',value)
function init(){
 renderer=new T.WebGLRenderer({canvas:view,alpha:true,antialias:true,preserveDrawingBuffer:true})
 renderer.setPixelRatio(Math.min(2,window.devicePixelRatio))
 scene=new T.Scene()
 camera=new T.OrthographicCamera(-1,1,1,-1,.01,100)
 controls=new OrbitControls(camera,view)
 controls.target.set(0,.84,0);controls.enablePan=false;controls.minZoom=.42;controls.maxZoom=3
 controls.addEventListener('change',()=>dirty=true)
 scene.add(new T.HemisphereLight(0xfffaff,0xdedaff,2.4))
 const sun=new T.DirectionalLight(0xfff7f1,1.25)
 sun.position.set(3,6,5);scene.add(sun)
 grid=new T.GridHelper(12,48,0xb699ff,0x9489b6)
 grid.material.opacity=.19;grid.material.transparent=true;scene.add(grid)
 helpers=new T.Group();scene.add(helpers)
 new ResizeObserver(resize).observe(el('viewport'))
}
function resize(){
 if(!panel.open||!renderer)return
 let w=view.clientWidth,h=view.clientHeight
 if(!w||!h)return
 renderer.setSize(w,h,false)
 let aspect=w/h,range=Math.max(1.19,.96/aspect)
 Object.assign(camera,{top:range,bottom:-range,left:-range*aspect,right:range*aspect})
 camera.updateProjectionMatrix();dirty=true
}
function face(i,elev=.02){
 const yaw=-i*PI/4
 camera.position.set(Math.sin(yaw)*Math.cos(elev)*5,Math.sin(elev)*5,Math.cos(yaw)*Math.cos(elev)*5).add(controls.target)
 camera.zoom=1;camera.updateProjectionMatrix();controls.update();dirty=true
}
function skeleton(){
 dots=[];links=[]
 const dot=new T.SphereGeometry(.027,12,8),line=new T.CylinderGeometry(.010,.010,1,8)
 function shape(g,order){
  let m=new T.Mesh(g,new T.MeshBasicMaterial({depthTest:false,depthWrite:false,transparent:true}))
  m.renderOrder=order;helpers.add(m);return m
 }
 for(let i=0;i<model.bones.length;i++){
  dots.push(shape(dot,3));links.push(i?shape(line,2):null)
 }
}
// Crop once per clip. Keep the source pixel pitch when the clip fits.
function nativeClip(d,layer=-1){
 const signature=JSON.stringify([motion,amp(),keys])
 if(model.native?.signature!==signature)model.native={signature,dirs:[]}
 const saved=model.native.dirs
 if(layer<0&&saved[d])return saved[d]
 const n=state.n,pad=Math.ceil(n/2),w=n+2*pad,views=[]
 let l=w,t=w,r=0,b=0
 for(let f=0;f<8;f++){
  pose(model,motion,f,amp(),keys)
  const im=renderPixels(model,d,pad)
  views.push(im)
  for(let i=3;i<im.data.length;i+=4)if(im.data[i]){
   const k=i>>2,x=k%w,y=Math.floor(k/w)
   l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)
  }
 }
 const src=document.createElement('canvas'),out=document.createElement('canvas')
 src.width=src.height=w;out.width=8*n;out.height=n
 const s=src.getContext('2d'),g=out.getContext('2d')
 g.imageSmoothingEnabled=false
 const size=Math.max(n,r-l+4,b-t+4)
 out.pitch=n/size*model.surface(d).o.factor/model.scale
 const x=Math.min(l-1,Math.max(r+2-size,Math.floor((w-size)/2)))
 const y=Math.min(t-1,Math.max(b+2-size,Math.floor((w-size)/2)))
 stabilizeLoop(views).forEach((im,i)=>{if(layer>=0)isolate(im,views[i],layer);s.putImageData(im,0,0);g.drawImage(src,x,y,size,size,n*i,0,n,n)})
 pose(model,neutral?-1:motion,step,amp(),keys)
 if(layer<0)saved[d]=out
 return out
}
function comparison(){
 if(el('pair3').hidden)return
 const i=near<0?0:near,n=state.n
 const source=el('original3'),animated=el('animated3')
 source.width=source.height=animated.width=animated.height=n
 source.getContext('2d').drawImage(state.views[i],0,0)
 const g=animated.getContext('2d')
 if(smooth&&running&&!neutral)g.putImageData(renderPixels(model,i),0,0)
 else if(neutral)g.putImageData(renderPixels(model,i,0,true),0,0)
 else g.drawImage(nativeClip(i),-n*step,0)
 el('compareLabel').textContent=state.short[i]+' · '+n+' px'
}
function stride(){
 return [0,1].map(m=>travel(model,m,amp()))
}
async function exportGame(){
 const result=[],previous=motion,steps=[]
 const button=el('playGame')
 button.disabled=true
 try{
  for(let i=0;i<clips.length;i++){
   motion=i
   const n=state.n,cv=document.createElement('canvas'),g=cv.getContext('2d')
   cv.width=cv.height=n*8
   for(let d=0;d<8;d++){
    const clip=nativeClip(d)
    if(i<2)(steps[i]??=[]).push(clip.pitch*travel(model,i,amp()))
    g.drawImage(clip,0,d*n)
   }
   result.push(cv.toDataURL())
  }
  const roster=[{name:state.title,moves:clips,steps,images:result,fps:fps()}]
  const html=playground.replace('__CAST__',()=>JSON.stringify(roster).replaceAll('<','\\u003c'))
  state.download(new Blob([html],{type:'text/html'}),state.title+'-Clairière.html')
  status('Ouvre le fichier HTML téléchargé pour jouer hors ligne.')
 }finally{motion=previous;button.disabled=false;dirty=true}
}
click('playGame',exportGame)
function surfaceSheet(){
 const n=state.n,cv=document.createElement('canvas'),g=cv.getContext('2d')
 cv.width=cv.height=n*8
 for(let d=0;d<8;d++)g.drawImage(nativeClip(d),0,d*n)
 const name=state.title+'-fidèle-'+clips[motion]+'.png'
 cv.toBlob(blob=>state.download(blob,name))
 status('Planche à la palette d’origine · '+n+' px par case.')
 dirty=true
}
// Shared camera, screen pitch and ground line for the sprite and markers.
function turnFrame(angle){
 const n=state.n,i=(Math.round(angle)+8)%8
 return renderPixels(model,i,Math.ceil(n/4),neutral,8+angle)
}
click('motionSheet3',()=>{
 // One pose evaluation per column. All directions share a common origin.
 const size=state.n+2*Math.ceil(state.n/4),cv=document.createElement('canvas')
 cv.width=size*8;cv.height=size*32
 const g=cv.getContext('2d')
 try{
  const cycle=Array.from({length:8},(_,f)=>{
   pose(model,motion,f,amp(),keys)
   return renderRing(model,Math.ceil(state.n/4),false,false)
  })
  stabilizeCycle(cycle).forEach((frames,i)=>frames.forEach((im,f)=>g.putImageData(im,f*size,i*size)))
  const name=state.title+'-'+clips[motion]+'-32x8.png'
  cv.toBlob(blob=>blob?state.download(blob,name):status('Planche trop grande pour ce navigateur.'))
  status('32 directions × 8 poses · '+size+' px par case.')
 }finally{dirty=true}
})
const modular=()=>el('display3').selectedIndex===7
function dropPieces(){
 if(!model?.pieces)return
 scene.remove(model.pieces)
 for(const m of model.pieces.children)m.geometry.dispose()
 model.pieces=null
}
function pieces(){
 if(!model.pieces){
  costume()
  model.base=originals(model,state.title)
  model.pieces=assemble(model,model.base,state.settings.gear3)
  scene.add(model.pieces)
  const menu=el('slot3'),old=menu.value===''?2:Number(menu.value)
  menu.replaceChildren(...model.base.map((p,i)=>{
   const option=new Option(garments[i],i)
   option.disabled=!p.cells.length
   return option
  }))
  menu.value=menu.options[old].disabled?menu.querySelector('option:enabled').value:old
  describePiece()
 }
 return model.pieces
}
function describePiece(){
 const i=+el('slot3').value,asset=state.settings.gear3[i]
 const wear=asset&&compatible(asset,model.base[i])
 el('pieceName3').textContent=wear?'Pièce de '+asset.name:asset?'Pièce incompatible avec ce découpage':'Pièce d’origine'
 el('restorePiece3').disabled=!asset
 el('savePiece3').disabled=i===0||!!asset&&!wear
 el('savePiece3').textContent='Enregistrer la pièce · JSON'
 dirty=true
}
el('slot3').onchange=describePiece
el('solo3').onchange=()=>dirty=true
click('savePiece3',()=>{
 const i=+el('slot3').value,p=state.settings.gear3[i]||model.base[i]
 state.download(new Blob([JSON.stringify(p)],{type:'application/json'}),state.title+'-'+i+'.piece.json')
})
click('restorePiece3',()=>{
 delete state.settings.gear3[el('slot3').value]
 dropPieces();pieces();dirty=true
})
click('loadPiece3',()=>el('pieceFile3').click())
el('pieceFile3').onchange=async e=>{
 const file=e.target.files[0],current=model
 e.target.value=''
 if(!file)return
 try{
  if(file.size>6000000)throw Error('Fichier trop volumineux.')
  const piece=JSON.parse(await file.text())
  if(current!==model||!panel.open)return
  if(!validPiece(piece))throw Error('Choisis une pièce .piece.json de Sprite Studio.')
  if(!compatible(piece,model.base[piece.slot]))throw Error('Aucun emplacement compatible pour cette pièce.')
  state.settings.gear3[piece.slot]=piece
  el('slot3').value=piece.slot
  dropPieces();pieces();dirty=true
 }catch(err){
  if(current===model)el('pieceName3').textContent=err.message
 }
}
// Use a detached rig for asynchronous export. The editor keeps its own
// bone hierarchy and can be reopened while the GLB is being serialized.
function dressedRig(){
 const root=new T.Group(),hips=model.bones[0].clone()
 root.name='Outfit'
 root.add(hips)
 const skeleton=new T.Skeleton(model.bones.map(b=>hips.getObjectByName(b.name)),model.mesh.skeleton.boneInverses.map(m=>m.clone()))
 for(const item of pieces().children){
  const copy=item.clone()
  copy.visible=true;copy.bind(skeleton,item.bindMatrix);root.add(copy)
 }
 return root
}
const clothing=()=>el('cut3').selectedIndex===1
const labels=()=>clothing()?garments:parts.slice(0,partCount())
const undoInks=[]
let selectedInk,lastPalette
function costume(){
 return model.outfit??=wardrobe(model,state.settings.outfit3)
}
function updateCut(){
 el('outfit3').hidden=!clothing()
 el('part3').replaceChildren(...labels().map(name=>new Option(name)))
 if(clothing())el('part3').selectedIndex=2
 el('visible3').textContent=clothing()?'Tenue visible · PNG':'Parties visibles · PNG'
 el('layers3').textContent=clothing()?'Tenue reconstituée · PNG':'Parties reconstruites · PNG'
 dirty=true
}
el('cut3').onchange=updateCut
function palette(row,i){
 if(lastPalette===row)return
 lastPalette=row
 const tray=el('inks3')
 tray.replaceChildren()
 const keys=[...row.keys].sort()
 el('target3').replaceChildren(...garments.map((name,j)=>new Option(name,j)))
 el('target3').options[i].disabled=true
 el('target3').selectedIndex=i===0?2:0
 el('undoInk3').disabled=!undoInks.length
 el('moveInk3').disabled=!keys.length
 el('inkName3').textContent='Couche vide dans cette vue'
 for(const key of keys){
  const [zone,value]=key.split('-').map(Number)
  const hex='#'+[0,8,16].map(k=>((value>>>k)&255).toString(16).padStart(2,'0')).join('')
  const b=document.createElement('button')
  b.title=zones[zone]+' · '+hex
  b.setAttribute('aria-label',b.title)
  b.style.cssText='width:21px;height:21px;padding:0;background:'+hex
  b.onclick=()=>{
   for(const btn of tray.children)btn.style.outline=''
   b.style.outline='2px solid white';selectedInk=key
   el('inkName3').textContent=b.title
  }
  tray.append(b)
 }
 tray.firstChild?.click()
}
click('moveInk3',()=>{
 const rules=state.settings.outfit3
 undoInks.push([selectedInk,rules[selectedInk]])
 rules[selectedInk]=el('target3').selectedIndex
 model.outfit=null;dropPieces();dirty=true
})
click('undoInk3',()=>{
 const [key,prev]=undoInks.pop(),rules=state.settings.outfit3
 if(prev===undefined)delete rules[key]
 else rules[key]=prev
 model.outfit=null;dropPieces();dirty=true
})
click('wearMotion3',()=>{
 costume()
 const n=state.n,i=el('part3').selectedIndex
 const cv=document.createElement('canvas'),g=cv.getContext('2d')
 cv.width=cv.height=n*8
 for(let d=0;d<8;d++)g.drawImage(nativeClip(d,i),0,d*n)
 const name=state.title+'-'+clips[motion]+'-couche-'+(i+1)+'.png'
 cv.toBlob(blob=>state.download(blob,name))
 status(garments[i]+' · '+clips[motion]+' · 8 vues × 8 poses')
 dirty=true
})
function atlasRows(d){
 if(clothing())return costume()[d]
 const surface=model.surface(d)
 return surface.layers??=layers(surface)
}
const partCount=()=>model.bones.length>16?11:10
const recovered=0xffc2de6b,estimated=0xffb16aff
function exportLayers(complete,mask=false){
 const n=state.n,cv=document.createElement('canvas'),g=cv.getContext('2d')
 cv.width=n*8;cv.height=n*labels().length
 for(let d=0;d<8;d++){
  const rows=atlasRows(d)
  for(let i=0;i<labels().length;i++){
   const pixels=complete?rows[i].full:rows[i].visible
   const data=mask?pixels.map((c,k)=>!c||rows[i].visible[k]?0:rows[i].observed[k]?recovered:estimated):pixels
   g.putImageData(new ImageData(new Uint8ClampedArray(data.buffer),n,n),d*n,i*n)
  }
 }
 const name=state.title+(clothing()?'-tenue':'')+(mask?'-origine.png':complete?'-parties-completes.png':'-parties-visibles.png')
 cv.toBlob(blob=>state.download(blob,name))
 status('8 vues · '+labels().length+' couches · '+n+' px par case.')
}
click('origin3',()=>exportLayers(true,true))
click('layers3',()=>exportLayers(true));click('visible3',()=>exportLayers(false))
el('part3').onchange=el('highlight3').onchange=()=>dirty=true
function inspectParts(cv,g,w,h,n){
 cv.points=[]
 const rows=atlasRows(near),i=el('part3').selectedIndex
 if(clothing())palette(rows[i],i)
 const {visible,full}=rows[i],map=new Uint32Array(n*n),result=full.slice()
 const scratch=document.createElement('canvas')
 scratch.width=scratch.height=n
 const ctx=scratch.getContext('2d')
 let seen=0,added=0,matched=0
 for(let r=0;r<labels().length;r++){
  ctx.fillStyle=swatches[r];ctx.fillRect(0,0,1,1)
  const color=new Uint32Array(ctx.getImageData(0,0,1,1).data.buffer)[0]
  rows[r].visible.forEach((v,k)=>{if(v)map[k]=color})
 }
 for(let k=0;k<full.length;k++){
  if(visible[k])seen++
  else if(full[k]){
   added++
   matched+=rows[i].observed[k]
   if(el('highlight3').checked)result[k]=rows[i].observed[k]?recovered:estimated
  }
 }
 const size=Math.floor(Math.min(w/3-6,h-155)),y=Math.round((h-size)/2)
 g.imageSmoothingEnabled=false;g.textAlign='center'
 g.fillStyle='#efeaff';g.font='600 15px system-ui'
 g.fillText(labels()[i]+' · '+state.short[near],w/2,y-14)
 ;[map,visible,result].forEach((data,col)=>{
  ctx.putImageData(new ImageData(new Uint8ClampedArray(data.buffer),n,n),0,0)
  const x=Math.round(w*(col+.5)/3)
  g.fillStyle='#171825';g.fillRect(x-size/2,y,size,size)
  g.drawImage(scratch,Math.round(x-size/2),y,size,size)
  g.font='600 12px system-ui';g.fillStyle='#d5cfe9'
  g.fillText(['Découpage','Visible','Reconstitué'][col],x,y+size+23)
 })
 el('partInfo').textContent=seen+' px visibles · '+matched+' repris · '+(added-matched)+' estimés'
 cv.points=[]
}
el('compareBack3').onchange=()=>dirty=true
function inspectHull(cv,g,w,h,n){
 cv.points=[]
 const item=model.projections[near]
 const {pad,depth,missing,excess,iou,conflicts}=item
 const opposite=state.short[(near+4)%8]
 const compare=el('compareBack3')
 compare.disabled=!conflicts
 const show=compare.checked&&conflicts
 el('backCount3').textContent=conflicts?conflicts.size+' px différents avec '+opposite+(show?' · Jaune ici, violet à l’opposé.':''):'Grilles décalées, comparaison indisponible.'
 const span=n+2*pad
 if(!item.tiles){
  const source=state.views[near].getContext('2d').getImageData(0,0,n,n).data
  const tiles=Array.from({length:3},()=>{
   const c=document.createElement('canvas')
   c.width=c.height=span
   return c
  })
  const maps=tiles.map(c=>c.getContext('2d'))
  maps[0].drawImage(state.views[near],pad,pad)
  for(let y=-pad;y<n+pad;y++)for(let x=-pad;x<n+pad;x++){
   const hit=x>=0&&y>=0&&x<n&&y<n&&source[(y*n+x)*4+3]>100
   const z=depth.get(y*4096+x)
   if(z===undefined&&!hit)continue
   if(z!==undefined){
    const t=Math.max(0,Math.min(1,.4+z/model.height))
    maps[1].fillStyle='hsl('+(245-75*t)+' 60% '+(22+65*t)+'%)'
    maps[1].fillRect(x+pad,y+pad,1,1)
   }
   maps[2].fillStyle=!hit?'#ff9b56':z===undefined?'#ff5997':'#6bdec2'
   maps[2].fillRect(x+pad,y+pad,1,1)
  }
  if(conflicts){
   const diff=tiles[1].cloneNode(),ctx=diff.getContext('2d')
   ctx.globalAlpha=.3
   ctx.drawImage(tiles[0],0,0)
   ctx.globalAlpha=1
   for(const [k,here] of conflicts){
    const y=Math.floor((k+2048)/4096)
    ctx.fillStyle=here?'#ffda56':'#b18aff'
    ctx.fillRect(k-y*4096+pad,y+pad,1,1)
   }
   item.diff=diff
  }
  item.tiles=tiles
 }
 const size=Math.max(1,Math.floor(Math.min(w/3-8,h-162))),top=Math.round((h-size)/2)
 g.imageSmoothingEnabled=false;g.textAlign='center'
 g.fillStyle='#efeaff';g.font='600 15px system-ui'
 g.fillText(state.short[near]+' · '+(iou*100).toFixed(1)+' %',w/2,top-16)
 const captions=['Dessin',show?'Différences avec '+opposite:'Profondeur','Écarts']
 item.tiles.forEach((tile,i)=>{
  const cx=w*(i+.5)/3,x=Math.round(cx-size/2)
  g.fillStyle='#141621';g.fillRect(x,top,size,size)
  g.drawImage(show&&i===1?item.diff:tile,x,top,size,size)
  g.fillStyle='#dfdef5';g.font='600 12px system-ui'
  g.fillText(captions[i],cx,top+size+23)
 })
 el('missing3').textContent=missing+' px manquants'
 el('excess3').textContent=excess+' px en trop'
}
click('weakest3',()=>{
 const values=model.projections.map(p=>p.iou)
 turning=false;face(values.indexOf(Math.min(...values)),0);update()
})
function drawPair(angle,mode){
 const split=mode===4
 const cv=el('duo3'),w=cv.width=view.clientWidth,h=cv.height=view.clientHeight
 const g=cv.getContext('2d'),n=state.n,pad=Math.ceil(n/4)
 const scratch=document.createElement('canvas')
 if(mode===8){inspectHull(cv,g,w,h,n);return}
 if(mode===6){inspectParts(cv,g,w,h,n);return}
 if(mode===5){
  const size=Math.floor(Math.min(w/4,(h-100)/2))
  g.imageSmoothingEnabled=false;g.fillStyle='#cec8ef';g.font='12px system-ui';g.textAlign='center'
  for(let i=0;i<8;i++){
   const cx=w/2+((i%4)-1.5)*size,cy=h/2+(Math.floor(i/4)-.5)*size
   const im=turnFrame(i)
   scratch.width=scratch.height=im.width
   scratch.getContext('2d').putImageData(im,0,0)
   const extent=size*1.11
   g.drawImage(scratch,cx-extent/2,cy-extent/2,extent,extent)
   g.fillText(state.short[i],cx,cy+size*.475)
  }
  cv.points=[];return
 }
 const frame=turnFrame(angle)
 scratch.width=scratch.height=frame.width
 scratch.getContext('2d').putImageData(frame,0,0)
 const scale=Math.min(w*.45/n,h*.66/n)*camera.zoom
 const y=h*.53,ground=y+(Math.floor(n*.9)-n/2)*scale
 const x=w*.75,unit=scale*model.surface(near).o.factor/model.scale
 const theta=angle*PI/4
 g.imageSmoothingEnabled=false
 for(const cx of [w*.25,x]){
  g.fillStyle='#11132188';g.beginPath();g.ellipse(cx,ground,w*.143,h*.031,0,0,Math.PI*2);g.fill()
  if(split&&cx!==x){
   const size=Math.round(n*scale)
   g.drawImage(state.views[near],Math.round(cx-size/2),Math.round(y-size/2),size,size)
   continue
  }
  g.globalAlpha=cx===x&&!split?.26:1
  g.drawImage(scratch,Math.round(cx-(n/2+pad)*scale),Math.round(y-(n/2+pad)*scale),Math.round(frame.width*scale),Math.round(frame.width*scale))
  g.globalAlpha=1
 }
 g.fillStyle='#ede8ff';g.font='bold 13px system-ui';g.textAlign='center'
 g.fillText(Math.round(angle*45)%360+'°',w*.5,h-22)
 g.fillText(split?'Original · '+state.short[near]:'Projection',w*.25,h-22)
 g.fillText(split?'Animation':(model.bones.length+model.markers.length)+' repères',w*.75,h-22)
 if(split){cv.points=[];return}
 g.strokeStyle='#e7e5ff66';g.beginPath();g.moveTo(x,65);g.lineTo(x,ground);g.stroke()
 const points=model.bones.map(b=>{
  const p=new T.Vector3().setFromMatrixPosition(b.matrixWorld)
  return [x+(p.x*Math.cos(theta)+p.z*Math.sin(theta))*unit,ground-p.y*unit]
 })
 points.forEach(([u,v],k)=>{
  const parent=model.joints[k].parent
  g.strokeStyle=k===selected?'#ffcd72':k<4?'#eeeaff':k>=16?'#ff9982':Math.floor((k-4)/3)%2?'#b497ff':'#64f0d7'
  g.lineWidth=2;g.beginPath()
  if(parent>=0){g.moveTo(...points[parent]);g.lineTo(u,v)}
  g.moveTo(u-5,v);g.lineTo(u+5,v);g.moveTo(u,v-5);g.lineTo(u,v+5);g.stroke()
 })
 for(const {bone,local} of model.markers){
  const p=local.clone().applyMatrix4(model.bones[bone].matrixWorld)
  const u=x+(p.x*Math.cos(theta)+p.z*Math.sin(theta))*unit,v=ground-p.y*unit
  g.strokeStyle=bone===3?'#ffc17e':'#8de4f2';g.lineWidth=1
  g.beginPath();g.moveTo(points[bone][0],v);g.lineTo(u,v);g.stroke()
  g.fillStyle=g.strokeStyle;g.fillRect(u-2,v-2,4,4)
 }
 cv.points=points
}
click('spinSheet3',()=>{
 const n=state.n+2*Math.ceil(state.n/4),cv=document.createElement('canvas')
 cv.width=n*8;cv.height=n*4
 const g=cv.getContext('2d')
 pose(model,neutral?-1:motion,step,amp(),keys)
 renderRing(model,Math.ceil(state.n/4),neutral).forEach((im,i)=>g.putImageData(im,i%8*n,Math.floor(i/8)*n))
 cv.toBlob(blob=>state.download(blob,state.title+'-rotation32.png'))
 status('32 angles de la pose actuelle · '+n+' px par case.')
})
let smooth=false
click('smooth3',()=>{smooth=!smooth;active('smooth3',smooth);dirty=true})
function draw(){
 const phase=smooth&&running&&!neutral?Math.min(.999,Math.max(0,(performance.now()-last)*fps()/1000)):0
 pose(model,neutral?-1:motion,step+phase,amp(),keys)
 const mode=el('display3').selectedIndex
 el('hullPanel').hidden=mode!==8
 el('partsPanel').hidden=mode!==6
 const dressed=modular(),flat=mode>=3&&!dressed
 el('gearPanel').hidden=!dressed
 el('texture3').disabled=dressed
 el('glb3').textContent=dressed?'Tenue articulée · GLB':'Modèle animé · GLB'
 if(dressed){
  const group=pieces()
  for(const item of group.children)item.visible=!el('solo3').checked||item.userData.slot===+el('slot3').value
 }
 if(model.pieces)model.pieces.visible=dressed
 model.mesh.visible=mode!==2&&!dressed;helpers.visible=mode!==1&&!dressed
 if(helpers.visible){
  dots.forEach((v,i)=>{
   v.position.setFromMatrixPosition(model.bones[i].matrixWorld)
   v.material.color.setHex(i===selected?0xffbe47:0x50eacb)
   v.scale.setScalar(i===selected?1.48:1)
   v.renderOrder=i===selected?5:3
   if(!i)return
   const a=dots[model.joints[i].parent].position,b=v.position,line=links[i]
   line.material.color.setHex(i===selected||model.joints[i].parent===selected?0xffc15b:0xc2fff2)
   line.position.addVectors(a,b).multiplyScalar(.5)
   line.scale.y=a.distanceTo(b)
   line.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),b.clone().sub(a).normalize())
  })
 }
 let i=(Math.round(-controls.getAzimuthalAngle()*4/PI)+8)%8
 if(i!==near){
  near=i;let ref=el('ref3');ref.width=ref.height=state.n
  ref.getContext('2d').drawImage(state.views[i],0,0)
  el('label3').textContent='Source · '+state.short[i]
  for(let d=0;d<8;d++)active('side'+d,d===i)
  el('quality').textContent='Silhouette '+state.short[i]+' · '+model.scores[i]+' %'
 }
 const duo=el('duo3')
 duo.hidden=!flat;view.style.opacity=flat?'0':'1'
 el('source3').hidden=flat||!el('pair3').hidden
 el('pair3').style.visibility=flat?'hidden':''
 el('compare3').disabled=mode>=3
 el('quality').hidden=mode>=3
 if(flat){drawPair((-controls.getAzimuthalAngle()*4/PI+8)%8,mode);dirty=false;return}
 model.project(!dressed&&el('texture3').checked?(-controls.getAzimuthalAngle()*4/PI+8)%8:-1)
 comparison();renderer.render(scene,camera);dirty=false
}
function tick(t,id){
 if(!panel.open||id!==epoch)return
 if(el('glb3').disabled){requestAnimationFrame(now=>tick(now,id));return}
 if(running&&!neutral&&t-last>=1000/fps()){step=(step+1)%8;last=t;update()}
 if(smooth&&running&&!neutral)dirty=true
 if(turning){controls.autoRotate=true;controls.autoRotateSpeed=-2;controls.update();controls.autoRotate=false}
 if(dirty)draw()
 requestAnimationFrame(now=>tick(now,id))
}
function update(){
 el('run3').textContent=running&&!neutral?'Pause':'Lecture'
 el('shareMotion').hidden=el('deleteMotion').hidden=el('motionHelp').hidden=motion<4
 el('key3').hidden=motion<4||editing
 active('key3',!!keys[activeKey()])
 active('rest3',neutral);active('turn3',turning)
 el('joint3').selectedIndex=selected
 angles.forEach((a,i)=>{
  let v=Math.round((editing?pins[selected]:correction(keys,motion,step,selected))?.[i]||0)
  el(a+'3').value=v;el(a+'Val').textContent=v+(editing?' %':'°')
 })
 for(let i=0;i<8;i++){
  active('step'+i,!neutral&&step===i)
  el('step'+i).classList.toggle('edited',model.bones.some((_,k)=>keys[[motion,i,k]]))
 }
 dirty=true
}
function exportPose(){
 const joints=model.joints.map((j,i)=>({name:j.name,parent:j.parent,position:model.rest[i].toArray()}))
 state.download(new Blob([JSON.stringify({name:state.title,units:'metres',axes:'Y up, Z forward',space:'parent',travelPerFrame:stride(),overlapVoxels:model.overlapCount,joints,silhouetteIoU:model.scores,projections:model.projections.map(({iou,missing,excess,conflicts})=>({iou,missing,excess,oppositeDifference:conflicts?.size??null})),neuralAssist:state.settings.poseAI!==false},null,2)],{type:'application/json'}),state.title+'-squelette.json')
}
async function glb(){
 const button=el('glb3')
 button.disabled=true;status('Préparation des mouvements…')
 try{
  const tracks=animations(model,amp(),fps(),keys)
  model.mesh.visible=true;model.project(-1)
  pose(model,-1,0,amp(),keys)
  const dressed=modular(),title=state.title
  const data=await new GLTFExporter().parseAsync(dressed?dressedRig():model.mesh,{binary:true,animations:tracks,onlyVisible:false})
  state.download(new Blob([data],{type:'model/gltf-binary'}),title+(dressed?'-tenue':'')+'.glb')
  status('GLB généré · '+model.bones.length+' os et '+clips.length+' mouvements.')
 }catch(err){status(err.message)}finally{button.disabled=false;dirty=true}
}
let crisp
// Keep a single ground line and scale across the eight directions and four
// actions. Include actual rest offsets and user keys in the swept envelope.
function envelope(){
 const signature=JSON.stringify([amp(),keys])
 if(model.frame?.signature===signature)return model.frame
 let radius=0,top=0

 for(let m=0;m<clips.length;m++)for(let f=0;f<8;f++){
  pose(model,m,f,amp(),keys)
  forEachPoint(model,point=>{
   radius=Math.max(radius,point.x*point.x+point.z*point.z)
   top=Math.max(top,point.y)
  })
 }
 return model.frame={signature,span:Math.max(Math.sqrt(radius)*2.12,top/.868)}
}
function sheet(neutralSheet,pixels=false){
 const rows=neutralSheet?3:8,w=pixels?state.n:128,cv=document.createElement('canvas'),g=cv.getContext('2d')
 cv.width=w*8;cv.height=w*rows
 const cam=new T.OrthographicCamera(-1.18,1.18,1.18,-1.18,.01,30)
 const target=new T.Vector3(0,.9,0),ratio=renderer.getPixelRatio()
 const original=model.mesh.material,dressed=modular()
 if(pixels){
  crisp??=new T.WebGLRenderer({alpha:true,antialias:false,preserveDrawingBuffer:true})
  const extent=Math.max(2.15,w*model.scale,envelope().span)
  Object.assign(cam,{top:extent/2,bottom:-extent/2,left:-extent/2,right:extent/2})
  cam.updateProjectionMatrix()
  target.y=extent/2-Math.max(1,Math.floor(w*.10))*extent/w
 }
 if(!pixels&&!neutralSheet){
  const extent=Math.max(2.36,envelope().span)
  Object.assign(cam,{top:extent/2,bottom:-extent/2,left:-extent/2,right:extent/2})
  cam.updateProjectionMatrix();target.y=extent*.4
 }
 const output=pixels?crisp:renderer
 const lighting=scene.children.filter(c=>c.isLight)
 try{
  // Lock the light relative to the camera so the rear views stay legible.
  grid.visible=helpers.visible=false;model.mesh.visible=!dressed
  if(pixels)model.mesh.material=new T.MeshBasicMaterial({vertexColors:true})
  if(dressed)for(const item of pieces().children){item.visible=true;item.material=model.mesh.material}
  output.setPixelRatio(1);output.setSize(w,w,false)
  for(let y=0;y<rows;y++)for(let x=0;x<8;x++){
   const yaw=-(neutralSheet?x:y)*PI/4,tilt=neutralSheet?[0,PI/4,-PI/4][y]:0
   cam.position.set(Math.sin(yaw)*Math.cos(tilt)*5,Math.sin(tilt)*5,Math.cos(yaw)*Math.cos(tilt)*5).add(target);cam.lookAt(target)
   lighting[1].position.set(3,6,5).applyAxisAngle(new T.Vector3(0,1,0),yaw)
   model.project(el('texture3').checked?(neutralSheet?x:y):-1)
   pose(model,neutralSheet?-1:motion,x,amp(),keys);output.render(scene,cam)
   g.drawImage(output.domElement,w*x,w*y)
  }
  const filename=state.title+(dressed?'-tenue':'')+(pixels?'-pixels-':'-3D-')+(neutralSheet?'24-vues':clips[motion])+'.png'
  cv.toBlob(blob=>state.download(blob,filename))
  status('PNG transparent · cases de '+w+' × '+w+' px.')
 }finally{
  if(pixels){model.mesh.material.dispose();model.mesh.material=original}
  if(dressed)for(const item of pieces().children)item.material=original
  grid.visible=true;lighting[1].position.set(3,6,5)
  renderer.setPixelRatio(ratio);resize();dirty=true
 }
}
function dispose(){
 if(!model)return
 dropPieces()
 scene.remove(model.mesh);model.mesh.geometry.dispose();model.mesh.material.dispose();model.mesh.skeleton.dispose()
 helpers.children.forEach(o=>{o.geometry.dispose();o.material.dispose()});helpers.clear()
 model=null
}
function motionName(name){
 const clean=String(name||'').trim().replace(/[^\p{L}\p{N} _-]/gu,'').slice(0,30)||'Mouvement'
 let suffix=1,title=clean
 while(clips.includes(title))title=clean+' '+(++suffix)
 return title
}
function refreshClips(){
 el('action3').replaceChildren(...clips.map(c=>new Option(c)))
 el('action3').selectedIndex=motion
 el('deleteMotion').hidden=motion<4
 el('motionHelp').hidden=motion<4
}
function newMotion(name,poseKeys){
 if(clips.length>=20){status('Maximum de 16 mouvements personnalisés.');return}
 motion=clips.length
 clips.push(motionName(name));state.settings.custom3=clips.slice(4)
 for(const [k,v] of Object.entries(poseKeys))keys[motion+','+k]=v
 state.settings.last3=motion
 step=0;neutral=running=false
 changeMode(false);refreshClips()
 el('createMotion').hidden=true
 el('newName').value=''
}
click('new3',()=>{
 el('createMotion').hidden=!el('createMotion').hidden
 if(!el('createMotion').hidden)el('newName').focus()
})
click('makeMotion',()=>newMotion(el('newName').value,{}))
el('newName').onkeydown=e=>{if(e.key==='Enter')el('makeMotion').click()}
click('key3',()=>{
 if(editing)return
 running=neutral=false
 keys[activeKey()]=correction(keys,motion,step,selected).map(Math.round)
 update()
})
click('deleteMotion',()=>{
 if(motion<4||!confirm('Supprimer le mouvement « '+clips[motion]+' » et ses poses ?'))return
 clips.splice(motion,1)
 const next={}
 for(const [k,v] of Object.entries(keys)){
  const [m,f,i]=k.split(',').map(Number)
  if(m!==motion)next[[m>motion?m-1:m,f,i]]=v
 }
 keys=next;state.settings.poses3=keys;state.settings.custom3=clips.slice(4)
 state.settings.last3=motion=0;step=0;refreshClips();update()
})
click('shareMotion',()=>{
 if(motion<4)return
 const poses={}
 for(const [k,v] of Object.entries(keys))if(k.startsWith(motion+','))poses[k.slice(k.indexOf(',')+1)]=v
 const data={format:'SpriteStudio-Motion-1',name:clips[motion],poses}
 state.download(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),clips[motion]+'.motion.json')
})
click('readMotion',()=>{el('motionFile').value='';el('motionFile').click()})
el('motionFile').onchange=async e=>{
 const file=e.target.files[0];if(!file)return
 try{
  if(file.size>50000)throw Error()
  const item=JSON.parse(await file.text())
  if(item.format!=='SpriteStudio-Motion-1'||typeof item.name!=='string'||!item.poses||
    !Object.entries(item.poses).every(([k,v])=>/^[0-7],([0-9]|1[0-7])$/.test(k)&&validAngles(v)))throw Error()
  newMotion(item.name,item.poses)
  running=true;update()
 }catch{status('Mouvement invalide. Choisis un fichier .motion.json de Sprite Studio.')}
}
function validAngles(v){
 return Array.isArray(v)&&v.length===3&&v.every(x=>Number.isFinite(x)&&Math.abs(x)<=120)
}

function open(input){
 if(!renderer)init()
 dispose()
 state=input
 clips.splice(4)
 if(Array.isArray(input.settings.custom3))for(const name of input.settings.custom3.slice(0,16))clips.push(motionName(name))
 const saved=input.settings.poses3||{}
 keys={}
 for(let [k,v] of Object.entries(saved)){
  if(/^([0-9]|1[0-9]),[0-7],([0-9]|1[0-7])$/.test(k)&&parseInt(k)<clips.length&&validAngles(v))keys[k]=v
 }
 state.settings.poses3=keys
 pins={}
 for(let [i,pos] of Object.entries(input.settings.pins3||{})){
  if(/^(?:[0-9]|1[0-7])$/.test(i)&&Array.isArray(pos)&&pos.length===3&&pos.every(v=>Number.isFinite(v)&&Math.abs(v)<=18))pins[i]=pos
 }
 input.settings.pins3=pins
 el('poseAI').checked=input.settings.poseAI!==false
 model=reconstruct(input.views,input.rigs,pins,el('poseAI').checked?.56:0);model.applied=structuredClone(pins);scene.add(model.mesh);skeleton()
 motion=Number.isInteger(input.settings.last3)&&clips[input.settings.last3]?input.settings.last3:input.motion;refreshClips();step=0;selected=4;running=true;neutral=turning=false;near=-1
 el('model3').textContent=input.title+' · '+model.bones.length+' os · '+model.count.toLocaleString('fr')+' voxels'
 el('score3').textContent='Recouvrement moyen des silhouettes en pose neutre : '+(model.projections.reduce((sum,p)=>sum+p.iou,0)*100/8).toFixed(1)+' %.'
 el('pixels3').textContent='Pixel art · '+state.n+' × '+state.n+' px';el('speed3').value=fps();el('action3').selectedIndex=motion
 el('joint3').replaceChildren(...model.joints.map(j=>new Option(j.label)))
 input.settings.outfit3=Object.fromEntries(Object.entries(input.settings.outfit3||{}).filter(([k,v])=>/^[0-6]-[0-9]{1,10}$/.test(k)&&Number.isInteger(v)&&v>=0&&v<garments.length))
 input.settings.gear3=Object.fromEntries(Object.entries(input.settings.gear3||{}).filter(([k,p])=>validPiece(p)&&String(p.slot)===k))
 el('solo3').checked=false;el('slot3').replaceChildren()
 undoInks.length=0;el('cut3').selectedIndex=0;updateCut()
 el('display3').selectedIndex=0
 status('Estimation à partir des 8 silhouettes. Les zones cachées sont approximatives.')
 changeMode(false);panel.showModal();panel.querySelector("aside").scrollTop=0;resize();face(1,.12);update();tick(performance.now(),++epoch)
}
for(let i=0;i<8;i++){
 let b=document.createElement('button');b.textContent=['S','SE','E','NE','N','NO','O','SO'][i];b.id='side'+i
 b.onclick=()=>{turning=false;face(i,0);update()};el('views3').append(b)
 let f=document.createElement('button');f.id='step'+i;f.textContent=i+1
 f.onclick=()=>{showMotion();running=neutral=false;step=i;update()};el('frames3').append(f)
}
el('action3').replaceChildren(...clips.map(c=>new Option(c)))
el('speed3').innerHTML=el('fps').innerHTML
el('action3').onchange=()=>{showMotion();state.settings.last3=motion=el('action3').selectedIndex;step=0;neutral=false;running=true;update()}
el('speed3').onchange=()=>{el('fps').value=el('speed3').value;state.settings.fps=+el('speed3').value}
el('joint3').onchange=()=>{selected=el('joint3').selectedIndex;running=false;update()}
el('texture3').onchange=()=>dirty=true
el('display3').onchange=()=>{
 if(modular()){changeMode(false);el('pair3').hidden=true}
 if([6,8].includes(el('display3').selectedIndex)){running=false;turning=false;editing=false;changeMode(false);update()}
 dirty=true
}
function showMotion(){
 if([6,8].includes(el('display3').selectedIndex))el('display3').selectedIndex=4
 changeMode(false)
}
function changeMode(value){
 editing=value
 el('edit3').selectedIndex=editing?1:0
 if(editing){running=false;neutral=true;el('display3').selectedIndex=0}
 angles.forEach((a,i)=>{
  const limit=editing?18:120
  el(a+'3').min=-limit;el(a+'3').max=limit
  el('axis'+a.toUpperCase()).textContent=(editing?['Latéral X','Hauteur Y','Profondeur Z']:['Flexion X','Rotation Y','Inclinaison Z'])[i]
 })
 el('scope3').textContent=editing?'Décalage en % de la hauteur. Relâche pour recalculer le volume et les quatre animations.':'Chaque correction s’applique aux huit directions du mouvement.'
 update()
}
el('edit3').onchange=()=>changeMode(el('edit3').selectedIndex===1)
function positionsAtRest(i,offset){
 return model.joints[i].pos.clone().multiplyScalar(model.scale)
  .sub(new T.Vector3(...(model.applied[i]||[0,0,0])).multiplyScalar(.016))
  .add(new T.Vector3(...offset).multiplyScalar(.016))
}
el('poseAI').onchange=()=>{
 const enabled=el('poseAI').checked
 const next=reconstruct(state.views,state.rigs,pins,enabled?.56:0)
 dispose();model=next;model.applied=structuredClone(pins)
 state.settings.poseAI=enabled
 scene.add(model.mesh);skeleton();update()
}
function rebuild(){
 const {withPins,height,scores,projections}=model
 const next=withPins(pins)
 dispose()
 model=Object.assign(next,{withPins,height,scores,projections,applied:structuredClone(pins)})
 scene.add(model.mesh);skeleton();update()
}
angles.forEach(a=>{
 const input=el(a+'3')
 input.onpointerdown=()=>running=false
 input.oninput=()=>{
  const values=angles.map(s=>+el(s+'3').value)
  if(editing){
   pins[selected]=values
   const pt=positionsAtRest(selected,values)
   dots[selected].position.copy(pt)
   for(let i=1;i<links.length;i++){
    let a=dots[model.joints[i].parent].position,b=dots[i].position
    links[i].position.addVectors(a,b).multiplyScalar(.5)
    links[i].scale.y=a.distanceTo(b)
    links[i].quaternion.setFromUnitVectors(new T.Vector3(0,1,0),b.clone().sub(a).normalize())
   }
   renderer.render(scene,camera)
  }else{neutral=running=false;keys[activeKey()]=values}
  update();if(editing)dirty=false
 }
 input.onchange=()=>{if(editing)rebuild()}
})
let down
view.addEventListener('pointerdown',e=>{turning=false;down=[e.clientX,e.clientY];update()})
view.addEventListener('pointerup',e=>{
 if(!down||Math.hypot(down[0]-e.clientX,down[1]-e.clientY)>5||!helpers.visible)return
 let r=view.getBoundingClientRect(),best=16
 dots.forEach((dot,i)=>{
  if(!el('duo3').hidden){
   if(!el('duo3').points?.[i])return
   const [x,y]=el('duo3').points[i],dist=Math.hypot(x+r.left-e.clientX,y+r.top-e.clientY)
   if(dist<best){selected=i;best=dist;running=false;update()}
   return
  }
  let p=dot.position.clone().project(camera),dist=Math.hypot((p.x+1)*r.width/2+r.left-e.clientX,(1-p.y)*r.height/2+r.top-e.clientY)
  if(dist<best){selected=i;best=dist;running=false;update()}
 })
})
click('rest3',()=>{showMotion();neutral=!neutral;running=false;update()})
click('turn3',()=>{turning=!turning;update()})
click('run3',()=>{showMotion();running=neutral||!running;neutral=false;update()})
click('reset3',()=>{running=false;if(editing){delete pins[selected];rebuild()}else{delete keys[activeKey()];update()}})
click('center3',()=>{turning=false;face(.58,.14);update()})
click('glb3',glb);click('json3',exportPose)
click('compare3',()=>{
 el('pair3').hidden=!el('pair3').hidden
 active('compare3',!el('pair3').hidden)
 el('source3').hidden=!el('pair3').hidden
 dirty=true
})
click('faithful3',surfaceSheet)
click('pixels3',()=>sheet(false,true));click('sprites3',()=>sheet(false));click('turnSheet3',()=>sheet(true))
click('project3',()=>el('save').click())
click('close3',()=>panel.close())
panel.onclose=()=>{epoch++;state.resume()}
window.openRig3D=open

import * as frontAI from './front.js'
window.frontAI=frontAI
