"""Street-view silhouette diagnostic. Compare native, untextured rooflines.
Use a flat blue background for the render, not for the actual photographic reference.
Use median of nine columns at each of 17 x positions. Antennas, clouds and foliage
can bias this visual test. No adjustment of camera or geometry is performed here.
"""
from pathlib import Path
import base64, hashlib, io, json, os
import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent/'local-kit'
views={
    'olympion':[19.6758,42.1504,1.7,86.0582,12.7575,35.868,1000,670],
    'electra':[27.3554,44.1541,1.7,-5.1817,14.577,46.831,960,644]}
columns=np.arange(160,801,40)
previous={'olympion':[70,72,94,101,103,107,116,118,119,118,116,114,107,104,104,92,66],
          'electra':[78,88,98,110,120,127,133,136,136,133,130,127,122,112,102,91,110]}
def profile(frame):
    image=np.asarray(Image.open(frame).convert('RGB'),dtype=float)
    mask=image[:,:,2]-image[:,:,0]<27
    assert np.all(mask.any(axis=0)[columns])
    y=mask.argmax(axis=0)
    return np.array([int(np.median(y[x-4:x+5])) for x in columns])
def metrics(ref,values):
    delta=np.abs(ref-values)
    return dict(y=list(map(int,values)),rms_px=round(float(np.mean(delta**2)**.5),2),
                median_px=float(np.median(delta)),max_px=int(max(delta)))
def evaluate(page,file):
    page.goto(file.resolve().as_uri()+'#test')
    page.wait_for_function('window.probe && probe.square.ready')
    assert page.evaluate('!!probe.square.hardware')
    result={}
    for name,args in views.items():
        raw=page.evaluate("""([x,y,eye,heading,pitch,fov,w,h])=>{
          const {cv,square:s}=probe;
          cv.width=w;cv.height=h;
          s.hardware.street({x,y,eye,heading,pitch,fov},w,h,new Set());
          const c=document.createElement('canvas');c.width=w;c.height=h;
          const g=c.getContext('2d');g.fillStyle='#86b3d9';g.fillRect(0,0,w,h);
          g.drawImage(cv,0,0);return c.toDataURL('image/png').split(',')[1]
        }""",args)
        result[name]=profile(io.BytesIO(base64.b64decode(raw)))
    return result
with sync_playwright() as pw:
    br=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--enable-unsafe-swiftshader','--use-angle=swiftshader'])
    page=br.new_page(offline=True,viewport={'width':1440,'height':860})
    base=root/'Thessaloniki-Aristotelous-02.html'
    target=root/'Thessaloniki-Aristotelous-03.html'
    if base.exists():
        assert hashlib.sha256(base.read_bytes()).hexdigest()=='1215262d6ba6f0362bb592802bb9d48e022faa04674c9d7fa41fe3a72a8ea47f'
        previous=evaluate(page,base)
    current=evaluate(page,target)
    review={'columns':columns.tolist(),'browser':br.version,'sha256':hashlib.sha256(target.read_bytes()).hexdigest(),
            'baseline':'rendered' if base.exists() else 'cached 02 samples','camera':views}
    for name in views:
        ref=profile(root/(name+'.jpg'))
        review[name]=dict(photo=ref.tolist(),v02=metrics(ref,previous[name]),v03=metrics(ref,current[name]))
    br.close()
    print(json.dumps(review,indent=2))
