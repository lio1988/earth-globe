import test from 'node:test';
import assert from 'node:assert/strict';
import {sites,obstructed} from '../street/geo.js';
import {geometry} from '../street/model.js';
import {withOutlines} from '../street/outlines.js';
import {findFront,viewpoint,balcony,local,xy} from '../street/plaza.js';
import {register,photoPanels} from '../street/photo.js';
import {readFile} from 'node:fs/promises';

const items=withOutlines([]);
const geo=geometry(sites.square,items,{ground:(x,y)=>.012*x+.034*y});
test('fallback preserves road geometry, does not duplicate live buildings, and keeps both bends',()=>{
  const road={name:'transportation'};
  assert.equal(withOutlines([road])[0],road);
  assert.equal(withOutlines(items),items);
  assert.equal(geo.count,2);
  assert.deepEqual(Object.keys(geo.fronts),['electra','olympion']);
  assert.ok(Math.abs(geo.fronts.electra.length-33.19)<.1);
  assert.ok(Math.abs(geo.fronts.olympion.length-40.24)<.1);
  assert.equal(geo.fronts.electra.bays,10);
  assert.equal(geo.fronts.olympion.bays,9);
});
test('fronts stay registered across the start of an OSM ring and reject the wrong side',()=>{
  for(const item of items){
    const ring=item.rings[0],front=findFront(ring);
    assert.ok(!findFront(ring.toReversed()));
    for(let i=0;i<ring.length;i++){
      const other=findFront(ring.slice(i).concat(ring.slice(0,i)));
      assert.equal(other.key,front.key);
      assert.deepEqual(other.point(2.5),front.point(2.5));
    }
    const a=local(front.point(0)),b=local(front.point(front.bays));
    assert.ok(a[0]<b[0]);
    assert.ok(Math.hypot(...xy(...a).map((v,i)=>v-front.point(0)[i]))<1e-8);
  }
  assert.equal(findFront([[0,1],[0,2],[1,2],[2,1],[1,1]]),undefined);
});
test('balcony counts and locations follow the two individual fronts',()=>{
  const bays=(key,row)=>Array.from({length:geo.fronts[key].bays},(_,i)=>i+1).filter(n=>balcony(key,row,n));
  for(const row of [1,2])assert.deepEqual(bays('electra',row),[2,3,4,5,6,7,8,9]);
  assert.deepEqual(bays('electra',0),[]);
  assert.deepEqual(bays('olympion',0),[3,5,7]);
  assert.deepEqual(bays('olympion',1),[1,2,4,5,6,8,9]);
  // Some arches cross two tangents. Count full UV widths, not mesh pieces.
  for(const [tex,count] of [['blindArch',9],['loggia',10]]){
    const tiles=geo.faces.filter(f=>f.front==='electra'&&f.tex===tex);
    assert.equal(tiles.reduce((sum,f)=>sum+f.uv[1][0]-f.uv[0][0],0),count);
  }
  for(const t of ['hotelSign','cinemaSign']){
    const signs=geo.faces.filter(f=>f.tex===t);
    assert.ok(signs.length>1);
    assert.equal(signs[0].uv[0][0],0);
    assert.equal(signs.at(-1).uv[1][0],1);
  }
});
test('street cameras look toward the selected curve, clear of mapped walls, on both screens',()=>{
  for(const front of Object.values(geo.fronts))for(const aspect of [390/844,1363/936]){
    const cam=viewpoint(front,aspect),[x,y]=front.point(front.bays/2);
    assert.equal(cam.eye,1.7);
    assert.equal(obstructed(cam.x,cam.y,geo.walls),false);
    assert.ok(Math.abs(cam.heading-Math.atan2(x-cam.x,y-cam.y)*180/Math.PI)<1e-6);
  }
  for(const f of geo.faces)assert.ok(f.pts.flat().concat(f.uv.flat(),f.light).every(Number.isFinite));
});
const points=[[.12,.15],[.5,.22],[.88,.15],[.12,.68],[.5,.69],[.88,.68]];
test('photo strip passes through all six anchors, joins without gaps and rejects folds',()=>{
  for(const i of [0,1,2,3,4,5])assert.deepEqual(register(points,(i%3)*.5,i>2?1:0),points[i]);
  for(const front of Object.values(geo.fronts)){
    const panels=photoPanels(front,points);
    assert.equal(panels.length,front.bays*2);
    for(let i=1;i<panels.length;i++){
      assert.deepEqual(panels[i].pts[0],panels[i-1].pts[1]);
      assert.deepEqual(panels[i].uv[3],panels[i-1].uv[2]);
    }
    assert.equal(photoPanels(front,points.map(([x,y])=>[1-x,y])),null);
    assert.equal(photoPanels(front,points.map(()=>[.5,.5])),null);
    assert.equal(photoPanels(front,points.map(([x,y])=>[x+1,y])),null);
    assert.ok(geo.faces.some(f=>f.front===front.key));
  }
});
test('photo tool has no transport or persistent storage API',async()=>{
  const text=await readFile(new URL('../street/photo.js',import.meta.url),'utf8');
  assert.doesNotMatch(text,/fetch\(|XMLHttpRequest|sendBeacon|\.src\s*=|localStorage|indexedDB|sessionStorage|WebSocket/);
});
