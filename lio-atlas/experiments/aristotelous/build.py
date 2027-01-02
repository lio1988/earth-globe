"""Private offline build. Keep inputs in local-kit outside of any public bundle."""
from pathlib import Path
import base64,csv,hashlib,json,os,shutil,subprocess
here=Path(__file__).resolve().parent
os.chdir(here)
kit=Path("local-kit")
def raw(name):
    return (kit/name).read_bytes()
def read(name):
    return Path(name).read_text(encoding="utf-8")
def json_safe(obj):
    return json.dumps(obj,ensure_ascii=False,separators=(',',':'),allow_nan=False).replace('<','\\u003c')
city=raw('Thessaloniki-3D.html').decode()
text=city.split('<script id="data" type="application/octet-stream">',1)[1].split('</script>',1)[0]
rows=json.loads(text)['buildings']
links=list(csv.DictReader(raw('check-square.csv').decode().splitlines()))
assert len(rows)==len(set(r[0] for r in rows))==27440
assert len(links)==len(set(r['osm_id'] for r in links))==len(set(r['eubucco_id'] for r in links))==69
assert min(float(r['iou']) for r in links)>.98
links={r['osm_id']:r['eubucco_id'] for r in links}
fp=json.loads(raw('square_building_footprints.geojson'))
assert set(links)=={f['properties']['osm_id'] for f in fp['features'] if f['properties'].get('building')}
details=dict(footprints=fp,ground=json.loads(raw('square_ground.geojson')),surface=json.loads(raw('surface.json')),links=links,
    photos={k:"data:image/jpeg;base64,"+base64.b64encode(raw(k+'1.jpg')).decode() for k in ['olympion','electra']})
details['refs']=json.loads(raw('refs.json'))
for key,entry in details['refs'].items():
    assert key in ('P067','P070','P072') and entry['url'].startswith('https://commons.wikimedia.org/wiki/')
    entry['src']='data:image/jpeg;base64,'+base64.b64encode(raw(key+'.jpg')).decode()
details['views']={k:"data:image/"+("jpeg" if ext=="jpg" else ext)+";base64,"+base64.b64encode(raw(k+'.'+ext)).decode() for k,ext in [('olympion','jpg'),('electra','jpg'),('seafront','webp'),('P065','jpg')]}
tool=os.environ.get('ESBUILD') or shutil.which('esbuild') or 'esbuild'
code=subprocess.check_output([tool,'viewer.js','--bundle','--platform=browser','--format=iife','--target=es2020','--charset=utf8','--legal-comments=none'],text=True,encoding="utf-8")
html=read('view.tpl').replace('__DATA__',text).replace('__PASS4__',json_safe(details)).replace('__CSS__',read('square.css')).replace('__LICENSE__',read('../../LICENSE')).replace('__CODE__',code.replace('</script','<\\/script'))
out=kit/'Thessaloniki-Aristotelous-03.html'
out.write_text(html,encoding='utf-8')
print(out, out.stat().st_size, hashlib.sha256(out.read_bytes()).hexdigest())
