"""Check the self-contained turntable created by rotation.cjs."""
from pathlib import Path
import sys,shutil
from playwright.sync_api import sync_playwright
errors=[]
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
    p=browser.new_page(viewport={'width':1050,'height':810})
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.set_content(Path(sys.argv[1]).read_text())
    p.wait_for_function("document.querySelector('output').value.length>0")
    p.click('#next')
    p.locator('#yaw').fill('8')
    assert p.inner_text('output')=='90°'
    p.keyboard.press('ArrowLeft')
    assert p.inner_text('output')=='78,75°'
    for move in ['Saut','Repos','Course','Marche']:
        p.get_by_role('button',name=move).click()
        p.click('#next')
        assert p.evaluate("""Array.from(document.querySelectorAll('canvas')).every(c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data.some(x=>x))""")
    if p.is_visible('#compare'):
        for index,widths in enumerate([[72,48],[72,48],[72,72],[48,48]]):
            p.select_option('#compare',index=index)
            assert p.evaluate("Array.from(document.querySelectorAll('canvas'),c=>c.width)")==widths
            assert p.evaluate("new Set(Array.from(document.querySelectorAll('canvas'),c=>c.toDataURL())).size")==2
        p.select_option('#compare',index=2)
    p.locator('#yaw').fill('4')
    p.screenshot(path=str(Path(sys.argv[1]).with_suffix('.png')))
    p.keyboard.press('Space')
    assert p.inner_text('#pause')=='Pause'
    assert not errors,errors
    print('Rotation OK')
