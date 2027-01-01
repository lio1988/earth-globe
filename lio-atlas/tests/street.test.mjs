import test from 'node:test';
import assert from 'node:assert/strict';
import {camera,sites,frame,obstructed,advance,tileXY,lonLat,tilesFor} from '../street/geo.js';
import {decode,relief} from '../street/relief.js';
import {decodeTile,fallbackRoads} from '../street/vector.js';
import {geometry,roofSlices} from '../street/model.js';
import {nearClip,renderer} from '../street/render.js';
import {readFile} from 'node:fs/promises';

test('street reference poses have a reversible WGS84 frame and a target in front',()=>{
  for(const site of Object.values(sites)){
    const c=camera(site),f=frame(site.center);
    assert.deepEqual(f.ll([c.x,c.y]),site.eye);
    const ll=lonLat(...tileXY(site.eye,14),14);
    assert.ok(Math.hypot(ll[0]-site.eye[0],ll[1]-site.eye[1])<1e-10);
    assert.ok(Math.abs(c.x*Math.cos(c.heading*Math.PI/180)-c.y*Math.sin(c.heading*Math.PI/180))<1e-6);
    assert.equal(c.eye,1.7);
  }
  assert.deepEqual(sites.tower.eye,[22.94872,40.62610]);
  assert.equal(2*sites.tower.radius,21.7);
  assert.equal(sites.tower.height,33.9);
  assert.equal(sites.rotunda.height,29.8);
});
test('movement is independent of frame stalls and stops before a wall',()=>{
  const c={x:0,y:0,heading:0,eye:1.7};
  const move={forward:1,right:0,lift:-1};
  advance(c,move,5,()=>false);
  assert.ok(c.y>0&&c.y<.11);
  for(let i=0;i<120;i++)advance(c,move,1/60,(_,y)=>y>=1);
  assert.ok(c.y<1&&c.y>.95);assert.equal(c.eye,1.7);
  assert.equal(obstructed(116,0,[]),true);
});
test('terrain converts Terrarium, interpolates, and marks missing data',()=>{
  assert.equal(decode(128,22,128),22.5);
  assert.equal(decode(127,255,128),-.5);
  const bytes=new Uint8ClampedArray(256*256*4);
  for(let i=0;i<bytes.length;i+=4)bytes.set([128,30,128,255],i);
  const tiles=new Map(tilesFor(sites.tower,12).map(t=>[t.join('/'),bytes]));
  const model=relief(sites.tower,tiles);
  assert.equal(model.available,true);assert.ok(Math.abs(model.ground(2,3)-30.5)<.001);
  assert.equal(relief(sites.square,new Map()).available,false);
});
test('landmark geometry is finite and blocks entry while the initial viewpoint stays outside',()=>{
  for(const site of Object.values(sites)){
    const cam=camera(site);
    const geo=geometry(site,[],{ground:()=>5});
    assert.ok(geo.faces.length>1000);
    assert.ok(geo.faces.every(face=>face.pts.flat().every(Number.isFinite)));
    assert.equal(obstructed(cam.x,cam.y,geo.walls),false);
    assert.equal(obstructed(0,0,geo.walls),Boolean(site.radius));
  }
});
test('roof cuts preserve an open courtyard',()=>{
  let area=0;
  roofSlices([[[0,0],[10,0],[10,10],[0,10]],[[4,4],[4,6],[6,6],[6,4]]],([a,b,c])=>area+=(b[0]-a[0])*(c[1]-b[1]));
  assert.equal(area,96);
});
test('clip at the eye interpolates UVs instead of projecting vertices behind the eye',()=>{
  const pts=nearClip([[-2,0,-1,0,0],[2,0,3,1,0],[2,2,3,1,1],[-2,2,-1,0,1]],1);
  assert.equal(pts.length,4);assert.deepEqual(pts[0],[0,0,1,.5,0]);
});
test('depth buffer puts the nearer wall in front in both orders',()=>{
  let color;
  const engine=renderer({getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:im=>color=im.data})});
  const tex=r=>({width:1,getContext:()=>({getImageData:()=>({data:new Uint8ClampedArray([r,0,0,255])})})});
  const wall=(y,tex)=>({tex,pts:[[-3,y,0],[3,y,0],[3,y,4],[-3,y,4]],uv:[[0,1],[1,1],[1,0],[0,0]],light:1});
  const scene=engine.upload({close:tex(203),far:tex(78)},[wall(4,'far'),wall(2,'close')]);
  assert.ok(scene.every(face=>face.p.flat().every(Number.isFinite)));
  engine.resize(32,32);
  for(let i=0;i<2;i++){
    engine.draw(scene.reverse(),{x:0,y:0,eye:1.7,heading:0,pitch:0,fov:66},()=>0);
    assert.equal(color[(16*32+16)*4],203);
  }
});
test('a minimal format-2 polygon is decoded into a real metre frame',()=>{
  const enc=n=>n<128?[n]:[(n&127)|128,...enc(n>>7)];
  const field=(i,arr)=>[(i<<3)|2,...enc(arr.length),...arr];
  const [x,y]=tileXY(sites.tower.center,14),tx=Math.floor(x),ty=Math.floor(y);
  const ring=[9,...enc(Math.round((x-tx)*4096)*2),...enc(Math.round((y-ty)*4096)*2),26,60,0,0,60,59,0,15];
  const chunk=[...field(1,[...Buffer.from('building')]),...field(2,[24,3,...field(4,ring)]),120,2];
  const [f]=decodeTile(Uint8Array.from(field(3,chunk)),tx,ty,sites.tower);
  assert.equal(f.name,'building');assert.equal(f.rings[0].length,4);
  assert.ok(f.box[2]-f.box[0]>13&&f.box[2]-f.box[0]<14);
  assert.throws(()=>decodeTile(Uint8Array.of(26,3,0),tx,ty,sites.tower));
});
test('existing road extract works without an external tile host',async t=>{
  const data=await readFile(new URL('../assets/roads/thessaloniki.json',import.meta.url));
  t.mock.method(globalThis,'fetch',async()=>new Response(data));
  for(const site of Object.values(sites)){
    const {partial,items}=await fallbackRoads(site);
    assert.equal(partial,true);assert.ok(items.length>0);
    assert.ok(items.every(i=>i.name==='transportation'&&i.box.every(Number.isFinite)));
  }
});

test('switching scenes restores the drawing buffer even when CSS size stays the same',()=>{
  const canvas={getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)})})};
  const engine=renderer(canvas);
  engine.resize(390,844);
  canvas.width=1;
  engine.resize(390,844);
  assert.equal(canvas.width,390);
});
test('arcades are on plaza-facing walls only and preserve the original footprint',()=>{
  const rings=[[[35,-6],[35,6],[52,6],[52,-6]]];
  const geo=geometry(sites.square,[{name:'building',rings,props:{render_height:25},box:[35,-6,52,6]}],{ground:()=>0});
  assert.equal(geo.count,1);
  assert.equal(geo.faces.filter(f=>f.tex==='gallery').length,1);
  assert.deepEqual(geo.walls[0].rings,rings);
});

test('camera cannot reach through a wall but may stand inside a courtyard',()=>{
  const walls=[{box:[0,0,10,10],rings:[[[0,0],[0,10],[10,10],[10,0]],[[4,4],[4,6],[6,6],[6,4]]]}];
  assert.ok(obstructed(-.15,5,walls));
  assert.ok(obstructed(4.1,5,walls));
  assert.ok(!obstructed(5,5,walls));
  assert.ok(!obstructed(-.5,5,walls));
});
