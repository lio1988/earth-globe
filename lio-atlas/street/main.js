import {camera,sites,advance,frame,obstructed,clamp} from './geo.js';
import {terrain} from './relief.js';
import {vectors,fallbackRoads} from './vector.js';
import {geometry} from './model.js';
import {materials,surface} from './materials.js';
import {withOutlines} from './outlines.js';
import {viewpoint,overview} from './plaza.js';
import {ornaments} from './ornament.js';
import {photoTool} from './photo.js';
import {renderer} from './engine.js';
import {comparison} from './compare.js';
import {daylight,localTime} from './sun.js';
import {pass6} from './pass6.js';

const $=id=>document.getElementById(id);
const query=new URLSearchParams(location.search),english=query.get('lang')==='en';
const firstSite=Object.hasOwn(sites,query.get('site'))?query.get('site'):'tower';
const tr=(a,b)=>english?b:a;
if(english){
  document.documentElement.lang='en';
  document.querySelectorAll('[data-en]').forEach(node=>node.textContent=node.dataset.en);
  document.querySelectorAll('[data-label]').forEach(node=>node.setAttribute('aria-label',node.dataset.label));
}
const canvas=$('scene'),engine=renderer(canvas),keys=new Set();
let scene,cam,controller,siteID,textures,request,settle,previous,drag,lift=0,stick=[0,0],stickID,elapsed;
let live=query.get('sun')!=='day';
function updateSun(force=false){
  const now=new Date();
  const sun=live?daylight(sites[siteID].center,now):null;
  const toggle=$('sunClock');
  toggle.setAttribute('aria-pressed',String(live));
  toggle.textContent=localTime(now)+' · '+(live?(sun.up>0?'☀ ':'☾ ')+Math.round(sun.altitude)+'°':tr('Σταθερό','Fixed'));
  toggle.title=tr('Ώρα Θεσσαλονίκης · Εναλλαγή ηλιακού φωτισμού','Thessaloniki time · Switch sunlight');
  if(!scene)return;
  scene.sun=sun;
  const interval=Math.floor(now.getTime()/300000);
  if(force||live&&interval!==scene.interval){
    const {items,shapes,trees,relief,terrain}=scene;
    const ground=surface(items,sites[siteID],relief.ground,shapes,trees,sun);
    const pixels=ground.getContext('2d').getImageData(0,0,ground.width,ground.height);
    terrain.tex=new Uint32Array(pixels.data.buffer);
    scene.interval=interval;
  }
  if(force||live)draw(!!request);
}
$('sunClock').onclick=()=>{
  live=!live;
  if(live)query.delete('sun');else query.set('sun','day');
  try{history.replaceState(null,'','?'+query)}catch{ /* embedded preview */ }
  updateSun(true);
};
const directions=['N','NE','E','SE','S','SW','W','NW'];
const degrees=()=>((cam.heading%360)+360)%360;
const gps=()=>{
  const [x,y]=frame(sites[siteID].center).ll([cam.x,cam.y]);
  return y.toFixed(5)+'° N  ·  '+x.toFixed(5)+'° E';
};
function draw(moving=false){
  if(!scene)return;
  const w=canvas.clientWidth,h=canvas.clientHeight;
  const limit=engine.limit??(moving?(w<600?145000:225000):1500000);
  const scale=Math.min(devicePixelRatio||1,Math.sqrt(limit/Math.max(1,w*h)));
  engine.resize(Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale)));
  cam.fov=w/h<.65?84:66;
  engine.draw(scene.mesh,cam,scene.relief.ground,scene.sun);
  $('coords').textContent=gps();
  $('boundary').hidden=Math.hypot(cam.x,cam.y)<113;
  $('eye').textContent=cam.eye.toFixed(cam.eye<10?2:1)+' m';
  $('north').style.transform='rotate('+(-cam.heading)+'deg)';
  $('heading').textContent=directions[Math.round(degrees()/45)%8]+' '+(Math.round(degrees())%360)+'°';
}
function inform(){
  const {count,heightCount,relief}=scene;
  const altitude=relief.available?'≈ '+Math.round(relief.ground(cam.x,cam.y))+' m':tr('χωρίς δεδομένα, επίπεδο','unavailable, flat');
  $('metrics').textContent=[
    gps(),
    tr('Μάτι','Eye')+' '+cam.eye.toFixed(2)+' m · '+tr('Έδαφος','Ground')+' '+altitude,
    tr('Κατεύθυνση','Heading')+' '+degrees().toFixed(1)+'° · '+tr('Κλίση','Pitch')+' '+cam.pitch.toFixed(1)+'° · FOV ↕ '+cam.fov+'°',
    count+tr(' κτιριακά περιγράμματα, ',' building outlines, ')+heightCount+tr(' με τιμή απεικόνισης',' with render height'),
    tr('Πρώτη προβολή','First render')+' '+elapsed+' ms · '+canvas.clientWidth+' × '+canvas.clientHeight
  ].join('\n');
}
function notice(text,retry=false){
  $('notice').hidden=!text;$('status').textContent=text;
  $('retry').hidden=!retry;
}
function showPhoto(key,patch,year){
  if(year)scene.years.set(key,year);else scene.years.delete(key);
  if(patch)scene.photos.set(key,patch);
  else scene.photos.delete(key);
  scene.mesh=scene.photos.size?scene.original.filter(f=>!scene.photos.has(f.front)).concat(...scene.photos.values()):scene.original;
  const names=[...scene.photos.keys()].map(k=>(k==='electra'?'Electra Palace':tr('Ολύμπιον','Olympion'))+(scene.years.has(k)?' '+scene.years.get(k):''));
  $('photoBadge').hidden=!names.length;
  $('photoBadge').textContent=tr('Τοπική φωτογραφία · ','Local photo · ')+names.join(' / ');
  draw();
}
const photoEditor=photoTool({engine,tr,show:showPhoto});
const compare=comparison({tr,onPhoto(key,texture,panels){
  showPhoto(key,engine.upload({localPhoto:texture},panels),key==='electra'?2012:2006);
}});
$('compare').onclick=()=>{
  const front=scene?.fronts[query.get('focus')];
  if(!front)return;
  stop();compare(scene,front);
};
$('photo').onclick=()=>{
  const focus=query.get('focus');
  if(!scene?.fronts[focus])return;
  stop();draw();photoEditor(scene.fronts[focus],scene.photos.has(focus));
};
function reset(focus='square'){
  stop();
  cam=camera(sites[siteID]);
  const front=scene&&Object.hasOwn(scene.fronts,focus)&&scene.fronts[focus];
  if(focus==='aerial'&&siteID==='square'){
    Object.assign(cam,overview(canvas.clientWidth/canvas.clientHeight));
    query.set('focus',focus);
  }else if(front){
    Object.assign(cam,viewpoint(front,canvas.clientWidth/canvas.clientHeight));
    query.set('focus',focus);
  }else{
    query.delete('focus');focus='square';
  }
  $('views').hidden=siteID!=='square'||!scene;
  $('references').hidden=siteID!=='square';
  $('compare').hidden=$('photo').hidden=!front;
  $('views').scrollLeft=front?$('views').scrollWidth:0;
  for(const el of document.querySelectorAll('[data-view]')){
    el.setAttribute('aria-pressed',el.dataset.view===focus);
    el.disabled=!['square','aerial'].includes(el.dataset.view)&&!scene?.fronts[el.dataset.view];
  }
  try{history.replaceState(null,'','?'+query)}catch{ /* embedded preview */ }
  if(scene&&obstructed(cam.x,cam.y,scene.walls)){
    // If updated footprints cover a preset, find the nearest free viewpoint.
    const {x,y}=cam;
    search:for(let r=1;r<=45;r++)for(let i=0;i<24;i++){
      const a=x+r*Math.cos(i*Math.PI/12),b=y+r*Math.sin(i*Math.PI/12);
      if(!obstructed(a,b,scene.walls)){cam.x=a;cam.y=b;const [tx,ty]=front?front.point(front.bays/2):[0,0];cam.heading=Math.atan2(tx-a,ty-b)*180/Math.PI;break search}
    }
  }
  draw();
}
async function load(id){
  const start=performance.now();
  controller?.abort();stop();scene=null;siteID=id;updateSun();canvas.style.visibility='hidden';
  $('views').hidden=$('photoBadge').hidden=true;
  $('boundary').hidden=true;$('coords').textContent='';$('heading').textContent='';
  const site=sites[id],ac=new AbortController();controller=ac;
  const timeout=setTimeout(()=>ac.abort(),12000);
  const title=site.name[Number(english)];
  document.title=title+' · World Mirror | Lio Atlas';$('title').textContent=title;
  document.querySelectorAll('[data-site]').forEach(el=>el.setAttribute('aria-pressed',el.dataset.site===id));
  if(id!=='square')query.delete('focus');
  query.set('site',id);
  try{history.replaceState(null,'','?'+query)}catch{ /* embedded preview */ }
  $('back').href='./index.html#view='+site.center+',15.30,0,45&basemap=map&layers=cameras,places';
  notice(tr('Φόρτωση περιγραμμάτων και εδάφους…','Loading outlines and terrain…'));
  try{
    const [data,relief,extra]=await Promise.all([
      vectors(site,ac.signal).catch(()=>fallbackRoads(site,AbortSignal.timeout(4500))).catch(()=>({items:[],partial:true})),
      terrain(site,ac.signal).catch(()=>({available:false,ground:()=>0})),
      id==='square'?pass6(!!engine.limit).catch(error=>{console.error(error);return null}):null
    ]);
    if(controller!==ac)return;
    const source=id==='square'?withOutlines(data.items):data.items,items=extra?.replace(source)??source;
    if(extra)relief.ground=extra.ground(relief.ground);
    const geo=geometry(site,items,relief);
    extra?.add(geo,relief.ground);
    textures??=materials();
    const now=new Date(),sun=live?daylight(site.center,now):null;
    const ground=surface(items,site,relief.ground,geo.shapes,geo.trees,sun);
    const art=id==='square'?ornaments():{};
    const mesh=engine.upload({...textures,...art,...extra?.textures,ground},geo.faces);
    const terrainLevel=mesh.find(f=>f.mat.levels[0].land).mat.levels[0];
    scene={mesh,original:mesh,photos:new Map(),years:new Map(),sun,terrain:terrainLevel,
      interval:Math.floor(now.getTime()/300000),items,shapes:geo.shapes,trees:geo.trees,fronts:geo.fronts,relief,walls:geo.walls,count:geo.count,heightCount:geo.heightCount};
    reset(query.get('focus'));
    canvas.style.visibility='visible';
    elapsed=Math.round(performance.now()-start);
    const alerts=[];
    if(source!==data.items)alerts.push(tr('Μόνο τα δύο αποθηκευμένα περιγράμματα','Two saved outlines only'));
    else if(!geo.count)alerts.push(tr('Δεν φορτώθηκαν κτίρια','No building outlines'));
    else if(data.partial)alerts.push(tr('Μερική κάλυψη','Partial coverage'));
    if(id==='square'&&Object.keys(geo.fronts).length<2)alerts.push(tr('Λείπει περίγραμμα πρόσοψης','Missing façade outline'));
    if(id==='square'&&!extra)alerts.push(tr('Χωρίς τις μετρημένες προσόψεις','Measured façades missing'));
    if(!relief.available)alerts.push(tr('Επίπεδο έδαφος','Flat terrain'));
    notice(alerts.join(' · '),true);
  }catch(error){
    if(controller===ac){scene=null;notice(tr('Η σκηνή δεν φορτώθηκε','Scene unavailable'),true);console.error(error)}
  }finally{clearTimeout(timeout)}
}
function tick(time){
  request=0;
  if(!scene)return;
  const dt=previous?clamp((time-previous)/1000,0,.065):.017;
  previous=time;
  const axis=(a,b)=>Number(keys.has(a))-Number(keys.has(b));
  const turn=axis('ArrowRight','ArrowLeft'),tilt=axis('ArrowUp','ArrowDown');
  cam.heading+=turn*dt*62;
  cam.pitch=clamp(cam.pitch+tilt*dt*48,-78,78);
  const forward=axis('KeyW','KeyS')-stick[1],right=axis('KeyD','KeyA')+stick[0];
  const vertical=lift||axis('KeyE','KeyQ');
  advance(cam,{forward,right,lift:vertical,fast:keys.has('ShiftLeft')||keys.has('ShiftRight')},dt,
    (x,y)=>obstructed(x,y,scene.walls));
  draw(true);
  if(forward||right||turn||tilt||vertical||Math.hypot(cam.vx,cam.vy,cam.vz)>.035)wake();
  else settle=setTimeout(()=>{previous=0;draw()},130);
}
function wake(){
  clearTimeout(settle);
  if(!request&&scene)request=requestAnimationFrame(tick);
}
function centerStick(){
  stickID=null;stick=[0,0];$('stick').firstElementChild.style.transform='';
}
function stop(){
  keys.clear();centerStick();lift=0;drag=null;previous=0;
  cancelAnimationFrame(request);request=0;clearTimeout(settle);
  if(cam)cam.vx=cam.vy=cam.vz=0;
}
canvas.onpointerdown=e=>{
  if(!scene||drag||e.button!==0)return;
  canvas.setPointerCapture(e.pointerId);drag={id:e.pointerId,x:e.clientX,y:e.clientY};
};
canvas.onpointermove=e=>{
  if(!scene||drag?.id!==e.pointerId)return;
  cam.heading+=(e.clientX-drag.x)*.21;
  cam.pitch=clamp(cam.pitch-(e.clientY-drag.y)*.18,-78,78);
  drag.x=e.clientX;drag.y=e.clientY;wake();
};
canvas.onlostpointercapture=()=>drag=null;
const pad=$('stick');
pad.onpointerdown=e=>{
  if(stickID!=null)return;
  stickID=e.pointerId;pad.setPointerCapture(stickID);pad.onpointermove(e);
};
pad.onpointermove=e=>{
  if(e.pointerId!==stickID)return;
  const box=pad.getBoundingClientRect(),x=e.clientX-box.left-box.width/2,y=e.clientY-box.top-box.height/2;
  const scale=Math.max(26,Math.hypot(x,y));
  stick=[x/scale,y/scale];
  pad.firstElementChild.style.transform='translate('+stick[0]*24+'px,'+stick[1]*24+'px)';wake();
};
pad.onlostpointercapture=centerStick;
pad.onpointercancel=centerStick;
pad.onclick=e=>{
  if(!scene||e.detail!==0)return;
  // Keyboard activation takes a single short step.
  for(let i=0;i<6;i++)advance(cam,{forward:1,right:0,lift:0},.06,(x,y)=>obstructed(x,y,scene.walls));
  wake();
};
for(const el of document.querySelectorAll('[data-lift]')){
  el.onpointerdown=e=>{el.setPointerCapture(e.pointerId);lift=Number(el.dataset.lift);wake()};
  el.onlostpointercapture=()=>lift=0;
  el.onclick=e=>{if(scene&&e.detail===0){cam.eye=clamp(cam.eye+Number(el.dataset.lift)*2,1.7,65);draw()}};
}
window.onkeydown=e=>{
  if(!scene||$('details').open||$('photoDialog').open||$('comparison').open||e.altKey||e.ctrlKey||e.metaKey)return;
  if(e.code==='Home'){e.preventDefault();reset();return}
  if(!/^(Key[WASDEQ]|Arrow(Up|Down|Left|Right)|Shift(Left|Right))$/.test(e.code))return;
  e.preventDefault();keys.add(e.code);wake();
};
window.onkeyup=e=>keys.delete(e.code);
window.onblur=()=>{stop();draw()};
document.onvisibilitychange=()=>{stop();if(!document.hidden){updateSun();if(!live)draw()}};
function minute(){
  setTimeout(()=>{if(!document.hidden)updateSun();minute()},60030-Date.now()%60000);
}
minute();
window.onresize=()=>draw();
$('home').onclick=()=>reset();
for(const el of document.querySelectorAll('[data-view]'))el.onclick=()=>reset(el.dataset.view);
$('retry').onclick=()=>load(siteID);
$('info').onclick=()=>{
  stop();draw();
  if(scene)inform();else $('metrics').textContent=$('status').textContent;
  $('measure').disabled=!scene;
  $('perf').textContent='';
  $('details').showModal();
};
// Opt-in measurement of motion frames using the actual client, then restore the camera.
$('measure').onclick=async()=>{
  if(!scene)return;
  const current=scene,heading=cam.heading,output=$('perf');
  $('measure').disabled=true;
  output.textContent=tr('Μέτρηση 30 καρέ…','Timing 30 frames…');
  const next=()=>new Promise(resolve=>requestAnimationFrame(resolve));
  try{
    const start=await next();let end=start;
    for(let i=0;i<30;i++){
      if(scene!==current||!$('details').open||document.hidden)return;
      cam.heading=heading+6*Math.sin(i*Math.PI/15);
      draw(true);end=await next();
    }
    const heap=performance.memory?.usedJSHeapSize;
    output.textContent=(30000/(end-start)).toFixed(1)+' FPS · '+canvas.width+' × '+canvas.height
      +' · JS heap '+(Number.isFinite(heap)?(heap/1048576).toFixed(1)+' MiB':tr('άγνωστη','unknown'));
  }finally{
    if(current===scene){cam.heading=heading;draw()}
    $('measure').disabled=false;
  }
};
$('back').onclick=e=>{
  if(siteID===firstSite&&document.referrer.split('#')[0]===new URL('../index.html',import.meta.url).href&&history.length>1){
    e.preventDefault();history.back();
  }
};
for(const el of document.querySelectorAll('[data-site]'))el.onclick=()=>load(el.dataset.site);
load(firstSite);
