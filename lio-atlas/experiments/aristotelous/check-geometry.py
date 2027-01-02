"""Cross-check extraction, local transform and the new city triangle ledger offline."""
from pathlib import Path
import math, json, os,csv,hashlib
import pyproj,shapely
from collections import defaultdict
from shapely.geometry import Polygon
import struct
os.chdir(Path(__file__).resolve().parent/'local-kit')
def read_csv(p):
 with open(p, encoding='utf8') as fp:return list(csv.DictReader(fp))
def digest(path):return hashlib.sha256(Path(path).read_bytes()).hexdigest()
raw=json.loads(Path("square_building_footprints.geojson").read_bytes())['features']
all_shapes={f['properties']['osm_id']:Polygon(*[f['geometry']['coordinates'][0],f['geometry']['coordinates'][1:]]) for f in raw}
main={f['properties']['osm_id'] for f in raw if f['properties'].get('building')}
parts=set(all_shapes)-main
assert all(all_shapes['w52347692'].covers(all_shapes[k]) for k in parts)
assert len(main)==69 and len(parts)==2
match=read_csv('check-square.csv')
assert {m['osm_id'] for m in match}==main
orig=read_csv('triangles.csv')
mapping=read_csv('triangles-aristo.csv')
glb=Path('city-aristo.glb').read_bytes()
length=struct.unpack_from('<I',glb,12)[0]
model=json.loads(glb[20:20+length])
bounds=defaultdict(list)
indices=[set(),set()]
end=0
for r in mapping:
 m,p=int(r['mesh']),int(r['primitive'])
 if r['id']!='public':indices[m].add(r['id'])
 assert int(r['global_first_triangle'])==end
 end+=int(r['triangle_count'])
 bounds[m,p].append((int(r['first_triangle']),int(r['triangle_count'])))
 assert float(r['min_y_m'])>=0
for m,mesh in enumerate(model['meshes']):
 for p,prim in enumerate(mesh['primitives']):
  n=0
  for i,t in bounds[m,p]:
   assert i==n
   n+=t
  assert n*3==model['accessors'][prim['indices']]['count']
assert len(indices[0])==27371 and indices[1]=={b['eubucco_id'] for b in match}
assert indices[0].isdisjoint(indices[1]) and indices[0]|indices[1]=={r['id'] for r in orig}
assert not any('photo' in m['name'] for m in model['materials'])
xy=pyproj.Transformer.from_crs(4326,32634,always_xy=True).transform
lat=40.63234;lng=22.94091
rad=math.pi/180;d=1-.00669438*math.sin(lat*rad)**2
east=rad*6378137*math.cos(lat*rad)/math.sqrt(d);north=rad*6335439.33/d**1.5
def diff(l,t):
 a,b=xy(l,t);x,y=(l-lng)*east,(t-lat)*north
 return math.hypot((a-664150)-(-7.99531246+.99968824*x-.02206129*y),(4499718-b)-(-37.45351096-.02206135*x-.99968824*y))
err=[diff(*p) for k in main for p in all_shapes[k].exterior.coords]
paving=json.loads(Path('square_ground.geojson').read_bytes())['geometry']['coordinates']
poly=Polygon(paving[0],paving[1:])
assert poly.is_valid and len(poly.interiors)==16
assert max(err)<.02
rep=dict(projection_check='UTM vs local affine transform only. No absolute survey.',max_projection_difference_m=max(err),num_points=len(err),paving_utm_m2=shapely.transform(poly,xy,interleaved=False).area,paving_ENU_m2=poly.area*east*north,grass_rings=len(poly.interiors),base=len(indices[0]),new=len(indices[1]),duplicated_ids=len(indices[0]&indices[1]),omitted_parts=sorted(parts), min_iou=min(float(r['iou']) for r in match),triangles=end,glb_sha256=digest('city-aristo.glb'),html_sha256=digest('Thessaloniki-Aristotelous-03.html'))
print(rep)
Path('audit-aristo.json').write_text(json.dumps(rep,indent=2))
