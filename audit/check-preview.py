from playwright.sync_api import sync_playwright
from pathlib import Path
import os,json
out=Path(os.environ['OUT'])
result=[]
with sync_playwright() as pw:
 br=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--disable-webgl'])
 for w,h in [(1400,850),(390,844),(360,780)]:
  p=br.new_page(viewport=dict(width=w,height=h),is_mobile=w<600,has_touch=w<600,offline=True)
  errs=[];net=[]
  p.on('pageerror',lambda e:errs.append(str(e)))
  p.on('request',lambda r:net.append(r.url) if r.url.startswith('http') else None)
  p.goto((out/'World-Mirror-Grid-03.html').as_uri())
  p.set_default_timeout(3500)
  p.wait_for_function('document.querySelector("#select").options.length===407')
  click=lambda sel:p.locator(sel).tap() if w<600 else p.locator(sel).click()
  for name in ['square','statue','tower','rotunda','city']:
   click('[data-loc="'+name+'"]')
   p.wait_for_timeout(225)
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
   assert p.locator('[data-loc="'+name+'"]').get_attribute('class')=='on'
   assert p.locator('#stats').inner_text() and p.locator('#select').input_value().startswith('34N')
   if (w!=360 and name in ('square','city','statue')):p.screenshot(path='/tmp/g'+str(w)+name+'.jpg')
  p.locator('#select').select_option('34N-2656-17998')
  assert '21' in p.locator('#stats').inner_text()
  for a in ('plus','minus','reset','show'):click('#'+a)
  assert p.locator('dialog').is_visible()
  assert p.evaluate("document.getElementById('report').scrollWidth<=document.getElementById('report').clientWidth+1")
  click('#close')
  assert not p.locator('dialog').is_visible()
  print(w,errs,net,flush=True)
  assert not errs and not net
  result.append(dict(width=w,height=h,views=5,cells=407,errors=errs,network=net,touch=w<600,chromium=br.version))
  p.close()
 br.close()
(out/'preview-qa.json').write_text(json.dumps(result,indent=2))
