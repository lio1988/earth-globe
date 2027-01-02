// Pass 4 is enabled only in the private review kit. Geometry in local ENU metres.
// A source triangle is evidence of image support, not a surveyed wall in map space.
import {bounds,frame,sites,inside} from './geo.js';
import {withOutlines} from './outlines.js';

export function offlineSquare({features},surface){
  const origin=sites.square.center;
  if(surface.properties?.osm_id!=='r16837073'||surface.geometry?.type!=='Polygon'||
    surface.geometry.coordinates.length!==17||features.length!==71)throw Error('Unexpected survey');
  const {xy}=frame(origin),items=withOutlines([]);
  function ring(points){
    const row=points.map(xy);
    if(Math.hypot(row[0][0]-row.at(-1)[0],row[0][1]-row.at(-1)[1])<.001)row.pop();
    const area=row.reduce((acc,[x,y],i)=>{const [a,b]=row[(i+1)%row.length];return acc+x*b-y*a},0);
    return area>0?row.reverse():row;
  }
  for(const feature of features){
    const p=feature.properties;
    // Keep Atlas' two custom profiles, materials, openings and collision volumes.
    if(['w26751274','w144215746'].includes(p.osm_id))continue;
    const rings=feature.geometry.coordinates.map(ring);
    const height=parseFloat(p.height),levels=Number(p['building:levels']);
    const props={render_height:height>0?height:levels>0?levels*3.2:18,
      basis:height>0?'OSM':levels>0?'levels':'default',osm_id:p.osm_id};
    items.push({name:'building',rings,box:bounds(rings[0]),props});
  }
  // The two OSM ways are complementary portions of a single exterior ring.
  // Never close each way independently. Canvas fills the inner rings even-odd.
  const rings=surface.geometry.coordinates.map(ring);
  const [outside,...lawns]=rings;
  if(!inside(0,0,outside)||!lawns.every(p=>inside(...p[0],outside)))throw Error('Unexpected square topology');
  items.push({name:'transportation',type:3,rings,box:bounds(outside),props:{class:'pedestrian',pass4:true}});
  for(const lawn of lawns){
    items.push({name:'park',type:3,rings:[lawn],box:bounds(lawn),props:{class:'grass',pass4:true}});
  }
  return items;
}

// Manual 01 ties at the upper and lower storey boundaries, in the unscaled
// 5184 × 3456 source. From left edge, then each window axis, then right edge.
// The account of these ties and the fitted model must stay distinct from raw XYZ.
const ties={
  olympion:{
    top:[[2732,1576],[2810,1581],[2901,1584],[2994,1584],[3087,1582],[3170,1576],[3250,1569],[3320,1561],[3383,1551],[3436,1542],[3468,1537]],
    base:[[2723,1906],[2800,1910],[2892,1911],[2984,1913],[3074,1914],[3161,1914],[3240,1913],[3313,1912],[3375,1911],[3430,1910],[3462,1909]]
  },
  electra:{
    top:[[1359,1456],[1370,1469],[1398,1485],[1437,1500],[1486,1513],[1548,1525],[1617,1535],[1694,1544],[1779,1551],[1860,1557],[1936,1561],[1977,1563]],
    base:[[1332,1842],[1345,1845],[1371,1851],[1407,1856],[1453,1861],[1511,1865],[1577,1869],[1652,1872],[1730,1875],[1810,1878],[1890,1880],[1930,1882]]
  }
};
// Upper building-only source crops. No street, vegetation in front of the
// lower storey, or unobserved bottom corners are extended by extrapolation.
export const crops={olympion:[2680,1340,1140,540],electra:[1280,1260,720,620]};
const mix=(a,b,t)=>a.map((x,i)=>x+t*(b[i]-x));
const cross=([x,y],[a,b],[c,d])=>(a-x)*(d-y)-(c-x)*(b-y);
function cut(poly,evaluate){
  const output=[];
  if(!poly.length)return output;
  let p=poly.at(-1),d=evaluate(p);
  for(const q of poly){
    const e=evaluate(q);
    if((d<0)!==(e<0))output.push(mix(p,q,d/(d-e)));
    if(e>=0)output.push(q);
    p=q;d=e;
  }
  return output;
}
const clip=(poly,a,b)=>cut(poly,p=>cross(a,b,p));
function patches(front){
  const {top,base}=ties[front.key],out=[];
  for(let i=1;i<top.length;i++){
    const u=i===1?0:i-1.5,v=Math.min(i-.5,front.bays);
    const a=top[i-1],b=top[i],c=base[i],d=base[i-1];
    out.push([[a,b,c],[[u,1],[v,1],[v,0]]],[[a,c,d],[[u,1],[v,0],[u,0]]]);
  }
  return out;
}
// Clip in source image space before draping. Splitting at each control interval
// keeps the photo on the curved façade. No Delaunay interpolation across gaps.
export function registeredFaces(front,mesh){
  const key=front.key,faces=[],kept=new Set(),tex='document';
  const [x,y,w,h]=crops[key],tiles=patches(front);
  const pts=mesh.uv.map(([u,v])=>[u*2,v*2]);
  const rejected=new Set(mesh.checks.filter(row=>row[5]>8).map(row=>row[0]));
  const last=front.top-front.bottom;
  for(let id=0;id<mesh.faces.length;id++){
    const indices=mesh.faces[id];
    if(rejected.has(id)||indices.some(i=>!(mesh.distances[i]<=4)))continue;
    const src=indices.map(i=>pts[i]);
    for(const [[a,b,c],domain] of tiles){
      let shape=clip(clip(clip(src,a,b),b,c),c,a);
      // Avoid cutting through the unsupported bottom windows or extending
      // the photograph across the corner to a different elevation.
      const cinema=key==='olympion';
      if(cinema?domain[0][0]>=7:domain[1][0]<=3)continue;
      const limit=cinema?7:3;
      const line=(axis,value,positive)=>cut(shape,p=>{
        const weight=k=>domain[k][axis]-value;
        const side=weight(0)*cross(p,b,c)+weight(1)*cross(a,p,c)+weight(2)*cross(a,b,p);
        return positive?side:-side;
      });
      shape=line(0,limit,!cinema);
      shape=line(1,cinema?front.step/last:.56,true);
      if(shape.length<3)continue;
      const det=cross(a,b,c);
      const points=shape.map(p=>{
        const i=cross(a,p,c)/det,j=cross(a,b,p)/det;
        const [u,v]=domain[0].map((n,k)=>n+i*(domain[1][k]-n)+j*(domain[2][k]-n));
        return [...front.bayPoint(u,.225),front.bottom+v*last];
      });
      for(let j=2;j<shape.length;j++){
        if(Math.abs(cross(shape[0],shape[j-1],shape[j]))<.01)continue;
        // Image +y is down, so reverse winding for outward normals in ENU.
        const ix=[0,j,j-1,j-1];
        const uv=ix.map(i=>[(shape[i][0]-x)/w,(shape[i][1]-y)/h]);
        if(uv.some(pair=>pair.some(q=>!Number.isFinite(q)||q<=0||q>=1)))continue;
        faces.push({tex,pts:ix.map(i=>points[i]),uv,light:1,source:id});
        kept.add(id);
      }
    }
  }
  return {faces,kept:[...kept]};
}

export function prepareLayer(front,mesh,photo,engine){
  const {faces,kept}=registeredFaces(front,mesh);
  if(!faces.length)throw Error('No matching surface');
  const texture=document.createElement('canvas');
  texture.width=texture.height=1024;
  const g=texture.getContext('2d');g.imageSmoothingQuality='high';
  g.drawImage(photo,0,0,1024,1024);
  return {model:engine.upload({document:texture},faces),kept};
}
export function combine(scene,layer){
  if(!layer&&!scene.photos.size)return scene.original;
  const omit=new Set(scene.photos.keys());
  const rows=scene.original.filter(f=>!omit.has(f.front));
  rows.push(...Array.from(scene.photos.values()).flat());
  for(const key of layer?.keys??[]){
    if(!omit.has(key)&&layer.models[key])rows.push(...layer.models[key].model);
  }
  return rows;
}

// Visual registration to the supplied street-level screenshot. Never a GPS fix.
// 1920 × 956 reference, pinhole estimate. Keep the span of the square in portrait.
export function streetReference(aspect){
  return {x:-28.032,y:-1.627,heading:54.235,pitch:2.364,eye:1.70,
    fov:Math.min(83,360/Math.PI*Math.atan(960/(1957.7*aspect)))};
}
