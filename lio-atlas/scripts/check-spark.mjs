import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {geometry} from '../street/model.js';
import {sites} from '../street/geo.js';
import {withOutlines} from '../street/outlines.js';
import {referenceView,project} from '../street/reference.js';
import {anchor,makeMesh,cameraFor} from '../street/spark.js';
globalThis.self=globalThis;
const dir=resolve(process.argv[2]||'node_modules');
const THREE=await import(pathToFileURL(resolve(dir,'three/build/three.module.js')));
const Spark=await import(pathToFileURL(resolve(dir,'@sparkjsdev/spark/dist/spark.module.js')));
const {electra}=geometry(sites.square,withOutlines([]),{ground:()=>0}).fronts;
const mesh=await makeMesh(THREE,Spark,electra);
const view=referenceView(electra),camera=cameraFor(THREE,view);
const {origin,right,up,out,ll}=anchor(electra);
let max=0;
for(let i=0;i<mesh.numSplats;i++){
  const center=mesh.splats.getSplat(i).center;
  const world=origin.map((v,k)=>v+right[k]*center.x+up[k]*center.y+out[k]*center.z);
  const [x,y]=project([world[0],-world[2],world[1]],view);
  const p=center.clone().applyMatrix4(mesh.matrixWorld).project(camera);
  max=Math.max(max,Math.hypot(x-(1+p.x)*view.width/2,y-(1-p.y)*view.height/2));
  assert.ok(x>0&&x<view.width&&y>0&&y<view.height);
}
assert.ok(max<.001&&mesh.numSplats>300);
console.log({splats:mesh.numSplats,lonLat:ll,maximumProjectionDifferencePx:max});
mesh.dispose();
if(process.argv[3]){
  const {readFile}=await import('node:fs/promises');
  const {decodeCloud,cloudMesh}=await import('../street/cloud.js');
  const captures=decodeCloud(await readFile(process.argv[3],'utf8'));
  for(const shot of captures){
    const trial=await cloudMesh(THREE,Spark,shot);
    let sum=0;
    for(let i=0;i<shot.count;i++){
      const center=trial.splats.getSplat(i).center;
      sum+=center.distanceToSquared(new THREE.Vector3().fromArray(shot.xyz,i*3));
    }
    const error=Math.sqrt(sum/shot.count);
    assert.ok(error<.02);
    console.log(shot.label,trial.numSplats,'points, packed-coordinate RMS in local units',error);
    trial.dispose();
  }
}
