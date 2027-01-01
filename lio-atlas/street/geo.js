// Local tangent coordinates, metres east/north/up. Camera heading is clockwise from north.
// Centers are the POIs in assets/places/thessaloniki.json (OSM, ODbL).
export const sites = {
  tower: {name:['Λευκός Πύργος','White Tower'], center:[22.94838,40.62633], osm:'w730026417', eye:[22.94872,40.62610], pitch:18, height:33.9, radius:10.85},
  square: {name:['Αριστοτέλους','Aristotelous'], center:[22.94091,40.63234], osm:'r16837073', eye:[22.94074,40.63210], pitch:7},
  rotunda: {name:['Ροτόντα','Rotunda'], center:[22.95291,40.63331], osm:'w59559434', eye:[22.95280,40.63291], pitch:15, height:29.8, radius:18.55}
};
export const rad=Math.PI/180, clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
export function frame([lon,lat]){
  const phi=lat*rad,denom=1-.00669438*Math.sin(phi)**2;
  const east=rad*6378137*Math.cos(phi)/Math.sqrt(denom),north=rad*6335439.33/denom**1.5;
  return {xy:([lng,lt])=>[(lng-lon)*east,(lt-lat)*north],ll:([x,y])=>[lon+x/east,lat+y/north]};
}
export function camera(site) {
  const [x,y]=frame(site.center).xy(site.eye);
  return {x,y,heading:Math.atan2(-x,-y)/rad,pitch:site.pitch,eye:1.70,fov:66};
}
export function tileXY([lng,lat],z){
  const n=2**z;
  return [(lng+180)/360*n,(1-Math.asinh(Math.tan(lat*rad))/Math.PI)*n/2];
}
export function lonLat(x,y,z){
  return [x/2**z*360-180,Math.atan(Math.sinh(Math.PI*(1-2*y/2**z)))/rad];
}
export function inside(x,y,ring){
  let hit=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,b]=ring[i],[c,d]=ring[j];
    if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)hit=!hit;
  }
  return hit;
}
export function obstructed(x,y,walls){
  if(x*x+y*y>115**2)return true;
  // Maintain clearance from the exterior and courtyards, even at grazing angles.
  const margin=.45;
  for(const {box:[w,s,e,n],rings} of walls){
    if(x<w-margin||x>e+margin||y<s-margin||y>n+margin)continue;
    if(inside(x,y,rings[0])&&!rings.slice(1).some(r=>inside(x,y,r)))return true;
    for(const ring of rings)for(let i=0;i<ring.length;i++){
      const [a,b]=ring[i],[c,d]=ring[(i+1)%ring.length],u=c-a,v=d-b;
      const along=clamp(((x-a)*u+(y-b)*v)/(u*u+v*v||1),0,1);
      if((x-a-u*along)**2+(y-b-v*along)**2<margin**2)return true;
    }
  }
  return false;
}
export function advance(cam,input,dt,blocked) {
  const step=Math.min(.065,Math.max(0,dt)),ease=1-Math.exp(-11*step);
  const a=cam.heading*rad,s=Math.sin(a),c=Math.cos(a);
  const speed=(input.fast?3.5:1.55)/Math.max(1,Math.hypot(input.right,input.forward));
  const vx=speed*(s*input.forward+c*input.right),vy=speed*(c*input.forward-s*input.right);
  cam.vx=(cam.vx||0)*(1-ease)+vx*ease;
  cam.vy=(cam.vy||0)*(1-ease)+vy*ease;
  const x=cam.x+cam.vx*step,y=cam.y+cam.vy*step;
  if(!blocked(x,cam.y))cam.x=x;
  if(!blocked(cam.x,y))cam.y=y;
  cam.vz=(cam.vz||0)*(1-ease)+input.lift*9*ease;
  cam.eye=clamp(cam.eye+cam.vz*step,1.7,65);
  if(cam.eye===1.7||cam.eye===65)cam.vz=0;
}
export function bounds(ring){
  let w=Infinity,s=Infinity,e=-Infinity,n=-Infinity;
  for(const [x,y] of ring){w=Math.min(x,w);e=Math.max(x,e);s=Math.min(y,s);n=Math.max(y,n)}
  return [w,s,e,n];
}
export function tilesFor(site,z,radius=315){
  const {ll}=frame(site.center);
  const [w,n]=tileXY(ll([-radius,radius]),z),[e,s]=tileXY(ll([radius,-radius]),z);
  const out=[];
  for(let i=Math.floor(w);i<=e;i++)for(let j=Math.floor(n);j<=s;j++)out.push([i,j]);
  return out;
}
