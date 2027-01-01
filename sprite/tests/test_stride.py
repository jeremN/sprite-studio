"""Drive one second of each gait in the exported offline game."""
from pathlib import Path
import shutil, sys
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
    p=browser.new_page()
    errors=[]
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.evaluate('window.requestAnimationFrame = fn => {window.advance=fn}')
    p.set_content(Path(sys.argv[1]).read_text())
    for i in range(p.locator('#heroes option').count()):
        p.select_option('#heroes',index=i)
        p.wait_for_function('shots.every(im=>im.naturalWidth>0)',polling=50)
        for run in [False,True]:
            p.click('#restart')
            p.focus('#game')
            if run: p.keyboard.down('Shift')
            p.keyboard.down('ArrowRight')
            distance,expected=p.evaluate('''() => {
                const t=last, startX=player.x
                for(let k=1;k<=50;k++)advance(t+20*k)
                return [player.x-startX, who.steps[mode][2]*who.fps]
            }''')
            assert abs(distance-expected)<.01 and expected>0
            print(i,run,round(distance,2))
            p.keyboard.up('ArrowRight')
            if run: p.keyboard.up('Shift')
    assert not errors, errors
