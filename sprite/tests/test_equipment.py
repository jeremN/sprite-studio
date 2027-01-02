"""Exchange 3D pieces in both directions and reopen the fitted projects."""
import json, shutil, sys
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
folder,out=map(Path,sys.argv[1:])
out.mkdir(exist_ok=True,parents=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--enable-unsafe-swiftshader'])
    p=browser.new_page(viewport={'width':1400,'height':860})
    p.set_default_timeout(60000)
    errors=[]
    p.on('pageerror',lambda e: (errors.append(str(e)),print(e)))
    p.set_content((root/'studio.html').read_text())
    def file(button,path):
        with p.expect_file_chooser() as fc:
            p.click('#'+button)
        fc.value.set_files(str(path))
    def load(path):
        file('open',path)
        p.click('#accept')
        p.click('#build3')
        p.select_option('#display3',index=7)
        p.wait_for_selector('#gearPanel:visible')
        p.select_option('#action3',index=0)
        p.click('#step1')
        p.click('#side0')
    def export(button,filename):
        with p.expect_download() as dl:
            p.click('#'+button)
        dl.value.save_as(str(out/filename))
    for name in ['Nox','Chevalier']:
        load(folder/(name+'.sprite.json'))
        for i in [2,3,4,5,6 if name=='Nox' else 1]:
            p.select_option('#slot3',str(i))
            export('savePiece3',f'{name}-{i}.piece.json')
        export('glb3',name+'.glb')
        export('sprites3',name+'-original.png')
        p.click('#close3')
        print(name,'original')
    for name,other in [('Nox','Chevalier'),('Chevalier','Nox')]:
        load(folder/(name+'.sprite.json'))
        file('loadPiece3',out/f'{other}-{1 if name=="Nox" else 6}.piece.json')
        p.wait_for_function("document.querySelector('#pieceName3').textContent.startsWith('Aucun emplacement')")
        for i in [2,3,5]:
            file('loadPiece3',out/f'{other}-{i}.piece.json')
            p.wait_for_function("i=>document.querySelector('#slot3').selectedIndex===i && document.querySelector('#pieceName3').textContent.startsWith('Pièce de ')",arg=i)
        p.check('#solo3')
        export('sprites3',name+'-swap.png')
        export('glb3',name+'-swap.glb')
        p.uncheck('#solo3')
        p.select_option('#slot3','2')
        p.wait_for_timeout(200)
        p.screenshot(path=out/(name+'-studio.png'))
        export('project3',name+'-swap.sprite.json')
        assert set(json.loads((out/(name+'-swap.sprite.json')).read_text())['settings']['gear3'])=={'2','3','5'}
        p.click('#close3')
        load(out/(name+'-swap.sprite.json'))
        export('sprites3',name+'-reload.png')
        def pixels(suffix):
            return Image.open(out/(name+suffix+'.png')).convert('RGBA').tobytes()
        assert pixels('-original')!=pixels('-swap')==pixels('-reload')
        for i in [2,3,5]:
            p.select_option('#slot3',str(i))
            p.click('#restorePiece3')
        export('sprites3',name+'-reset.png')
        assert pixels('-original')==pixels('-reset')
        p.click('#close3')
        print(name,'exchange OK')
    assert not errors,errors
