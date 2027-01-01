import shutil,os,tempfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
from playwright.sync_api import sync_playwright
errors=[]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--enable-unsafe-swiftshader'])
 p=b.new_page(viewport={'width':1400,'height':860})
 p.set_default_timeout(4000)
 p.on('pageerror',lambda e: errors.append(str(e)))
 p.on('request',lambda r:errors.append(r.url) if r.url.startswith('http') else None)
 p.set_content((ROOT/'studio.html').read_text())
 p.wait_for_timeout(250)

 print(errors)
 def click(id):p.locator('#'+id).click()
 def save(id):
  with p.expect_download() as dl:click(id)
  dl.value.save_as(out+id+'.sprite')
 def load(id,path):
  with p.expect_file_chooser() as fc:click(id)
  fc.value.set_files(path)
  click('accept')
 out=tempfile.mkdtemp()+os.sep
 print('Output',out)
 os.makedirs(out,exist_ok=True)
 p.set_default_timeout(12000)
 p.on('console',lambda msg:print(msg.text[:240]) if msg.type in ['error','warning'] else None)
 for name in ['Nox','Chevalier']:
  load('import',str(ROOT/'exemples'/(name+'.png')))
  assert p.inner_text('#count')=='1 / 8'
  click('localAI')
  print(name,p.evaluate('[estimateLocal.output,n,estimateLocal.center]'))
  p.screenshot(path=out+name+'Local.png')
  relief=p.locator('#reliefLocal')
  assert relief.input_value()==('16' if name=='Nox' else '0')
  before=p.evaluate("proposal[2].toDataURL()")
  relief.fill('10')
  assert before!=p.evaluate("proposal[2].toDataURL()")
  relief.fill('16' if name=='Nox' else '0')
  click('gearLocal')
  assert p.locator('#reachLocal').is_disabled()
  click('gearLocal')
  if name=='Nox':
   p.locator('#reachLocal').fill('14')
   assert before!=p.evaluate("proposal[2].toDataURL()")
   p.locator('#reachLocal').fill('34')
  assert before==p.evaluate("proposal[2].toDataURL()")
  # A painted back reaches only the two rear diagonals. A side detail
  # must respect the handedness of the profile and protected drafts.
  for source,targets in [(4,[3,5]),(2,[1,3]),(6,[5,7])]:
   click('draft'+str(source))
   p.evaluate('''() => {
    const cv=document.getElementById('paintSurface'),g=cv.getContext('2d')
    g.globalCompositeOperation='source-atop'
    g.fillStyle='#ff00fe'
    g.fillRect(0,0,n,n)
    g.globalCompositeOperation='source-over'
   }''')
   click('doneLocal')
   check='''() => [1,3,5,7].filter(i=>{
    const d=proposal[i].getContext('2d').getImageData(0,0,n,n).data
    for(let k=0;k<d.length;k+=4)if(d[k]===255&&d[k+1]===0&&d[k+2]===254)return true
    return false
   })'''
   assert p.evaluate(check)==targets,(name,source,p.evaluate(check))
   click('projectLocal')
   assert p.evaluate(check)==[]
   click('projectLocal')
   click('draft'+str(source));click('revertLocal')
  click('draft3')
  p.locator('#paintSurface').click()
  click('undoLocal');click('doneLocal')
  assert 'Protégée' in p.inner_text('#draft3')
  p.locator('#depthLocal').fill('120')
  click('draft3');click('revertLocal')
  p.locator('#depthLocal').fill('100')
  click('acceptLocal')
  assert p.inner_text('#count')=='8 / 8'
  click('export');save('neutral');shutil.copy(out+'neutral.sprite',out+name+'-directions.png')
  click('localAI');click('keepOld')
  assert p.evaluate('Object.keys(localDrafts).length')==7
  click('cancelLocal')
  print('errors',errors)
 assert not errors
