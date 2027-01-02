"""Measure requestAnimationFrame cadence in an offline keyboard turn, not GPU benchmarks."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import os,json,time
os.chdir(Path(__file__).resolve().parent/'local-kit')
with sync_playwright() as pw:
 for mode,w,h in [('desktop',1440,860),('mobile',390,844),('fallback',360,780)]:
    gpu=mode!='fallback'
    br=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),headless=True,args=(['--use-angle=swiftshader','--enable-unsafe-swiftshader'] if gpu else ['--disable-webgl']))
    p=br.new_page(offline=True,viewport={'width':w,'height':h},is_mobile=w<600,has_touch=w<600)
    p.goto(Path('Thessaloniki-Aristotelous-03.html').resolve().as_uri()+'#test')
    p.wait_for_function('window.probe && probe.square.ready')
    p.locator("[data-spot=street]").click()
    p.wait_for_timeout(1200)
    result=p.evaluate('''async()=>{
        const s=probe.square,heading=s.cam.heading;
        window.dispatchEvent(new KeyboardEvent('keydown',{code:'ArrowRight'}))
        let stamps=[];
        for(let i=0;i<27;i++)stamps.push(await new Promise(resolve=>requestAnimationFrame(()=>resolve(performance.now()))));
        window.dispatchEvent(new KeyboardEvent('keyup',{code:'ArrowRight'}))
        const interval=stamps.slice(7).map((v,i)=>v-stamps[i+6]);
        return {meanFps:+(20000/(stamps[26]-stamps[6])).toFixed(2),frames:20,warmup:6,motionResolution:[...document.querySelectorAll("main canvas")].filter(c=>!c.hidden).slice(-1).map(c=>[c.width,c.height])[0],adaptive:s.slow,rotation:s.cam.heading-heading,intervalsMs:interval.map(i=>+i.toFixed(2)),heapMiB:+(performance.memory.usedJSHeapSize/1048576).toFixed(1),gl:!!s.hardware}
    }''')
    assert result['rotation']>0
    p.wait_for_timeout(400)
    result.update(mode=mode,width=w,height=h,chromium=br.version)
    print(mode,result)
    Path('benchmark-'+mode+'.json').write_text(json.dumps(result,indent=2))
    br.close()
