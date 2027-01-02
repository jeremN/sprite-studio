"""Offline palette, animation and framing checks for intermediate headings."""
from pathlib import Path
import tempfile, shutil, sys
from playwright.sync_api import sync_playwright
from PIL import Image

root=Path(__file__).resolve().parents[1]
out=Path(tempfile.mkdtemp())
print('Output',out)
errors=[]
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--enable-unsafe-swiftshader'])
    page=browser.new_page(viewport={'width':1400,'height':860})
    page.set_default_timeout(60000)
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('request',lambda r: errors.append(r.url) if r.url.startswith('http') else None)
    page.set_content((root/'studio.html').read_text())
    for name in ['Nox','Chevalier']:
        with page.expect_file_chooser() as fc:
            page.click('#import' if '--front' in sys.argv else '#strip3')
        strip=root/'exemples'/(name+'-directions.png')
        if '--front' in sys.argv:
            strip=root/'exemples'/(name+'.png')
        fc.value.set_files(str(strip))
        page.click('#accept')
        if '--front' in sys.argv:
            page.click('#localAI')
            page.click('#goLocal')
        page.wait_for_selector('#volume[open]')
        page.select_option('#display3',index=6)
        page.wait_for_selector('#partsPanel:visible')
        page.select_option('#part3',index=0)
        page.check('#highlight3')
        page.click('#side2')
        page.wait_for_function("document.getElementById('side2').classList.contains('active')")
        page.screenshot(path=out/(name+'Parts.png'))
        for button,tag in [('visible3','Visible'),('layers3','Full'),('origin3','Origin')]:
            with page.expect_download() as dl:
                page.click('#'+button)
            dl.value.save_as(str(out/(name+tag+'.png')))
        page.select_option('#cut3',index=1)
        page.wait_for_selector('#inks3 button')
        page.click('#side0')
        page.wait_for_function("document.getElementById('side0').classList.contains('active')")
        page.wait_for_timeout(250)
        page.screenshot(path=out/(name+'Wardrobe.png'))
        def save_layer(button,suffix):
            with page.expect_download() as dl:
                page.click('#'+button)
            dl.value.save_as(str(out/(name+suffix+'.png')))
        save_layer('visible3','Outfit')
        save_layer('layers3','Dressed')
        save_layer('origin3','DressOrigin')
        page.click('#moveInk3')
        save_layer('visible3','Edited')
        page.click('#undoInk3')
        save_layer('visible3','Restored')
        for layer in range(7):
            page.select_option('#part3',index=layer)
            save_layer('wearMotion3','Wear'+str(layer))
        page.select_option('#cut3',index=0)
        page.select_option('#part3',index=1)
        page.uncheck('#highlight3')
        page.click('#run3')
        page.wait_for_selector('#partsPanel',state='hidden')
        assert page.locator('#display3').evaluate('el => el.selectedIndex')==4
        page.select_option('#display3',index=5)
        page.click('#step2')
        page.wait_for_timeout(500)
        page.screenshot(path=out/(name+'Grid.png'))
        src=Image.open(strip).convert('RGBA')
        palette={c for _,c in src.getcolors(65536)}
        page.click('#rest3')
        with page.expect_download() as dl:
            page.click('#spinSheet3')
        turn=out/(name+'Turn.png')
        dl.value.save_as(str(turn))
        ring=Image.open(turn).convert('RGBA')
        w=ring.width//8
        n=src.height
        for i in range(1 if "--front" in sys.argv else 8):
            x=i*4%8*w
            y=i//2*w
            original=src.crop((n*i,0,n*(i+1),n))
            frame=ring.crop((x,y,x+w,y+w))
            assert original.crop(original.getbbox()).tobytes()==frame.crop(frame.getbbox()).tobytes(),(name,i)
        for index,move in enumerate(['Marche','Course','Repos','Saut']):
            page.select_option('#action3',index=index)
            page.click('#step2')
            path=out/(name+move+'-32x8.png')
            with page.expect_download() as dl:
                page.click('#motionSheet3')
            dl.value.save_as(str(path))
            img=Image.open(path).convert('RGBA')
            size=img.width//8
            assert img.height==32*size
            assert {c for _,c in img.getcolors(65536)}<=palette
            changes=[]
            for row in range(32):
                poses=set()
                for col in range(8):
                    tile=img.crop((size*col,size*row,size*(col+1),size*(row+1)))
                    box=tile.getbbox()
                    assert box and 0 not in box and size not in box,(name,move,row,col,box)
                    poses.add(tile.tobytes())
                changes.append(len(poses))
            print(name,move,'distinct poses',min(changes),max(changes))
            assert min(changes)>1
            with page.expect_download() as dl:
                page.click('#faithful3')
            dl.value.save_as(str(out/(name+move+'-source.png')))
        with page.expect_file_chooser() as fc:
            page.click('#readMotion')
        fc.value.set_files(str(root/'exemples'/'Salut.motion.json'))
        page.wait_for_function("document.getElementById('action3').selectedIndex===4")
        page.click('#step2')
        for button,suffix in [('faithful3','Salut-source.png'),('playGame','-demo.html')]:
            with page.expect_download() as dl:
                page.click('#'+button)
            dl.value.save_as(str(out/(name+suffix)))
        assert page.locator('#joint3 option').count()==(18 if name=='Nox' else 16)
        for button,suffix in [('project3','.sprite.json'),('glb3','.glb'),('json3','.json')]:
            with page.expect_download() as dl:
                page.click('#'+button)
            dl.value.save_as(str(out/(name+suffix)))
        page.click('#close3')
    assert not errors,errors
