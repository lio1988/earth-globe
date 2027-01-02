// Fixed fits to the unmodified Commons frames (see docs/phase1-el.md).
// Position and FOV are estimates. Heights relative to the building datum.
import {rad} from './geo.js';
import {referencePoints} from './photo.js';
const frames={
  electra:[960,644,27.3554,44.1541,-5.1817,14.577,46.831],
  olympion:[1000,670,19.6758,42.1504,86.0582,12.7575,35.868]
};
export function referenceView(front){
  const [width,height,x,y,heading,pitch,fov]=front.frame??frames[front.key];
  const cam={x,y,heading,pitch,fov,eye:1.70};
  return {width,height,cam,ground:()=>front.floor};
}
export function project([x,y,z],{cam,width,height,ground}){
  const yaw=cam.heading*rad,tilt=cam.pitch*rad;
  const e=x-cam.x,n=y-cam.y,u=z-ground(cam.x,cam.y)-cam.eye;
  const f=e*Math.sin(yaw)+n*Math.cos(yaw),depth=f*Math.cos(tilt)+u*Math.sin(tilt);
  if(depth<=.16)throw RangeError('Point behind camera');
  const k=height/2/Math.tan(cam.fov*rad/2)/depth;
  return [width/2+k*(e*Math.cos(yaw)-n*Math.sin(yaw)),height/2+k*(f*Math.sin(tilt)-u*Math.cos(tilt))];
}
export function residual(front,view=referenceView(front)){
  const {width,height}=view;
  const marks=(front.anchors??referencePoints(front.key)).map(([x,y],i)=>{
    const target=[x*width,y*height];
    const xy=front.point((i%3)*front.bays/2);
    const model=project([...xy,i<3?front.top:front.bottom],view);
    return {target,model,distance:Math.hypot(model[0]-target[0],model[1]-target[1])};
  });
  return {marks,rms:Math.sqrt(marks.reduce((s,m)=>s+m.distance**2,0)/marks.length)};
}
