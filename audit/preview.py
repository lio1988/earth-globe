from pathlib import Path
import json,os
from shapely import from_wkb,get_coordinates,transform
from pyproj import Transformer
import pyarrow.parquet as pq
I,O=Path(os.environ['IN']),Path(os.environ['OUT'])
data=json.loads((O/'view.json').read_bytes())
data['cameras']=json.loads((O/'cameras.json').read_bytes())['poses']
data['perf']=json.loads((O/'perf.json').read_bytes())['summary']
utm=Transformer.from_crs(4326,32634,always_xy=True)
for p in data['cameras']:p['xy']=utm.transform(*p['lonLat'])
ctx=json.loads((I/'context.json').read_bytes())
def line(row):
 return [664150+x if i%2==0 else 4499718-x for i,x in enumerate(row)]
data['sea']=[line(r) for g in ctx['sea'] for r in g]
data['roads']=[line(r) for r in ctx['roads']]
b=pq.read_table(I/'subset.parquet',columns=['geometry','height_source'])
shapes=transform(from_wkb(b['geometry']),Transformer.from_crs(3035,32634,always_xy=True).transform,interleaved=False)
data['city']=[ [int(tag=='osm')]+[get_coordinates(r).round(1).ravel().tolist() for r in [g.exterior,*g.interiors]] for g,tag in zip(shapes,b['height_source'].to_pylist()) ]
text=Path('preview.tpl').read_text(encoding='utf-8')
(O/'World-Mirror-Grid-03.html').write_text(text.replace('%%DATA%%',json.dumps(data,ensure_ascii=False,separators=(',',':'),allow_nan=False).replace('<','\\u003c')),encoding='utf-8')
