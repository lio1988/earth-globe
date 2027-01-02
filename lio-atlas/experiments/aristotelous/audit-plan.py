"""Recheck planting centres, pavement, benches and initial eye point against the supplied lawn plan."""
from pathlib import Path
import subprocess,json
from math import *
from shapely.geometry import Polygon, Point,box
from shapely.ops import unary_union
here=Path(__file__).parent.resolve()
js="""import {trees,benches} from './landscape.js';
import {axis,plaza} from '../../street/plaza.js';
import {frame,sites} from '../../street/geo.js';
import {shot} from './framing.js';
import {pedestal} from './monument.js';
import fs from 'node:fs';
const w=frame(sites.square.center),cam=shot('street',2);
const uv=([x,y])=>[x*Math.cos(axis)-y*Math.sin(axis),x*Math.sin(axis)+y*Math.cos(axis)];
const rings=JSON.parse(fs.readFileSync('local-kit/square_ground.geojson')).geometry.coordinates.map(r=>r.map(ll=>uv(w.xy(ll))));
console.log(JSON.stringify({trees,benches,rings,eye:uv([cam.x,cam.y]),pedestal:w.ll(plaza(...pedestal))}));"""
data=json.loads(subprocess.check_output(['node','--input-type=module','-e',js],cwd=here))
rings=data['rings']
grass=unary_union([Polygon(r) for r in rings[1:]])
pavement=Polygon(rings[0],rings[1:])
def stats(trees,benches):
 return dict(tree_centres_in_grass=sum(grass.contains(Point(x,y)) for x,y,*_ in trees),
   trees=len(trees),benches_on_pavement=sum(pavement.covers(box(x-.32,y-1.2,x+.32,y+1.2)) for x,y in benches),benches=len(benches))
before=stats([(x,y) for x in [-28,28] for y in [-36,33,10,-16,-7,18,40,-43,28]],[(x,y+d) for x in [-23.5,23.5] for y in [-40,-16,10,35] for d in [0,5]])
after=stats(data['trees'],data['benches'])
eye=Point(*data['eye'])
report=dict(before=before,after=after,walk_start_on_pavement=pavement.contains(eye),walk_clearance_m=pavement.boundary.distance(eye),estimated_monument_lon_lat=data['pedestal'])
print(report)
(here/'local-kit/plan03.json').write_text(json.dumps(report,indent=2))
assert after['tree_centres_in_grass']==after['trees'] and after['benches_on_pavement']==after['benches'] and report['walk_start_on_pavement']
