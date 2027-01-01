import test from 'node:test';
import assert from 'node:assert/strict';
import {selectScene,fetchScene,cityImagery} from '../sentinel.js';
import {DESTINATIONS} from '../presentation.js';

const now=Date.parse('2026-07-14T12:00:00Z');
const center=[22.95,40.63];
const origin='https://planetarycomputer.microsoft.com/api/data/v1/item/';
function item(id,date='2026-07-06T09:30:00Z',cloud=6){
  return {collection:'sentinel-2-l2a',id,properties:{datetime:date,'eo:cloud_cover':cloud},
    geometry:{type:'Polygon',coordinates:[[[22,40],[24,40],[24,41],[22,41],[22,40]]]},
    assets:{visual:{},tilejson:{href:origin+'tilejson.json?item='+id}}};
}
test('newest eligible scene wins regardless of result ordering',()=>{
  const best=item('scene1'),bad=item('cloudy','2026-07-13T12:00:00Z',45);
  const old=item('older','2026-06-12T12:00:00Z',0);
  assert.equal(selectScene([old,bad,best],center,now).id,best.id);
  assert.equal(selectScene([bad,item('future','2027-01-01'),item('stale','2022-01-01'),
    item('no-cloud-info',undefined,null),item('invalid','not-a-date'),item('bad-cloud',undefined,-1)],center,now),null);
});
test('reject scenes outside the centre or with no visual asset, account for holes and multipolygons',()=>{
  const a=item('scene1'),b=item('scene2');
  delete b.assets.visual;
  assert.equal(selectScene([a,b],[27,38],now),null);
  a.geometry.coordinates.push([[22.5,40.4],[23.1,40.4],[23.1,40.9],[22.5,40.9],[22.5,40.4]]);
  assert.equal(selectScene([a,b],center,now),null);
  a.geometry={type:'MultiPolygon',coordinates:[a.geometry.coordinates]};
  assert.equal(selectScene([a],[22.1,40.4],now).id,'scene1');
});
test('STAC search and provider TileJSON use no credentials and never request an arbitrary host',async()=>{
  const a=item('sample'),urls=[];
  const request=async(url,opts)=>{
    assert.equal(opts.credentials,'omit');urls.push(new URL(url));
    return {ok:true,json:async()=>urls.length===1?{features:[a]}:
      {maxzoom:19,tiles:['https://example.com/{z}/{x}/{y}',origin+'tiles/{z}/{x}/{y}@1x?item=sample']}};
  };
  const scene=await fetchScene(center,now,new AbortController().signal,request);
  assert.equal(urls.length,2);
  assert.equal(urls[0].searchParams.get('collections'),'sentinel-2-l2a');
  assert.equal(JSON.parse(urls[0].searchParams.get('query'))['eo:cloud_cover'].lte,10);
  assert.equal(scene.maxzoom,14);
  assert.ok(scene.tile.startsWith(origin));
  a.assets.tilejson.href='https://example.com/tilejson.json';
  assert.equal(selectScene([a],center,now),null);
});
function mockMap(){
  const listeners=new Map(),layers=new Map(),sources=new Map();
  return {zoom:10,center:{lng:center[0],lat:center[1]},layers,sources,listeners,
    getCenter(){return this.center},getZoom(){return this.zoom},
    on(name,fn){listeners.set(name,fn)},off(name){listeners.delete(name)},emit(name,payload){listeners.get(name)?.(payload)},
    addSource(id,src){sources.set(id,src)},getSource(id){return sources.get(id)},removeSource(id){sources.delete(id)},
    addLayer(layer,before){assert.equal(before,'atlas-streets');layers.set(layer.id,layer)},
    getLayer(id){return layers.get(id)},removeLayer(id){layers.delete(id)}};
}
const scene={id:'scene1',date:now,cloud:3,tile:origin+'tiles/{z}/{x}/{y}',maxzoom:14};
test('Thessaloniki and Athens switch on settled moves, readiness needs image data, late responses ignored',async t=>{
  const map=mockMap(),changes=[],pending=[];
  const control=cityImagery(map,DESTINATIONS,s=>changes.push(s),
    (point,time,signal)=>new Promise(resolve=>pending.push({point,signal,resolve})));
  t.after(()=>control.destroy());
  control.show(true);
  assert.equal(changes.at(-1).city,'thessaloniki');
  assert.ok(Math.abs(pending[0].point[0]-22.95)<1e-6);
  map.center={lng:23.73,lat:37.99};map.emit('moveend');
  assert.equal(pending[0].signal.aborted,true);
  pending[0].resolve(scene);await Promise.resolve();
  assert.equal(map.layers.size,0);
  pending[1].resolve(scene);await Promise.resolve();
  const id=[...map.layers.keys()][0];
  assert.ok(id);
  map.emit('sourcedata',{sourceId:id,sourceDataType:'metadata'});
  const edge={state:'loaded',tileID:{canonical:{x:1,y:1,z:10}}};
  map.emit('sourcedata',{sourceId:id,tile:edge});
  map.emit('error',{sourceId:id,tile:edge});
  assert.equal(map.layers.size,1);
  assert.equal(changes.at(-1).status,'loading');
  map.emit('sourcedata',{sourceId:id,tile:{state:'loaded'}});
  assert.equal(changes.at(-1).city,'athens');
  assert.equal(changes.at(-1).date,now);
  map.emit('error',{sourceId:id});
  assert.equal(changes.at(-1).status,'fallback');
  assert.equal(map.layers.size+map.sources.size,0);
  map.emit('moveend');assert.equal(pending.length,2);
  control.show(false);assert.equal(changes.at(-1).status,'idle');
});
test('world zoom, map mode and other regions never start searches, network failures leave EOX intact',async()=>{
  const map=mockMap();let count=0,current;
  map.sources.set('atlas-satellite',{});
  const control=cityImagery(map,DESTINATIONS,s=>current=s,async()=>{count++;throw Error('offline')});
  control.show(false);map.zoom=1.5;control.show(true);
  map.zoom=12;map.center={lng:1,lat:2};map.emit('moveend');
  assert.equal(count,0);
  map.center={lng:22.95,lat:40.63};map.emit('moveend');await Promise.resolve();
  assert.equal(current.status,'fallback');assert.equal(count,1);
  control.show(true,true);await Promise.resolve();assert.equal(count,2);
  map.zoom=2;map.emit('zoom');assert.equal(current.status,'idle');
  assert.ok(map.getSource('atlas-satellite'));control.destroy();
  assert.equal(map.listeners.size,0);
});
test('slow service times out without activating a late scene',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const map=mockMap();let current,complete;
  const control=cityImagery(map,DESTINATIONS,s=>current=s,()=>new Promise(resolve=>{complete=resolve}));
  control.show(true);t.mock.timers.tick(18000);
  assert.equal(current.status,'fallback');
  complete(scene);await Promise.resolve();
  assert.equal(map.sources.size,0);
  control.destroy();
});

test('city coverage beats a newer footprint which only clips the centre',()=>{
  const edge=item('scene1'),full=item('scene2','2026-07-04T12:00:00Z');
  edge.geometry.coordinates=[[[22,40],[24,40],[24,40.64],[22,40.64],[22,40]]];
  full.bbox=[22,40,24,41];
  const choice=selectScene([edge,full],center,now,DESTINATIONS.thessaloniki.bounds);
  assert.equal(choice.id,'scene2');
  assert.deepEqual(choice.bounds,full.bbox);
});
