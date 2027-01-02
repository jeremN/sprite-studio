"""Reopen a project and verify garment corrections in the exported atlas."""
import shutil, sys, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image

root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--enable-unsafe-swiftshader'])
    page=browser.new_page(viewport={'width':1400,'height':860})
    page.set_default_timeout(60000)
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.set_content((root/'studio.html').read_text())
    def open_project(path):
        with page.expect_file_chooser() as fc:
            page.click('#open')
        fc.value.set_files(str(path))
        page.click('#accept')
        page.click('#build3')
        page.select_option('#display3',index=6)
        page.select_option('#cut3',index=1)
        page.click('#side0')
        page.wait_for_function("document.getElementById('side0').classList.contains('active')")
        page.wait_for_selector('#inks3 button')
    def export(button,filename):
        with page.expect_download() as dl:
            page.click('#'+button)
        path=Path(tmp)/filename
        dl.value.save_as(str(path))
        return path
    for name in ['Nox','Chevalier']:
        folder=Path(sys.argv[1])
        open_project(folder/(name+'.sprite.json'))
        page.click('#moveInk3')
        edited=export('visible3','edited.png')
        project=export('project3','edited.sprite.json')
        page.click('#close3')
        open_project(project)
        restored=export('visible3','restored.png')
        assert Image.open(edited).tobytes()==Image.open(restored).tobytes()
        assert Image.open(edited).tobytes()!=Image.open(folder/(name+'Outfit.png')).tobytes()
        page.click('#close3')
        print(name,'OK')
    assert not errors,errors
