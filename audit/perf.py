"""03 offline, fresh Chromium per run. A separate adapter is required for a different viewer."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import os,json,statistics,hashlib,math
root=Path(os.environ['IN'])
out=Path(os.environ['OUT'])
file=root/'Thessaloniki-Aristotelous-03.html'
digest=hashlib.sha256(file.read_bytes()).hexdigest()
assert digest=='7da16de5d87f0cb91eab1287193dc4d9d556b0605c1056f236e4471741d496db'
profiles={'desktop':(1440,860,True),'phone':(390,844,True),'canvas':(360,780,False)}
results=dict(sha256=digest,protocol='WM-03-1',trials=[],summary={})
with sync_playwright() as pw:
 for rep in range(3):
  for profile,(w,h,gl) in profiles.items():
   br=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),headless=True,args=(['--use-angle=swiftshader','--enable-unsafe-swiftshader'] if gl else ['--disable-webgl']))
   p=br.new_page(offline=True,viewport=dict(width=w,height=h),is_mobile=w<600,has_touch=w<600,device_scale_factor=1,locale='el-GR')
   errs=[]; external=[]
   p.on('pageerror',lambda e:errs.append(str(e)))
   p.on('request',lambda r:external.append(r.url) if r.url.startswith('http') else None)
   p.add_init_script("""requestAnimationFrame(function tick(){
     if(window.probe?.square.ready&&document.getElementById('loading')?.hidden)
       requestAnimationFrame(()=>requestAnimationFrame(()=>window.readyMS=performance.now()))
     else requestAnimationFrame(tick)
   })""")
   p.goto(file.resolve().as_uri()+'#test',timeout=65000)
   p.wait_for_function('window.readyMS>0',timeout=65000)
   ready=round(p.evaluate('window.readyMS'),2)
   assert p.evaluate('!!probe.square.hardware')==gl
   el=p.locator('[data-spot=street]')
   if w<600:el.tap()
   else:el.click()
   p.wait_for_timeout(550)
   # Fixed 1 degree steps, not time-dependent yaw. A zero-delta wheel event
   # wakes the stock motion draw path at the next requestAnimationFrame.
   run=p.evaluate("""async()=>{
    let {square:s,cv}=probe,soft=document.getElementById('software');
    if(s.pose!=='street')throw Error('wrong view');
    let t=[], modes={}, cam={x:-23,y:1.3,eye:1.7,fov:60,pitch:2.501428,heading:53.947445};
    const next=()=>new Promise(res=>requestAnimationFrame(()=>res(performance.now())));
    for(let i=0;i<37;i++){
     Object.assign(s.cam,cam,{heading:cam.heading+i});
     cv.dispatchEvent(new WheelEvent('wheel',{deltaY:0}));
     const now=await next(), cpu=!soft.hidden, c=cpu?soft:cv;
     if(i>=6)t.push(now);
     if(i>6){const mode=(cpu?'Canvas ':'WebGL ')+c.width+'x'+c.height;modes[mode]=(modes[mode]||0)+1}
    }
    const dt=t.slice(1).map((v,i)=>+(v-t[i]).toFixed(2));
    return {start:cam,end:s.cam.heading,times_ms:dt,modes,
      peak_reported_heap_MiB:performance.memory?+(performance.memory.usedJSHeapSize/1048576).toFixed(1):null,
      gl_error:probe.g?.getError()??0};
   }""")
   run['heap_end_MiB']=run.pop('peak_reported_heap_MiB')
   run.update(profile=profile,rep=rep+1,width=w,height=h,dpr=1,version=br.version,ready_ms=ready,errors=errs,external=external)
   t=run['times_ms']
   run['raf_hz']=round(len(t)*1000/sum(t),2)
   run['p95_ms']=sorted(t)[math.ceil(.95*len(t))-1]
   assert not errs and not external and run['gl_error']==0 and abs(run['end']-run['start']['heading']-36)<1e-4 and len(t)==30
   results['trials'].append(run)
   print(profile,rep,ready,run['raf_hz'],run['modes'],run['p95_ms'],flush=True)
   br.close()
   (out/'perf.json').write_text(json.dumps(results,indent=2))
for profile in profiles:
 a=[t for t in results['trials'] if t['profile']==profile]
 results['summary'][profile]={k:statistics.median(r[k] for r in a) for k in ['ready_ms','raf_hz','p95_ms','heap_end_MiB']}
(out/'perf.json').write_text(json.dumps(results,indent=2))
