import {aligned} from '../lio-atlas/experiments/aristotelous/framing.js';
import {frame, sites, camera} from '../lio-atlas/street/geo.js';
import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const fronts={electra:{key:'electra',floor:0},olympion:{key:'olympion',floor:0}};
const relative=frame(sites.square.center);
const poses=['seafront','P065','olympion','electra'].map(id=>{
  const {cam,width,height}=aligned(id,fronts);
  return {id,width,height,cam,lonLat:relative.ll([cam.x,cam.y]),datum:'square plane',projection:'rectilinear',texture:false}
});
const standardRoutes=Object.entries(sites).map(([id,v])=>({id,center:v.center,eyeLonLat:v.eye,cam:camera(v),datum:'eye above terrain'}));
writeFileSync(resolve(process.env.OUT,'cameras.json'),JSON.stringify({
  units:'ENU metres relative to square for fixed poses, heading clockwise from north, pitch and vertical FOV in degrees',
  origin:sites.square.center,poses,standardRoutes,calibration:'estimated. Lock the camera, frame, clipping and ground before comparison.',
  motion:{start:{x:-23,y:1.3,eye:1.7,fov:60,pitch:2.501428,heading:53.947445},stepDegrees:1,intervals:36,discard:6},
},null,2)+'\n');
