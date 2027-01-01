import test from 'node:test';
import assert from 'node:assert/strict';
import {sharedLayers,readings,sameView} from '../monitor.js';
test('URL aliases can select supported layers only and never add external URLs',()=>{
  const {selected,live}=sharedLayers('wind_controls,rain_controls,day_night,cctv,https://example.com,wind',['wind','rain','iss']);
  assert.deepEqual([...selected],['wind','rain']);assert.equal(live,true);
  assert.equal(sharedLayers('', ['natural']).selected.size,0);
});
test('named monitoring views leave custom overlays independent',()=>{
  const feeds=[{id:'quakes',enabled:true},{id:'natural',enabled:true},{id:'personal',enabled:true,custom:true}];
  assert.equal(sameView(feeds),'earth');
  feeds[1].enabled=false;
  assert.equal(sameView(feeds),'');
});
test('measurements combine coincident samples, label cached values and preserve measured zero',()=>{
  const point=value=>({geometry:{coordinates:[22,40]},properties:{value}});
  const samples=new Map([['wind',{enabled:true,features:[point(9.8)]}],
    ['rain',{enabled:true,status:'error',features:[point(0),point(null)]}],
    ['waves',{enabled:false,features:[point(9)]}]]);
  assert.deepEqual(readings(samples)[0].parts,['10 km/h','0.0 mm*']);
});
