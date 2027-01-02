import {landmarkRoofs} from './crowning.js';
import {nikisMaterials} from './nikis.js';
import {sculptureArt} from './monument.js';
import {finish} from './quay.js';
import {detail} from './frontage.js';
import {columnSkins} from './references.js';
import {refine} from "./ornament-detail.js";
import {offlineSquare,registeredFaces} from '../../street/pass4.js';
import {sites} from '../../street/geo.js';
import {geometry} from '../../street/model.js';
import {materials,random,texture} from '../../street/materials.js';
import {ornaments} from '../../street/ornament.js';
import {axis} from '../../street/plaza.js';

export const landmarks={w26751274:'olympion',w144215746:'electra'};
const datum=[-7.99531246,-37.45351096],c=.99968824,s=.02206129,den=c*c+s*s;
// UTM zone 34N in local Atlas metres, positive z points south.
export function cityXY(x,y){return [datum[0]+c*x-s*y,datum[1]-.02206135*x-c*y]}
export function localXY(X,Z){const x=X-datum[0],z=Z-datum[1];return [(c*x-s*z)/den,(-s*x-c*z)/den]}
const badParts=new Set(['w1315886866','w1315886867']);
function buildTile(park,ground,context){
 const r=random(188),size=384;
 return texture(2048,(g,n)=>{
   const path=(rings)=>{g.beginPath();for(const ring of rings){g.moveTo(...ring[0]);for(const pt of ring.slice(1))g.lineTo(...pt);g.closePath()}};
   function fill(rings,col){path(rings);g.fillStyle=col;g.fill('evenodd')}
   function border(rings,col,w){path(rings);g.strokeStyle=col;g.lineWidth=w;g.stroke()}
   g.fillStyle='#ccc5ba';g.fillRect(0,0,n,n);g.translate(n/2,n/2);g.scale(n/size,-n/size);
   g.lineJoin='round';
   for(const ring of context.sea){
     const groups=ring.map(p=>{const out=[];for(let i=0;i<p.length;i+=2)out.push(localXY(p[i],p[i+1]));return out});
     border(groups,'#eee4d0',3);fill(groups,'#397e91')
   }
   function road(x,y,w,h){
     g.fillStyle='#ece4d5';g.fillRect(x-2,y-2,w+4,h+4);g.fillStyle='#808285';g.fillRect(x,y,w,h);
     g.fillStyle='#ece8d1';for(let i=x;i<x+w;i+=6)g.fillRect(i,y+h*.46,2.4,.15);
   }
   g.save();g.rotate(-axis);
   // Stylised bordering streets. Only the pavement and lawn boundaries are derived from OSM rings.
   road(-260,52.4,520,8.2);
   const rect=(col,x,y,w,h)=>{g.fillStyle=col;g.fillRect(x,y,w,h)};
   rect('#16555e',-205,-270,410,200);
   rect('#c7b295',-135,-70,270,6);rect('#c4bcb2',-150,-56,300,5.25);
   rect('#5b5e63',-200,-64,400,8.3);
   for(const y of [-61.25,-58.48])for(let x=-145;x<144;x+=5)rect('#d7d2bd',x,y,1.8,.13);
   for(let i=0;i<10;i++)rect('#e4dfd4',-2.7,-63.9+i*.85,4.35,.42);
   for(const x of [-36,33])for(let i=0;i<8;i++)rect('#e2dfd7',x,52.92+1.02*i,3.8,.47);
   g.fillStyle='#cec6bb';g.fillRect(-21,62,42,134);
   rect('#9b9b95',-7.7,62,11.8,130);
   for(let j=0;j<12;j++){
     rect('#9caf73',4.35,80+j*9.3,6.21,7.85);
     rect('#b1b5b1',-7.6,83+j*9.3,11.55,.37);
   }
   for(const x of [-14.4,12.4]){g.fillStyle='#6b8040';g.fillRect(x-3,72,6,56);
     for(const [rr,tint] of [[7.2,'#efe5d3'],[5.9,'#b3a995'],[5.75,'#e5d7c0'],[3.9,'#5d6161']]){g.beginPath();g.arc(x,64.9,rr,0,Math.PI*2);g.fillStyle=tint;g.fill()}
   }
   g.restore();
   g.save();path(ground);g.clip('evenodd');
   g.save();g.rotate(-axis);
   rect('#d2cdc2',-56,-54,112,106);
   const panel=[[-18.8,35.5],[-17.8,-36.2],[17.6,-37.4],[15.2,35.8]];
   fill([panel],'#aca69f');border([panel],'#736962',.21);
   border([panel.map(([x,y])=>[x*.971,y*.986])],'#847974',.12);
   for(let j=-52;j<51;j++)for(let i=-49;i<=48;i++)rect('rgba(67,58,51,'+(r()*.073)+')',i,j,.98,.98);
   for(const x of [-30,27.4]){
     rect('#9e6d61',x,-48,3,92);
     for(let i=0;i<3;i++)for(let j=0;j<92;j++){
       rect('#e0d9c9',x+.14+i,j-47.86,.72,.72);
       if((i+j)%2)rect('#b98673',x+.35+i,j-47.65,.3,.3);
     }
   }
   for(const [d,col] of [[0,'#a36855'],[.32,'#eee4d0'],[.65,'#ad7662'],[1,'#e6d6c6'],[1.41,'#ae7162'],[1.8,'#d7c5b6']])rect(col,-4.2+d,38.4+d,6-2*d,7.9-2*d);
   g.restore();g.restore();
   for(const f of park){border(f.rings,'#8e8879',.7);border(f.rings,'#f4eddd',.53);fill(f.rings,'#687f42')}
   const pixels=g.getImageData(0,0,n,n);
   for(let i=0;i<pixels.data.length;i+=4){let d=(r()-.5)*8;for(let k=0;k<3;k++)pixels.data[i+k]+=d}
   g.putImageData(pixels,0,0)
 })
}
function outskirts(rows,detailIDs){
 const out=[];
 for(const r of rows){
   if(detailIDs.has(r[0])||Math.hypot(r[5][0][0],r[5][0][1])>425)continue;
   const h=r[2],p=r[5][0],tex='wall'+out.length%6;
   for(let j=0;j<p.length;j+=2){
     const i=(j+2)%p.length,a=localXY(p[j],p[j+1]),b=localXY(p[i],p[i+1]),len=Math.hypot(a[0]-b[0],a[1]-b[1]),w=Math.max(1,Math.round(len/3.5)),v=Math.max(1,Math.round(h/3.2));
     out.push({tex,pts:[[...a,0],[...b,0],[...b,h],[...a,h]],uv:[[0,v],[w,v],[w,0],[0,0]],light:.83,owner:'distant'})
   }
   const pts=r[5].flat();
   for(let j=0;j<r[6].length;j+=3){
     const at=k=>{const i=r[6][j+k]*2;return [...localXY(pts[i],pts[i+1]),h]};
     out.push({tex:'roof',pts:[at(0),at(1),at(2),at(2)],uv:[[0,0],[1,0],[1,1],[1,1]],light:.9,owner:'distant'})
   }
 }
 return out;
}
export function prepare(input,rows,context){
 const items=offlineSquare(input.footprints,input.ground).filter(f=>!badParts.has(f.props.osm_id));
 const indices=new Map(rows.map((r,i)=>[r[0],i])),byOwner=new Map(),byIndex=new Map();
 for(const [i,f] of items.entries())if(f.name==='building'){
   const osm=f.props.osm_id||['w144215746','w26751274'][i],index=indices.get(input.links[osm]);
   if(index==null||byIndex.has(index))throw Error('Missing or duplicated match '+osm);
   const r=rows[index];
   f.props.osm_id=osm;
   // Preserve the city height outside the two landmark profiles, even for the conflicting OSM value.
   f.props.render_height=r[2];byOwner.set(osm,index);byIndex.set(index,osm);
 }
 if(byIndex.size!==69)throw Error('District membership changed');
 const geo=geometry(sites.square,items,{ground:()=>0},(f,faces,start,end)=>{
   for(let j=start;j<end;j++)faces[j].owner=f.props.osm_id;
 },detail);
 if(geo.count!==69||geo.fronts.olympion.bays!==9||geo.fronts.electra.bays!==10)throw Error('Incomplete square');
 const ground=items.find(f=>f.name==='transportation').rings,park=items.filter(f=>f.name==='park');
 const art={...materials(),...ornaments(),ground:buildTile(park,ground,context)};
 const faces=geo.faces.filter(f=>f.tex!=='ground' && !(f.owner==null&&['leaves','pine','lightgreen'].includes(f.tex)));
 art.frond=art.pine;art.palm=art.leaves;nikisMaterials(art);sculptureArt(art);finish(art);refine(geo,faces,art);landmarkRoofs(geo,faces);
 const peaks=new Map();
 for(const f of faces){
    f.owner??='public';
    if(f.owner in landmarks)for(const p of f.pts)peaks.set(f.owner,Math.max(peaks.get(f.owner)||0,p[2]));
 }
 const surfaceFaces=geo.faces.filter(f=>f.tex==='ground').map(f=>({...f,owner:'ground',uv:f.pts.map(([x,y])=>[.5+x/384,.5-y/384])}));
 // Clamp the far edge. Never repeat the square behind the city.
 for(const f of surfaceFaces)f.uv=f.uv.map(p=>p.map(x=>Math.max(0,Math.min(.99999,x))));
 const photo={},status={};
 const images=Promise.all(Object.entries(input.photos).map(async([name,src])=>{
   const image=new Image();image.src=src;await image.decode();
   const c=document.createElement('canvas');c.width=c.height=1024;
   c.getContext('2d').drawImage(image,0,0,1024,1024);
   const tex='photo_'+name;art[tex]=c;
   const {faces:patches,kept}=registeredFaces(geo.fronts[name],input.surface.buildings[name]);
   status[name]=kept.length;
   photo[name]=patches.map(f=>({...f,tex,owner:name==='olympion'?'w26751274':'w144215746'}));
 })).then(async()=>{photo.marble=await columnSkins(input.refs.P070,geo,art)});
 let backdrop;
 return {geo,items,ground,park,art,faces,peaks,photo,status,images,byIndex,byOwner,surfaceFaces,
   outskirts(){return backdrop??=outskirts(rows,new Set(Object.values(input.links)))},
   groundOutput(){
     const ring=ground[0],pts=ring.map(([x,y])=>[x,y,0]),origin=[0,0,0];
     // The 11-sided boundary is star shaped around the origin.
     const list=pts.map((p,i)=>{
       const vertices=[origin,pts[(i+1)%pts.length],p,p];
       return {pts:vertices,uv:vertices.map(([x,y])=>[.5+x/384,.5-y/384]),tex:'ground',light:1,owner:'public'}
     });
     return list
   }
 }
}
