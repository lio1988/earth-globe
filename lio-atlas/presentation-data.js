// Versioned EOX mosaic. Tile order in this WMTS endpoint is z / y / x.
export const SATELLITE = Object.freeze({
  id: 'satellite-2016',
  year: 2016,
  layer: 's2cloudless_3857',
  tiles: 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg',
  provider: 'https://cloudless.eox.at',
  license: 'https://creativecommons.org/licenses/by/4.0/',
  licensePage: 'https://cloudless.eox.at/license-non-commercial',
  capabilities: 'https://tiles.maps.eox.at/wmts/1.0.0/WMTSCapabilities.xml',
  maxzoom: 14,
  attribution: '<a href="https://cloudless.eox.at" target="_blank" rel="noopener">EOxCloudless</a> https://cloudless.eox.at by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016 &amp; 2017). <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>'
});

export const DESTINATIONS = [
  {id:'greece', el:'Ελλάδα', en:'Greece', bounds:[[19.0,34.5],[29.5,42.5]]},
  {id:'crete', el:'Κρήτη', en:'Crete', bounds:[[23.4,34.8],[26.4,35.75]]},
  {id:'athens', el:'Αθήνα', en:'Athens', bounds:[[23.62,37.90],[23.84,38.07]]},
  {id:'central-athens', el:'Κέντρο Αθήνας', en:'Central Athens', bounds:[[23.65,37.94],[23.81,38.05]]},
  {id:'alps', el:'Άλπεις', en:'Alps', bounds:[[5,43.8],[15.5,48.3]]},
  {id:'himalaya', el:'Ιμαλάια', en:'Himalayas', bounds:[[80,26],[93,32]]},
  {id:'grandcanyon', el:'Μεγάλο Φαράγγι', en:'Grand Canyon', bounds:[[-114.5,34.8],[-109.5,37.5]]}
];

export const LIGHT_MODES = ['cycle','now','day'];
export function defaultPresentation() {
  return {basemap:'map', presentation:false, lighting:'now', clouds:true, atmosphere:true};
}

export function normalizePresentation(value) {
  const defaults=defaultPresentation();
  if(!value||typeof value!=='object'||Array.isArray(value))return defaults;
  return {
    basemap:value.basemap===SATELLITE.id?SATELLITE.id:'map',
    presentation:value.presentation===true,
    lighting:LIGHT_MODES.includes(value.lighting)?value.lighting:'now',
    clouds:typeof value.clouds==='boolean'?value.clouds:true,
    atmosphere:typeof value.atmosphere==='boolean'?value.atmosphere:true
  };
}

// Shared URLs are authoritative when they specify presentation settings.
export function readPresentationHash(params, previous) {
  const state=normalizePresentation(previous);
  if(params.has('basemap'))state.basemap=params.get('basemap')===SATELLITE.id?SATELLITE.id:'map';
  if(params.has('presentation'))state.presentation=params.get('presentation')==='1';
  if(LIGHT_MODES.includes(params.get('light')))state.lighting=params.get('light');
  if(['0','1'].includes(params.get('clouds')))state.clouds=params.get('clouds')==='1';
  if(['0','1'].includes(params.get('atmosphere')))state.atmosphere=params.get('atmosphere')==='1';
  if(state.presentation&&params.get('presentation')==='1'&&!params.has('basemap')&&!previous?.presentation)state.basemap=SATELLITE.id;
  return state;
}

export function writePresentationHash(params, state) {
  const s=normalizePresentation(state);
  if(s.basemap===SATELLITE.id||s.presentation)params.set('basemap',s.basemap);
  if(s.presentation) {
    params.set('presentation','1');
    params.set('light',s.lighting);
    params.set('clouds',s.clouds?'1':'0');
    params.set('atmosphere',s.atmosphere?'1':'0');
  }
  return params;
}

const RAD=Math.PI/180;
export function wrapLongitude(lng) {return ((lng+180)%360+360)%360-180;}

// Approximate subsolar point, based on the same calculation as the original globe.
export function subsolarPoint(date) {
  const start=Date.UTC(date.getUTCFullYear(),0,0);
  const day=(date.getTime()-start)/86400000;
  const lat=-23.44*Math.cos((2*Math.PI/365.24)*(day+10));
  const utc=date.getUTCHours()+date.getUTCMinutes()/60+date.getUTCSeconds()/3600;
  return {lng:wrapLongitude(-(utc-12)*15),lat};
}

export function unitVector(lng,lat) {
  const a=lng*RAD,b=lat*RAD;
  return [Math.cos(b)*Math.sin(a),Math.sin(b),Math.cos(b)*Math.cos(a)];
}

// Viewer-relative illustrative lighting that keeps the day/night transition visible.
export function illustrativeSun(center) {
  const front=unitVector(center.lng,center.lat);
  const a=center.lng*RAD,b=center.lat*RAD;
  const right=[Math.cos(a),0,-Math.sin(a)];
  const up=[-Math.sin(b)*Math.sin(a),Math.cos(b),-Math.sin(b)*Math.cos(a)];
  const v=front.map((f,i)=>f*.71-right[i]*.64+up[i]*.30);
  const n=Math.hypot(...v);
  const [x,y,z]=v.map(c=>c/n);
  return {lng:Math.atan2(x,z)/RAD,lat:Math.asin(Math.max(-1,Math.min(1,y)))/RAD};
}

export const MERCATOR_LIMIT=85.0511287798;
export function mercatorLatitude(y) {
  return Math.atan(Math.sinh(Math.PI*(1-2*y)))/RAD;
}

function smooth(a,b,x) {const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);}

export function lightingPixels(width,height,sun,enabled=true) {
  const pixels=new Uint8ClampedArray(width*height*4);
  if(!enabled)return pixels;
  const s=unitVector(sun.lng,sun.lat);
  const columns=Array.from({length:width},(_,x)=>unitVector(-180+(x+.5)/width*360,0));
  for(let y=0;y<height;y++) {
    const lat=mercatorLatitude((y+.5)/height)*RAD;
    const c=Math.cos(lat),v=Math.sin(lat);
    for(let x=0;x<width;x++) {
      const dot=c*(columns[x][0]*s[0]+columns[x][2]*s[2])+v*s[1];
      const night=1-smooth(-.15,.22,dot);
      const dusk=Math.exp(-Math.pow(dot/.14,2));
      const i=(y*width+x)*4;
      const duskAlpha=dusk*.13*(1-night*.55);
      const nightAlpha=night*.76;
      const alpha=nightAlpha+duskAlpha*(1-nightAlpha);
      if(alpha>0) {
        const weights=[nightAlpha, duskAlpha*(1-nightAlpha)];
        const nightColor=[3,10,32],duskColor=[224,112,54];
        for(let k=0;k<3;k++)pixels[i+k]=(nightColor[k]*weights[0]+duskColor[k]*weights[1])/alpha;
        pixels[i+3]=alpha*255;
      }
    }
  }
  return pixels;
}

export function cloudPixels(width,height) {
  const pixels=new Uint8ClampedArray(width*height*4);
  // Deterministic 3D noise avoids a seam at the date line.
  const hash=(x,y,z)=>{
    let h=Math.imul(x,374761393)+Math.imul(y,668265263)+Math.imul(z,1442695041);
    h=Math.imul(h^(h>>>13),1274126177);
    return ((h^(h>>>16))>>>0)/4294967295;
  };
  const noise=(x,y,z)=>{
    const X=Math.floor(x),Y=Math.floor(y),Z=Math.floor(z);
    let a=x-X,b=y-Y,c=z-Z;
    a=a*a*(3-2*a);b=b*b*(3-2*b);c=c*c*(3-2*c);
    const mix=(p,q,t)=>p+(q-p)*t;
    return mix(
      mix(mix(hash(X,Y,Z),hash(X+1,Y,Z),a),mix(hash(X,Y+1,Z),hash(X+1,Y+1,Z),a),b),
      mix(mix(hash(X,Y,Z+1),hash(X+1,Y,Z+1),a),mix(hash(X,Y+1,Z+1),hash(X+1,Y+1,Z+1),a),b),c);
  };
  for(let y=0;y<height;y++) {
    const lat=mercatorLatitude((y+.5)/height);
    for(let x=0;x<width;x++) {
      const v=unitVector(-180+(x+.5)/width*360,lat);
      let sum=0,amp=.55,total=0,f=3;
      for(let o=0;o<4;o++) {
        sum+=amp*noise(v[0]*f+11,v[1]*f*1.25+7,v[2]*f+3);
        total+=amp;amp*=.5;f*=2.1;
      }
      const i=(y*width+x)*4;
      pixels[i]=248;pixels[i+1]=250;pixels[i+2]=255;
      pixels[i+3]=Math.round(smooth(.49,.76,sum/total)*150);
    }
  }
  return pixels;
}

export function cloudOpacity(zoom) {return 1-smooth(2.5,5,zoom);}
