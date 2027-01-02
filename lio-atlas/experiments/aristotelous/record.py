"""Generate procedural geometry and textures via the same running page, then export."""
from pathlib import Path
import os,sys,subprocess
from playwright.sync_api import sync_playwright
here=Path(__file__).resolve().parent
os.chdir(here/'local-kit')
with sync_playwright() as pw:
    br=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--disable-webgl'])
    p=br.new_page(offline=True,viewport={'width':1024,'height':768})
    p.on('pageerror',lambda e: print(e))
    p.goto(Path('Thessaloniki-Aristotelous-03.html').resolve().as_uri()+'#test')
    p.wait_for_function('window.probe && probe.square.ready',timeout=20000)
    result=p.evaluate('''() => {
        const d=probe.square.d,faces=d.faces.concat(d.groundOutput());
        const textures={};
        for (const key of new Set(faces.map(f=>f.tex))){
            if(key.startsWith('photo'))throw Error('Image layer in geometric export');
            const t=d.art[key],solid=t.width<=8||['crown','balusters','cinemaSign','hotelSign'].includes(key);
            textures[key]=t.toDataURL(solid?'image/png':'image/jpeg',.94)
        }
        return JSON.stringify({faces,textures})
    }''')
    Path('detail.json').write_text(result,encoding='utf-8')
    br.close()
subprocess.run([sys.executable,str(here/'export.py')],check=True)
