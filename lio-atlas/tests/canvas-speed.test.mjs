import test from 'node:test';
import assert from 'node:assert/strict';
import { createTiles } from '../canvas-tiles.js';
import { ORTHO } from '../orthophoto.js';

const view=(width=2048,height=1536)=>({
  width,height,zoom:18,worldSize:256*2**19,
  centerPoint:{x:width/2+256,y:height/2},
  screenPointToMercatorCoordinate:()=>({x:295560/2**19,y:197285/2**19})
});

function harness(t) {
  const images=[],drawn=[],events=[];
  const previous=globalThis.Image;
  globalThis.Image=class {
    set src(url){this.url=url;images.push(this)}
    removeAttribute(){this.cancelled=true}
  };
  const layer={type:'raster',source:ORTHO.id,layout:{}};
  const sources=new Map([[ORTHO.id,{tiles:[ORTHO.tiles],tileSize:256,minzoom:9,maxzoom:19}]]);
  const ctx={save(){},restore(){},drawImage(image){drawn.push(image)}};
  let current;
  const tiles=createTiles(()=>{},(type,event)=>events.push({type,...event}),tr=>tr===current);
  t.after(()=>{
    tiles.destroy();
    if(previous===undefined)delete globalThis.Image;
    else globalThis.Image=previous;
  });
  return {
    tiles,images,drawn,events,layer,
    pending:()=>images.filter(image=>image.onload),
    paint(tr,request=true){current=tr;tiles.paint(ctx,tr,[layer],sources,request)},
    move(){current=null}
  };
}

test('padded centre at a tile boundary is first, then visible requests refill without waiting for paint',t=>{
  const h=harness(t);
  h.paint(view());
  assert.match(h.images[0].url,/\/19\/197288\/295565$/);
  assert.equal(h.images[0].fetchPriority,'high');
  assert.equal(h.pending().length,10);
  h.images[0].onload();
  assert.equal(h.images.length,11);
  for(let i=1;i<48;i++){
    assert.equal(h.pending().length,Math.min(10,48-i));
    h.images[i].onload();
  }
  assert.equal(h.images.length,48);
  assert.equal(new Set(h.images.map(img=>img.url)).size,48);
  assert.equal(h.pending().length,0);
});

test('changing the camera, dragging or hiding a layer invalidates old queued work',t=>{
  const h=harness(t),tr=view();
  h.paint(tr);
  h.move();h.images[0].onload();
  assert.equal(h.images.length,10);
  h.paint(tr,false);h.images[1].onload();
  assert.equal(h.images.length,10);
  h.paint(tr);assert.equal(h.images.length,12);
  h.layer.layout.visibility='none';
  h.images[2].onload();assert.equal(h.images.length,12);
  h.paint(tr);assert.ok(h.images.slice(3).every(image=>image.cancelled));
});

test('a new focus can replace a stalled edge request even when all ten still overlap',t=>{
  const h=harness(t),tr=view();
  h.paint(tr);
  const pending=h.images.map(img=>img.onload);
  h.paint({...tr,centerPoint:{x:7*256+128,y:3*256+128}});
  assert.match(h.images.at(-1).url,/\/19\/197288\/295567$/);
  assert.equal(h.images.length,11);
  assert.equal(h.pending().length,10);
  const dropped=h.images.findIndex(img=>img.cancelled);
  assert.ok(dropped>=0);
  pending[dropped]();
  assert.equal(h.events.length,0);
});

test('same-source retry reuses completed and pending images, dropping failed entries only',t=>{
  const h=harness(t),tr=view(1024,256);
  h.paint(tr);
  const [failed,loaded,pending]=h.images;
  const stale=failed.onload;
  loaded.onload();failed.onerror();h.paint(tr);
  assert.equal(h.images.length,4);
  h.tiles.clearFailed(ORTHO.id);h.paint(tr);
  assert.equal(h.images.length,5);
  assert.equal(h.images[4].url,failed.url);
  assert.equal(h.drawn.at(-1),loaded);
  assert.ok(pending.onload);
  stale();assert.equal(h.events.length,2);
  h.images[4].onload();
  assert.equal(h.events.at(-1).type,'sourcedata');
});

test('a targeted retry only reopens specified failed coordinates on the next visible paint',t=>{
  const h=harness(t),tr=view(1024,256);
  h.paint(tr);
  const [focus,other]=h.images;
  focus.onerror();other.onerror();
  h.tiles.clearFailed(ORTHO.id,[]);h.paint(tr);
  assert.equal(h.images.length,4);
  h.tiles.clearFailed(ORTHO.id,[h.events[0].tile.tileID.canonical]);
  assert.equal(h.images.length,4);
  h.paint(tr);
  assert.deepEqual(h.images.slice(4).map(image=>image.url),[focus.url]);
});
