"""The extra joint must survive both motion transfer and project reload."""
import json,shutil,sys,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw, tempfile.TemporaryDirectory() as work:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--enable-unsafe-swiftshader'])
    page=browser.new_page(viewport={'width':1400,'height':860})
    page.set_default_timeout(60000)
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.set_content((root/'studio.html').read_text())
    def upload(button,path):
        with page.expect_file_chooser() as fc:
            page.click('#'+button)
        fc.value.set_files(str(path))
    def load(path):
        upload('open',path)
        page.click('#accept')
        page.click('#build3')
        page.wait_for_selector('#joint3 option:nth-child(18)',state='attached')
    def save(button,name):
        with page.expect_download() as dl:
            page.click('#'+button)
        path=Path(work)/name
        dl.value.save_as(str(path))
        return path
    def select(index):
        page.select_option('#action3',index=index)
        page.click('#step3')
        page.select_option('#joint3',index=17)
    for folder in map(Path,sys.argv[1:]):
        source=folder/'Nox.sprite.json'
        load(source)
        select(4)
        page.locator('#x3').fill('-32')
        motion=save('shareMotion','tip.motion.json')
        assert json.loads(motion.read_text())['poses']['3,17'][0]==-32
        project=save('project3','tip.sprite.json')
        page.click('#close3')
        load(project)
        select(4)
        assert page.locator('#x3').input_value()=='-32'
        upload('readMotion',motion)
        page.wait_for_function("document.getElementById('action3').selectedIndex===5")
        select(5)
        assert page.locator('#x3').input_value()=='-32'
        page.click('#close3')
        print(folder,'OK')
    assert not errors,errors
