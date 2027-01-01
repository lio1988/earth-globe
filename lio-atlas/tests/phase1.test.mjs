import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {solarAltitude} from '../solar.js';
import {schedules,localDay,weatherPages} from '../city-directory.js';
import {sites,frame,obstructed} from '../street/geo.js';
import {geometry} from '../street/model.js';
import {withOutlines} from '../street/outlines.js';
import {referenceView,residual,project} from '../street/reference.js';
import {historicPanels} from '../street/compare.js';
import {anchor} from '../street/spark.js';
import {daylight,localTime,normal,illumination} from '../street/sun.js';
import {decodeCloud} from '../street/cloud.js';
import {renderer} from '../street/render.js';

const geo=geometry(sites.square,withOutlines([]),{ground:()=>14});
const {electra,olympion}=geo.fronts;
const center=sites.square.center;

test('Athens midnight and DST use local civil time independently of host time zone',()=>{
  const jan=new Date('2026-12-31T22:00Z');
  assert.equal(localDay(jan),'2027-01-01');
  assert.equal(localTime(jan),'00:00');
  assert.equal(localTime(new Date('2027-03-28T00:59Z')),'02:59');
  assert.equal(localTime(new Date('2027-03-28T01:00Z')),'04:00');
});
test('duty links expire at Greek midnight, never infer an open facility',()=>{
  const current=schedules(new Date('2027-01-31T21:59Z'));
  assert.deepEqual(current.map(d=>d.state),['unknown','month','archive']);
  assert.ok(current[1].month);
  const later=schedules(new Date('2027-01-31T22:00Z'));
  assert.equal(later[1].state,'old');assert.equal(later[1].month,null);
  assert.deepEqual(later.map(d=>new URL(d.url).hostname),['efimeries.fsth.gr','www.3ype.gr','www.4ype.gr']);
});
test('seven external weather pages do not add camera feeds or embed media',async()=>{
  assert.equal(new Set(weatherPages.map(p=>p.url)).size,7);
  for(const p of weatherPages)assert.match(p.url,/^https:\/\/(www\.meteology\.gr\/weathercams|northellaseyes\.gr\/kameres)\/[a-z-]+\/$/);
  const source=await readFile(new URL('../city-directory.js',import.meta.url),'utf8');
  assert.doesNotMatch(source,/fetch\(|iframe|<img|<video|XMLHttpRequest/);
});
test('solar vectors agree with globe, shadows point away and end below the horizon',()=>{
  for(let i=0;i<24;i++){
    const date=new Date(Date.UTC(2027,5,21,i)),s=daylight(center,date);
    assert.ok(Math.abs(s.altitude-solarAltitude(...center,date))<1e-8);
    assert.ok(Math.abs(Math.hypot(s.east,s.north,s.up)-1)<1e-10);
    if(s.up<=0)assert.equal(Math.hypot(s.dx,s.dy),0);
    else assert.ok(s.dx*s.east+s.dy*s.north<=0);
  }
  const wall=normal([[0,0,0],[1,0,0],[1,0,2]]);
  const noon=daylight(center,new Date('2027-01-01T10:30Z'));
  assert.ok(illumination(wall,noon)>illumination([0,1,0],noon));
  assert.ok(illumination(wall,daylight(center,new Date('2027-01-01T23:00Z')))<.4);
});
test('archive camera fit keeps six controls within tolerance, and stays clear of saved walls',()=>{
  for(const f of [electra,olympion]){
    const {cam}=referenceView(f);
    assert.equal(obstructed(cam.x,cam.y,geo.walls),false);
    assert.ok(residual(f).rms<(f===electra?6.6:5.3));
    assert.ok(residual(f).marks.every(m=>m.distance<11));
    const cropped=historicPanels(f,f===electra?432:460);
    assert.equal(cropped.length,f.bays*2);
    assert.ok(cropped.every(panel=>panel.uv.flat().every(v=>v>0&&v<1)));
  }
  assert.throws(()=>project([0,-1,0],{width:1,height:1,cam:{x:0,y:0,eye:0,pitch:0,heading:0},ground:()=>0}));
});
test('window centre diagnostics on the same images as the fit (not a survey)',()=>{
  for(const [f,row,samples] of [
    [electra,1,[[1,184,281],[3,317,302],[5,444,311],[8,632,308],[10,761,294]]],
    [olympion,0,[[1,184,371],[2,260,376],[4,422,383],[5,503,382],[7,664,379],[9,822,374]]]
  ]){
    const view=referenceView(f);
    const errors=samples.map(([n,x,y])=>{
      // Texture opening from y=39 to y=237 in a 256 px material.
      const z=f.bottom+(row+1-(39+237)/512)*f.step;
      const [u,v]=project([...f.bayPoint(n-.5),z],view);
      return (x-u)**2+(y-v)**2;
    });
    assert.ok(Math.sqrt(errors.reduce((a,b)=>a+b)/errors.length)<6.5);
  }
});
test('fifth bay coordinate frame is orthogonal, in metres and right handed',()=>{
  const {right,up,out,ll,origin}=anchor(electra);
  assert.deepEqual(up,[0,1,0]);
  assert.ok(Math.abs(Math.hypot(...right)-1)<1e-12);
  assert.ok(Math.abs(right[0]*out[2]-right[2]*out[0]-1)<1e-12);
  const [x,y]=frame(center).xy(ll);
  assert.ok(Math.hypot(x-origin[0],y+origin[2])<1e-7);
  assert.ok(Math.hypot(x-21.725,y-82.914)<.01);
  assert.throws(()=>anchor(olympion));
});
test('private reader ignores scripts, preserves capture boundaries, rejects bad lengths and nonfinite points',()=>{
  const raw=Buffer.alloc(15*74207);
  function html(){return 'ATLAS / RGBD PILOT<script type="application/octet-stream" id="packed">'+raw.toString('base64')+'</script><script>throw Error()</script>'}
  for(const i of [0,5997,29495]){raw.writeFloatLE(1.25,15*i);raw[15*i+14]=123}
  const groups=decodeCloud(html());
  assert.deepEqual(groups.map(g=>g.count),[5997,23498,44712]);
  for(const shot of groups){assert.equal(shot.xyz[0],1.25);assert.equal(shot.rgb[2],123)}
  raw.writeFloatLE(NaN,15);
  assert.throws(()=>decodeCloud(html()),/coordinate/);
  assert.throws(()=>decodeCloud(html().slice(0,200)));
  assert.throws(()=>decodeCloud('<script>throw Error()</script>'));
});
test('private viewer has no external transport or HTML execution path',async()=>{
  for(const name of ['cloud.js','cloud-view.js']){
    const source=await readFile(new URL('../street/'+name,import.meta.url),'utf8');
    assert.doesNotMatch(source,/fetch\(|XMLHttpRequest|sendBeacon|localStorage|indexedDB|WebSocket|eval\(|innerHTML|DOMParser/);
  }
  const page=await readFile(new URL('../atlas.html',import.meta.url),'utf8');
  assert.match(page,/connect-src 'none'/);
});
test('frustum rejects groups off screen while keeping a visible face after a turn',()=>{
  let rgba;
  const r=renderer({getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:im=>rgba=im.data})});
  const texture={width:1,getContext:()=>({getImageData:()=>({data:new Uint8Array([255,0,0,255])})})};
  const faces=y=>Array.from({length:48},()=>({tex:'mat',light:1,pts:[[-1,y,0],[1,y,0],[1,y,3],[-1,y,3]],uv:[[0,0],[1,0],[1,1],[0,1]]}));
  const mesh=r.upload({mat:texture},[...faces(-10),...faces(10)]);
  r.resize(32,32);
  for(const heading of [0,90,180]){
    r.draw(mesh,{x:0,y:0,eye:1.7,fov:66,heading,pitch:0},()=>0);
    assert.equal(rgba[(16*32+16)*4+1]===0,heading!==90);
  }
});
