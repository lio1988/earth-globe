"""One read-only audit. No app data changes. Paths IN and OUT must be disjoint.
Sources: EUBUCCO 0.2 (OSM contributors and Microsoft, ODbL 1.0), OSM corridor,
Pass4, OpenFreeMap/OpenMapTiles. See the accompanying attribution and input files.
"""
from pathlib import Path
from collections import Counter,defaultdict
import csv,hashlib,json,math,os
import numpy as np
import pyarrow.parquet as pq
import shapely as s
from shapely.geometry import shape,Point,LineString,box,mapping
from pyproj import Transformer

I=Path(os.environ['IN']).resolve()
O=Path(os.environ['OUT']).resolve()
assert I!=O
O.mkdir(exist_ok=True,parents=True)
def load(p):return json.loads((I/p).read_bytes())
def save(p,obj):(O/p).write_text(json.dumps(obj,ensure_ascii=False,allow_nan=False,separators=(',',':')),encoding='utf-8')
def table(p,header,rows):
 with open(O/p,'w',encoding='utf-8',newline='') as h:
  w=csv.writer(h); w.writerow(header.split());w.writerows(rows)
def read_data(name,cols):
 t=pq.read_table(I/name,columns=cols)
 assert json.loads(t.schema.metadata[b'geo'])['columns']['geometry']['crs']['id']['code']==3035
 return t
def project(g,src=4326):
 return s.transform(g,tr[src].transform,interleaved=False)
tr={k:Transformer.from_crs(k,32634,always_xy=True) for k in (4326,3035)}
def shp(f):return project(shape(f['geometry']))
D=250
def key(i,j):return f'34N-{i}-{j}'
def tile(p):return key(math.floor(p.x/D),math.floor(p.y/D))
A=read_data('areas.parquet',['city_id','geometry'])
assert set(A['city_id'].to_pylist())=={'EL07010100','EL07010201'}
region=project(s.union_all(s.from_wkb(A['geometry'])),3035)
assert region.is_valid
T=read_data('subset.parquet',['id','height_source','height','geometry','geometry_source','height_confidence_lower','height_confidence_upper'])
ids=T['id'].to_pylist(); ht=T['height'].to_pylist();src=T['height_source'].to_pylist()
orig=T['geometry_source'].to_pylist()
lo=T['height_confidence_lower'].to_pylist();hi=T['height_confidence_upper'].to_pylist()
B=project(s.from_wkb(T['geometry']),3035)
assert s.is_valid(B).all() and len(set(ids))==len(ids)==27440
minx,miny,maxx,maxy=region.bounds
cells={};boxes=[]
for i in range(math.floor(minx/D),math.ceil(maxx/D)):
 for j in range(math.floor(miny/D),math.ceil(maxy/D)):
  b=box(i*D,j*D,(i+1)*D,(j+1)*D)
  a=b.intersection(region).area
  if a<=0:continue
  boxes.append(b);cells[key(i,j)]=dict(x=i,y=j,zone=round(a,2),parent='500m-'+key(i//2,j//2),n=0,own=0,tagged=0,detail=0,source={})
keys=list(cells);boxes=np.array(boxes)
coverage=s.union_all(boxes)
gap=region.difference(coverage).area
overlap=s.area(boxes).sum()-coverage.area
assert gap<1e-5 and abs(overlap)<1e-5 and abs(sum(b.intersection(region).area for b in boxes)-region.area)<1e-4
tree=s.STRtree(boxes)
bi,ci=tree.query(B,predicate='intersects')
area=s.area(s.intersection(B[bi],boxes[ci]))
refs=defaultdict(list)
for i,j,a in zip(bi,ci,area):
 if a>0: refs[int(i)].append((float(a),keys[j]))
err=max(abs(sum(v for v,k in refs[i])-g.area) for i,g in enumerate(B))
assert len(refs)==len(B) and err<1e-5
detail={x['eubucco_id']:x['osm_id'] for x in csv.DictReader((I/'check-square.csv').read_text().splitlines())}
assert len(detail)==69 and set(detail)<=set(ids)
inventory=[]
for i,id in enumerate(ids):
 touch=sorted(refs[i],key=lambda t:(-t[0],t[1]))
 own=touch[0][1]
 cells[own]['own']+=1
 for a,k in touch:
  c=cells[k];c['n']+=1;c['detail']+=int(id in detail);c['tagged']+=int(src[i]=='osm')
 inventory.append([id,own,' '.join(k for a,k in touch),orig[i],src[i],ht[i],lo[i],hi[i],detail.get(id,'')])
assert sum(c['own'] for c in cells.values())==len(ids)
table('owners.csv','id owner references geometry_source height_source metres lower upper pass4_osm_id',inventory)
admin=dict(crs='EPSG:32634',step_m=D,origin=[0,0],area_m2=round(region.area,4),cells=len(keys),
           parents=len(set(c['parent'] for c in cells.values())),empty_cells=sum(c['n']==0 for c in cells.values()),
           uncovered_m2=gap,grid_overlap_m2=overlap,unique_ids=len(ids),refs=sum(c['n'] for c in cells.values()),
           crosses=sum(len(v)>1 for v in refs.values()),max_area_error_m2=err,heights=Counter(src),
           footprints=Counter(orig),past_boundary=int((~s.covers(region,B)).sum()))
# Distinguish input overlaps from any made by tiling.
p,q=s.STRtree(B).query(B,predicate='intersects')
ok=p<q
p,q=p[ok],q[ok]
shared=s.area(s.intersection(B[p],B[q]))
collisions=[(ids[a],ids[b],round(v,5)) for a,b,v in zip(p,q,shared) if v>.01]
table('input-overlap.csv','id_a id_b shared_m2',collisions)
admin['input_overlap_pairs_above_0_01m2']=len(collisions)
ground=shp(load('square_ground.geojson'))
pieces={keys[i]:ground.intersection(boxes[i]) for i in tree.query(ground,predicate='intersects')}
assert abs(sum(t.area for t in pieces.values())-ground.area)<1e-5
assert s.union_all(list(pieces.values())).symmetric_difference(ground).area<1e-5
admin['input_overlap_pairs_above_1m2']=int((shared>1).sum())
admin['input_overlap_pairs_above_10m2']=int((shared>10).sum())
admin['square_m2']=round(ground.area,4)
admin['square_pieces_m2']={k:round(p.area,4) for k,p in pieces.items()}
admin['holes']=len(ground.interiors)
# Check every corridor file before comparing by stable ID. A GeoJSON file
# can parse successfully while some of its geometries self-intersect.
sums={}
for line in (I/'SHA256SUMS.txt').read_text().splitlines():
 expected,path=line.split()
 assert path.startswith('data/osm-') and '..' not in path
 assert hashlib.sha256((I/path).read_bytes()).hexdigest()==expected
 sums[path]=expected
meta=load('data/osm-meta.json');assert len(sums)==len(meta['counts'])==9
allids=defaultdict(list);invalid={};G={};layers={};unassigned={};catalog=[]
for kind,count in meta['counts'].items():
 name='data/osm-'+kind+'.geojson'
 assert name in sums
 features=load(name)['features']
 assert len(features)==len(set(f['id'] for f in features))==count
 layers[kind]=[]
 outside=0
 for f in features:
  identity=f['id'];pr=f['properties'];g=shp(f)
  assert pr['licence']=='ODbL-1.0' and pr['source_id']==identity
  allids[identity].append(kind)
  if not g.is_valid or g.is_empty:
   invalid[identity]=s.is_valid_reason(g)
   continue
  if kind=='building':G[identity]=(g,pr)
  if identity=='n292160693':node=g
  if g.geom_type=='Point':
   ks=[tile(g)] if tile(g) in cells else []
  else:
   ks=sorted(keys[i] for i in tree.query(g,predicate='intersects') if (g.intersection(boxes[i]).area if 'Polygon' in g.geom_type else g.intersection(boxes[i]).length)>0)
  for k in ks:
   m=cells[k]['source']
   m[kind]=m.get(kind,0)+1
  if not ks:outside+=1
  catalog.append([kind,identity,' '.join(ks)])
  if kind!='poi' and ks:layers[kind].append(g)
 unassigned[kind]=outside
table('corridor-references.csv','layer id references',catalog)
cross={i:v for i,v in allids.items() if len(v)>1}
table('corridor-common.csv','id layers',[(i,' '.join(v)) for i,v in cross.items()])
statue=project(Point(load('plan03.json')['estimated_monument_lon_lat']))
def offset(p):return [round(p.x,2),round(p.y,2)]
def height_kind(pr):return pr['height_kind'] if pr.get('height_m') is not None else 'absent'
hist=Counter(height_kind(f['properties']) for f in load('data/osm-building.geojson')['features'])
plaza=load('square_building_footprints.geojson')['features']
pairs=[];missing=[];conflicts=[];sharedH=0
for f in plaza:
 pr=f['properties'];id=pr['osm_id'];p0=shp(f)
 if not pr.get('building'):continue
 if id not in G:missing.append(id);continue
 geo,attr=G[id];iou=geo.intersection(p0).area/geo.union(p0).area
 ht1=pr.get('height');ht2=attr.get('height_m');kind=height_kind(attr)
 pairs.append([id,round(iou,8),round(p0.hausdorff_distance(geo),4),ht1,ht2,kind])
 if ht1 and kind=='recorded':
  sharedH+=1
  if abs(float(ht1)-ht2)>.01:conflicts.append(id)
table('pass4-corridor.csv','osm_id iou hausdorff_m pass4_tag_m corridor_m corridor_type',pairs)
# Only flag possible upgrades. Each candidate must have high overlap,
# a unique peer in both directions and a recorded OSM height.
names=list(G);ag=np.array([G[id][0] for id in names])
ii,jj=s.STRtree(B).query(ag,predicate='intersects')
a=s.area(s.intersection(ag[ii],B[jj]))
iou=a/(s.area(ag[ii])+s.area(B[jj])-a)
ok=iou>=.90
ci,cj=Counter(ii[ok]),Counter(jj[ok]);near=[]
for i,j,v in zip(ii[ok],jj[ok],iou[ok]):
 if ci[i]!=1 or cj[j]!=1:continue
 id=names[i];pr=G[id][1]
 tag=height_kind(pr)
 status='estimated-or-missing'
 if tag=='recorded':
  status='review-new-height' if src[j]!='osm' else ('disagreement' if abs(pr['height_m']-ht[j])>.01 else 'same-tag')
 near.append([id,ids[j],round(v,6),orig[j],ht[j],src[j],pr.get('height_m'),tag,status])
table('corridor-eubucco.csv','osm_id eubucco_id iou geom_source eb_m eb_type osm_m osm_type status',near)
diagnostic=dict(source=meta['osm_base'],counts=meta['counts'],valid_hashes=len(sums),invalid=invalid,
  outside_grid=unassigned,layer_duplicates=len(cross),heights=hist,usable_buildings=len(G),
  pass4_pairs=len(pairs),pass4_missing=missing,min_iou=min(row[1] for row in pairs),max_hausdorff_m=max(row[2] for row in pairs),
  comparable_height_tags=sharedH,conflicting_tags=conflicts,aristotelous_in_square_layer=any(f['id']=='r16837073' for f in load('data/osm-square.geojson')['features']),
  municipal_matches=len(near),municipal_comparison=Counter(t[-1] for t in near),
  statue=dict(model=offset(statue),osm=offset(node),east_m=round(node.x-statue.x,3),north_m=round(node.y-statue.y,3),distance_m=round(node.distance(statue),3)))
for name,point in [('model',statue),('osm',node)]:
 diagnostic['statue'][name+'_on_pavement']=bool(ground.covers(point))
 diagnostic['statue'][name+'_grass_index']=next((i+1 for i,g in enumerate(ground.interiors) if s.Polygon(g).covers(point)),None)
 diagnostic['statue'][name+'_boundary_m']=round(point.distance(ground.boundary),3)
record={'grid':admin,'corridor':diagnostic}
save('audit.json',record)
print(json.dumps(record,indent=2,ensure_ascii=False))
table('grid-32634.csv','key west south east north area_in_scope_m2 owners references',[(k,*b.bounds,cells[k]['zone'],cells[k]['own'],cells[k]['n']) for k,b in zip(keys,boxes)])
ll=Transformer.from_crs(32634,4326,always_xy=True)
save('grid.geojson',dict(type='FeatureCollection',features=[dict(type='Feature',id=k,geometry=mapping(s.transform(b,ll.transform,interleaved=False)),properties=dict(cell=k,**{j:v for j,v in cells[k].items() if j!='source'})) for k,b in zip(keys,boxes)]))
# Visual display only. All spatial QA above uses full-precision UTM.
def lines(g):
 if hasattr(g,'geoms'):return sum((lines(t) for t in g.geoms),[])
 if g.geom_type=='Polygon':return [s.get_coordinates(r).round(2).ravel().tolist() for r in [g.exterior,*g.interiors]]
 if g.geom_type=='Point':return []
 return [s.get_coordinates(g).round(2).ravel().tolist()]
sites={k:offset(project(Point(x))) for k,x in dict(square=[22.94091,40.63234],tower=[22.94838,40.62633],rotunda=[22.95291,40.63331]).items()}
vis=dict(cells=cells,outline=lines(region),stats=record,sites=sites,square=lines(ground),
 layers={k:[lines(g) for g in v] for k,v in layers.items() if k!='poi'})
save('view.json',vis)
