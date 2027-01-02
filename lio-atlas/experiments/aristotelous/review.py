"""Offline regression harness for the standalone HTML. Set CHROMIUM to override Playwright Chromium."""
import csv,os,sys,hashlib,time,json,math
from pathlib import Path
from playwright.sync_api import sync_playwright
here=Path(__file__).resolve().parent
os.chdir(here/'local-kit')
target=Path("Thessaloniki-Aristotelous-03.html").resolve()
with sync_playwright() as pw:
 for mode,w,h in [('desktop',1440,860),('mobile',390,844),('fallback',360,780)]:
    if len(sys.argv)>1 and mode not in sys.argv:continue
    gpu=mode!='fallback'
    br=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),headless=True,args=(['--use-angle=swiftshader','--enable-unsafe-swiftshader'] if gpu else ['--disable-webgl']))
    p=br.new_page(offline=True,viewport={'width':w,'height':h},is_mobile=w<600,has_touch=w<600)
    errors=[];web=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('console',lambda e:errors.append(e.text[:400]) if e.type=='error' else None)
    p.on('request',lambda e:web.append(e.url[:80]) if e.url.startswith('http') else None)
    p.set_default_timeout(22000)
    t0=time.perf_counter()
    p.goto(target.as_uri()+'#test')
    p.wait_for_function('window.probe && probe.square.ready && document.getElementById("loading").hidden')
    print(mode, 'start')
    def js(expr):return p.evaluate(expr)
    def snap(k):
        p.wait_for_timeout(210)
        pic=p.screenshot(type='jpeg',quality=89,path=f'{mode}-{k}.jpg')
        assert len(pic)>7000
        return hashlib.sha256(pic).hexdigest()
    def click(s):
        el=p.locator(s)
        if w<600:el.tap()
        else:el.click()
    snap('start')
    print('wall time to screenshot',round(time.perf_counter()-t0,2))
    info=js('''()=>{let {square:s,g,B,vertexCount,coarseCount}=probe,d=s.d;let area=r=>Math.abs(r.reduce((a,[x,y],i)=>{let [u,v]=r[(i+1)%r.length];return a+x*v-y*u},0))/2;return {hardware:!!s.hardware,webglError:g?.getError()||0,buildings:B.length,owners:d.byOwner.size,visible:d.geo.count,peaks:Object.fromEntries(d.peaks),green:d.park.length,area:area(d.ground[0])-d.ground.slice(1).map(area).reduce((a,b)=>a+b),photo:d.status,marble:d.photo.marble.length,arcades:[d.geo.fronts.olympion.bays,d.geo.fronts.electra.bays],vertexCount,coarseCount,heapMiB:performance.memory?.usedJSHeapSize/1048576,dpr:devicePixelRatio}}''')
    print(info)
    assert info['hardware']==gpu and info['buildings']==27440 and info['visible']==info['owners']==69
    assert info['photo']=={'olympion':339,'electra':119} and info['green']==16 and abs(info['area']-7542.98759)<.00001
    assert info['arcades']==[9,10] and info['marble']==90
    assert js("document.documentElement.scrollWidth")==w and not p.locator('#about').is_visible()
    assert js("Array.from(document.querySelectorAll('#topBar button')).every(b=>b.getBoundingClientRect().right<=innerWidth+.01)")
    assert js("probe.square.photo.size===1 && probe.square.photo.has('olympion')")
    assert js("probe.square.pose==='aerial'")
    click('#checkOpen')
    for key in ['seafront','west','curves','east','P065','olympion','electra']:
        click('[data-frame="'+key+'"]')
        p.wait_for_function('document.getElementById("actual").complete && document.getElementById("actual").naturalWidth>0')
        assert js("document.getElementById('reconstruction').getContext('2d').getImageData(1,1,1,1).data[3]===255")
        if key in ['west','east','curves']:
            assert js('''()=>{const el=s=>document.getElementById(s),r=el("board").getBoundingClientRect(),c=el("reconstruction"),a=el("actual").getBoundingClientRect();
            const [x,y,w,h]=({west:[88,809,501,423],east:[1412,791,515,427],curves:[674,687,674,269]})[document.querySelector('[data-frame][aria-pressed=true]').dataset.frame];
            return c.width===w && c.height===h && Math.abs(r.width/r.height-w/h)<.002 && Math.abs((r.x-a.x)*2048/a.width-x)<.25 && Math.abs((r.y-a.y)*1536/a.height-y)<.25 && r.left>=0 && r.right<=innerWidth}''')
            snap('crop-'+key)
            click('#allModel'); assert js('document.getElementById("divider").value==="0"')
            click('#allPhoto'); assert js('document.getElementById("divider").value==="100"')
    click('#checkClose')
    click('[data-spot=statue]');assert js("probe.square.pose==='statue'")
    snap('statue')
    click('[data-spot=street]');assert js("probe.square.pose==='street'")
    snap('street')
    p.keyboard.down('w')
    js("()=>new Promise(r=>{let k=0;function bump(){if(++k>4)r();else requestAnimationFrame(bump)}bump()})")
    p.keyboard.up('w')
    assert js("probe.square.cam.x > -23")
    click('#homeCam')
    for s in ['olympion','electra','arcade','aerial']:
        click('[data-spot="'+s+'"]')
        assert js("probe.square.pose")==s
        if s in ['olympion','electra','arcade']:
            key='electra' if s=='arcade' else s
            initial=js('JSON.stringify(probe.square.cam)')
            before=snap(s+'-a')
            click('[data-img="'+key+'"]')
            after=snap(s+'-b')
            assert before!=after and js('JSON.stringify(probe.square.cam)')==initial
            click('[data-img="'+key+'"]')
        if s=='arcade':
            click('#reference')
            for ref in ['P067','P072','P070']:
                click('[data-ref='+ref+']')
                p.wait_for_function("document.getElementById('shot').naturalWidth>0")
                assert 'commons.wikimedia.org' in p.locator('#author').get_attribute('href')
            click('#closeRefs')
            click('#full');assert not p.locator('#topBar').is_visible()
            click('#full');assert p.locator('#topBar').is_visible()
        if s=='aerial':snap(s)
    click('#leave')
    assert not js('probe.square.mode')
    upgraded=snap('district')
    view=js("JSON.stringify(probe.view())")
    click('#compare');original=snap('original')
    print('camera',view,js("JSON.stringify(probe.view())"))
    assert js('probe.square.previous') and js("JSON.stringify(probe.view())")==view and upgraded!=original
    click('#compare')
    for name,x,z,ht in [('Ολύμπιον',75.4,-83.7,28),('Ηλέκτρα Παλάς',10.3,-130.7,24)]:
        xy=js(f"""()=>{{let [x,y]=probe.project({x},{z},{ht});return [x,y+probe.cv.getBoundingClientRect().top]}}""")
        if w<600:p.touchscreen.tap(*xy)
        else:p.mouse.click(*xy)
        print(name,xy,p.locator('#building').inner_text())
        assert name==p.locator('#building').inner_text()
        click('#hide')
    for k in ['all','center','ano','tria','square']:click('[data-p='+k+']')
    click('#enter');assert js('probe.square.mode')
    click('#larger');click('#smaller');click('#info')
    assert p.locator('#about').is_visible()
    click('#dismiss')
    assert js('!probe.g || probe.g.getError()===0')
    print("errors, network requests",errors,web)
    assert not errors and not web
    (Path('qa-'+mode+'.json')).write_text(json.dumps({**info,'test':mode,'width':w,'height':h,'externalRequests':web,'errors':errors,'sha256':hashlib.sha256(target.read_bytes()).hexdigest()},indent=2))
    br.close()
    print(mode,'OK')
