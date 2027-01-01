import test from 'node:test';
import assert from 'node:assert/strict';
import {createTiles} from '../canvas-tiles.js';
import {SATELLITE} from '../presentation.js';

const imagery=SATELLITE.id, streets='atlas-streets', recent='atlas-sentinel-1';
const sources=new Map([
  [imagery,{type:'raster',tileSize:256,maxzoom:14,tiles:[SATELLITE.tiles]}],
  [streets,{type:'raster',tileSize:256,maxzoom:19,tiles:['https://tile.openstreetmap.org/{z}/{x}/{y}.png']}],
  [recent,{type:'raster',tileSize:256,minzoom:9,maxzoom:14,
    tiles:['https://planetarycomputer.microsoft.com/api/data/v1/item/tiles/WebMercatorQuad/{z}/{x}/{y}@1x?assets=visual']}]
]);
const raster=(source,options={})=>({id:source,type:'raster',source,...options});
const view=(zoom=9,x=.5,y=.25,width=256,height=256)=>({
  width,height,zoom,worldSize:512*2**zoom,isGlobeRendering:false,
  screenPointToMercatorCoordinate:()=>({x,y})
});

function harness(t) {
  const images=[],events=[],draws=[],redraws=[];
  const old=globalThis.Image;
  globalThis.Image=class {
    set src(url){this.url=url;images.push(this)}
    removeAttribute(){this.cancelled=true}
  };
  const ctx={
    save(){},restore(){},
    drawImage(image,...rect){draws.push({image,rect,opacity:this.globalAlpha,filter:this.filter})}
  };
  const tiles=createTiles(()=>redraws.push(1),(type,event)=>events.push({type,...event}));
  t.after(()=>{
    tiles.destroy();
    if (old===undefined) delete globalThis.Image;
    else globalThis.Image=old;
  });
  return {images,events,draws,redraws,tiles,
    paint:(tr,layers,spec=sources,request=true)=>tiles.paint(ctx,tr,layers,spec,request)};
}

test('only visible, nontransparent, permitted Mercator layers request tiles',t=>{
  const h=harness(t);
  h.paint({...view(),isGlobeRendering:true},[raster(imagery)]);
  h.paint(view(),[raster(imagery,{layout:{visibility:'none'}}),raster(streets,{minzoom:10}),
    raster(recent,{maxzoom:9}),raster(streets,{paint:{'raster-opacity':0}})]);
  h.paint(view(),[raster(recent)],new Map([[recent,{tiles:['https://example.com/{z}/{x}/{y}']}]]));
  h.paint(view(),[raster(recent)],new Map([[recent,{...sources.get(recent),bounds:[22.8,40.5,23.1,40.8]}]]));
  assert.equal(h.images.length,0);
});

test('EOX uses z/y/x, Sentinel uses z/x/y, paint order follows the style regardless of load order',t=>{
  const h=harness(t), layers=[raster(imagery,{paint:{'raster-brightness-min':.085,
    'raster-contrast':.075,'raster-saturation':.08}}),raster(recent)];
  h.paint(view(),layers);h.paint(view(),layers);
  assert.equal(h.images.length,2);
  assert.match(h.images[0].url,/\/10\/256\/512\.jpg$/);
  assert.match(h.images[1].url,/\/10\/512\/256@1x\?assets=visual$/);
  h.images[1].onload();h.images[0].onload();
  assert.equal(h.redraws.length,2);
  assert.deepEqual(h.events[0],{type:'sourcedata',sourceId:recent,
    tile:{state:'loaded',tileID:{canonical:{x:512,y:256,z:10}}}});
  h.paint(view(),layers);
  assert.equal(h.images.length,2);
  assert.deepEqual(h.draws.map(d=>d.image),h.images);
  assert.match(h.draws[0].filter,/brightness\(1\.085\).*contrast\(1\.075\).*saturate\(1\.08\)/);
  assert.deepEqual(h.draws[1].rect,[0,0,256,256]);
});

test('OSM interpolates opacity, fractional zoom shares tile edges, EOX respects native maximum',t=>{
  const h=harness(t), layers=[raster(streets,{minzoom:4,paint:{
    'raster-opacity':['interpolate',['linear'],['zoom'],4,0,5,1]}})];
  h.paint(view(4),layers);assert.equal(h.images.length,0);
  const tr=view(4.5,.5,.25,300,120);
  h.paint(tr,layers);
  assert.equal(h.images.length,2);
  assert.match(h.images[0].url,/openstreetmap\.org\/6\/32\/16\.png$/);
  for (const img of h.images) img.onload();
  h.paint(tr,layers);
  assert.equal(h.draws[0].opacity,.5);
  assert.equal(h.draws[0].rect[2],h.draws[1].rect[0]);
  h.paint(view(18),[raster(imagery)]);
  assert.match(h.images.at(-1).url,/\/14\/4096\/8192\.jpg$/);
});

test('network errors are reported once, source removal allows retry and late callbacks are ignored',t=>{
  const h=harness(t), layers=[raster(imagery)];
  h.paint(view(),layers);h.images[0].onerror();h.paint(view(),layers);
  assert.equal(h.images.length,1);
  assert.equal(h.events[0].type,'error');
  assert.equal(h.events[0].sourceId,imagery);
  assert.deepEqual(h.events[0].tile.tileID.canonical,{x:512,y:256,z:10});
  h.tiles.remove(imagery);h.paint(view(),layers);
  const late=h.images[1].onload;
  h.paint(view(),[]);late();
  assert.equal(h.images[1].cancelled,true);
  h.paint(view(),layers);
  const afterDestroy=h.images[2].onload;
  h.tiles.destroy();afterDestroy();h.paint(view(),layers);
  assert.equal(h.events.length,1);
  assert.equal(h.images.length,3);
});

test('a pan drops obsolete requests and uses a bounded cache with no prefetch',t=>{
  const h=harness(t), layers=[raster(streets)];
  h.paint(view(10,.5,.25,1920,1080),layers);
  assert.equal(h.images.length,10);
  h.paint(view(10,0,.25),layers);
  assert.ok(h.images.slice(0,10).every(img=>img.cancelled));
  h.images.at(-1).onload();
  for (let x=1;x<210;x++) {
    h.paint(view(10,x/2048,.25),layers);
    h.images.at(-1).onload();
  }
  assert.equal(h.images.length,220);
  h.paint(view(10,0,.25),layers);
  assert.equal(h.images.length,221);
});

test('dragging can draw cached tiles while deferring new requests until the viewport settles',t=>{
  const h=harness(t), layers=[raster(imagery)];
  h.paint(view(),layers);h.images[0].onload();
  const moved=view(9,.5+16/view().worldSize);
  h.paint(moved,layers,sources,false);
  assert.equal(h.images.length,1);
  assert.deepEqual(h.draws[0].rect,[-16,0,256,256]);
  h.paint(moved,layers);
  assert.equal(h.images.length,2);
});

import {ORTHO} from '../orthophoto.js';
test('White Tower native z19 uses the exact Cadastre URL in row/column order with no colour filters',t=>{
  const h=harness(t), map=new Map([[ORTHO.id,{tiles:[ORTHO.tiles],minzoom:14,maxzoom:19,tileSize:256,bounds:ORTHO.bounds}]]);
  const tr=view(18,295565/2**19,197288/2**19);
  const layers=[raster(ORTHO.id)];
  h.paint(tr,layers,map);
  assert.equal(h.images.length,1);
  assert.match(h.images[0].url,/Greece_Basemap_v2\/MapServer\/tile\/19\/197288\/295565$/);
  h.images[0].onload();h.paint(tr,layers,map);assert.equal(h.draws[0].filter,'none');
  h.tiles.remove(ORTHO.id);
  map.get(ORTHO.id).tiles=[ORTHO.tiles.replace('Greece_Basemap_v2','other')];
  h.paint(tr,layers,map);assert.equal(h.images.length,1);
});
