"""Existing Atlas build, offline. Supply local MapLibre 5.6.1 JS and CSS under MAPLIBRE."""
from pathlib import Path
import json,os,threading,io,functools
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright
base=Path(__file__).resolve().parents[1]/'lio-atlas'/'dist'
lib=Path(os.environ['MAPLIBRE'])
out=Path(os.environ['OUT'])
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(base)))
threading.Thread(target=server.serve_forever,daemon=True).start()
url='http://127.0.0.1:'+str(server.server_port)+'/'
def route(r):
 u=r.request.url
 if u.startswith(url):return r.continue_()
 if u.startswith('https://unpkg.com/maplibre-gl@5.6.1/dist/maplibre-gl.'):
  return r.fulfill(path=lib/('maplibre-gl.'+('css' if u.endswith('.css') else 'js')))
 return r.abort()
results=[]
with sync_playwright() as pw:
 br=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
 for mobile,w,h in [(False,1440,960),(True,390,844)]:
  p=br.new_page(viewport=dict(width=w,height=h),is_mobile=mobile,has_touch=mobile,reduced_motion='reduce',locale='el-GR')
  p.route('**/*',route);p.set_default_timeout(12000)
  errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
  click=lambda sel:p.locator(sel).tap() if mobile else p.locator(sel).click()
  rec=dict(width=w,height=h,chromium=br.version,lighting={},sites={},errors=errors)
  p.goto(url+'#layers=&basemap=satellite&lighting=day&projection=globe',wait_until='domcontentloaded')
  p.locator('.atlas-ground').wait_for(state='visible')
  for mode in ['day','night','live']:
   if mode!='day':
    if mobile:click('#open-panel')
    p.locator('#lighting-mode').select_option(mode)
    if mobile:click('#close-panel')
   p.wait_for_timeout(1450)
   frame=np.asarray(Image.open(io.BytesIO(p.screenshot(scale='css'))).convert('RGB')).astype('float32')
   b=p.locator('#workspace').bounding_box()
   cx,cy=w/2+(-18 if mobile else 144),b['y']+b['height']/2+(-19 if mobile else -37)
   radius=.4*min(w-(60 if mobile else 448),b['height']-(178 if mobile else 102))
   yy,xx=np.ogrid[0:h,0:w]
   a=frame[(xx-cx)**2+(yy-cy)**2<radius**2]
   lum=(a[:,0]*3+a[:,1]*6+a[:,2])/10
   z=dict(mean=round(float(lum.mean()),2),sd=round(float(lum.std()),2),black=round(float((a.max(axis=1)<15).mean()),4),colour=round(float((np.ptp(a,axis=1)>15).mean()),4))
   print(w,mode,z,flush=True)
   rec['lighting'][mode]=z
   assert z['black']<.2 and z['sd']>5 and z['colour']>.15
  assert rec['lighting']['day']['mean']-rec['lighting']['night']['mean']>12
  click('#quick-thessaloniki')
  p.locator('#street-enter').wait_for(state='visible')
  click('#street-enter')
  p.wait_for_url('**/street.html*')
  for site in ('square','tower','rotunda'):
   click('[data-site="'+site+'"]')
   p.wait_for_function("""site=>document.querySelector('[data-site="'+site+'"]').getAttribute('aria-pressed')==='true'&&
    document.querySelector('#scene').style.visibility==='visible'&&!document.querySelector('#status').textContent.includes('Φόρτωση')""",arg=site)
   p.wait_for_timeout(450)
   stat=p.locator('#status').text_content()
   assert 'δεν φορτώθηκε' not in stat.lower()
   check=p.evaluate("""()=>{let c=document.querySelector('#scene'),g=c.getContext('2d');const v=g.getImageData(0,0,c.width,c.height).data;
    let s=new Set();for(let i=0;i<v.length;i+=184)s.add(v[i]*65536+v[i+1]*256+v[i+2]);return s.size}""")
   assert check>40
   rec['sites'][site]={'status':stat,'colour_count':check}
   print(w,site,rec['sites'][site],flush=True)
  click('#back')
  p.wait_for_url('**/index.html*')
  assert not errors
  rec['returned']=True;results.append(rec)
  p.close()
 br.close()
server.shutdown()
(out/'globe.json').write_text(json.dumps(results,indent=2,ensure_ascii=False))
