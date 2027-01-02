import {random,texture} from '../../street/materials.js';
import {axis,plaza} from '../../street/plaza.js';
// Local architectural interpretation from the references P067, P070, P072.
// Additional materials are drawn procedurally. No pixels copied from the reference photos.
export function refine(geo,faces,art){
 const r=random(984511),pi=Math.PI,turn=pi*2;
 let owner='public';
 function face(tex,pts,light=1,u=1,v=1){
    faces.push({owner,tex,pts,uv:[[0,v],[u,v],[u,0],[0,0]],light})
 }
 function ring(x,y,r,z,R,Z,tex,n=16,light=1){
   const point=(k,radius,h)=>[x+Math.cos(turn*k/n)*radius,y+Math.sin(turn*k/n)*radius,h];
   for(let i=0;i<n;i++){
     const a=point(i,r,z),b=point(i+1,r,z),c=point(i+1,R,Z),d=point(i,R,Z);
     face(tex,[a,b,c,d],light*(.81+.17*Math.cos(turn*(i+.5)/n+1)))
   }
 }
 art.porphyry=texture(256,g=>{
    g.fillStyle='#883d38';g.fillRect(0,0,256,256);
    for(let i=0;i<5800;i++){g.fillStyle=r()<.5?'#3810152c':'#f1ac9c20';g.fillRect(256*r(),256*r(),1+r()*6,1+r()*3)}
    for(let i=0;i<24;i++){
      let x=256*r(),y=256*r(),a=r()*turn;
      g.beginPath();g.moveTo(x,y);
      for(let j=0;j<20;j++){a+=(r()-.5)*1.5;x+=Math.cos(a)*7;y+=Math.sin(a)*7;g.lineTo(x,y)}
      g.strokeStyle=i%2?'#f4af9d55':'#521e2858';g.lineWidth=.25+r()*.9;g.stroke()
    }
 });
 art.capital=texture(128,g=>{
   const wash=g.createLinearGradient(0,0,0,128);
   wash.addColorStop(0,'#fef4d4');wash.addColorStop(.12,'#c6af8b');wash.addColorStop(.38,'#f1e4cd');wash.addColorStop(1,'#c8b697');
   g.fillStyle=wash;g.fillRect(0,0,128,128);
   for(const j of [0,1])for(let i=-1;i<4;i++){
     const x=64*i-32*j,y=26+43*j;
     for(const [d,color] of [[4,'#88765c'],[1,'#fffae5'],[-2,'#e3cfb2']]){
       g.fillStyle=color;g.beginPath();g.moveTo(x+d,y);g.quadraticCurveTo(x+d+56,y+20,x+d,y+65);g.quadraticCurveTo(x+d-56,y+28,x+d,y);g.fill()
     }
     g.strokeStyle='#ab8f6e';g.lineWidth=2;g.beginPath();g.moveTo(x,y+6);g.lineTo(x,y+59);g.stroke()
   }
 });
 art.stoaFloor=texture(512,g=>{
  g.fillStyle='#b9ac9c';g.fillRect(0,0,512,512);
  for(let i=0;i<8;i++)for(let j=0;j<6;j++){
    const c=185+Math.floor(r()*22);
    g.fillStyle='rgb('+c+','+(c-12)+','+(c-25)+')';g.fillRect(i*64,j*85.33,63,84)
  }
  for(const y of [65,450]){g.fillStyle='#857166';g.fillRect(0,y,512,9);g.fillStyle='#ece3d1';g.fillRect(0,y+11,512,4)}
 });
 for(const front of Object.values(geo.fronts)){
   const h=front.key==='electra'?24:28, hotel=h===24;
   owner=hotel?'w144215746':'w26751274';
   const spring=front.bottom-h*(hotel?.123:.132);
   for(let i=1;i<front.bays;i++){
     const [x,y]=front.bayPoint(i,0);
     ring(x,y,.385,.54,.39,.61,'ivory');ring(x,y,.39,.61,.345,.7,'sand');
     ring(x,y,.326,spring-.82,.339,spring-.755,'ivory');
     ring(x,y,.339,spring-.755,.397,spring-.70,'sand');
     ring(x,y,.397,spring-.7,.49,spring-.24,'capital',12);
     ring(x,y,.49,spring-.24,.51,spring-.19,'ivory');
     ring(x,y,.51,spring-.19,.49,spring-.16,'sand');
     ring(x,y,.49,spring-.16,.55,spring-.04,'ivory');
     ring(x,y,.55,spring-.04,.25,spring-.036,'trim');
   }
   for(let i=0;i<front.bays;i++){
     const point=(u,d,z)=>[...front.bayPoint(u,d),z];
     face('stoaFloor',[point(i,-2.5,.025),point(i+1,-2.5,.025),point(i+1,1.1,.025),point(i,1.1,.025)],.89);
     for(const [z,d] of [[front.bottom-.65,-2.47],[front.bottom-.76,-2.45],[3.1,-2.42]]){
       face('trim',[point(i,d,z),point(i+1,d,z),point(i+1,d,z+.09),point(i,d,z+.09)],.8)
     }
     // Profiled cross beams, brass uprights and a rectangular display at pedestrian scale.
     for(const [o,w] of [[.02,.049],[.48,.028],[.93,.047]]){
       face('brass',[point(i+o,-2.445,0),point(i+o+w,-2.445,0),point(i+o+w,-2.445,front.bottom-.8),point(i+o,-2.445,front.bottom-.8)])
     }
     if(i%2===0){
       const [x,y]=front.bayPoint(i+.5,-1.34);
       ring(x,y,.016,4.22,.016,front.bottom,'iron',6);ring(x,y,.055,4.21,.19,4.33,'ivory',10);
       ring(x,y,.19,4.33,.18,4.51,'ivory',10);ring(x,y,.18,4.51,.02,4.62,'ivory',10)
     }
   }
 }
 art.brass=texture(64,g=>{const f=g.createLinearGradient(0,0,64,0);['#603c24','#fad892','#956434','#523c25','#c69953'].forEach((a,i)=>f.addColorStop(i/4,a));g.fillStyle=f;g.fillRect(0,0,64,64)});
 // A single-storey pavilion. Preserve the 5.4 m source estimate, including the fascia.
 art.pavilion=texture(256,g=>{
    const f=g.createLinearGradient(0,0,256,256);f.addColorStop(0,'#a5c1c5');f.addColorStop(.55,'#52737c');f.addColorStop(1,'#273b3e');
    g.fillStyle=f;g.fillRect(0,0,256,256);
    for(let i=0;i<6;i++){g.fillStyle='#344046';g.fillRect(i*51,0,4,256)}
    g.fillStyle='#e2d9be';g.fillRect(0,0,256,28);g.fillRect(0,228,256,28);
    g.fillStyle='#19514f';g.fillRect(0,32,256,40);g.fillStyle='white';g.font='600 17px sans-serif';g.textAlign='center';g.fillText('THESSALONIKI   ·   i',128,58)
 });
 for(const f of faces)if(f.owner==='w972776355'&&f.tex!=='roof'&&f.pts.some(p=>p[2]>0)){
   const h=f.pts.map(p=>p[2]);if(Math.min(...h)<.01){
    f.tex='pavilion';f.light=1;f.uv=[[1,1],[0,1],[0,0],[1,0]];
    for(const p of f.pts)if(p[2]<0)p[2]=0
   }else if(f.tex.startsWith('wall'))f.tex='plaster';
 }
 owner='public';
 // Layered leaf clusters, with a cutout silhouette for each group of branches.
 art.crown=texture(256,g=>{
   const colors=['#27452e','#415b2b','#445c27','#5c783a','#718344','#869e4c','#647a34','#425d39'];
   for(let z=0;z<33;z++){
     const a=r()*turn,v=Math.sqrt(r())*86,x=128+v*Math.cos(a),y=128+v*Math.sin(a);
     g.strokeStyle='#5e4d32';g.lineWidth=1.2;g.beginPath();g.moveTo(132,152);g.lineTo(x,y);g.stroke();
     for(let j=0;j<156;j++){
       const t=r()*turn,rad=Math.sqrt(r())*35;
       g.fillStyle=colors[Math.floor(r()*colors.length)];g.beginPath();
       g.ellipse(x+Math.cos(t)*rad,y+Math.sin(t)*rad,1.6+r()*3,1+r()*1.7,t,0,turn);g.fill()
     }
   }
 });
 for(const [x,y,h] of geo.trees.slice(4)){
   for(let i=0;i<42;i++){
     const a=i*2.39996,u=h*(.205+.055*r()),b=i*1.713;
     const dz=r(),level=h*(.48+dz*.46),rad=h*(.09+.13*r())*(1-.5*dz);
     const pos=(t,k)=>[x+rad*Math.sin(a)+u*(t*Math.cos(b)-.4*k*Math.sin(b)),y+rad*Math.cos(a)+u*(t*Math.sin(b)+.4*k*Math.cos(b)),level+u*k*.84];
     face('crown',[pos(-1,-1),pos(1,-1),pos(1,1),pos(-1,1)],.65+.54*dz+.13*r())
   }
 }
}
