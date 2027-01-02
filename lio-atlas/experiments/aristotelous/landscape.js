import {plaza,axis} from '../../street/plaza.js';
import {random} from '../../street/materials.js';

// Approximate plantings in the two photographs, in square axes. Verify against
// Pass4 grass rings separately. The front four are palms.
export const trees=[[-19.6,-43.8,6.6],[18.8,-43.8,6.9],[-20.8,40.1,7.6],[17.3,40.2,7.1],
 [-24,-28,6.6],[-24,-17,6.4],[-25,-12,6],[-25,12,5.7],[-25,23,6],[-25,32,5.6],
 [25,-26,6.5],[24,-18,6.8],[24,-11,6.4],[24,12,6.9],[23.8,20,7.4],[23.6,27,6.8],[23.5,35,6.3]];
export const benches=[-18.7,18].flatMap(x=>[-32,-22,-12,10,19,32].map(y=>[x,y]));
export function landscape({tree,box,cylinder,face},facades){
 const r=random(427);
 const pad=(u,v,z,w,d,h,tex)=>box(...plaza(u,v),z,w,d,h,-axis,tex);
 const p=(u,v,z)=>[...plaza(u,v),z];
 for(const [u,v,h] of trees)tree(...plaza(u,v),h);
 // Four palms. Individual leaflets taper and arc under gravity.
 for(const [u,v,h] of trees.slice(0,4)){
   const [x,y]=plaza(u,v);
   for(let j=0;j<29;j++){
     const a=j*2.3999,s=Math.sin(a),c=Math.cos(a),e=j/29,len=2.1+1.6*e+r()*.45;
     const at=(t,w=0,z=0)=>[x+t*len*c-w*s,y+t*len*s+w*c,h*.64+len*((1.95-e*1.72)*t-.85*t*t)+z];
     for(let i=0;i<12;i++){
       const t=i/12,k=t+1/12;
       face('frond',at(t,-.038),at(k,-.025),at(k,.025),at(t,.038));
       if(!i)continue;
       for(const side of [-1,1]){
        const b=side*.51*Math.sin(Math.PI*t),l=Math.min(1,k+.045);
        face(j%3?'palm':'frond',at(t),at(k-.008),at(l,b*.8,-.25),at(k,b,-.3),.67+.34*r());
       }
     }
   }
 }
 for(const [u,v] of benches){
   for(const du of [-.21,0,.21])pad(u+du,v,.39,.19,2.4,.09,'wood');
   for(const dv of [-.83,.83])pad(u,v+dv,0,.57,.21,.4,'trim');
 }
 function lamp(x,y,z,angle){
   cylinder(x,y,0,.145,.09,.94,'iron',8);
   cylinder(x,y,.94,.062,.047,z-.94,'iron',7);
   for(const s of [-1,1]){
     const a=x+s*.39*Math.cos(angle),b=y+s*.39*Math.sin(angle);
     box(a,b,z,.88,.065,.09,angle,'iron');
     cylinder(a,b,z+.08,.087,.11,.14,'iron',6);
     cylinder(a,b,z+.22,.094,.151,.22,'ivory',6);
     cylinder(a,b,z+.44,.18,.01,.095,'iron',6);
   }
 }
 for(const s of [-1,1]){
   for(const [u,v] of [[13.4,-38.5],[16.4,-12],[18.1,14.2]])lamp(...plaza(s*u,v),7.8,-axis);
   for(let j=0;j<2;j++)lamp(...plaza(s*(28+j*10),79-j*10),4.3,-axis);
   for(let j=0;j<10;j++)cylinder(...plaza(s*(4.5+j*3.4),49.35),0,.19,.15,.61,'trim',7);
   // Joined café awnings separated by side entrances.
   const rows=s>0?[[-36,6],[-1,8]]:[[-37,4],[-14,5],[16,5]];
   for(const [start,count] of rows){
     const u=s*37.6,len=count*4.85,mid=start+len/2;
     pad(u,mid,.015,10,len,.13,'wood');
     for(const sign of [-1,1]){
       pad(u+sign*4.85,mid,.19,.09,len,.94,'iron');
       pad(u+sign*4.85,mid,2.59,.18,len,.28,'shade');
     }
     for(let j=0;j<count;j++)for(const a of [-1,1]){
       const x=u+2.42*a,y=start+4.85*(j+.5);
       cylinder(...plaza(x,y),.13,.061,.061,3.39,'iron',6);
       for(const i of [-1,1])for(const k of [-1,1]){
         cylinder(...plaza(x+i*1.23,y+k*1.24),.14,.065,.065,.73,'iron',5);
         cylinder(...plaza(x+i*1.23,y+k*1.24),.87,.56,.56,.08,'wood',7,1,'sand');
       }
       const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,k])=>p(x+i*2.44,y+k*2.44,2.87));
       const top=p(x,y,3.89);
       for(let i=0;i<4;i++)face('trim',corners[i],corners[(i+1)%4],top,top,[.78,.93,.68,.77][i]+r()*.1);
     }
   }
 }
 // The foreground trees partially screen the seaward arches. These are
 // approximate street plantings, separate from the 17 lawn controls.
 for(const u of [-69,-63,-57,46.6,52.4,58.4,64.3,70.2,76.4,81.4]){
   tree(...plaza(u,-50.18),4.3+r()*1.23)
 }
 for(let i=0;i<9;i++){
   const v=82+i*10.4;
   tree(...plaza(7.5,v),6.8+2*r());
   if(i>2)tree(...plaza(-10.6,v+1.5),6.4+2*r());
 }
 // Lamps, short bollards and quay-side pavement.
 for(let u=-93;u<96;u+=16)lamp(...plaza(u,-64.7),6.4,-axis);
 for(let u=-89;u<=90;u+=1.95)cylinder(...plaza(u,-52.2),0,.09,.08,.56,'iron',6);
 for(let u=-87;u<89;u+=3)pad(u,-69.3,.005,2.97,.78,.26,'sand');
 // Two shallow ornamental basins. The dimensions are indicative.
 for(const s of [-1,1]){
   const [x,y]=plaza(s*13.4-1,64.9);
   cylinder(x,y,0,3.87,3.82,.31,'trim',28,1,'trim');
   cylinder(x,y,.31,3.49,3.49,.018,'glass',28,1,'glass');
   cylinder(x,y,.34,.5,.35,.64,'sand',9);
   // Palms around the outer ends of the crescent.
   for(const dv of [0,5]){
     const [a,b]=plaza(s*(19+dv),76-dv*.32);
     cylinder(a,b,0,.29,.22,4,'wood',8);
     for(let j=0;j<23;j++){
       const t=j*2.4,c=Math.cos(t),d=Math.sin(t),sag=2*r();
       const at=(q,w)=>[a+q*2.45*c-w*d,b+q*2.45*d+w*c,4+(3+sag)*q-4.3*q*q];
       for(let k=0;k<6;k++){
         const q=k/6,v=q+1/6,h=q=>.36*Math.sin(q*Math.PI);
         face(j%3?'frond':'palm',at(q,-h(q)),at(v,-h(v)),at(v,h(v)),at(q,h(q)),.7+.3*r());
       }
     }
   }
 }
}
