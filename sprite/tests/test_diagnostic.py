"""Cross-check all inspector directions and JSON against the GLB results."""
import json,shutil,sys
from pathlib import Path
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--enable-unsafe-swiftshader'])
    page=browser.new_page(viewport={'width':1400,'height':860})
    page.set_default_timeout(60000)
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.set_content((root/'studio.html').read_text())
    for folder in map(Path,sys.argv[1:]):
        report=json.loads((folder/'geometry.json').read_text())
        for name,rows in report.items():
            with page.expect_file_chooser() as fc:
                page.click('#open')
            fc.value.set_files(str(folder/(name+'.sprite.json')))
            page.click('#accept')
            page.click('#build3')
            page.select_option('#display3',index=8)
            page.wait_for_selector('#hullPanel:visible')
            def check(i):
                page.wait_for_function("i=>document.getElementById('side'+i).classList.contains('active')",arg=i)
                for key in ['missing','excess']:
                    assert int(page.inner_text('#'+key+'3').split()[0])==rows[i][key],(name,i,key)
            for i in range(8):
                page.click('#side'+str(i))
                check(i)
            page.click('#weakest3')
            check(min(range(8),key=lambda i:rows[i]['iou']))
            page.screenshot(path=folder/(name+'Diagnostic.png'))
            if name=='Nox' and rows[4]['excess']==114:
                page.check('#compareBack3')
                page.wait_for_function("document.getElementById('backCount3').textContent.includes('143 px différents avec S · Jaune')")
                page.screenshot(path=folder/'Opposition.png')
                page.uncheck('#compareBack3')
            with page.expect_download() as dl:
                page.click('#json3')
            data=json.loads(dl.value.path().read_text())
            for got,want in zip(data['projections'],rows,strict=True):
                assert round(got['iou'],5)==want['iou']
                assert got['missing']==want['missing'] and got['excess']==want['excess']
            for i,p in enumerate(data['projections']):
                assert p['oppositeDifference']==data['projections'][(i+4)%8]['oppositeDifference']
            dl.value.save_as(str(folder/(name+'.json')))
            page.click('#run3')
            page.wait_for_selector('#hullPanel',state='hidden')
            page.click('#close3')
            print(folder,name,'OK')
    assert not errors,errors
