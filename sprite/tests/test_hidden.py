"""Group hidden samples by 3D position and anatomical part across all views."""
from pathlib import Path
import subprocess,sys,shutil
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
bundle=subprocess.check_output(['node','-e',"""
process.stdout.write(require('esbuild').buildSync({entryPoints:['reconstruct.js'],bundle:true,
    write:false,globalName:'engine'}).outputFiles[0].text)
"""],cwd=root,text=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
    page=browser.new_page()
    page.set_content((root/'studio.html').read_text())
    page.add_script_tag(content=bundle)
    for folder in map(Path,sys.argv[1:]):
        for name in ['Nox','Chevalier']:
            with page.expect_file_chooser() as fc:
                page.click('#open')
            fc.value.set_files(str(folder/(name+'.sprite.json')))
            page.click('#accept')
            stats=page.evaluate("""() => {
              const model=engine.reconstruct(views,views.map(v=>rig(v)))
              const colors=new Map(),seen=new Set()

              for(let d=0;d<8;d++)for(const p of model.surface(d).cloud){
                if(!p.hidden)continue
                const k=[p.part,...p.p.toArray()].join(',')
                if(colors.has(k))seen.add(k)
                else colors.set(k,new Set())
                colors.get(k).add(p.ink)
              }
              return [seen.size,[...colors.values()].filter(s=>s.size>1).length]
            }""")
            print(folder,name,'shared, inconsistent',stats,flush=True)
            assert stats[0]>0 and stats[1]==0
