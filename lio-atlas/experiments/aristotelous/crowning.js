// Local architectural study above the Pass4 cornices. The two profiles below
// the cornice, the source camera poses and the registration remain fixed.
import {axis,plaza} from '../../street/plaza.js';

export function landmarkRoofs(geo,faces){
 const owner={olympion:'w26751274',electra:'w144215746'};
 const axisCS=Math.cos(axis),axisSN=Math.sin(axis);
 // Remove the small exposed lip where the east eave sits behind the original
 // outline. Only trim roof and parapet faces. Keep the polygon for selection.
 for(const f of faces){
   if(f.owner!=='w26751270')continue;
   if(!['roof','plaster'].includes(f.tex)||!f.pts.every(p=>p[2]>=23.09))continue;
   f.pts=f.pts.map(([x,y,z])=>{
     const u=x*axisCS-y*axisSN,v=x*axisSN+y*axisCS;
     return [...plaza(Math.min(83.15,u),Math.max(-45.33,v)),z]
   });
 }
 for(const front of Object.values(geo.fronts)){
   const key=front.key,cinema=key==='olympion',end=front.bays;
   const P=(u,d,z)=>[...front.bayPoint(u,d),z];
   const quad=(tex,a,b,c,d,light=1,n=1,m=1)=>faces.push({owner:owner[key],tex,pts:[a,b,c,d],light,uv:[[0,m],[n,m],[n,0],[0,0]]});
   function band(tex,l,r,h,H,d,D=d,lum=1,reps=1){
     quad(tex,P(l,d,h),P(r,d,h),P(r,D,H),P(l,D,H),lum,reps)
   }
   function beam(l,r,z,h,d,D,tex='ivory'){
     band(tex,l,r,z,z+h,d);
     band('trim',l,r,z+h,z+h,d,D,.98);
     band('sand',l,r,z,z,d,D,.64);
     for(const u of [l,r])quad(tex,P(u,d,z),P(u,D,z),P(u,D,z+h),P(u,d,z+h),.77)
   }
   if(cinema){
     // A local, reversible hypothesis for the attic. The 2006 ground view
     // shows more height than the existing recessed parapet. Raise the roof
     // tier only, keeping all lower vertices and reference triangles intact.
     const lift=z=>z<=front.top?z:z+Math.min(1.86,(z-front.top)*.577);
     for(const f of faces)if(f.owner===owner[key]&&!f.front)
       f.pts=f.pts.map(([x,y,z])=>[x,y,lift(z)]);
     for(let i=0;i<end;i++){
       const twin=i===2||i===6,top=twin?28.69:28.27;
       band('dentils',i,i+1,front.top-.97,front.top-.46,.22,.22,.97,2);
       beam(i,i+1,front.top-.29,.17,.81,.41);
       beam(i,i+1,top-.24,.22,.35,-1.34);
       beam(i,i+1,top-.018,.32,.49,-.34,'limestone');
       beam(i,i+1,top+.30,.14,.67,-.39);
       band('slate',i,i+1,top+.44,29.925,.66,-4.99,.85,2,2);
       beam(i,i+1,top-.38,.14,.12,-.65,'trim');
       if(twin){
         band('limestone',i,i+1,front.top,top-.24,.019,.019);
         for(let j=0;j<2;j++)band('loggia',i+.121+j*.4,i+.479+j*.4,front.top+.35,top-.87,.04,.04,.83);
         beam(i+.485,i+.515,front.top,top-front.top-.26,.19,-.25);
       }else{
         band('dentils',i,i+1,top-.65,top-.39,.09,.09,.95,2);
         for(const u of [i+.065,i+.92]){
           beam(u-.023,u+.023,front.top,top-front.top-.52,.03,-.57);
           beam(u-.042,u+.042,top-.89,.23,.145,-.6);
         }
         band('rollBlind',i+.21,i+.79,front.top+.42,top-.78,-1.78,-1.78,.74);
       }
     }
     // Two small projecting roof lights and their gabled caps.
     for(const centre of [3.51,5.49]){
       const z=28.42,l=centre-.165,r=centre+.165;
       beam(l,r,z,1.31,.49,-3,'chalk');
       band('veranda',l+.05,r-.05,z+.19,z+1.17,.52,.52,.57);
       quad('chalk',P(l,.49,z+1.31),P(r,.49,z+1.31),P(centre,.49,z+1.66),P(centre,.49,z+1.66));
       for(const side of [l-.02,r+.02]){
         quad('oxide',P(side,.54,z+1.31),P(centre,.54,z+1.68),P(centre,-3.6,z+1.68),P(side,-3.6,z+1.31),.9);
         quad('trim',P(side,.55,z+1.27),P(centre,.55,z+1.64),P(centre,.55,z+1.78),P(side,.55,z+1.41))
       }
     }
   }else{
     // Open hotel roof terrace. Set its high central canopy back from the
     // ten-bay frontage so that the two wings are visible on either side.
     for(let i=0;i<end;i++){
       const raised=i>=2&&i<8,H=raised?25.63:23.86;
       band('coolGlass',i+.32,i+.68,front.top+.11,22.26,-1.66,-1.66,.82);
       beam(i,i+1,22.98,.14,.45,-1.65);
       if(raised){
         band('veranda',i,i+1,23.05,H-.23,-3.27,-3.27,.78,2);
         for(const u of [i+.04,i+.89])beam(u,u+.053,23,2.38,-2.05,-2.23);
         beam(i,i+1,H-.22,.22,-1.77,-7.7);
         band('solar',i+.04,i+.96,H+.045,H+.35,-2.02,-7.38,.82,2);
       }
     }
   }
 }
}
