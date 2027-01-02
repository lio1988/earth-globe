import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {frame,inside,sites} from '../street/geo.js';
import {geometry} from '../street/model.js';
import {pass6} from '../street/pass6.js';
import {residual} from '../street/reference.js';
import {historicPanels} from '../street/compare.js';

// The loader runs as in the browser, only the network and the picture decoder are replaced.
globalThis.fetch=async url=>{const body=await readFile(new URL(url));return {ok:true,text:async()=>body.toString('utf8'),json:async()=>JSON.parse(body),blob:async()=>body}};
globalThis.createImageBitmap=async()=>({width:8,height:8,close(){}});
globalThis.document??={createElement:()=>({getContext:()=>({drawImage(){}})})};
const area=ring=>ring.reduce((sum,[x,y],i)=>{const [a,b]=ring[(i+1)%ring.length];return sum+x*b-a*y},0)/2;
const level=(x,y)=>13+.07*x-.03*y;

for(const card of [true,false])test('Pass 6 gives complete faces '+(card?'for the graphics card':'for the processor'),async()=>{
  const extra=await pass6(card),faces=extra.faces(level);
  const pictures=(await readdir(new URL('../assets/aristotelous/model/textures/',import.meta.url))).map(name=>'pass6-'+name.replace('.webp',''));
  assert.ok(faces.length>(card?900:80));
  for(const {tex,pts,uv} of faces){
    assert.ok(tex==='plaster'||extra.textures[tex]&&pictures.includes(tex),tex);
    assert.equal(pts.length,4);assert.equal(uv.length,4);
    for(const [x,y,z] of pts){
      assert.ok(Math.hypot(x,y)<115);
      // Nothing under the ground of the app, nothing over the highest measured point.
      assert.ok(z-level(x,y)>-.35&&z-level(x,y)<34,`${tex} ${z-level(x,y)}`);
    }
    for(const [u,v] of tex==='plaster'?[]:uv)assert.ok(u>0&&u<1&&v>0&&v<1);
  }
});

test('Pass 6 replaces eleven outlines and nothing else',async()=>{
  const extra=await pass6(true),far={name:'building',rings:[[[200,200],[200,210],[210,210],[210,200]]],box:[200,200,210,210],props:{render_height:9}};
  const {xy}=frame(sites.square.center),map=JSON.parse(await readFile(new URL('../assets/aristotelous/map/outlines-adjusted.geojson',import.meta.url)));
  const old=map.features.map(({properties:{inside:[lon,lat]}})=>{const [x,y]=xy([lon,lat]);return {name:'building',rings:[[[x-1,y-1],[x-1,y+1],[x+1,y+1],[x+1,y-1]]],box:[x-1,y-1,x+1,y+1],props:{render_height:5}}});
  const items=extra.replace([far,...old,{name:'transportation',rings:[[[0,0],[1,1]]],props:{}}]),found=items.filter(f=>f.measured);
  assert.equal(items.length,13);assert.equal(found.length,11);assert.ok(items.includes(far));
  for(const f of found){
    const ring=f.rings[0];
    assert.ok(area(ring)<0,'clockwise like the tiles');
    assert.ok(f.measured.size&&[...f.measured].every(i=>i>=0&&i<ring.length));
    assert.ok(f.props.render_height>20&&f.props.render_height<26);
  }
  // No estimated wall is left on a measured edge.
  const built=geometry(sites.square,items,{available:true,ground:()=>0}),key=p=>p[0].toFixed(3)+','+p[1].toFixed(3);
  const measured=new Set(found.flatMap(f=>[...f.measured].map(i=>key(f.rings[0][i])+'|'+key(f.rings[0][(i+1)%f.rings[0].length]))));
  assert.ok(built.faces.every(f=>!measured.has(key(f.pts[0])+'|'+key(f.pts[1]))||Math.abs(f.pts[0][2]-f.pts[3][2])<1e-6));
  assert.ok(built.count===12);
  // The open square stays walkable, the buildings do not.
  assert.ok(!found.some(f=>inside(0,0,f.rings[0])));
});

test('On the steep ground of the elevation tiles the floors stay level and the photo tools find the measured fronts',async()=>{
  const extra=await pass6(true),relief={available:true,ground:(x,y)=>13+.0687*x+.07*y};
  relief.ground=extra.ground(relief.ground);
  assert.equal(relief.ground(0,0),13);assert.ok(Math.abs(relief.ground(100,0)-14.68)<1e-9);
  const geo=geometry(sites.square,extra.replace([]),relief);extra.add(geo,relief.ground);
  assert.deepEqual(Object.keys(geo.fronts).sort(),['electra','olympion']);
  for(const [key,cornice,crop] of [['electra',23.8,432],['olympion',24.4,460]]){
    const front=geo.fronts[key],wall=geo.faces.filter(f=>f.tex==='pass6-'+key).flatMap(f=>f.pts);
    // One level line for the whole cornice, at the measured height over the paving in the centre.
    const line=wall.filter(p=>Math.abs(p[2]-13-cornice)<.02);
    assert.ok(line.length>20&&Math.max(...line.map(p=>p[0]))-Math.min(...line.map(p=>p[0]))>7);
    assert.ok(front.top-front.bottom>13&&front.top-13<cornice);
    assert.ok(residual(front).rms<6,key+' '+residual(front).rms);
    const panels=historicPanels(front,crop);
    assert.equal(panels.length,front.bays*2);
    assert.ok(panels.every(f=>f.pts.flat().every(Number.isFinite)));
  }
  // An archival photograph lies over the measured wall. Nothing of the wall is taken away for it.
  assert.ok(!geo.faces.some(f=>f.tex.startsWith('pass6-')&&f.front));
});
