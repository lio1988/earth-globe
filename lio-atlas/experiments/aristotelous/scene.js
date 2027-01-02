import {comparison} from './compare-view.js';
import {attachPhotos} from './references.js';
import {renderer} from '../../street/render.js';
import {advance,obstructed,clamp,frame,sites,rad,inside} from '../../street/geo.js';
import {shot} from './framing.js';
import {statueCamera,pedestal} from './monument.js';
import {plaza} from '../../street/plaza.js';

import {gpu} from './gpu.js';
import {prepare} from './district.js';

export function neighbourhood({B,ctxData,cv,bg,gl,reset,resize,redraw,select,data}){
 const $=id=>document.getElementById(id);

 const d=prepare(data,B,ctxData),photo=new Set(['olympion']);
 const old=$('software'),buttons=[...document.querySelectorAll('[data-spot]')];
 let slow=false, motionStamp=0,stalls=0;
 let hardware,cpu,mode=false,pose='street',cam,previous=false,clean=false,ready=false,still,anim=0,last=0;
 const keys=new Set(),move=[0,0],drag=new Map();
 const hasGL=gl&&!location.hash.includes('cpu');
 if(hasGL)try{hardware=gpu(gl,d);slow=hardware.heavy}catch(err){console.warn('CPU fallback',err)}
 attachPhotos(data.refs,()=>pose);
 const center=frame(sites.square.center);
 function status(){
   $('alt').textContent='Ύψος '+cam.eye.toLocaleString('el-GR',{minimumFractionDigits:cam.eye<5?2:0,maximumFractionDigits:2})+' μ.  ·  '+(Math.round(cam.heading)%360+360)%360+'°';
   $('alt').title=center.ll([cam.x,cam.y]).map(x=>x.toFixed(5)).join('  ·  ');
 }
 function warm(){
     if(!cpu){
       const engine=renderer(old);
       const all=[...d.faces,...d.surfaceFaces,...d.outskirts()];
       const used=new Set(all.map(f=>f.tex));
       const art=Object.fromEntries(Object.entries(d.art).filter(([k])=>used.has(k)));
       const map=document.createElement('canvas');map.width=map.height=2048;
       const ctx=map.getContext('2d',{willReadFrequently:true});ctx.drawImage(art.ground,0,0);
       ctx.translate(1024,1024);ctx.scale(2048/384,-2048/384);
       ctx.beginPath();
       for(const {rings,h} of d.geo.shapes){
         const ring=rings[0];for(let j=0;j<ring.length;j++){
           const [x,y]=ring[j],[a,b]=ring[(j+1)%ring.length],u=h*.67,v=h*.81;
           if((a-x)*v-(b-y)*u>0)continue;
           ctx.moveTo(x,y);ctx.lineTo(a,b);ctx.lineTo(a+u,b+v);ctx.lineTo(x+u,y+v);ctx.closePath();
         }
       }
       ctx.fillStyle='#21365653';ctx.fill();art.ground=map;
       const model=engine.upload(art,all);for(let i=0;i<all.length;i++)if(all[i].tex==='crown')model[i].mat.cutout=true;
       cpu={engine,model,layers:{},mesh:null};
     }
     if(!cpu.mesh){
       for(const key of photo)if(d.photo[key])cpu.layers[key]??=cpu.engine.upload({["photo_"+key]:d.art["photo_"+key]},d.photo[key]);
       cpu.mesh=[...cpu.model,...[...photo].flatMap(k=>cpu.layers[k]||[])];
     }
 }
 // Native-aspect renders. No stretching, no photo-covered triangles and
 // no writes to the walk camera. Copy the GL buffer within the same frame.
 function compareFrame(out,c,w,h){
   const g=out.getContext('2d');
   if(hardware){
     const x=cv.width,y=cv.height;cv.width=w;cv.height=h;
     try{
       const y0=.5+Math.tan(c.pitch*rad)*.5/Math.tan(c.fov*rad*.5);
       const sky=g.createLinearGradient(0,0,0,Math.max(32,h*y0));
       sky.addColorStop(0,'#2c67a7');sky.addColorStop(1,'#dbe1e6');
       g.fillStyle=sky;g.fillRect(0,0,w,h);
       hardware.street(c,w,h,new Set());
       g.drawImage(cv,0,0);
     }finally{cv.width=x;cv.height=y;redraw()}
   }else{
     warm();cpu.engine.resize(w,h);
     cpu.engine.draw(cpu.model,c,()=>0,null);
     g.drawImage(old,0,0);redraw();
   }
 }
 comparison(data,d.geo.fronts,compareFrame,stop,()=>pose);
 function drawStreet(){
   const moving=!!(anim||drag.size||still);
   const w=cv.clientWidth,h=cv.clientHeight;if(!w||!h||!mode)return;
   // Sustained software WebGL stalls can make a walk impossible. Reuse the
   // original Pass4 rasterizer for motion, then restore the high-resolution view.
   if(!moving)motionStamp=0;
   if(hardware&&moving&&!slow){
     const t=performance.now();
     if(motionStamp&&t-motionStamp>62)stalls++;
     else if(motionStamp)stalls=Math.max(0,stalls-.22);
     if(stalls>=1.75)slow=true;
     motionStamp=t;
   }
   const useGpu=!!hardware&&(!slow||!moving);
   old.hidden=useGpu;
   old.style.pointerEvents=hardware?'none':'auto';
   if(useGpu){
   let y0=clamp(.5+Math.tan(cam.pitch*rad)*.5/Math.tan(cam.fov*rad*.5),0,1.9);
   const sky=bg.createLinearGradient(0,0,0,Math.max(25,h*(y0+.04)));
   sky.addColorStop(0,'#245c9e');sky.addColorStop(.63,'#6fa4ce');sky.addColorStop(1,'#d9dbdb');
   bg.setTransform(bg.canvas.width/w,0,0,bg.canvas.height/h,0,0);bg.fillStyle=sky;bg.fillRect(0,0,w,h);
     const quality=Math.min(2,devicePixelRatio||1,Math.sqrt((moving?340000:1800000)/(w*h)));
     const x=Math.round(quality*w),y=Math.round(quality*h);
     if(cv.width!==x||cv.height!==y){cv.width=x;cv.height=y}
     hardware.street(cam,x,y,photo)
   }
   else{
     warm();
     const scale=Math.min(devicePixelRatio||1,Math.sqrt((moving?210000:1350000)/(w*h)));
     cpu.engine.resize(Math.round(w*scale),Math.round(h*scale));
     cpu.engine.draw(cpu.mesh,cam,()=>0,null);
   }
   status();$('loading').hidden=true
 }
 function moving(){
   if(!mode)return;
   redraw();clearTimeout(still);still=setTimeout(()=>{still=0;if(mode&&!anim&&!drag.size)redraw()},175);
 }
 function stop(){
   clearTimeout(still);still=0;last=0;keys.clear();move.fill(0);cancelAnimationFrame(anim);anim=0;drag.clear();
   if(cam)cam.vx=cam.vy=cam.vz=0;
   $('pad').firstElementChild.style.transform='';
 }
 function go(name){
   stop();
   pose=name;const aspect=cv.clientWidth/cv.clientHeight;

   if(name==='arcade'){
     const at=d.geo.fronts.electra.bayPoint;
     const [x,y]=at(3.17,-1.54),[tx,ty]=at(6.76,-.18);
     cam={x,y,heading:Math.atan2(tx-x,ty-y)/rad,pitch:14,eye:1.70,fov:aspect<.9?85:67}
   }else if(name==='statue')cam=statueCamera(aspect);
   else cam=shot(name==='aerial'?'seafront':name,aspect,d.geo.fronts);
   document.body.classList.toggle('overWater',name==='aerial');
   layerNote();
   $('where').textContent=({statue:'Άγαλμα Αριστοτέλη',arcade:'Στοά Ηλέκτρα',olympion:'Ολύμπιον',electra:'Ηλέκτρα Παλάς',aerial:'Από τον Θερμαϊκό',street:'Πλατεία Αριστοτέλους'})[name];
   buttons.forEach(el=>el.setAttribute('aria-pressed',el.dataset.spot===name));redraw()
 }
 function toggleClean(force){
   clean=force??!clean;document.body.classList.toggle('clean',clean);
   $('full').setAttribute('aria-pressed',clean);$('full').title=clean?'Εμφάνιση εργαλείων':'Καθαρή θέα'
 }
 function open(name='aerial'){
   select(-1);mode=true;toggleClean(false);document.body.classList.add('street');
   old.hidden=!!hardware;cv.style.visibility=hardware?'visible':'hidden';
   go(name);resize();cv.focus({preventScroll:true});
 }
 function close(p){
   stop();mode=false;toggleClean(false);document.body.classList.remove('street');
   old.hidden=true;cv.style.visibility='visible';
   resize();if(p)reset(p);else redraw();
 }
 const piers=[],corridors=[];
 for(const f of Object.values(d.geo.fronts)){
    const at=f.bayPoint;
    for(let i=0;i<=f.bays;i++)piers.push(at(i,0));
    for(let i=0;i<f.bays;i++){
       let l=i?i:i+.18,r=i===f.bays-1?i+.82:i+1;
       corridors.push([at(l,-2.09),at(r,-2.09),at(r,.92),at(l,.92)])
    }
 }
 function hit(x,y){
   const [u,v]=plaza(...pedestal);
   if(Math.hypot(u-x,v-y)<1.86)return true;
   if(piers.some(([a,b])=>Math.hypot(x-a,y-b)<.64))return true;
   if(corridors.some(r=>inside(x,y,r)))return false;
   return obstructed(x,y,d.geo.walls)
 }
 function tick(t){
   anim=0;if(!mode)return;
   const dt=last?Math.min((t-last)/1000,.065):.017;last=t;
   const key=(a,b)=>Number(keys.has(a))-Number(keys.has(b));
   const input={forward:key('w','s')+move[1],right:key('d','a')+move[0],lift:key('r','f'),fast:keys.has('shift')};
   const under=corridors.some(r=>inside(cam.x,cam.y,r));
   if(pose!=='aerial')advance(cam,input,dt,(x,y)=>hit(x,y)||cam.eye>4.1&&corridors.some(r=>inside(x,y,r)));
   if(under||corridors.some(r=>inside(cam.x,cam.y,r)))cam.eye=Math.min(cam.eye,4.1);
   cam.heading+=key('arrowright','arrowleft')*dt*50;
   cam.pitch=clamp(cam.pitch+key('arrowup','arrowdown')*dt*34,-86,82);
   moving();
   if(keys.size||move.some(Boolean)||Math.max(Math.abs(cam.vx),Math.abs(cam.vy),Math.abs(cam.vz))>.015)anim=requestAnimationFrame(tick);
   else last=0
 }
 const start=()=>{if(!anim)anim=requestAnimationFrame(tick)};
 const zoom=k=>{cam.fov=clamp(cam.fov*k,15,98);moving()};
 function track(){
   const pts=[...drag.values()];return pts.length===2?Math.max(2,Math.hypot(pts[0][0]-pts[1][0],pts[0][1]-pts[1][1])):0
 }
 for(const canvas of [cv,old]){
   canvas.addEventListener('pointerdown',e=>{
    if(!mode)return;canvas.setPointerCapture(e.pointerId);drag.set(e.pointerId,[e.clientX,e.clientY]);e.preventDefault()
   });
   canvas.addEventListener('pointermove',e=>{
    if(!mode||!drag.has(e.pointerId))return;
    const dist=track(),[x,y]=drag.get(e.pointerId);drag.set(e.pointerId,[e.clientX,e.clientY]);
    if(dist){zoom(dist/track());return}
    const k=cam.fov/Math.max(310,cv.clientHeight);
    cam.heading-=(e.clientX-x)*k;cam.pitch=clamp(cam.pitch+(e.clientY-y)*k,-86,82);moving()
   });
   for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,e=>{if(drag.delete(e.pointerId)&&!drag.size)redraw()});
   canvas.addEventListener('wheel',e=>{if(mode){e.preventDefault();zoom(Math.exp(clamp(e.deltaY*.0017,-.45,.45)))}},{passive:false});
 }
 $('pad').onpointerdown=e=>{if(!mode)return;$('pad').setPointerCapture(e.pointerId);$('pad').onpointermove(e)};
 $('pad').onpointermove=e=>{
   if(!$('pad').hasPointerCapture(e.pointerId))return;
   const box=$('pad').getBoundingClientRect(),x=e.clientX-box.x-box.width/2,y=e.clientY-box.y-box.height/2;
   const len=Math.max(24,Math.hypot(x,y));move[0]=x/len;move[1]=-y/len;
   $('pad').firstElementChild.style.transform='translate('+move[0]*22+'px,'+(-move[1]*22)+'px)';start()
 };
 $('pad').onlostpointercapture=()=>{move.fill(0);$('pad').firstElementChild.style.transform=''};
 window.addEventListener('keydown',e=>{
   if(!mode||$('check').open||$('refs').open||$('about').open||e.altKey||e.ctrlKey||e.metaKey)return;
   const key=e.code.replace(/^Key/,'').replace(/Shift(Left|Right)/,'Shift').toLowerCase();
   if(['w','a','s','d','r','f','arrowup','arrowdown','arrowright','arrowleft','shift'].includes(key)){
     e.preventDefault();keys.add(key);start()
   }else if(e.key==='Escape'){if(clean)toggleClean(false);else close('square')}
   else if(['+','=','-'].includes(e.key))zoom(e.key==='-'?1.18:.85)
 });
 window.addEventListener('keyup',e=>keys.delete(e.code.replace(/^Key/,'').replace(/Shift(Left|Right)/,'Shift').toLowerCase()));
 window.addEventListener('blur',stop);$('refs').addEventListener('beforetoggle',stop);$('about').addEventListener('beforetoggle',stop);
 for(const b of buttons)b.onclick=()=>go(b.dataset.spot);
 function layerNote(){
   $('captionNote').textContent=pose==='aerial'?'Εκτίμηση από τη λήψη της παραλίας · Στατικά οχήματα':pose==='statue'?'Σχεδιαστική απόδοση · Η θέση και το μέγεθος είναι εκτιμήσεις':pose==='arcade'?(photo.has('marble')?'Δείγμα μαρμάρου από έναν κίονα, σε επανάληψη':'Πάτησε «Ηλέκτρα · δοκιμή» για την υφή του μαρμάρου'):(photo.size?'Μερική επένδυση προσόψεων · Ενδεικτικές στοές και στέγες':'Ενδεικτική ανακατασκευή χωρίς φωτογραφική επένδυση');
 }
 function updateLayers(){
   layerNote();
   document.querySelectorAll('[data-img]').forEach(x=>{x.setAttribute('aria-pressed',photo.has(x.dataset.img));x.disabled=!ready});
   if(cpu)cpu.mesh=null;redraw()
 }
 for(const button of document.querySelectorAll('[data-img]'))button.onclick=()=>{
   const k=button.dataset.img;if(photo.has(k))photo.delete(k);else photo.add(k);
   if(k==='electra'){if(photo.has(k))photo.add('marble');else photo.delete('marble')}
   updateLayers()
 };
 $('leave').onclick=()=>close('square');$('homeCam').onclick=()=>go(pose);
 $('larger').onclick=()=>zoom(.82);$('smaller').onclick=()=>zoom(1/.82);$('full').onclick=()=>toggleClean();
 $('enter').onclick=()=>open();$('compare').onclick=()=>{
    previous=!previous;$('compare').setAttribute('aria-pressed',previous);$('compare').textContent=previous?'Μετά':'Πριν';
    $('enter').textContent=previous?'Αρχικοί όγκοι · Προβολή δρόμου ↗':'Περπάτησε στην πλατεία ↗';select(-1);redraw()
 };
 updateLayers();
 d.images.then(()=>{ready=true;updateLayers();if(slow)warm()}).catch(()=>{photo.clear();updateLayers();$('captionNote').textContent='Οι φωτογραφίες δεν φορτώθηκαν.'});
 return {d,photo,open,go,close,drawStreet,get mode(){return mode},get ready(){return ready},get previous(){return previous},
   get cam(){return cam},get pose(){return pose},get slow(){return slow},get hardware(){return hardware},
   renderMap(view,W,H,index,show){
     if(show&&hardware)hardware.map(view,W,H,index,photo);
   }
 }
}
