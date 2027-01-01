// Small, read-only MVT 2 decoder for polygon footprints and street lines.
// https://mapbox.github.io/vector-tile-spec/ and https://openmaptiles.org/schema/
import {frame,lonLat,tilesFor,bounds} from './geo.js';
import {decodeLine} from '../traffic.js';
const decoder=new TextDecoder();
class Stream {
  constructor(bytes){this.b=bytes;this.p=0}
  uint(){
    let n=0,f=1;
    for(let i=0;i<10&&this.p<this.b.length;i++){
      const c=this.b[this.p++];n+=(c&127)*f;
      if(c<128)return n;
      f*=128;
    }
    throw Error('Invalid vector integer');
  }
  take(n){
    const from=this.p;
    if(n>this.b.length-from)throw Error('Incomplete vector field');
    this.p+=n;return this.b.subarray(from,this.p);
  }
  fields(fn){
    while(this.p<this.b.length){
      const key=this.uint(),type=key&7,id=key>>>3;
      if(type===0)fn(id,this.uint(),type);
      else if(type===2)fn(id,this.take(this.uint()),type);
      else if(type===1||type===5)fn(id,this.take(type===1?8:4),type);
      else throw Error('Invalid wire type');
    }
  }
}
function value(bytes){
  let out;
  new Stream(bytes).fields((id,v)=>{
    if(id===1)out=decoder.decode(v);
    else if(id===2||id===3){
      const view=new DataView(v.buffer,v.byteOffset,v.byteLength);
      out=id===2?view.getFloat32(0,true):view.getFloat64(0,true);
    }else out=id===6?signed(v):v;
  });
  return out;
}
const signed=v=>v%2?-(v+1)/2:v/2;
function paths(bytes){
  let x=0,y=0,line;const reader=new Stream(bytes),out=[];
  while(reader.p<bytes.length){
    const k=reader.uint(),op=k&7,n=k>>>3;
    if(op===7)continue;
    if((op!==1&&op!==2)||!n)throw Error('Unsupported vector path');
    for(let i=0;i<n;i++){
      if(op===1){line=[];out.push(line)}
      x+=signed(reader.uint());y+=signed(reader.uint());line.push([x,y]);
    }
  }
  return out;
}
const wanted=new Set(['building','transportation','water','landcover','park','landuse']);
export function decodeTile(bytes,tx,ty,site){
  const features=[],{xy}=frame(site.center);
  new Stream(bytes).fields((field,bytes)=>{
    if(field!==3)return;
    const keys=[],values=[],records=[];let name,extent=4096;
    new Stream(bytes).fields((id,v)=>{
      if(id===1)name=decoder.decode(v);
      if(id===2)records.push(v);
      if(id===3)keys.push(decoder.decode(v));
      if(id===4)values.push(v);
      if(id===5)extent=v;
    });
    if(!wanted.has(name)||!extent)return;
    const project=([x,y])=>xy(lonLat(tx+x/extent,ty+y/extent,14));
    const corner=project([0,0]),opposite=project([extent,extent]);
    const convert=([x,y])=>[corner[0]+x*(opposite[0]-corner[0])/extent,corner[1]+y*(opposite[1]-corner[1])/extent];
    for(const chunk of records){
      const props=Object.create(null);let type,geom,id;
      new Stream(chunk).fields((tag,v)=>{
        if(tag===1)id=v;
        if(tag===2){
          const tags=new Stream(v);
          while(tags.p<v.length){
            const key=keys[tags.uint()],raw=values[tags.uint()];
            if(raw&&['class','render_height','render_min_height','hide_3d','brunnel'].includes(key))props[key]=value(raw);
          }
        }
        if(tag===3)type=v;
        if(tag===4)geom=v;
      });
      if(!geom||props.brunnel==='tunnel'||(type!==3&&!(type===2&&name==='transportation')))continue;
      let feature;
      for(const path of paths(geom)){
        if(path.length<(type===3?3:2))continue;
        const ring=path.map(convert),box=bounds(ring);
        if(box[0]>320||box[1]>320||box[2]<-320||box[3]<-320)continue;
        const area=ring.reduce((acc,[x,y],i)=>{const [u,v]=ring[(i+1)%ring.length];return acc+x*v-y*u},0);
        // In the local north-up frame outer rings are clockwise.
        if(type===3&&area>0){feature?.rings.push(ring);continue}
        feature={name,props,box,rings:[ring],id,type};features.push(feature);
      }
    }
  });
  return features;
}
export async function vectors(site,signal){
  const src=await fetch('https://tiles.openfreemap.org/planet',{signal});
  if(!src.ok)throw Error('Tile index');
  const spec=await src.json(),tpl=spec.tiles[0];
  if(new URL(tpl).origin!=='https://tiles.openfreemap.org'||spec.maxzoom<14)throw Error('Tile source');
  const tiles=await Promise.allSettled(tilesFor(site,14).map(async ([x,y])=>{
    const url=tpl.replace('{z}','14').replace('{x}',x).replace('{y}',y);
    const tile=await fetch(url,{signal});
    if(!tile.ok)throw Error('Tile');
    const data=new Uint8Array(await tile.arrayBuffer());
    if(!data.length||data.length>5000000)throw Error('Bad tile size');
    return decodeTile(data,x,y,site);
  }));
  const items=[],seen=new Set();
  for(const entry of tiles)for(const feature of entry.value||[]){
    const key=feature.name+':'+feature.box.map(n=>n.toFixed(1)).join(',');
    if(!seen.has(key)){seen.add(key);items.push(feature)}
  }
  if(!items.some(x=>x.name==='building'))throw Error('No building data');
  return {items,partial:tiles.some(t=>t.status==='rejected'),date:spec.version};
}
export async function fallbackRoads(site,signal){
  const {xy}=frame(site.center);
  const response=await fetch(new URL('../assets/roads/thessaloniki.json',import.meta.url),{signal});
  const data=await response.json(),items=[];
  for(const [,rank,,line] of Object.values(data.ways)){
    const ring=decodeLine(line).map(xy),box=bounds(ring);
    if(box[0]>320||box[1]>320||box[2]<-320||box[3]<-320)continue;
    items.push({name:'transportation',props:{class:rank>1?'primary':'minor'},type:2,box,rings:[ring]});
  }
  return {items,partial:true};
}
