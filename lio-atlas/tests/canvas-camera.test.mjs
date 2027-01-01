import test from 'node:test';
import assert from 'node:assert/strict';
import { canvasCamera } from '../canvas-camera.js';
import { drawFrame } from '../earth-texture.js';

const home = {lng:20, lat:30};
const basic = {width:390, height:746, center:home, zoom:1, globe:true,
  padding:{left:12, right:48, top:70, bottom:108}};
const close = (a,b,eps=1e-8) => assert.ok(Math.abs(a-b)<eps, a+' != '+b);

test('the overview fit produces the intended visible radius at desktop and mobile sizes', () => {
  for (const {width,height,padding} of [basic, {width:1440,height:896,
    padding:{left:368,right:80,top:14,bottom:88}}]) {
    const {left,right,top,bottom}=padding;
    const r=.475*Math.min(width-left-right,height-top-bottom);
    const f=1.5*height, R=r*(r/f + Math.hypot(1,r/f));
    const zoom=Math.log2(R * 2*Math.PI*Math.cos(Math.PI/6)/512);
    const tr=canvasCamera({width,height,center:home,zoom,padding,globe:true});
    const p=tr.project(home);
    close(p.x,(width+left-right)/2);
    close(p.y,(height+top-bottom)/2);
    close(f/Math.sqrt(Math.hypot(...tr.cameraPosition)**2-1),r);
    assert.ok(tr.screenPointToMercatorCoordinate({x:p.x+r-.1,y:p.y}));
    assert.equal(tr.screenPointToMercatorCoordinate({x:p.x+r+.1,y:p.y}),null);
    assert.ok(tr.project({lng:22,lat:30}).x>p.x);
    assert.ok(tr.project({lng:20,lat:32}).y<p.y);
  }
});

test('spherical projection round trips across the date line and occludes the far side', () => {
  const tr=canvasCamera({...basic,center:{lng:178,lat:25}});
  for(const ll of [{lng:-175,lat:28},{lng:152,lat:7},{lng:178,lat:25}]){
    const p=tr.project(ll);
    close(Math.hypot(...tr.getRayDirectionFromPixel(p)),1);
    assert.ok(!tr.isLocationOccluded(ll));
    const {x,y}=tr.screenPointToMercatorCoordinate(p);
    close((x-.5)*360,ll.lng);
    close(Math.atan(Math.sinh(Math.PI*(1-2*y)))*180/Math.PI,ll.lat);
  }
  assert.ok(tr.isLocationOccluded({lng:-2,lat:-25}));
  assert.equal(tr.screenPointToMercatorCoordinate({x:0,y:0}),null);
});

test('high-latitude drags preserve overview size and polar projections are finite', () => {
  const reference=Math.hypot(...canvasCamera(basic).cameraPosition);
  for (const lat of [-90,-70,50,85,90]) {
    const center={lng:108,lat};
    const tr=canvasCamera({...basic,center});
    close(Math.hypot(...tr.cameraPosition),reference);
    close(tr.project(center).x,tr.centerPoint.x);
    close(tr.project(center).y,tr.centerPoint.y);
  }
});

test('north-up close-ups match the exact 512-based tile grid and invert linearly', () => {
  const center={lng:22.9444,lat:40.6401};
  assert.ok(canvasCamera({...basic,zoom:4.199}).isGlobeRendering);
  for(const [globe,zoom] of [[false,1],[true,4.2],[true,12],[true,19]]){
    const tr=canvasCamera({...basic,globe,zoom,center});
    assert.equal(tr.isGlobeRendering,false);
    assert.equal(tr.isLocationOccluded({lng:-150,lat:-40}),false);
    assert.equal(tr.worldSize,512*2**zoom);
    const px=tr.project({lng:center.lng+360/tr.worldSize,lat:center.lat});
    close(px.x,tr.centerPoint.x+1,1e-7);
    close(px.y,tr.centerPoint.y);
    const p=tr.project({lng:22.98,lat:40.68});
    const {x,y}=tr.screenPointToMercatorCoordinate(p);
    close((x-.5)*360,22.98);
    close(Math.atan(Math.sinh(Math.PI*(1-2*y)))*180/Math.PI,40.68);
  }
});

test('the software camera drives the surface renderer for all three lighting modes', () => {
  const tr=canvasCamera({width:251,height:221,center:home,zoom:0,globe:true});
  const day=[204,151,95,255], night=[24,27,54,255];
  const texture=bytes=>({w:1,h:1,bytes:new Uint8ClampedArray(bytes)});
  const world={day:texture(day),night:texture(night)};
  let pixels;
  const ctx={canvas:{},createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    putImageData:frame=>{pixels=frame.data}};
  for(const mode of ['day','night','live']){
    drawFrame(ctx,tr,world,[],mode,{longitude:20,latitude:16},true,tr.width,tr.height,false);
    const i=4*(tr.width*110+125);
    assert.deepEqual([...pixels.slice(i,i+4)],mode==='night'?night:day);
    assert.equal(pixels[3],0);
  }
});
