// Local, image-fitted elevations only. Coordinates in the plaza frame, in metres.
// The projected colonnade is not a correction to either cadastral boundaries or OSM.
import {axis,plaza} from '../../street/plaza.js';
import {texture,random} from '../../street/materials.js';

export const nikis={
 w41461582:{lo:-82.1,hi:-43.7,v:-47.4,band:8.2,top:22,apex:7.1,west:true,
   shade:[-82.2,-45.5,-45.9,25.35],slab:[-81.8,-47.6,-43.1,26.15],cap:[-77.7,-51.9,-39.2,29.1],back:-24.2},
 w26751270:{lo:44.1,hi:83.15,v:-45.4,band:8.7,top:23.1,apex:7.8,west:false,
   shade:[45.3,81.5,-45.9,26.65],slab:[47.8,80.5,-43.1,27.15],cap:[50.4,77.4,-39.7,30.9],back:-28.3}
};
const axes=[.095,.185,.31,.405,.5,.595,.69,.815,.905];
const pt=(u,v,z)=>[...plaza(u,v),z];
const boxAt=box=>(u,v,z,w,d,h,tex)=>box(...plaza(u,v),z,w,d,h,-axis,tex);
export function nikisMaterials(art){
 const rng=random(273);
 for(const [name,col] of Object.entries({
   limestone:'#eee1c8',chalk:'#eee8dc', canvasBlue:'#295375',canvasGreen:'#276150',
   canvasRed:'#7f453f',canvasLinen:'#f4ecd8',canvasOchre:'#c4ad83',canvasStone:'#d6cebe',
   parapet:'#c8c0b3',oxide:'#873d36',jug:'#89583f',leafbox:'#425632',roofAsh:'#aaa39a'
 })){
   art[name]=texture(128,g=>{
     g.fillStyle=col;g.fillRect(0,0,128,128);
     for(let i=0;i<1800;i++){
       g.fillStyle=rng()>.5?'#2318100b':'#ffffff14';g.fillRect(128*rng(),128*rng(),2,3);
     }
     if(name.startsWith('canvas')){
       for(let i=0;i<128;i+=32){g.fillStyle='#19282d18';g.fillRect(i,0,1.2,128);g.fillStyle='#ffffff36';g.fillRect(i+1,0,1,128)}
     }
   });
 }
 for(const [key,blind] of Object.entries({french:null,halfBlind:'#937257',rollBlind:'#8f6650',stoneBlind:'#c4afa0',creamBlind:'#d3c5a5',sunBlind:'#ba6e3d',coolGlass:null,veranda:null})){
   art[key]=texture(256,g=>{
     const block=(c,x,y,w,h)=>{g.fillStyle=c;g.fillRect(x,y,w,h)};
     const wash=g.createLinearGradient(0,0,75,256);
     const glass=key==='veranda';
     wash.addColorStop(0,glass?'#272c31':'#20202a');wash.addColorStop(.4,key==='coolGlass'?'#3e5b64':glass?'#3c4b50':'#373539');wash.addColorStop(1,glass?'#788788':'#8c8a83');
     block(wash,0,0,256,256);
     for(let x=14;x<256;x+=128){
       if(!glass)for(let k=0;k<4;k++)block('#e1dbc226',x+k*8,18,8-k,228);
       block('#f2ecdc',x-11,0,9,256);block('#615855',x,0,4,256);
       block('#fff6de',x+108,0,6,256)
     }
     for(const i of [1,32,247])block('#eee6d4',0,i,256,7);
     if(blind){
       const end=key==='halfBlind'?116:247;
       block(blind,5,0,246,end);
       for(let y=4;y<end;y+=5){block('#1e110e3f',5,y,246,1);block('#ffffff2c',5,y+1,246,1)}
       block('#473f38',5,end,246,5);
     }
     block('#1d0f0c46',0,0,256,13);block('#2b262535',0,0,13,256);
   });
 }
 art.solar=texture(128,g=>{
   g.fillStyle='#354559';g.fillRect(0,0,128,128);g.fillStyle='#adb9bb';
   for(let i=0;i<=128;i+=16){g.fillRect(0,i,128,.7);g.fillRect(i,0,.7,128)}
   g.strokeStyle='#e2d9c6';g.lineWidth=5;g.strokeRect(0,0,128,128)
 });
}

export function portico(cfg,{face,wall,box,cylinder}){
 const {lo,hi,v,apex,band,top,west}=cfg,stone=west?'limestone':'chalk';
 const point=(u,d=0)=>plaza(u,v-d),P=(u,d,z)=>pt(u,v-d,z),pad=boxAt(box);
 const xs=axes.map(k=>lo+k*(hi-lo)),r=1.45,spring=apex-r,step=(top-band)/4;
 const strip=(tex,l,h,d,z,Z,lum=1,reps=1)=>wall(tex,point(l,d),point(h,d),z,Z,lum,reps);
 const beam=(tex,l,h,d,z,H,off=0)=>pad((l+h)/2,v-(d+off)/2,z,h-l,d-off,H,tex);
 // Two pairs separated from the centre by masonry piers. The remaining
 // supports are tapered shafts. The barrel intrados meets each impost.
 const depth=3.92;
 for(let i=0;i<10;i++){
   const l=i?xs[i-1]+r:lo,h=i<9?xs[i]-r:hi,x=(l+h)/2;
   const pier=[0,2,7,9].includes(i);
   beam(stone,l,h,.32,spring,band-spring,-.69);
   if(pier){
     beam(stone,l,h,.32,0,spring,-1.03);
     beam('trim',l-.05,h+.05,.36,0,.32,-1.07);
   }else{
     cylinder(...point(x,-.1),0,.335,.264,spring-.48,'porphyry',12,3,null);
     beam('ivory',x-.39,x+.39,.34,0,.45,-.54);
     cylinder(...point(x,-.1),spring-.56,.29,.47,.48,'capital',12,1,null);
   }
   beam('ivory',l-.055,h+.055,.40,spring-.12,.135,-.70);
   if(i===9)break;
   const o=xs[i];
   const arc=(j,d)=>P(o-r*Math.cos(j*Math.PI/12),d,spring+r*Math.sin(j*Math.PI/12));
   for(let j=0;j<12;j++){
     const a=arc(j,.32),B=arc(j+1,.32);
     face(stone,a,B,[B[0],B[1],band],[a[0],a[1],band],.99).measure='arch';
     face('sand',a,B,arc(j+1,-.72),arc(j,-.72),.62);
   }
   const outer=i===8?hi:(xs[i]+xs[i+1])/2;
   const inner=i===0?lo:(xs[i]+xs[i-1])/2;
   strip(i===0||i===5?'entrance':west?'cafe':'foyer',inner,outer,-depth,0,band,.61);
   strip('trim',inner,outer,-depth+.04,3.98,4.14,.6);
   face('sand',P(inner,-depth,band),P(outer,-depth,band),P(outer,-.68,band),P(inner,-.68,band),.52);
   face('stoaFloor',P(inner,-depth,.024),P(outer,-depth,.024),P(outer,.51,.024),P(inner,.51,.024),.9);
 }
 strip(stone,lo,hi,0,band,top);
 beam('trim',lo,hi,.52,band-.17,.17);
 beam('ivory',lo,hi,.72,top-.12,.18);
 strip('dentils',lo,hi,.06,top-.41,top-.12,.96,15);
 const rail=(a,b,z,depth=1.07)=>{
   beam('trim',a,b,depth,z,.14);
   beam('ivory',a-.045,b+.045,depth+.045,z+.135,.074);
   strip('balusters',a,b,depth,z+.19,z+.98,.99,Math.max(1,Math.round((b-a)/2.1)));
   for(const u of [a,b])wall('balusters',point(u),point(u,depth),z+.19,z+.98,.82);
   beam('ivory',a-.02,b+.02,depth+.04,z+.97,.075,depth-.115);
   for(const u of [a+.24,b-.24])beam('trim',u-.115,u+.115,.59,z-.18,.18)
 };
 const awning=(a,b,z,mat,reach,drop)=>{
   face(mat,P(a,reach,z-drop),P(b,reach,z-drop),P(b,.055,z),P(a,.055,z),.98);
   strip(mat,a,b,reach,z-drop-.14,z-drop,.77)
 };
 const patterns=west?['fhfcfcchh','rrfffcfrs','fffrcfchh','ff-----ss']:['ffffchffc','fffhhfffh','rrrfcfcff','hf-----uu'];
 const pane={f:'french',h:'halfBlind',r:'rollBlind',s:'stoneBlind',c:'coolGlass',u:'sunBlind'};
 for(let j=0;j<4;j++){
   const z=band+step*j;
   for(const [i,x] of xs.entries()){
     const style=patterns[j][i];if(style==='-')continue;
     // Keep the frame width independent of the irregular spacing of the axes.
     const y=z+.58*step,A=x-.79,B=x+.79;
     strip('trim',A-.105,B+.105,.056,y-1.23,y+1.23,.94);
     strip(pane[style],A,B,.077,y-1.13,y+1.13);
     beam('ivory',A-.17,B+.17,.236,y+1.12,.115);
     if(i<3||i>5)rail(x-1.12,x+1.12,z+.065,.96);
     if(west&&j===0)awning(x-1.01,x+1.01,y+1.19,'canvasGreen',i<6?1.54:.74,i<6?.69:.29);
     else if(west&&j===1&&i===2)awning(x-1.08,x+1.08,y+1.19,'canvasGreen',1.64,.72);
     else if(west&&j<3&&i!==1)awning(x-1.03,x+1.03,y+1.19,'canvasGreen',.46,.125);
   }
   if(j<3){
     rail(xs[3]-1.51,xs[5]+1.51,z+.065,1.29);
     if(!west&&j===0)awning(xs[3]-1.45,xs[4]+1.45,z+.58*step+1.18,'canvasStone',1.65,.83)
   }
 }
 const l=xs[2]-1.19,h=xs[6]+1.19,d=(h-l)/9;
 for(let i=0;i<9;i++){
   strip(i===4||i===5?'blindArch':(west?i>6:i===0||i===8)?'redArch':'loggia',l+d*i,l+d*(i+1),.115,band+3*step,top-.18,.96);
 }
 rail(l-.11,h+.11,band+3*step+.08,1.13);
 if(!west)awning(l+2*d,l+7*d,top-.43,'canvasStone',1.36,.71);
 for(const [i,j] of (west?[[3,0],[6,1],[4,2]]:[[0,3],[3,1],[6,1],[7,1],[8,1]])){
   const x=xs[i]-.64,z=band+j*step+1.105;
   pad(x,v-.89,z,.5,.29,.18,'jug');pad(x,v-.9,z+.17,.58,.36,.33,'leafbox')
 }
}

// Awnings are fitted to their visible leading edges. Their backs, service
// rooms and collectors are plausible geometry, not a reconstruction survey.
export function terraces(cfg,h,{face,wall,box}){
 const {lo,hi,top,west,back,v}=cfg,pad=boxAt(box);
 const [a,b,y,z]=cfg.shade,[c,d,Y,Z]=cfg.slab,[e,f,V,H]=cfg.cap;
 const tier=(left,right,front,rear,floor,ceil,name)=>{
   const w=right-left,len=rear-front,x=(right+left)/2,t=(front+rear)/2;
   pad(x,t,floor,w-.56,len-.48,ceil-floor-.17,'parapet');
   pad(x,t,ceil-.19,w-.01,len-.01,.18,'trim');
   face('roofAsh',pt(left,front,ceil),pt(right,front,ceil),pt(right,rear,ceil),pt(left,rear,ceil),1.01,4,2).measure=name;
   wall('veranda',plaza(left+.262,front+.23),plaza(right-.262,front+.23),floor,ceil-.19,.94,Math.round(w/2.95));
   for(const u of [left+.265,right-.265])wall('veranda',plaza(u,front+.25),plaza(u,rear-.27),floor,ceil-.2,.91,Math.round(len/2.92));
 };
 const rail=(left,right,y,z)=>{
   wall('balusters',plaza(left,y),plaza(right,y),z,z+.85,.82,Math.round((right-left)/2.3));
   pad((left+right)/2,y,z+.84,right-left,.135,.085,'trim')
 };
 const shelter=(left,right,front,floor,edge,rear,crown,colors,tag)=>{
   const w=(right-left)/colors.length;
   for(let i=0;i<=colors.length;i++){
     const x=left+i*w;
     pad(x,front+.05,floor,.127,.13,edge-floor,'ivory');
     face('trim',pt(x-.07,front,edge),pt(x+.07,front,edge),pt(x+.07,rear,crown),pt(x-.07,rear,crown));
     if(!colors[i])continue;
     const l=x+.06,r=x+w-.06,dip=i>=3&&i<=5&&!west&&tag ? .96 : .04;
     const cv='canvas'+colors[i];
     face(cv,pt(l,front,edge-dip),pt(r,front,edge-dip),pt(r,rear,crown),pt(l,rear,crown),.98);
     wall(cv,plaza(l,front-.035),plaza(r,front-.035),edge-dip-.18,edge-dip,.86)
   }
   const rim=face('ivory',pt(left,front-.015,edge),pt(right,front-.015,edge),pt(right,front-.015,edge+.117),pt(left,front-.015,edge+.117));
   if(tag)rim.measure='shade';
   rail(left,right,front+.09,floor)
 };
 pad((lo+hi)/2,(v+back)/2,top+.012,hi-lo-.1,back-v,.06,'parapet');
 tier(c,d,Y,back,top+.05,Z,'slab');
 tier(e,f,V,back-1.6,Z,H,'cap');
 shelter(a,b,y,top+.06,z,Y+.12,Z,west?['Red',null,null,'Green','Green',null,null,'Linen',null]:['Ochre','Blue','Blue','Stone','Stone','Stone',null,'Green','Green'],true);
 if(west){
   for(let i=0;i<6;i++){
     const x=e+2.18+i*(f-e)/6;
     wall(['sunBlind','stoneBlind','stoneBlind','creamBlind','french','coolGlass'][i],plaza(x-.73,V+.17),plaza(x+.73,V+.17),Z+.14,H-.53,1);
   }
   // Solid upper wall and thin reddish coping return behind the lower trellis.
   wall('chalk',plaza(e+.21,V+.21),plaza(f-.21,V+.21),Z,H-.21,.98);
   pad((e+f)/2,V+.25,H,f-e,.24,.22,'oxide');
 }else{
   shelter(e+.25,f-.32,-42.2,Z,29.67,V+.06,30.77,['Ochre','Ochre','Ochre','Ochre','Linen','Linen','Linen','Linen']);
 }
 for(let j=0;j<7;j++){
   const x=a+1.12+(b-a-2.24)*j/6;
   if(west||j===6){pad(x,y+.39,top+.07,1.15,.42,.49,'jug');pad(x,y+.38,top+.56,1.21,.47,.45+j%3*.18,'leafbox')}
 }
 const s=west?-1:1;
 sideGallery(s,y+.11,back,top+.07,z,Z,west?Math.abs(b):a,west?-d:c,1,face,wall,pad);
 sideGallery(s,V+.17,back-1.67,Z,H-.73,H,west?-d+.38:c+.53,west?-f:e,2,face,wall,pad);
 equipment(s*64,back-6,H,h,west,{face,pad,wall});
}

function sideGallery(s,first,last,z,edge,H,outer,inner,level,face,wall,pad){
 const n=Math.max(2,Math.round((last-first)/3.35)),u=s*outer,U=s*inner;
 const at=(x,y,z)=>pt(x,y,z);
 pad(u,(first+last)/2,edge,.15,last-first,.13,'ivory');
 wall('balusters',plaza(u,first),plaza(u,last),z,z+.84,.81,n*2);
 for(let i=0;i<=n;i++){
   const a=first+(last-first)*i/n,b=a+(last-first)/n;
   pad(u,a,z,.112,.112,edge-z,'ivory');
   face('ivory',at(u,a-.067,edge),at(u,a+.067,edge),at(U,a+.067,H),at(U,a-.067,H));
   if(i===n)continue;
   const shade=s>0?(level===1?a< -6||a>21:a< -30||a>-23&&a<-8||a>24):a> -25&&a< -13||a>24&&a<32;
   if(shade)face(level===1?'canvasLinen':'canvasOchre',at(u,a+.066,edge),at(u,b-.066,edge),at(U,b-.066,H),at(U,a+.066,H),.92);
 }
}
function equipment(x,y,Z,h,red,{face,pad,wall}){
 // Split service core leaves most of the flat roof open to the sky.
 const H=h-.25;
 for(const [dx,dy,w,d,t] of [[-5.3,-.4,5.6,4.2,.3],[3.1,.72,4.95,3.8,0],[.1,1.9,3.1,2.1,.57]]){
   const u=x+dx,v=y+dy,T=H-t;
   pad(u,v,Z,w,d,T-Z,'parapet');
   pad(u,v,T,w+.27,d+.21,.2,red?'oxide':'trim');
   wall('veranda',plaza(u-w*.36,v-d/2-.02),plaza(u+w*.36,v-d/2-.02),Z+.22,T-.21,.85,3);
 }
 for(let i=0;i<4;i++){
   const u=x-3.5+i*2.52,v=y-3.8;
   face('solar',pt(u,v,Z+.18),pt(u+2.38,v,Z+.18),pt(u+2.38,v+1.45,Z+1.3),pt(u,v+1.45,Z+1.3),.87);
   pad(u+1.19,v+1.49,Z+1.25,2.13,.53,.45,'trim');pad(u+1.19,v+1.51,Z,.17,.22,1.28,'roofAsh')
 }
}

export function wingTerrace(sign,a,b,z,h,{box,wall,face}){
 const pad=boxAt(box),l=a+.06,r=b-.135,mid=(l+r)/2,len=r-l;
 const e=sign>0,E=e?45.65:45.44,F=E+3.45,G=F+2.96;
 const z1=z+3.5,z2=Math.min(h-.37,z+6.6);
 for(const [u,H,base] of [[F,z1,z],[G,z2,z1]]){
   const w=60.33-u;
   pad(sign*(u+w/2),mid,base,w,len,H-base-.16,'parapet');
   wall('veranda',plaza(sign*(u-.02),l),plaza(sign*(u-.02),r),base+.04,H-.23,.87,Math.round(len/3.3));
   pad(sign*(u+w/2),mid,H-.16,w+.71,len+.1,.16,'trim');
   pad(sign*(u+w/2),mid,H,w-.14,len-.3,.041,'roofAsh');
   for(const v of [l-.02,r+.02])wall('coolGlass',plaza(sign*(u+.3),v),plaza(sign*(u+w-.3),v),base+.26,H-.36,.89,3)
 }
 sideGallery(sign,l,r,z,z+2.94,z1,E,F,1,face,wall,pad);
 sideGallery(sign,l+.3,r-.3,z1,z2-.65,z2,F,G,2,face,wall,pad);
 if(len>13){
   pad(sign*57.8,mid+1,z2,3.84,5.34,h-z2,'parapet');
   for(let j=0;j<3;j++){
     const u=sign*53.04,v=l+.35+j*2;
     face('solar',pt(u,v,z2+.13),pt(u+sign*2,v,z2+.13),pt(u+sign*2,v+1.76,z2+.64),pt(u,v+1.76,z2+.64))
   }
 }
}
