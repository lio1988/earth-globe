import test from 'node:test';
import assert from 'node:assert/strict';
import { ORTHO, LANDMARKS, cityWebLink, cityOrtho, inThessaloniki } from '../orthophoto.js';
import { cityImagery } from '../sentinel.js';
import { DESTINATIONS } from '../presentation.js';
import { CanvasMap } from '../canvas-map.js';

const position=([lng,lat])=>({lng,lat});
const tower=position(LANDMARKS.tower);
const athens={lng:23.73,lat:37.99};
function fixture(t) {
  t.mock.timers.enable({apis:['setTimeout']});
  const changes=[],listeners=new Map(),layers=['atlas-satellite','atlas-streets','atlas-night','atlas-quakes'],sources=new Map();
  const map={
    center:tower,zoom:18,layers,sources,
    getCenter(){return this.center},getZoom(){return this.zoom},
    getSource:k=>sources.get(k),addSource(k,v){assert.ok(!sources.has(k));sources.set(k,v)},
    removeSource:k=>sources.delete(k),getLayer:k=>layers.find(id=>id===k),
    addLayer(layer,before){const n=layers.indexOf(before);assert.ok(n>=0);layers.splice(n,0,layer.id)},
    removeLayer:k=>layers.splice(layers.indexOf(k),1),
    on(type,fn){if(!listeners.has(type))listeners.set(type,new Set());listeners.get(type).add(fn)},
    off(type,fn){listeners.get(type)?.delete(fn)},
    emit(type,data){for(const fn of listeners.get(type)||[])fn(data)}
  };
  const received=[];
  const control=cityOrtho(map,(s,loaded)=>{changes.push(s);received.push(loaded)});
  t.after(()=>control.destroy());
  const tile=(state,dx=0)=>map.emit(state==='loaded'?'sourcedata':'error',{
    sourceId:ORTHO.id,tile:{state,tileID:{canonical:{z:19,x:295565+dx,y:197288}}}
  });
  return {control,map,tile,changes,received};
}
test('aerial imagery is opt-in by area, style, and zoom, and released when leaving',t=>{
  for(const coords of Object.values(LANDMARKS))assert.ok(inThessaloniki(position(coords)));
  const {control,map,changes}=fixture(t);
  control.show(false);assert.equal(map.sources.size,0);
  map.center=athens;control.show(true);assert.equal(map.sources.size,0);
  map.center=tower;map.zoom=ORTHO.start-.01;map.emit('moveend');assert.equal(map.sources.size,0);
  map.zoom=ORTHO.start;map.emit('moveend');
  const src=map.getSource(ORTHO.id);
  assert.equal(src.maxzoom,19);assert.equal(src.tileSize,256);
  assert.match(src.attribution,/ΕΛΛΗΝΙΚΟ ΚΤΗΜΑΤΟΛΟΓΙΟ/);
  assert.equal(changes.at(-1),'loading');
  assert.deepEqual(map.layers,['atlas-satellite',ORTHO.id,'atlas-streets','atlas-night','atlas-quakes']);
  map.zoom=8;map.emit('zoom');assert.equal(map.sources.size,0);assert.equal(changes.at(-1),'idle');
  map.zoom=18;map.emit('moveend');map.center=athens;map.emit('moveend');
  assert.ok(!map.getLayer(ORTHO.id));assert.equal(map.sources.size,0);
});
test('the city overview requests the centre at phone and PC zooms, with room for the visible outskirts',t=>{
  const {control,map,changes}=fixture(t);
  const city=DESTINATIONS.thessaloniki;
  assert.equal(ORTHO.start,city.minZoom);
  assert.ok(city.minZoom<=9 && city.maxZoom>=11);
  map.center={lng:22.95,lat:40.63};
  map.zoom=10;
  control.show(true);
  const source=map.getSource(ORTHO.id);
  assert.equal(source.minzoom,9);
  const [w,s,e,n]=source.bounds;
  assert.ok(w<22.6&&e>23.3&&s<40.4&&n>40.9);
  for(const [zoom,z] of [[10,11],[11.14,12],[12.5,14],[18,19]]){
    map.zoom=zoom;map.emit('moveend');
    assert.equal(changes.at(-1),'loading');
    const x=Math.floor(202.95/360*2**z),y=Math.floor((1-Math.asinh(Math.tan(40.63*Math.PI/180))/Math.PI)*2**(z-1));
    map.emit('sourcedata',{sourceId:ORTHO.id,tile:{state:'loaded',tileID:{canonical:{x,y,z}}}});
    assert.equal(changes.at(-1),'ready');
  }
  map.center={lng:22.7,lat:40.63};map.emit('moveend');
  assert.equal(changes.at(-1),'idle');
  assert.ok(!map.getSource(ORTHO.id));
});
test('only the focus tile confirms detail and stale tiles cannot set the new view ready',t=>{
  const {control,map,tile,changes}=fixture(t);
  control.show(true);tile('loaded',3);tile('error',2);assert.equal(changes.at(-1),'loading');
  tile('loaded');assert.equal(changes.at(-1),'ready');
  map.center=position(LANDMARKS.rotunda);map.emit('moveend');tile('loaded');assert.equal(changes.at(-1),'loading');
  map.center=tower;map.emit('moveend');assert.equal(changes.at(-1),'ready');
  control.show(false);tile('loaded');assert.equal(changes.at(-1),'idle');
});
test('4K Canvas watches the budgeted source level and updates the focus on resize',t=>{
  const {control,map,tile,changes}=fixture(t);
  map.getRasterZoom=CanvasMap.prototype.getRasterZoom;
  map.transform={width:3840,height:2160,worldSize:512*2**map.zoom};
  control.show(true);
  assert.equal(map.getRasterZoom(ORTHO.id),18);
  map.emit('sourcedata',{sourceId:ORTHO.id,
    tile:{state:'loaded',tileID:{canonical:{z:18,x:147782,y:98644}}}});
  assert.equal(changes.at(-1),'ready');
  t.mock.timers.tick(16500);
  assert.equal(changes.at(-1),'ready');
  Object.assign(map.transform,{width:1440,height:900});
  map.emit('resize');
  assert.equal(map.getRasterZoom(ORTHO.id),19);
  assert.equal(changes.at(-1),'loading');
  tile('loaded');
  assert.equal(changes.at(-1),'ready');
  Object.assign(map.transform,{width:3840,height:2160});
  map.emit('resize');
  assert.equal(changes.at(-1),'ready');
});
test('a failed or slow aerial request keeps underlying imagery and allows a retry',t=>{
  const {control,map,tile,changes}=fixture(t);
  control.show(true);tile('error');assert.equal(changes.at(-1),'fallback');
  control.show(true,true);assert.equal(changes.at(-1),'loading');
  t.mock.timers.tick(16500);assert.equal(changes.at(-1),'timeout');
  control.show(true,true);tile('loaded');assert.equal(changes.at(-1),'ready');
  control.destroy();tile('error');
  assert.deepEqual(map.layers,['atlas-satellite','atlas-streets','atlas-night','atlas-quakes']);
});
test('late Sentinel images appear below the aerial layer and above EOX',async t=>{
  const {control,map}=fixture(t);
  control.show(true);
  const recent=cityImagery(map,DESTINATIONS,()=>{},async()=>({
    id:'sample',date:Date.now(),cloud:1,maxzoom:14,tile:'test'
  }));
  t.after(()=>recent.destroy());
  recent.show(true);await Promise.resolve();
  assert.deepEqual(map.layers.slice(0,4),['atlas-satellite',recent.layerId,ORTHO.id,'atlas-streets']);
  control.show(false);assert.ok(map.getLayer(recent.layerId));
});

test('the first loaded aerial tile enables credit but the centre alone clears the loading indicator',t=>{
  const {control,changes,tile,received}=fixture(t);
  control.show(true);assert.equal(received.at(-1),false);
  t.mock.timers.tick(16500);
  assert.equal(changes.at(-1),'timeout');assert.equal(received.at(-1),false);
  tile('loaded',1);assert.equal(received.at(-1),true);assert.equal(changes.at(-1),'timeout');
  tile('loaded');assert.equal(changes.at(-1),'ready');
  control.show(false);assert.equal(received.at(-1),false);
});
test('portable links preserve the view and omit any personal feeds',()=>{
  const base='https://example.org/atlas/index.html';
  const link=cityWebLink(base,tower,17.5,'live');
  const hash=new URLSearchParams(new URL(link).hash.slice(1));
  assert.equal(hash.get('view'),'22.94838,40.62636,17.50000');
  assert.equal(hash.get('lighting'),'live');
  assert.equal(hash.has('layers'),false);
  assert.equal(cityWebLink('',tower,17.5,'live'),'');
  assert.equal(cityWebLink(base,athens,11,'live'),'');
});

test('one automatic retry targets only failures and keeps successful imagery mounted',t=>{
  const {map,control,tile,changes}=fixture(t),requests=[];
  map.refreshTiles=(id,tiles)=>requests.push([id,tiles]);
  control.show(true);
  const original=map.getSource(ORTHO.id);
  tile('loaded',1);tile('error',2);tile('error');
  assert.equal(changes.at(-1),'retrying');
  t.mock.timers.tick(899);assert.equal(requests.length,0);
  t.mock.timers.tick(1);
  assert.deepEqual(requests,[[ORTHO.id,[{z:19,x:295567,y:197288},{z:19,x:295565,y:197288}]]]);
  tile('error');t.mock.timers.tick(60000);
  assert.equal(changes.at(-1),'fallback');
  assert.equal(requests.length,1);
  control.show(true,true);
  assert.equal(requests.length,2);
  assert.equal(map.getSource(ORTHO.id),original);
  tile('loaded');assert.equal(changes.at(-1),'ready');
});

test('late success beats the backoff and switching away cancels recovery',t=>{
  const {map,control,tile,changes}=fixture(t);
  map.refreshTiles=()=>assert.fail('stale request');
  control.show(true);tile('error');tile('loaded');
  t.mock.timers.tick(20000);
  assert.equal(changes.at(-1),'ready');
  tile('error');map.center=athens;map.emit('moveend');
  t.mock.timers.tick(20000);
  assert.equal(changes.at(-1),'idle');
  control.reconnect();
  assert.ok(!map.getSource(ORTHO.id));
});

test('online event immediately reopens failed focus, also repairs edges without resetting the centre',t=>{
  const {map,control,tile,changes}=fixture(t),requests=[];
  map.refreshTiles=(_,tiles)=>requests.push(tiles);
  control.show(true);tile('error');control.reconnect();
  assert.equal(requests.length,1);
  tile('loaded');tile('error',1);tile('error',2);t.mock.timers.tick(1000);
  assert.equal(requests.length,2);
  assert.deepEqual(requests[1].map(c=>c.x),[295566,295567]);
  assert.equal(changes.at(-1),'ready');
  tile('error',1);t.mock.timers.tick(20000);
  assert.equal(requests.length,2);
  control.reconnect();
  assert.equal(requests.length,3);
  assert.equal(changes.at(-1),'ready');
});

test('explicit client errors, throttling and offline status do not start an automatic retry loop',t=>{
  const {map,control,tile,changes}=fixture(t),requests=[];
  map.refreshTiles=(_,tiles)=>requests.push(tiles);
  control.show(true);
  for(const status of [403,404,429]){
    map.emit('error',{sourceId:ORTHO.id,error:{status},tile:{tileID:{canonical:{z:19,x:295565,y:197288}}}});
    t.mock.timers.tick(60000);
    assert.equal(changes.at(-1),'fallback');
  }
  assert.equal(requests.length,0);
  const previous=Object.getOwnPropertyDescriptor(globalThis,'navigator');
  Object.defineProperty(globalThis,'navigator',{value:{onLine:false},configurable:true});
  t.after(()=>previous?Object.defineProperty(globalThis,'navigator',previous):delete globalThis.navigator);
  tile('error');t.mock.timers.tick(60000);
  assert.equal(requests.length,0);
  control.reconnect();assert.equal(requests.length,1);
  tile('loaded');assert.equal(changes.at(-1),'ready');
});

test('a moving map defers the failed centre tile until the same view settles',t=>{
  const {map,control,tile,changes}=fixture(t);
  const calls=[];
  map.refreshTiles=(id,tiles)=>calls.push(tiles);
  map.isMoving=()=>true;
  control.show(true);tile('error');
  t.mock.timers.tick(1000);
  assert.equal(calls.length,0);
  map.isMoving=()=>false;
  map.emit('moveend');map.emit('moveend');
  assert.deepEqual(calls,[[{z:19,x:295565,y:197288}]]);
  tile('loaded');
  assert.equal(changes.at(-1),'ready');
});
