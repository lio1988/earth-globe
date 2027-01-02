// Original illustrative static sculpture in plaza metres. Not a scan.
// Facing across the square, right arm resting on the stone seat.
import {axis,plaza} from '../../street/plaza.js';
import {texture,random} from '../../street/materials.js';
export const pedestal=[23,-1.15];
export function statueCamera(aspect){
 const [x,y]=plaza(pedestal[0]-5.1,pedestal[1]-1.95);
 const [a,b]=plaza(...pedestal);
 return {x,y,heading:Math.atan2(a-x,b-y)*180/Math.PI,pitch:1.55,eye:1.7,fov:aspect<.85?74:49};
}
export function sculptureArt(art){
 const rnd=random(742);
 function grain(name,colour,amp){
   art[name]=texture(128,g=>{
     g.fillStyle=colour;g.fillRect(0,0,128,128);
     for(let i=0;i<4200;i++){
       g.fillStyle=rnd()>.49?'rgba(26,42,37,'+amp+')':'rgba(238,213,163,'+amp+')';
       g.fillRect(128*rnd(),128*rnd(),1.7,1.9)
     }
   })
 }
 grain('bronze','#726354',.06);grain('patina','#4b5249',.06);grain('plinth','#d2b799',.14);
 grain('gilt','#ad9265',.115);grain('basalt','#514943',.15);
 art.inscription=texture(512,g=>{
   g.drawImage(art.plinth,0,0,512,512);g.scale(1,2.95);g.font='23px serif';g.textAlign='center';
   g.fillStyle='#ffefd6';g.fillText('Α Ρ Ι Σ Τ Ο Τ Ε Λ Η Σ',256,100);
   g.fillStyle='#76624f';g.fillText('Α Ρ Ι Σ Τ Ο Τ Ε Λ Η Σ',256,98);
 });
}
export function statue({face,box}){
 const [u,v]=pedestal,pt=(x,y,z)=>[...plaza(u-y,v-x),z];
 const solid=(x,y,z,w,d,h,tex)=>box(...plaza(u-y,v-x),z,d,w,h,-axis,tex);
 solid(0,0,0,3.8,3.65,.078,'roof');
 solid(0,0,.078,2.58,2.2,.15,'basalt');
 solid(0,0,.228,2.67,2.28,.9,'plinth');
 solid(0,0,1.128,2.65,2.27,.045,'sand');
 face('inscription',pt(-1.334,1.145,.23),pt(1.334,1.145,.23),pt(1.334,1.145,1.128),pt(-1.334,1.145,1.128),1.04);
 solid(0,-.415,1.17,1.48,.91,.84,'plinth');
 solid(-.638,-.414,2.01,.208,.92,.44,'plinth');
 const {sin,cos,PI}=Math,t=2*PI,r=random(742);
 const sub=(a,b)=>a.map((n,i)=>n-b[i]);
 const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
 const unit=a=>{const d=Math.hypot(...a)||1;return a.map(v=>v/d)};
 function mesh(m,n,at,tex){
   let prev;
   for(let j=0;j<=n;j++){
     const row=Array.from({length:m+1},(_,i)=>at(i/m,j/n));
     if(j)for(let i=0;i<m;i++){
       const a=prev[i],b=prev[i+1],c=row[i+1],d=row[i];
       const [x,y,z]=unit(cross(sub(c,a),sub(d,b)));
       const spec=Math.pow(Math.abs(-.25*x+.9*y+.36*z),15);
       const lum=.45+.53*Math.abs(.54*x+.54*y+.64*z)+.25*Math.max(0,z)+.89*spec;
       face(tex,pt(...a),pt(...b),pt(...c),pt(...d),lum);
     }
     prev=row
   }
 }
 function ball(x,y,z,a,b,c,tex='bronze',n=10){
   mesh(n,Math.max(4,n/2), (i,j)=>{
     const v=(j-.5)*PI;return [x+a*cos(t*i)*cos(v),y+b*sin(t*i)*cos(v),z+c*sin(v)]
   },tex);
 }
 function limb(a,b,r0,r1,tex='bronze',n=10){
   const f=unit(sub(b,a)),q=unit(cross(f,Math.abs(f[2])>.93?[1,0,0]:[0,0,1])),p=cross(f,q);
   mesh(n,2,(i,j)=>a.map((v,k)=>v+(b[k]-v)*j+((1-j)*r0+j*r1)*(cos(t*i)*q[k]+sin(t*i)*p[k])),tex);
 }
 const chain=(ps,tex='bronze',n=8)=>{
   for(let j=1;j<ps.length;j++)limb(ps[j-1].slice(0,3),ps[j].slice(0,3),ps[j-1][3],ps[j][3],tex,n);
 };
 // Legs, sandals and toes. Folds are modelled on a separate draped surface.
 for(const s of [-1,1]){
   const x=s*.48,y=s<0?.84:.68;
   chain([[s*.42,.4,2.11,.16],[s*.45,.51,1.81,.15],[x,y-.1,1.36,.091],[x,y,1.274,.095]],'bronze',12);
   ball(x+s*.04,y+.015,1.207,.144,.283,.045,'basalt',12);
   ball(x+s*.04,y,1.279,.127,.237,.088);
   for(let j=-2;j<=2;j++)ball(x+s*.045+j*.043,y+.197-s*j*.012,1.255,.031,.072,.036,s===1&&j===-2?'gilt':'bronze',8);
   ball(s*.264,-.06,2.13,.263,.54,.174,'patina');
 }
 mesh(40,23,(i,j)=>{
   const a=i*2-1,w=Math.cos(a*PI/2);
   const ripple=.027*sin(31*j+6*w+.7*sin(11*a))+.018*sin(19*j+7*w);
   return [a*(.53+.097*j),.51+.175*j-.12*a*a+.1*w+ripple,2.22-.57*j+.12*a*a-.117*w+.02*sin(a*7)];
 },'patina');
 mesh(40,13,(i,j)=>{
   const a=2*i-1;
   return [a*(.5+.03*j),-.36+(.97-.12*a*a)*j,2.265+.1*sin(PI*j)+.083*a*a-.13*j+.029*sin(32*j+8*a*a)];
 },'patina');
 for(const s of [-1,1])mesh(14,12,(i,j)=>[s*(.499+.038*i+.065*j+.018*sin(j*27+i*8)),-.41+.8*i+.16*j,2.37-.05*i-j*(.36+.2*i)],'patina');
 // Torso, shoulder mantle and diagonal pleats.
 mesh(22,16,(i,j)=>{
    const a=t*i,d=.291+.106*Math.sin(PI*j*.69)-.068*Math.sin(PI*j*2);
    return [.033*j+d*cos(a),-.154-.17*j+(.26+.04*sin(PI*j))*sin(a),2.16+.76*j-.08*cos(a)**2*j];
 },'bronze');
 mesh(32,18,(i,j)=>{
   const a=2*i-1,w=sin((i*.94+.03)*PI);
   return [.39*a+.045*j,-.177-.134*i+(.341+.052*sin(31*j+5*i+2*sin(PI*i)))*w,2.245+.268*i+.37*j+.13*i*j-.132*w];
 },'patina');
 ball(.378,-.289,2.814,.169,.207,.142,'patina');
 ball(-.327,-.276,2.826,.149,.158,.121);
 chain([[-.316,-.27,2.85,.146],[-.478,-.286,2.69,.122],[-.606,-.29,2.541,.093],[-.635,-.145,2.55,.113],[-.639,.065,2.53,.075]]);
 ball(-.62,-.306,2.536,.095,.102,.096);
 ball(-.642,.113,2.494,.096,.064,.095);
 for(let i=0;i<4;i++)limb([-.701+.041*i,.141,2.5],[-.695+i*.042,.147,2.364+.017*Math.abs(i-1)],.024,.018);
 chain([[.394,-.31,2.866,.148],[.474,-.24,2.66,.125],[.5,-.116,2.49,.103],[.381,.063,2.415,.116],[.224,.178,2.37,.074]],'patina');
 ball(.16,.196,2.37,.126,.089,.073);
 limb([-.194,.243,2.514],[.385,.285,2.278],.068,.064,'bronze',14);
 ball(-.194,.243,2.514,.067,.068,.073,'gilt');
 for(let i=0;i<4;i++)limb([.073+i*.039,.229,2.414-i*.01],[.074+i*.04,.32,2.356-i*.014],.025,.018);
 limb([.018,-.302,2.847],[.026,-.26,3.067],.15,.095);
 // Head turned slightly to the side.
 ball(.02,-.24,3.172,.163,.185,.217,'bronze',20);
 ball(.044,-.159,3.079,.138,.133,.154,'patina',16);
 for(const s of [-1,1]){
   ball(.022+s*.155,-.232,3.152,.032,.045,.065);
   ball(.055+s*.065,-.076-s*.016,3.19,.068,.03,.021);
   ball(.055+s*.066,-.071-s*.016,3.156,.035,.019,.011,'basalt');
 }
 limb([.055,-.074,3.175],[.071,-.014,3.09],.019,.032);
 ball(.07,-.023,3.09,.035,.032,.028);
 for(let j=0;j<70;j++){
   const a=j*2.39996,h=(j+.5)/70,b=Math.sqrt(1-h*h);
   ball(.015+.166*b*cos(a),-.249+.189*b*sin(a),3.207+.181*h+.108*Math.min(0,sin(a))*(1-h),.034+r()*.02,.049,.043,'patina',6)
 }
 for(let j=0;j<32;j++){
    const a=r()*2-1;
    ball(.05+a*.119,-.048-.062*a*a,2.984+r()*.071+.043*a*a,.026,.031,.04,'patina',6);
 }
 ball(.055,-.014,3.045,.056,.014,.009,'basalt');
}
