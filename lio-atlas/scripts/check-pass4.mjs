// Run explicitly with the authorised private kit beside street/. No network required.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {offlineSquare,registeredFaces,crops} from '../street/pass4.js';
import {geometry} from '../street/model.js';
import {viewpoint} from '../street/plaza.js';
import {obstructed,sites} from '../street/geo.js';
const directory=new URL('../local-kit/pass4/',import.meta.url);
const read=async f=>JSON.parse(await readFile(new URL(f,directory),'utf8'));
const items=offlineSquare(await read('square_building_footprints.geojson'),await read('square_ground.geojson'));
const geo=geometry(sites.square,items,{ground:()=>0});
const {cams,buildings}=await read('surface.json'),{views}=await read('fitted.json');
assert.equal(items.length,88);assert.equal(geo.count,71);
assert.equal(items.filter(o=>o.name==='park').length,16);
const paved=items.filter(o=>o.name==='transportation');
assert.equal(paved.length,1);assert.equal(paved[0].rings.length,17);
const area=ring=>Math.abs(ring.reduce((sum,[x,y],i)=>{
  const [a,b]=ring[(i+1)%ring.length];return sum+x*b-y*a;
},0))*.5;
const [gross,...holes]=paved[0].rings.map(area);
const net=gross-holes.reduce((s,n)=>s+n,0);
assert.ok(Math.abs(net-7542.98759)<.00001);
console.log('Paving in square metres',net);
assert.equal(cams.length,3);
assert.deepEqual((await read('crops.json'))[0],crops);
const summary={};
function stats(arr){
  const values=arr.toSorted((a,b)=>a-b);
  return [.5,.9,1].map(f=>{
    const i=f*(arr.length-1),lo=Math.floor(i),hi=Math.ceil(i);
    return +(values[lo]+(values[hi]-values[lo])*(i-lo)).toFixed(4);
  });
}
const dot=(a,b)=>a.reduce((s,n,i)=>s+n*b[i],0);
const relative=(p,r,t)=>r.map((v,i)=>dot(v,p)+t[i]);
const project=([x,y,z],f)=>[1296+f*x/z,864+f*y/z];
const cross=([x,y],[a,b],[c,d])=>(a-x)*(d-y)-(c-x)*(b-y);
function weights([a,b,c],p){
  const det=cross(a,b,c);
  return [cross(p,b,c)/det,cross(a,p,c)/det,cross(a,b,p)/det];
}
const interp=(w,pts)=>[0,1,2].map(j=>w.reduce((s,val,i)=>s+val*pts[i][j],0));
for(const [key,expected] of [['olympion',[906,339,62,1.0934]],['electra',[346,119,20,2.8087]]]){
  const front=geo.fronts[key],mesh=buildings[key];
  const {kept,faces}=registeredFaces(front,mesh);
  assert.equal(mesh.faces.length,expected[0]);assert.equal(kept.length,expected[1]);
  assert.ok(kept.every(i=>mesh.faces[i].every(j=>mesh.distances[j]<=4)));
  assert.ok(faces.flatMap(f=>f.pts.flat()).every(Number.isFinite));
  for(const aspect of [1363/936,390/844]){
    const {x,y}=viewpoint(front,aspect);assert.equal(obstructed(x,y,geo.walls),false);
  }
  const [x0,y0,w,h]=crops[key],raw=[],paired=[],model=[];
  for(const [id,u,v,X,Y] of mesh.checks){
    const tri=mesh.faces[id],pts=tri.map(i=>mesh.xyz[i]);
    const b=weights(tri.map(i=>mesh.uv[i]),[u,v]).map((val,i)=>val/pts[i][2]);
    const sum=b.reduce((s,x)=>s+x,0),point=interp(b.map(x=>x/sum),pts);
    const cam=cams[2],[a,c]=project(relative(point,cam.R,cam.t),cam.K[0][0]);
    raw.push(Math.hypot(a-X,c-Y));
    if(key!=='olympion')continue;
    for(const f of faces)if(f.source===id){
      const coords=weights(f.uv,[(2*u-x0)/w,(2*v-y0)/h]);
      if(Math.min(...coords)<-1e-6)continue;
      const p=interp(coords,f.pts),{rotation,center,f:focal}=views[2];
      const [x,y]=project(rotation.map(r=>dot(r,p.map((n,j)=>n-center[j]))),focal);
      model.push(Math.hypot(x-X,y-Y));paired.push(raw.at(-1));break;
    }
  }
  assert.equal(raw.length,expected[2]);assert.ok(Math.abs(stats(raw)[0]-expected[3])<.001);
  summary[key]={kept:kept.length,parts:faces.length,raw:stats(raw)};
  if(key==='olympion'){
    assert.equal(model.length,24);
    assert.ok(stats(model)[0]<4.1&&stats(model)[1]<8);
    summary[key].common={n:model.length,raw:stats(paired),hybrid:stats(model)};
  }
}
console.log(JSON.stringify(summary,null,2));
