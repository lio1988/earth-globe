import {neighbourhood} from './scene.js';
import {cityXY} from './district.js';
let square,coarseCount=0;
const $=id=>document.getElementById(id);
$('info').onclick=()=>$('about').showModal();$('dismiss').onclick=()=>$('about').close();
const {buildings:B,context:ctxData}=JSON.parse($('data').textContent);
const input=JSON.parse($('survey').textContent);
const cv=$('city'),base=$('ground'),bg=base.getContext('2d',{alpha:false});
let g,soft,program,vertexCount=0,buf,selected=-1,view,frame=0,preset='center',W,H,P;
const fmt=x=>Number(x).toLocaleString('el-GR',{maximumFractionDigits:1}),names={'8485aba3176e424e-16':'Ολύμπιον','0b0951cd1aa94545-6':'Ηλέκτρα Παλάς'};
function measure(){
 for(let i=0;i<B.length;i++){
  const r=B[i],pts=r[5][0];let x=0,z=0;
  for(let j=0;j<pts.length;j+=2){x+=pts[j];z+=pts[j+1]}
  r.x=x*2/pts.length;r.z=z*2/pts.length;r.radius=0;
  for(let j=0;j<pts.length;j+=2)r.radius=Math.max(r.radius,Math.hypot(pts[j]-r.x,pts[j+1]-r.z))
 }
}
function setupGL(){
 g=cv.getContext('webgl',{alpha:true,antialias:true,preserveDrawingBuffer:false,premultipliedAlpha:false});
 if(!g){soft=cv.getContext('2d');return}
 const shader=(type,text)=>{const s=g.createShader(type);g.shaderSource(s,text);g.compileShader(s);
  if(!g.getShaderParameter(s,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(s));return s;};
 program=g.createProgram();
 g.attachShader(program,shader(g.VERTEX_SHADER,`
 attribute vec3 pos;
 attribute vec2 item;
 uniform vec4 proj;
 uniform vec4 spin;
 uniform float active;
 uniform float shadow;
 varying vec4 rgb;
 void main(){
  vec3 p=pos;
  float k=item.x, i=abs(item.y);
  if(shadow>0.5){p.xz+=p.y*vec2(.52,-.76);p.y=0.;rgb=vec4(.128,.194,.22,.28);}
  else{
   vec3 tint=item.y<0.?vec3(.195,.645,.59):vec3(.974,.907,.797);
   if(abs(i-active)<.2)tint=vec3(1.,.485,.22);
   rgb=vec4(mix(vec3(.32,.44,.49),tint,k)*min(1.,.57+k*.61),1.);
   if(item.y<0. && abs(i-active)>.2)rgb=vec4(mix(vec3(.064,.207,.239),vec3(.27,.75,.66), k*k),1.);
  }
  vec2 rel=p.xz-proj.xy;
  float dz=dot(rel,spin.yx);
  float dx=dot(rel,vec2(spin.x,-spin.y));
  float dy=p.y*spin.w-dz*spin.z;
  gl_Position=vec4(dx*proj.z,dy*proj.w,-(dz*spin.w+p.y*spin.z)/18000.,1.);
 }`));
 g.attachShader(program,shader(g.FRAGMENT_SHADER,'precision mediump float; varying vec4 rgb; void main(){gl_FragColor=rgb;}'));
 g.linkProgram(program);
 if(!g.getProgramParameter(program,g.LINK_STATUS))throw Error(g.getProgramInfoLog(program));
 g.useProgram(program);
 let size=0;
 for(const r of B){size+=r[6].length;for(let p of r[5])size+=p.length*3}
 const arr=new Float32Array(size*5);let q=0;
 function add(x,y,z,lum,id){arr[q++]=x;arr[q++]=y;arr[q++]=z;arr[q++]=lum;arr[q++]=id}
 const ids=new Set(Object.values(input.links));
 const order=B.map((r,i)=>i).sort((a,b)=>Number(ids.has(B[a][0]))-Number(ids.has(B[b][0])));
 for(const i of order){
  if(ids.has(B[i][0])&&!coarseCount)coarseCount=q/5;
  const r=B[i],h=r[2],id=(i+1)*(r[1]?-1:1),rings=r[5],pts=rings.length===1?rings[0]:rings.flat(),k=.94+.085*((i*73)%113)/112;
  for(const j of r[6])add(pts[j*2],h,pts[j*2+1],k,id);
  for(const ring of rings)for(let k=0;k<ring.length;k+=2){
    let n=(k+2)%ring.length,x=ring[k],z=ring[k+1],X=ring[n],Z=ring[n+1],a=X-x,b=Z-z;
    let u=.44+.38*(-.57*b-.82*a)/(Math.hypot(a,b)||1),v=Math.max(0,u-.21);
    add(x,0,z,v,id);add(x,h,z,u,id);add(X,h,Z,u,id);add(x,0,z,v,id);add(X,h,Z,u,id);add(X,0,Z,v,id);
  }
 }
 if(q!==arr.length)throw Error('vertex count');
 vertexCount=q/5;buf=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,buf);g.bufferData(g.ARRAY_BUFFER,arr,g.STATIC_DRAW);
 for(const [name,n,offset] of [['pos',3,0],['item',2,12]]){
  const a=g.getAttribLocation(program,name);g.enableVertexAttribArray(a);g.vertexAttribPointer(a,n,g.FLOAT,false,20,offset);
 }
 g.enable(g.DEPTH_TEST);g.depthFunc(g.LESS);
}
const sea=new Path2D(),roads=new Path2D();
function line(dst,p,close){dst.moveTo(p[0],p[1]);for(let k=2;k<p.length;k+=2)dst.lineTo(p[k],p[k+1]);if(close)dst.closePath()}
for(const s of ctxData.sea)for(const ring of s)line(sea,ring,true);for(const r of ctxData.roads)line(roads,r,false);
const views={center:[140,-194,1910,1330,-.52,.88],square:[16,-51,226,155,-.635,.87],ano:[434,-1283,1550,1050,-.3,.96],tria:[2880,860,1670,1250,.2,.91],all:[215,1250,7880,4880,0,.92]};
function updateButtons(){document.querySelectorAll('nav button').forEach(e=>e.setAttribute('aria-pressed',String(e.dataset.p===preset)))}
function setView(p){
 preset=p;let [x,z,width,depth,a,t]=views[p];
 let zoom=Math.min(W/width,H/depth);
 if(p==='all'){const phone=W<820;zoom=Math.min((W-(phone?40:170))/7500,(H-(phone?180:82))/4500);if(phone)z-=Math.min(720,42/(zoom*Math.cos(t)));else{zoom=Math.min((W-380)/7400,Math.max(100,H-124)/4500);x-=125/zoom;z+=10/(zoom*Math.cos(t))}}
 if(p==='square'&&W<820&&H>W){zoom=W/159;z-=15}
 if(p==='square'&&W>820){x-=Math.cos(a)*.078*W/zoom;z+=Math.sin(a)*.078*W/zoom}
 view={x,z,a,t,zoom};select(-1);updateButtons();repaint();
}
function resize(){
 W=cv.clientWidth;H=cv.clientHeight;P=Math.min(2,window.devicePixelRatio||1);
 for(const canvas of [cv,base]){canvas.width=Math.round(W*P);canvas.height=Math.round(H*P)}
 if(!view||preset)setView(preset||'center');else repaint();
}
function basis(){const {a,t,zoom}=view;return [Math.cos(a),Math.sin(a),Math.cos(t),Math.sin(t),zoom]}
function project(x,z,h=0){
 const [c,s,u,v,m]=basis(),dx=x-view.x,dz=z-view.z;
 return [W*.5+(dx*c-dz*s)*m,H*.5+(u*(dx*s+dz*c)-h*v)*m];
}
function ground(x,y){
 let [c,s,u,v,m]=basis(),dx=(x-W/2)/m,dy=(y-H/2)/(m*u);
 return [view.x+c*dx+s*dy,view.z-s*dx+c*dy]
}
function repaint(){if(!frame)frame=requestAnimationFrame(draw)}
function draw(){
 frame=0;if(square?.mode){square.drawStreet();return}
 let [c,s,u,v,m]=basis();
 const [px,py]=project(0,-40);const near=px>-260*m&&px<W+260*m&&py>-260*m&&py<H+260*m&&m>.58;
 $('watch').hidden=!near;
 const detail=near&&!square?.previous&&!!square;
 const count=detail&&square.hardware?coarseCount:vertexCount;
 $('count').textContent=detail&&square.hardware?'27.440 κτίρια · 69 με τοπική γεωμετρία':'27.440 περιγράμματα κτιρίων';
 if(detail&&!square.hardware)$('count').textContent='Περίγραμμα πλατείας και 16 ζώνες πρασίνου';

 bg.setTransform(P,0,0,P,0,0);
 const wash=bg.createLinearGradient(0,0,W,H);wash.addColorStop(0,'#cbd4cb');wash.addColorStop(1,'#e1e3d8');bg.fillStyle=wash;bg.fillRect(0,0,W,H);
 const water=bg.createLinearGradient(W*.8,0,W*.33,H);water.addColorStop(0,'#8dc6c7');water.addColorStop(1,'#42929e');
 const [ox,oy]=project(0,0);
 bg.save();bg.transform(m*c,m*u*s,-m*s,m*u*c,ox,oy);
 bg.lineWidth=Math.max(.65/m,6);bg.strokeStyle='#f8f6ea';bg.lineCap='round';bg.stroke(roads);
 bg.lineWidth=2/m;bg.strokeStyle='#abbcb4';bg.stroke(sea);
 bg.clip(sea,'evenodd');bg.setTransform(P,0,0,P,0,0);bg.fillStyle=water;bg.fillRect(0,0,W,H);
 bg.setTransform(P*m*c,P*m*u*s,-P*m*s,P*m*u*c,P*ox,P*oy);
 for(const [w,color] of [[11,'#ebffff1c'],[5,'#dcffff40'],[1.4,'#edffffab']]){bg.lineWidth=w/m;bg.strokeStyle=color;bg.stroke(sea)}
 bg.restore();
 if(detail){
  bg.save();bg.transform(m*c,m*u*s,-m*s,m*u*c,ox,oy);
  const zone=(ring,col)=>{bg.beginPath();for(const p of ring)bg.lineTo(...cityXY(...p));bg.closePath();bg.fillStyle=col;bg.fill()};
  zone(square.d.ground[0],'#e1d6c6');
  for(const a of square.d.park)zone(a.rings[0],'#809962');
  bg.restore()
 }
 if(g){
  g.useProgram(program);g.bindBuffer(g.ARRAY_BUFFER,buf);
  for(const [name,n,k] of [['pos',3,0],['item',2,12]]){
    const a=g.getAttribLocation(program,name);g.enableVertexAttribArray(a);g.vertexAttribPointer(a,n,g.FLOAT,false,20,k)
  }

  g.viewport(0,0,cv.width,cv.height);g.clearColor(0,0,0,0);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);
  g.uniform4f(g.getUniformLocation(program,'proj'),view.x,view.z,2*m/W,2*m/H);
  g.uniform4f(g.getUniformLocation(program,'spin'),c,s,u,v);
  g.uniform1f(g.getUniformLocation(program,'active'),selected+1);
  const a=g.getUniformLocation(program,'shadow');
  g.uniform1f(a,1);g.drawArrays(g.TRIANGLES,0,count);
  g.clear(g.DEPTH_BUFFER_BIT);
  g.uniform1f(a,0);g.drawArrays(g.TRIANGLES,0,count);
  if(detail)square.renderMap(view,W,H,selected,true);
 }else cpuDraw(c,s,u,v,m);
 const len=W<550?62:95,pow=10**Math.floor(Math.log10(len/m)),dist=([5,2,1].find(n=>n*pow*m<=len)||1)*pow;
 $('ruler').style.width=(m*dist)+'px';$('metres').textContent=dist>=1000?fmt(dist/1000)+' χλμ.':fmt(dist)+' μ.';
 document.querySelector('#north svg').style.transform='rotate('+view.a+'rad)';
 $('loading').hidden=true;
}
function cpuDraw(c,s,u,v,m){
 const ctx=soft;ctx.setTransform(P,0,0,P,0,0);ctx.clearRect(0,0,W,H);
 const list=[];
 for(let i=0;i<B.length;i++){
  const r=B[i],x=r.x-view.x,z=r.z-view.z,depth=x*s+z*c;
  if(Math.abs(x*c-z*s)>W/(2*m)+r.radius||Math.abs(depth*u)>H/(2*m)+r.radius+r[2])continue;
  list.push([depth,i]);
 }
 list.sort((a,b)=>a[0]-b[0]);const far=m<.16;
 for(let [d,i] of list){
  const r=B[i],color=i===selected?'#f8864c':r[1]?'#34a39a':'#f6e5cb',h=r[2]*v*m;
  const roof=new Path2D();
  for(let p of r[5]){
   let X=[],Y=[];
   for(let j=0;j<p.length;j+=2){const x=p[j]-view.x,z=p[j+1]-view.z;X.push(W/2+(x*c-z*s)*m);Y.push(H/2+u*(x*s+z*c)*m)}
   if(far){ctx.fillStyle='#809397';ctx.beginPath();for(let j=0;j<X.length;j++)ctx.lineTo(X[j],Y[j]);ctx.fill()}
   for(let j=0;j<X.length;j++){let n=(j+1)%X.length;
    if(!far&&X[n]<X[j]){
     ctx.fillStyle=Y[n]>Y[j]?'#b8b2a1':'#849499';ctx.beginPath();ctx.moveTo(X[j],Y[j]);ctx.lineTo(X[n],Y[n]);ctx.lineTo(X[n],Y[n]-h);ctx.lineTo(X[j],Y[j]-h);ctx.closePath();ctx.fill();
    }if(j===0)roof.moveTo(X[j],Y[j]-h);else roof.lineTo(X[j],Y[j]-h)
   }roof.closePath();
  }
  ctx.fillStyle=color;ctx.fill(roof,'evenodd');
 }
}
function select(i){
 selected=i;$('details').hidden=i<0;
 if(i>=0){
  const r=B[i];$('building').textContent=names[r[0]]||(r[8]?'Τριανδρία':'Θεσσαλονίκη');
  $('height').textContent=fmt(r[2])+' μ.';
  $('features').textContent=(r[1]?'Ύψος OSM · χωρίς επαλήθευση':'Εκτίμηση EUBUCCO'+(r[3]!=null&&r[4]!=null?' · διάστημα 95% από '+fmt(r[3])+' έως '+fmt(r[4])+' μ.':''));
  const osm=square?.d.byIndex.get(i);
  if(square?.d.peaks.has(osm)){
   const detailed=square.hardware&&!square.previous&&view.zoom>.58;
   const base=osm==='w144215746'?24:28;
   $('height').textContent=detailed?'≈ '+fmt(square.d.peaks.get(osm))+' μ. στη μακέτα':fmt(r[2])+' μ. στη βάση';
   $('features').textContent='OSM '+fmt(r[2])+' μ. · Pass4 '+base+' μ. · Η στέγη είναι εκτίμηση.'
  }
  if(osm==='w1571866963')$('features').textContent='EUBUCCO 26 μ. · Pass4 29 μ. · ασυμφωνία';
  $('uid').textContent='Περίγραμμα '+(r[7]?'OpenStreetMap':'Microsoft')+' · '+r[0]
 }
 repaint()
}
function pick(x,y){
 const [c,s,u,v,m]=basis();let [a,b]=ground(x,y),chosen=-1,top=-1;
 for(let i=0;i<B.length;i++){
  const item=B[i];
  const h=square?.hardware&&!square.previous&&view.zoom>.58?(square.d.peaks.get(square.d.byIndex.get(i))??item[2]):item[2];
  const r=item,d=h*v/u;
  if(Math.hypot(a-r.x,b-r.z)>d+r.radius)continue;
  const x1=a+s*d,z1=b+c*d;
  let inside=false,best=-1;
  for(const ring of r[5]){
   for(let k=0;k<ring.length;k+=2){
    const j=(k+2)%ring.length,x0=ring[k],z0=ring[k+1],X=ring[j],Z=ring[j+1];
    if((z0>z1)!=(Z>z1)&&x1<(X-x0)*(z1-z0)/(Z-z0)+x0)inside=!inside;
    const den=s*(Z-z0)-c*(X-x0);
    if(Math.abs(den)<1e-8)continue;
    const t=((x0-a)*(Z-z0)-(z0-b)*(X-x0))/den,w=((x0-a)*c-(z0-b)*s)/den;
    if(w>=0&&w<=1&&t>=0&&t<=d)best=Math.max(best,t);
   }
  }
  if(inside)best=d;if(best>top){top=best;chosen=i}
 }
 select(chosen)
}
function change(){
 preset='';view.t=Math.max(0,Math.min(1.27,view.t));view.zoom=Math.min(12,Math.max(Math.min(W/8800,H/6000),view.zoom));
 view.x=Math.min(4600,Math.max(-4200,view.x));view.z=Math.min(5350,Math.max(-2800,view.z));updateButtons();repaint()
}
function zoomAt(f,x=W/2,y=H/2){let [a,b]=ground(x,y);view.zoom*=f;change();let [c,d]=ground(x,y);view.x+=a-c;view.z+=b-d;change()}
function pan(x,y){const [a,b]=ground(W/2+x,H/2+y);view.x-=a-view.x;view.z-=b-view.z;change()}
for(const e of document.querySelectorAll('nav button'))e.onclick=()=>{setView(e.dataset.p)};
$('hide').onclick=()=>select(-1);
$('plus').onclick=()=>zoomAt(1.55);$('minus').onclick=()=>zoomAt(1/1.55);
$('left').onclick=()=>{view.a-=.27;change()};$('right').onclick=()=>{view.a+=.27;change()};
$('tilt').onclick=()=>{view.t=view.t>1.08?0:view.t<.15?.66:view.t<.88?.98:1.21;change()};
$('north').onclick=()=>{view.a=0;change()};
cv.oncontextmenu=e=>e.preventDefault();
const points=new Map();let start=null;
cv.onpointerdown=e=>{if(square?.mode)return;
 cv.setPointerCapture(e.pointerId);points.set(e.pointerId,[e.clientX,e.clientY]);start=points.size===1&&e.button===0?[e.clientX,e.clientY]:null;
};
function getPair(){const [a,b]=[...points.values()];return [Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1])),(a[0]+b[0])/2,(a[1]+b[1])/2]}
cv.onpointermove=e=>{if(square?.mode)return;
 const a=points.get(e.pointerId);if(!a)return;
 const pair=points.size===2?getPair():null;points.set(e.pointerId,[e.clientX,e.clientY]);
 if(start&&Math.hypot(e.clientX-start[0],e.clientY-start[1])>5)start=null;
 const dx=e.clientX-a[0],dy=e.clientY-a[1];
 if(pair){let [len,x,y]=getPair();zoomAt(len/pair[0],x,y-cv.getBoundingClientRect().top);pan(x-pair[1],y-pair[2])}
 else if(e.buttons===2||e.shiftKey){view.a+=dx*.008;view.t+=dy*.006;change()}
 else if(!start)pan(dx,dy)
};
cv.onpointerup=e=>{if(square?.mode)return;
 if(start&&points.size===1&&Math.hypot(e.clientX-start[0],e.clientY-start[1])<=5)pick(e.clientX,e.clientY-cv.getBoundingClientRect().top);
 start=null;points.delete(e.pointerId)
};
cv.onpointercancel=e=>{points.delete(e.pointerId);start=null};
cv.onwheel=e=>{if(square?.mode)return;e.preventDefault();zoomAt(Math.exp(-Math.max(-.55,Math.min(.55,e.deltaY*.0019))),e.clientX,e.clientY-cv.getBoundingClientRect().top)};
cv.onkeydown=e=>{if(square?.mode)return;
 const actions={'+':'plus','=':'plus','-':'minus',q:'left',e:'right',t:'tilt',Escape:'hide'};
 if(actions[e.key])$(actions[e.key]).click();else if(e.key.startsWith('Arrow')){pan((e.key==='ArrowLeft'?1:e.key==='ArrowRight'?-1:0)*55,(e.key==='ArrowUp'?1:e.key==='ArrowDown'?-1:0)*55);e.preventDefault()}
};
try{
 measure();setupGL();resize();
 square=neighbourhood({B,ctxData,cv,bg,gl:g,reset:setView,resize,redraw:repaint,select,data:input});
 new ResizeObserver(()=>{if(W!==cv.clientWidth||H!==cv.clientHeight)resize()}).observe(cv);
 if(location.hash!=='#map')square.open();
 if(location.hash.includes('test'))window.probe={square,cv,g,B,view:()=>view,project,coarseCount,vertexCount,selected:()=>selected};
}
catch(e){$('loading').textContent='Η προβολή δεν άνοιξε. Δοκίμασε το αρχείο σε Chrome ή Edge.';console.error(e)}
