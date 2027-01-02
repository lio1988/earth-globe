import {referenceView} from '../../street/reference.js';
import {rad} from '../../street/geo.js';
export const waterfront={width:2048,height:1536,cam:{x:-92.10684578,y:-126.30311216,eye:57.238,heading:36.53676,pitch:-7.99339,fov:64.869637}};
export const southward={width:1400,height:898,cam:{x:24.16943,y:87.00922,eye:26.05126,heading:194.80068,pitch:-6.85873,fov:48.477}};
export function aligned(key,fronts){
 if(key==='seafront')return waterfront;
 if(key==='P065')return southward;
 return referenceView(fronts[key])
}
export function shot(key,aspect,fronts){
 if(key==='street'){
   const fov=2/rad*Math.atan(960/(1842.97152*aspect));
   return {x:-23,y:1.3,heading:53.947445,pitch:2.501428,eye:1.70,fov:Math.min(83,Math.max(26,fov))}
 }
 const {cam,width,height}=aligned(key,fronts);
 if(key==='seafront'){
   const fov=2/rad*Math.atan(Math.tan(cam.fov*rad/2)*width/height/aspect);
   // Preserve the photographed centre for comparison. On a narrow screen tilt
   // the free camera down slightly to keep the plaza and quay on screen.
   return {...cam,pitch:aspect<1?-16:-17.8,fov:Math.max(52,Math.min(84,fov))}
 }
 return {...cam,fov:Math.min(94,2/rad*Math.atan(Math.tan(cam.fov*rad/2)*Math.max(1,width/height/aspect)))};
}
