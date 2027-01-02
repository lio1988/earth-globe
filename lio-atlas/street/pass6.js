// Plateia Aristotelous, Pass 6, in the street walk: measured façades, open arcades, eleven corrected outlines.
// Textures and surfaces CC BY-SA 4.0 (authors: assets/aristotelous/SOURCES.csv). Outlines ODbL 1.0, © OpenStreetMap contributors.
import {bounds,frame,inside,sites} from './geo.js';
import {local} from './plaza.js';

// Paving measured from the photographs, within about 1 m per 100 m. Zero in the centre of the square.
const paving=(x,y)=>.0168*x+.0082*y;
const within=n=>Math.min(.9995,Math.max(.0005,n));
// The two curved fronts for the photo tools of the app. Corners in metres, heights over the paving in the middle of the front.
// frame: size of the reference photograph and its camera (eye 1.70 m), fitted to the measured front.
// anchors: both ends and the middle of the band between top and bottom, as the photogrammetry places them in that photograph.
const curves={
  electra:{start:[39.54,79.94],end:[4.34,72.43],bays:10,top:22.68,bottom:8.38,
    frame:[960,644,27.1135,37.5172,-8.0114,14.3297,46.0888],
    anchors:[[0.1719,0.1967],[0.4985,0.2839],[0.8244,0.2246],[0.1348,0.5817],[0.4946,0.6249],[0.8517,0.6036]]},
  olympion:{start:[70.19,25.13],end:[65.9,61.11],bays:9,top:22.69,bottom:8.39,
    frame:[1000,670,7.2920,38.8649,85.5230,9.5949,28.1666],
    anchors:[[0.1278,0.1622],[0.5034,0.2309],[0.8836,0.1786],[0.1116,0.6128],[0.5045,0.6388],[0.9015,0.616]]}
};
const ends=Object.fromEntries(Object.entries(curves).map(([key,{start,end,bays}])=>[key,{start:local(start),end:local(end),bays}]));

const base=new URL('../assets/aristotelous/',import.meta.url).href;

// Needs model/ and map/ of the package in assets/aristotelous/.
// card: true when the graphics card draws (open arcades). Otherwise flat walls with square textures for render.js.
export async function pass6(card){
  const get=async(path,kind)=>{const r=await fetch(base+path);if(!r.ok)throw Error('Pass 6: '+path);return r[kind]()};
  const [obj,map]=await Promise.all([get('model/'+(card?'arcades-open':'facades-light')+'.obj','text'),get('map/outlines-adjusted.geojson','json')]);
  const places=[],at=[],list=[];let tex='';
  for(const line of obj.split('\n')){
    const [key,...w]=line.trim().split(' ');
    if(key==='v')places.push(w.map(Number));
    else if(key==='vt')at.push([within(+w[0]),within(1-w[1])]);
    else if(key==='usemtl')tex=w[0];
    else if(key==='f'){
      // An arch has many corners: cut it into quads that share the first one.
      const q=w.map(c=>c.split('/').map(n=>n-1));
      for(let i=1;i<q.length-1;i+=2)list.push({tex,q:[q[0],q[i],q[i+1],q[Math.min(i+2,q.length-1)]]});
    }
  }
  const faces=ground=>list.map(({tex,q})=>{
    const pts=q.map(([i])=>{const [x,y,z]=places[i];return [x,y,z-paving(x,y)+ground(x,y)]});
    return tex==='plain'?{tex:'plaster',pts,light:.9,uv:[[0,1],[2,1],[2,0],[0,0]]}:{tex:'pass6-'+tex,pts,light:1,uv:q.map(([,j])=>at[j])};
  });
  const names=[...new Set(list.map(f=>f.tex))].filter(name=>name!=='plain');
  const textures=Object.fromEntries(await Promise.all(names.map(async name=>{
    // Alpha 0 is sky over the cornice. The renderer leaves it out when the source says "cutout".
    let image=await createImageBitmap(await get('model/textures/'+name+'.webp','blob'),{premultiplyAlpha:'none'});
    if(!card){
      const square=document.createElement('canvas');square.width=square.height=1024;
      square.getContext('2d',{willReadFrequently:true}).drawImage(image,0,0,1024,1024);image.close();image=square;
    }
    image.cutout=true;return ['pass6-'+name,image];
  })));
  const {xy}=frame(sites.square.center);
  const buildings=map.features.map(({geometry,properties:p})=>{
    const ring=geometry.coordinates[0].slice(0,-1).map(xy),n=ring.length;
    // Rings of the vector tiles run clockwise, these counterclockwise.
    return {ring:ring.reverse(),measured:new Set(p.measured_edges.map(i=>(2*n-2-i)%n)),point:xy(p.inside),top:p.cornice_m};
  });
  // The eleven buildings get their measured outline and height. geometry() leaves out the edges listed in "measured".
  function replace(items){
    const hit=new Set(),found=buildings.map(b=>{
      const old=items.filter(f=>f.name==='building'&&(inside(...b.point,f.rings[0])||inside((f.box[0]+f.box[2])/2,(f.box[1]+f.box[3])/2,b.ring)));
      old.forEach(f=>hit.add(f));
      const main=old.find(f=>inside(...b.point,f.rings[0])),box=bounds(b.ring);
      const holes=(main?.rings.slice(1)??[]).filter(r=>r.every(([x,y])=>inside(x,y,b.ring)));
      return {...main,name:'building',rings:[b.ring,...holes],ends,box,measured:b.measured,
        props:{...main?.props,hide_3d:false,render_height:b.top-paving((box[0]+box[2])/2,(box[1]+box[3])/2)}};
    });
    return items.filter(f=>!hit.has(f)).concat(found);
  }
  // The elevation tiles count rooftops: 10 m rise per 100 m. Measured: about 2 m. With it the floors stay level.
  const ground=old=>{const level=old(0,0);return (x,y)=>level+paving(x,y)};
  // Adds the façades, and gives the two curved fronts what buildFront() sets on the estimated ones.
  function add(geo,ground){
    geo.faces.push(...faces(ground));
    for(const [key,front] of Object.entries(geo.fronts)){
      const {top,bottom,frame,anchors}=curves[key],floor=ground(...front.point(front.bays/2));
      Object.assign(front,{floor,top:floor+top,bottom:floor+bottom,frame,anchors});
    }
  }
  return {faces,textures,replace,ground,add};
}
