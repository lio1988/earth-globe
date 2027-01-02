import {plaza,axis} from '../../street/plaza.js';
import {random,texture} from '../../street/materials.js';
export function finish(art){
  for(const [name,col] of Object.entries({cherry:'#aa2425',carblue:'#304a66',silver:'#a1a5a1',carwhite:'#e8e4de',tire:'#272526',carwindow:'#273846',taxi:'#253456',tail:'#a62419'}))
    art[name]=texture(8,g=>{g.fillStyle=col;g.fillRect(0,0,8,8)});
}
export function quay({box,face,cylinder}){
 const at=(u,v,z)=>[...plaza(u,v),z];
 const pad=(x,y,z,w,d,h,col)=>box(...plaza(x,y),z,w,d,h,-axis,col);
 // Static traffic for scale. No live vehicles, plates or tracking data.
 const r=random(215);
 for(const [j,lane] of [-62.48,-59.7,-56.95].entries()){
   for(let x=-91+r()*7;x<93;x+=5.8+r()*(j===1?10:4)){
     if(Math.abs(x)<4.2||r()<.21)continue;
     const y=lane+r()*.28,body=['cherry','carblue','carwhite','silver','carblue','carwhite','silver','taxi'][Math.floor(r()*8)];
     const len=2.04+.29*r(),high=1.38+.23*r();
     pad(x,y,.23,2*len,1.8,.57,body);
     pad(x,y,.80,2*len-.09,1.73,.1,body);
     const corners=(z,h,w,d)=>[at(x-h-.17,y-w,z),at(x+h-.17,y-w,z),at(x+h-.17,y+w,z),at(x-h-.17,y+w,z)];
     const a=corners(.9,1.5,.87),b=corners(high,.95,.7);
     for(let k=0;k<4;k++)face('carwindow',a[k],a[(k+1)%4],b[(k+1)%4],b[k],.84);
     pad(x-.17,y,high,1.91,1.41,.054,body);
     if(body==='taxi')pad(x-.07,y,high+.054,.21,.56,.14,'trim');
     for(const side of [-1,1]){
       pad(x-len,y+side*.62,.58,.04,.45,.16,'tail');
       pad(x+len,y+side*.59,.54,.04,.41,.19,'ivory');
       for(const along of [-1,1])pad(x+along*len*.66,y+side*.8,.012,.59,.29,.51,'tire');
     }
   }
 }
 for(const x of [-56,-3.3,36,64]){
   for(const a of [-1,1]){
     cylinder(...plaza(x+a*.1,-55.15),0,.058,.055,3.8,'iron',6);
     pad(x+a*.16,-55.15,2.4,.22,.38,.94,'tire');
   }
 }
 for(const x of [-23,-15,2,9]){
   for(const k of [-.22,.22])cylinder(...plaza(x+k,-69.15),.12,.035,.035,.63,'terracotta',6);
   pad(x,-69.15,.72,.48,.081,.075,'terracotta');
 }
}
