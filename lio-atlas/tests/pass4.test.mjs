import test from 'node:test';
import assert from 'node:assert/strict';
import {offlineSquare,registeredFaces,combine} from '../street/pass4.js';
import {sites} from '../street/geo.js';
import {geometry} from '../street/model.js';
import {withOutlines} from '../street/outlines.js';

const {olympion:wall}=geometry(sites.square,withOutlines([]),{ground:()=>9}).fronts;
// Synthetic points in one supported bay. No survey or private pictures needed.
const sample={uv:[[1490,823],[1507,832],[1482,870]],faces:[[0,1,2]],distances:[.3,1,2],checks:[]};
test('Pass 4 clips to the two upper rows and preserves the curved wall and image bounds',()=>{
  const {faces,kept}=registeredFaces(wall,sample);
  assert.deepEqual(kept,[0]);assert.ok(faces.length>=1);
  for(const f of faces){
    assert.deepEqual(f.pts[2],f.pts[3]);
    assert.ok(f.uv.flat().every(v=>v>0&&v<1));
    for(const [x,y,z] of f.pts){
      assert.ok(z>=wall.bottom+wall.step-1e-8&&z<=wall.top+1e-8);
      assert.ok(Math.hypot(x-72,y-54)<6);
    }
  }
});
test('reject a full triangle if one vertex is too distant or third-view evidence conflicts',()=>{
  for(const patch of [{distances:[.2,4.01,1]},{distances:[.2,NaN,1]},{checks:[[0,0,0,0,0,8.1]]}]){
    assert.equal(registeredFaces(wall,{...sample,...patch}).faces.length,0);
  }
  assert.equal(registeredFaces(wall,{...sample,uv:[[1510,919],[1500,930],[1600,928]]}).faces.length,0);
});
test('no corner or arcade is invented outside image support',()=>{
  for(const uv of [[[1830,820],[1832,841],[1888,832]],[[1440,1010],[1480,1000],[1510,1000]]]){
    assert.equal(registeredFaces(wall,{...sample,uv}).faces.length,0);
  }
});
test('archive override, manual photo and Pass 4 never double up on a front',()=>{
  const original=[{front:'olympion'},{front:'electra'},{tex:'ground'}],photos=new Map();
  const keys=new Set(['olympion']),layer={keys,models:{olympion:{model:['day']},electra:{model:['test']}}};
  assert.equal(combine({original,photos}),original);
  assert.deepEqual(combine({original,photos},layer),[...original,'day']);
  photos.set('olympion',['manual']);
  assert.deepEqual(combine({original,photos},layer),[original[1],original[2],'manual']);
  keys.add('electra');
  assert.deepEqual(combine({original,photos},layer),[original[1],original[2],'manual','test']);
  photos.clear();keys.clear();assert.deepEqual(combine({original,photos},layer),original);
  assert.equal(original.length,3);
});
test('the offline square refuses accidental cross-site or partial snapshots',()=>{
  assert.throws(()=>offlineSquare({features:[]},{origin_lonlat:sites.square.center}));
  assert.throws(()=>offlineSquare({features:Array(71)},{origin_lonlat:[0,0]}));
});

import {streetReference} from '../street/pass4.js';
import {project} from '../street/reference.js';
test('the separate Mapillary visual fit keeps the nine middle windows in order and in frame',()=>{
  const marked=[[1063,324],[1126,323],[1191,324],[1262,322],[1329,319],[1398,313],[1465,302],[1534,296],[1596,283]];
  for(const [width,height] of [[1920,956],[1363,936],[390,844]]){
    const cam=streetReference(width/height);let last=-1;
    const squared=marked.map(([a,b],i)=>{
      const p=[...wall.bayPoint(i+.5),wall.bottom+1.46*wall.step];
      const [x,y]=project(p,{cam,width,height,ground:()=>wall.floor});
      assert.ok(x>last&&x<width&&y>0&&y<height);last=x;
      return (x-a)**2+(y-b)**2;
    });
    if(width===1920)assert.ok(Math.sqrt(squared.reduce((a,b)=>a+b)/squared.length)<8);
  }
});
