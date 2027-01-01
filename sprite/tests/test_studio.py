import sys,threading,shutil,os,tempfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
import serveur
from playwright.sync_api import sync_playwright
from PIL import Image
http=serveur.ThreadingHTTPServer(('127.0.0.1',0),serveur.Handler)
http.key=''
threading.Thread(target=http.serve_forever,daemon=True).start()
errors=[]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--enable-unsafe-swiftshader'])
 p=b.new_page(viewport={'width':1400,'height':860})
 p.set_default_timeout(4000)
 p.on('pageerror',lambda e: errors.append(str(e)))
 p.goto('http://127.0.0.1:'+str(http.server_port))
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
 p.set_default_timeout(90000)
 p.on('console',lambda msg:print(msg.text[:240]) if msg.type in ['error','warning'] else None)
 for name in ['Nox','Chevalier']:
  if '--front' in sys.argv:
   load('import',str(ROOT/'exemples'/(name+'.png')))
   assert p.inner_text('#count')=='1 / 8'
   click('localAI')
   p.screenshot(path=out+name+'Local.png')
   click('goLocal')
  else:load('strip3',str(ROOT/'exemples'/(name+'-directions.png')))
  assert p.evaluate('Object.keys(settings.masks).length')==0
  print(errors,p.inner_text('#toast'))
  p.wait_for_selector('#volume[open]')
  print(name,p.inner_text('#model3'),p.inner_text('#score3'))
  click('poseAI');click('poseAI');click('rest3')
  p.select_option('#display3',index=3)
  p.wait_for_selector('#duo3:visible')
  click('side1');p.wait_for_timeout(240)
  p.screenshot(path=out+name+'Rig.png')
  save('spinSheet3');shutil.copy(out+'spinSheet3.sprite',out+name+'Turn.png')
  if '--front' in sys.argv:
   assert p.locator('#joint3 option').count()==(17 if name=='Nox' else 16)
  click('run3');click('smooth3');click('turn3')
  for mode,label in [(4,'Pair'),(5,'Grid')]:
   p.select_option('#display3',index=mode)
   p.wait_for_timeout(450)
   p.screenshot(path=out+name+label+'.png')
  click('turn3');click('smooth3');click('rest3');click('side1')
  p.select_option('#display3',index=0);click('compare3')
  p.wait_for_timeout(300)
  p.screenshot(path=out+name+'.png')
  p.select_option('#edit3',index=1);p.locator('#x3').fill('4');p.locator('#x3').press('Tab');p.wait_for_timeout(300)
  assert p.evaluate('settings.pins3[4][0]')==4
  click('reset3');p.select_option('#edit3',index=0)
  p.select_option('#display3',index=1)
  click('side0')
  p.wait_for_timeout(250)
  p.screenshot(path=out+name+'front.png')
  def send(id,suffix):
   save(id);shutil.copy(out+id+'.sprite',out+name+suffix)
  # Transfer a new action without modifying the source skeleton.
  click('new3');p.locator('#newName').fill('Test');click('makeMotion')
  click('step0');click('key3');click('step4');p.locator('#x3').fill('80')
  click('step2');assert p.locator('#x3').input_value()=='40'
  p.once('dialog',lambda msg:msg.accept());click('deleteMotion')
  with p.expect_file_chooser() as fc:click('readMotion')
  fc.value.set_files(str(ROOT/'exemples'/'Salut.motion.json') if name=='Nox' else out+'Nox.motion.json')
  p.wait_for_function('document.getElementById("action3").selectedIndex===4')
  click('step3')
  send('shareMotion','.motion.json')
  send('project3','.sprite.json');send('glb3','.glb');send('json3','.json');send('turnSheet3','24.png')
  for i,move in enumerate(['Marche','Course','Repos','Saut','Salut']):
   p.select_option('#action3',index=i);click('step1')
   send('faithful3',move+'-source.png');send('sprites3',move+'.png');send('pixels3',move+'-pixels.png')
  send('playGame','-demo.html')
  demo=b.new_page()
  demo.on('pageerror',lambda e: errors.append(str(e)))
  demo.set_content(Path(out+name+'-demo.html').read_text())
  demo.keyboard.down('ArrowRight')
  demo.wait_for_function("document.getElementById('state').textContent==='Marche · E'")
  demo.keyboard.up('ArrowRight')
  demo.keyboard.press('e')
  demo.wait_for_function("document.getElementById('state').textContent.startsWith('Salut')")
  demo.close()
  click('step3')
  p.select_option('#joint3',index=8)
  p.locator('#x3').fill('-38')
  save('project3');click('close3')
  load('open',out+'project3.sprite');click('build3')
  p.select_option('#action3',index=4);click('step3');p.select_option('#joint3',index=8)
  assert p.locator('#x3').input_value()=='-38'
  p.select_option('#action3',index=4);click('step3')
  assert p.locator('#z3').input_value()=='78'
  if p.is_visible('#pair3'):click('compare3')
  click('close3')
  if '--front' in sys.argv:
   click('export');save('neutral');shutil.copy(out+'neutral.sprite',out+name+'-directions.png')
  print('verified',name,errors)
 assert not errors

 for path in Path(out).glob("*.png"):
  if path.stem.endswith(('front','Local','-directions','Rig','Pair','Grid')) or path.stem in ('Nox','Chevalier'):continue
  im=Image.open(path)
  w=im.width//8
  if path.stem.endswith('-pixels'):
   assert set(im.getchannel('A').tobytes())=={0,255}
  assert im.height==w*(3 if path.stem.endswith('24') else 4 if path.stem.endswith('Turn') else 8)
  for row in range(im.height//w):
   for col in range(8):
    rect=im.crop((col*w,row*w,(col+1)*w,(row+1)*w)).getbbox()
    assert rect and 0 not in rect and w not in rect,(path,row,col)
