const fs=require('fs'),path=require('path')
const folder=process.argv[2]
const data=process.argv.slice(2,4).flatMap(dir=>['Nox','Chevalier'].map(name=>['Marche','Course','Repos','Saut'].map(move=>'data:image/png;base64,'+fs.readFileSync(path.join(dir,name+move+'-32x8.png')).toString('base64'))))
fs.writeFileSync(path.join(folder,'Rotation.html'),`<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sprite Studio · Rotation</title>
<style>
*{box-sizing:border-box}body{margin:auto;min-height:100dvh;background:#13141e;color:#eeefff;font:15px system-ui;display:grid;place-items:center}main{width:min(94vw,900px);padding:24px 0}
header,section,nav,footer{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
header{justify-content:space-between;margin-bottom:24px}b{letter-spacing:-.6px;font-size:22px}
small{font-size:13px;color:#c2b9d1}section{border:1px solid #49425f;border-radius:20px;position:relative;background:radial-gradient(ellipse at 50% 70%,#414056,#252238);padding:3% 0;touch-action:pan-y;cursor:grab}
figure{margin:0;text-align:center;flex:1;min-width:0}canvas{width:100%;image-rendering:pixelated}figcaption{font-size:14px;color:#d4cbef;font-weight:600}output{color:#7fe4cb;min-width:65px;text-align:right;font-variant-numeric:tabular-nums}
nav,footer{margin-top:16px}button{background:#242536;color:inherit;border:1px solid #414255;border-radius:9px;padding:10px 14px;font:inherit;cursor:pointer}button:hover{border-color:#bba5f7}button[aria-pressed=true]{background:#bca2ff;color:#160f25}input{flex:1;min-width:90px;accent-color:#83e5d0}#pause{margin-left:auto}footer{margin-bottom:20px}
select{background:#242536;color:#eeefff;border:1px solid #625a78;padding:9px 14px;border-radius:9px;font:inherit}
</style><main><header><b>Sprite Studio</b><small>32 directions · 8 poses</small><select id="compare" aria-label="Comparer les reconstructions" ${data.length<4?'hidden':''}><option>Les deux · 8 vues</option><option>Les deux · face seule</option><option>Nox · comparaison</option><option>Chevalier · comparaison</option></select></header>
<section><figure><canvas width="72" height="72"></canvas><figcaption>Nox</figcaption></figure><figure><canvas width="48" height="48"></canvas><figcaption>Chevalier</figcaption></figure></section>
<nav><button aria-pressed="true">Marche</button><button>Course</button><button>Repos</button><button>Saut</button><button id="pause">Pause</button></nav>
<footer><button id="auto" aria-pressed="true">Rotation</button><input id="yaw" type="range" min="0" max="31" value="0" aria-label="Angle"><output></output><button id="next">Pose suivante</button></footer>
<small>Fais glisser la scène pour tourner. Les flèches changent l’angle et la barre d’espace suspend le mouvement.</small></main>
<script>
const qs=s=>document.querySelector(s),images=${JSON.stringify(data)}.map(row=>row.map(src=>{let im=new Image();im.src=src;return im}))
let frame=0,angle=0,move=0,play=true,spin=true,drag=null
qs('#compare').onchange=draw
function draw(){
 const mode=qs('#compare').selectedIndex
 const pair=[[0,1],[2,3],[0,2],[1,3]][mode]
 document.querySelectorAll('canvas').forEach((c,i)=>{
  const k=pair[i],w=k%2?48:72,im=images[k][move]
  if(c.width!==w)c.width=c.height=w
  const g=c.getContext('2d')
  const label=mode<2?(k%2?'Chevalier':'Nox'):(i?'PNG de face':'8 vues de référence')
  if(c.nextElementSibling.textContent!==label)c.nextElementSibling.textContent=label
  if(!im.naturalWidth)return
  g.clearRect(0,0,w,w);g.drawImage(im,frame*w,angle*w,w,w,0,0,w,w)
 })
 qs('output').value=(angle*11.25).toLocaleString('fr')+'°'
 qs('#yaw').value=angle
 qs('#auto').setAttribute('aria-pressed',spin)
 qs('#pause').textContent=play?'Pause':'Lecture'
}
function rotate(a){angle=(a+32)%32;spin=false;draw()}
qs('#yaw').oninput=e=>rotate(+e.target.value)
qs('#pause').onclick=()=>{play=!play;draw()}
qs('#auto').onclick=()=>{spin=!spin;draw()}
qs('#next').onclick=()=>{play=spin=false;frame=(frame+1)%8;draw()}
document.querySelectorAll('nav button:not(#pause)').forEach((b,i)=>b.onclick=()=>{
 qs('nav [aria-pressed=true]').setAttribute('aria-pressed',false);b.setAttribute('aria-pressed',true)
 move=i;frame=0;draw()
})
const stage=qs('section')
stage.onpointerdown=e=>{stage.setPointerCapture(e.pointerId);drag=[e.clientX,angle];rotate(angle)}
stage.onpointermove=e=>{if(drag)rotate(drag[1]+Math.round((e.clientX-drag[0])*32/stage.clientWidth))}
stage.onlostpointercapture=()=>drag=null
document.onkeydown=e=>{
 if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();rotate(angle+(e.key==='ArrowRight'?1:-1))}
 if(e.code==='Space'){e.preventDefault();qs('#pause').click()}
}
Promise.all(images.flat().map(im=>im.decode())).then(()=>{draw();setInterval(()=>{if(play)frame=(frame+1)%8;draw()},125);setInterval(()=>{if(spin){angle=(angle+1)%32;draw()}},250)})
</script></html>`)
