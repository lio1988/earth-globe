import {statue} from './monument.js';
import {axis,plaza} from '../../street/plaza.js';
import {landscape} from './landscape.js';
import {quay} from './quay.js';
const c=Math.cos(axis),s=Math.sin(axis);
const uv=([x,y])=>[x*c-y*s,x*s+y*c];
const blocks=new Set('w41461582 w37080245 w37080246 w37080247 w26751270 w26751271 w972553254 w26751272 w26751273'.split(' '));
const hotel='w144215746',cinema='w26751274';
// Variable setbacks, not a rescaling of the database height or footprint.
export function eaves(f,h){return blocks.has(f.props.osm_id)?23:h}
function roof(f,z,h,{box,wall,face}){
 const id=f.props.osm_id,ring=f.rings[0].map(uv);
 if(!blocks.has(id))return;
 const [x,y]=ring[0],sign=Math.sign(x),a=Math.min(...ring.map(p=>p[1])),b=Math.max(...ring.map(p=>p[1]));
 const width=a<-35?36:14;
 const start=(sign>0?49:48.6)-3.75;
 const plane=(u,v,t)=>[...plaza(sign*u,v),z+t];
 const pad=(u,v,t,w,d,H,tex)=>box(...plaza(sign*u,v),z+t,w,d,H,-axis,tex);
 const south=a<-35?2.45:.45;
 const mid=(a+b+south)/2,len=b-a-south-.65;
 const top=h-z;
 const inner=start+4;
 // Two receding levels and a light pergola along the square.
 pad(inner+(width-5)/2,mid,0,width-5,len,3.25,'plaster');
 const n=Math.max(2,Math.round(len/3.2));
 wall('foyer',plaza(sign*(inner-.02),mid-len/2),plaza(sign*(inner-.02),mid+len/2),z,z+3.18,.87,n);
 pad(inner+(width-5)/2,mid,3.25,width-4.4,len+.5,.25,'trim');
 pad(start+width*.65,mid+.12,3.5,width*.53,len*.71,top-3.8,'plaster');
 pad(start+width*.65,mid+.12,top-.3,width*.56,len*.72,.3,'roof');
 for(let i=0;i<=n;i++)pad(start+.8,mid-len/2+len*i/n,0,.14,.14,3.1,'ivory');
 pad(start+.8,mid,3.05,.23,len+.46,.17,'ivory');
 for(let i=0;i<n;i++){
   const k=mid-len/2+len*i/n,l=k+len/n-.09;
   if(i%4!==2)face('sand',plane(start+.8,k,3.07),plane(start+.8,l,3.07),plane(inner,l,3.6),plane(inner,k,3.6),.84);
 }
 if(a<-35){
   const u=inner+width-5;
   wall('foyer',plaza(sign*inner,a+south-.03),plaza(sign*u,a+south-.03),z,z+3.25,.84,8);
   for(let i=0;i<=9;i++)pad(start+i*width/9,a+.75,0,.12,.12,3.2,'ivory');
   pad(start+width/2,a+.75,3.2,width+.42,.21,.18,'trim');
   for(let i=0;i<9;i++){
     if((i+sign)%3===0)continue;
     const l=start+i*width/9,r=l+width/9-.03;
     face('trim',plane(l,a+.64,3.22),plane(r,a+.64,3.22),plane(r,a+south+.55,3.47),plane(l,a+south+.55,3.47),.88);
   }
 }
}
function elevation(f,p,q,top,lum,{face,wall,box,cylinder}){
 const id=f.props.osm_id,wing=blocks.has(id),hotelSide=id===hotel,cine=id===cinema;
 const rawP=p,rawQ=q;
 // Approximate covered portico outside the shop line. Leave original rings
 // untouched for selection, spatial queries and collision at ground level.
 if(wing){
   const extend=pt=>{
     let [u,v]=uv(pt);
     if(Math.abs(u)<50.2)u-=Math.sign(u)*3.75;
     if(id==='w41461582'&&v< -40)v-=3.75;
     return plaza(u,v);
   };
   p=extend(p);q=extend(q);
 }
 const [x,y]=uv(p),[X,Y]=uv(q),u=(x+X)/2,v=(y+Y)/2;
 const dx=q[0]-p[0],dy=q[1]-p[1],L=Math.hypot(dx,dy),angle=Math.atan2(dy,dx);
 const sea=wing&&v<-43&&Math.abs(Y-y)<1&&L>24;
 const along=wing&&Math.abs(u)<50.2&&Math.abs(x-X)<1.2&&L>6;
 const end=wing&&v>46&&Math.abs(Y-y)<1&&L>=9;
 const side=(hotelSide||cine)&&((Math.abs(u)<19&&L>=10&&Math.abs(x-X)<1)||(v<67&&v>61&&L>18&&Math.abs(y-Y)<1));
 const corridor=['w26751269','w1571866963'].includes(id)&&Math.abs(u)<20&&L>6&&Math.abs(x-X)<2;
 if(!(sea||along||end||side||corridor))return false;
 if(wing)face('roof',[...p,top],[...q,top],[...rawQ,top],[...rawP,top],.86);
 const n=sea?9:Math.max(2,Math.round(L/(cine?4.25:3.71)));
 const at=(i,d=0)=>[p[0]+dx*i/n-d*dy/L,p[1]+dy*i/n+d*dx/L];
 const pt=(i,d,z)=>[...at(i,d),z],bay=L/n;
 const panel=(name,l,r,d,h,H,light=1,rep=1)=>wall(name,at(l,d),at(r,d),h,H,light,rep);
 const band=(l,r,h,d,t,tex='trim')=>{
    const span=(r-l)*bay;
    box(...at((l+r)/2,d/2),h,span,d,t,angle,tex);
 };
 const archTop=hotelSide?7.6584:cine?8.9992:8.5,mid=archTop-1.11-bay*.43;
 const stories=cine||corridor?3:4,step=(top-archTop)/stories;
 const light=.64+.38*lum;
 for(let i=0;i<=n;i++){
   const a=at(i,.13);
   if(i===n||i===0)box(...a,0,.71,.83,mid,angle,'plaster');
   else cylinder(...a,0,.3,.235,mid,'porphyry',10,1,null);
   box(...a,0,.73,.77,.44,angle,'ivory');
   cylinder(...a,mid-.65,.26,.46,.56,'capital',10,1,null);
   box(...a,mid-.16,.89,.93,.19,angle,'ivory');
   if(i===n)continue;
   panel(i%3?'cafe':'entrance',i,i+1,along||sea&&u<0?-3.73:-2.16,0,archTop,.68);
   face('sand',pt(i,-3.8,archTop),pt(i+1,-3.8,archTop),pt(i+1,.32,archTop),pt(i,.32,archTop),.62);
   const arc=(j,d)=>pt(i+.5-.421*Math.cos(j*Math.PI/12),d,mid+bay*.43*Math.sin(j*Math.PI/12));
   for(let j=0;j<12;j++){
     const a=arc(j,.32),b=arc(j+1,.32);
     face('plaster',a,b,[b[0],b[1],archTop],[a[0],a[1],archTop],light);
     face('sand',a,b,arc(j+1,-2.16),arc(j,-2.16),.56);
   }
   for(const a of [i,i+.921])panel('plaster',a,a+.079,.32,mid,archTop,light);
   for(let j=0;j<stories;j++){
     const z=archTop+j*step,high=j===stories-1;
     const row=high&&(along||hotelSide||cine||end||(sea&&i>=2&&i<7));
     const tex=row?(cine?(v>67?'greenArch':'redArch'):((i+j)%4?'loggia':'blindArch')):(i*17+j*7+Math.round(u))%6===0?'shutter':(i+j)%3?'window':'curtain';
     panel(tex,i,i+1,0,z,z+step,light,row&&!cine?2:1);
     if(!row){
       band(i+.21,i+.79,z+step*.886,.18,.1,'ivory');
       const wide=sea&&i>1&&i<7,balcony=sea||j===1||j===2&&(i%4!==1)||along&&i%3===0;
       if(balcony){
         const l=i+(wide&&i>2?0:.19),r=i+(wide&&i<6?1:.81);
         band(l,r,z+.07,.86,.19,'ivory');
         panel('balusters',l,r,.855,z+.22,z+1.04,light);
         if(!wide||i===2)wall('balusters',at(l),at(l,.86),z+.22,z+1.04,.85);
         if(!wide||i===6)wall('balusters',at(r),at(r,.86),z+.22,z+1.04,.85);
         if((sea&&u<0&&j===0&&i!==1&&i!==7)||(along&&(i*7+j)%8===1)){
           face('pine',pt(l,.02,z+step*.82),pt(r,.02,z+step*.82),pt(r,1.18,z+step*.53),pt(l,1.18,z+step*.53),.97);
           panel('pine',l,r,1.18,z+step*.47,z+step*.53,.76);
         }
       }else band(i+.23,i+.77,z+.24,.2,.16);
     }else panel('balusters',i,i+1,.09,z,z+.65,light,2);
   }
 }
 band(0,n,archTop-.15,.6,.21,'ivory');
 panel('dentils',0,n,.08,top-.52,top-.08,light,n);
 band(0,n,top-.19,.76,.26,'ivory');
 if(cine||hotelSide){
   // Continue the upper profile from the front into its two short returns.
   const h=cine?26.4:22.85;
   panel(cine?'shutter':'foyer',0,n,-1.05,top,h,.89,n);
   for(let i=0;i<=n;i++)box(...at(i,-.23),top,.23,.23,h-top,angle,'ivory');
   band(0,n,h,.46,.21);
   face(cine?'slate':'ivory',pt(0,.35,h+.21),pt(n,.35,h+.21),pt(n,-4,cine?28:h+.21),pt(0,-4,cine?28:h+.21),1);
   face(cine?'slate':'ivory',pt(0,-4,cine?28:h+.21),pt(n,-4,cine?28:h+.21),pt(n,-8,h),pt(0,-8,h),.76);
 }
 return true;
}
export const detail={palms:4,elevation,roof,eaves,landscape:(tools,facades)=>{landscape(tools,facades);quay(tools);statue(tools)}};
