import {solarPosition} from '../solar.js';
import {rad,clamp} from './geo.js';
const clock=new Intl.DateTimeFormat('el-GR',{timeZone:'Europe/Athens',hourCycle:'h23',hour:'2-digit',minute:'2-digit'});
export const localTime=date=>clock.format(date);
export function daylight([longitude,latitude],date){
  const sun=solarPosition(date),d=sun.latitude*rad,phi=latitude*rad,h=(sun.longitude-longitude)*rad;
  const east=Math.cos(d)*Math.sin(h),parallel=Math.cos(d)*Math.cos(h);
  const north=Math.cos(phi)*Math.sin(d)-Math.sin(phi)*parallel;
  const up=Math.sin(phi)*Math.sin(d)+Math.cos(phi)*parallel;
  const altitude=Math.asin(clamp(up,-1,1))/rad;
  const day=clamp((altitude+8)/16,0,1);
  const glow=1-Math.abs(2*day-1);
  // Limit projected shadows near the horizon. Diffuse twilight, no direct light below it.
  const beam=clamp(up/.16,0,1),length=beam/Math.max(.22,up);
  return {east,north,up,altitude,day,beam,glow,dx:-east*length,dy:-north*length};
}
// ENU normals. Only some model surfaces have a consistent winding.
export function normal([a,b,c]){
  const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],i=c[0]-a[0],j=c[1]-a[1],k=c[2]-a[2];
  const nx=y*k-z*j,ny=z*i-x*k,nz=x*j-y*i,m=Math.hypot(nx,ny,nz)||1;
  return [nx/m,ny/m,nz/m];
}
export function illumination([x,y,z],s){
  const direct=Math.max(0,x*s.east+y*s.north+z*s.up);
  return .34+.49*s.day+.38*s.beam*direct;
}
