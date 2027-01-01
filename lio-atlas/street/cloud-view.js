import {decodeCloud,cloudMesh} from './cloud.js';
const $=id=>document.getElementById(id);
const buttons=[...document.querySelectorAll('[data-index]')];
const stage=$('surface'),cv=$('cloud'),g=cv.getContext('2d');
let data,shot,yaw,pitch,distance,pointer,queued=false,gl,token=0;
function closeGPU(){
  token++;
  if(gl){
    const {mesh,spark,renderer}=gl;
    gl=null;renderer.domElement.remove();spark.dispose();mesh.dispose();
    renderer.dispose();renderer.forceContextLoss();
  }
  cv.hidden=false;$('gpu').setAttribute('aria-pressed','false');
  $('gpu').disabled=!shot;
}
function render(){
  queued=false;
  if(!shot)return;
  const {count,xyz,rgb,center}=shot;
  const w=cv.width,h=cv.height,c=Math.cos(yaw),s=Math.sin(yaw),v=Math.sin(pitch),u=Math.cos(pitch);
  if(gl){
    const {camera,renderer,scene}=gl;
    camera.position.set(center[0]+s*u*distance,center[1]+v*distance,center[2]+c*u*distance);
    camera.lookAt(...center);camera.aspect=w/h;camera.updateProjectionMatrix();
    if(renderer.domElement.width!==w||renderer.domElement.height!==h)renderer.setSize(w,h,false);
    renderer.render(scene,camera);return;
  }
  const scale=h/2/Math.tan(Math.PI/6),pixels=g.createImageData(w,h);
  const zbuffer=new Float32Array(w*h),colour=new Uint32Array(pixels.data.buffer);
  colour.fill(0xff291c0b);
  for(let i=0;i<count*3;i+=3){
    const x=xyz[i]-center[0],y=xyz[i+1]-center[1],z=xyz[i+2]-center[2];
    const f=s*x+c*z,depth=distance-v*y-u*f;
    if(depth<=.05)continue;
    const k=scale/depth,a=Math.round(w/2+k*(x*c-z*s)),b=Math.round(h/2-k*(u*y-v*f));
    if(a<0||a>=w||b<0||b>=h)continue;
    const pixel=0xff000000|rgb[i]|rgb[i+1]<<8|rgb[i+2]<<16;
    const r=Math.min(3,Math.max(1,Math.round(k*.052)));
    for(let j=Math.max(b-r,0);j<=Math.min(h-1,b+r);j++)
      for(let d=j*w+Math.max(a-r,0),end=j*w+Math.min(w-1,a+r);d<=end;d++){
        if(zbuffer[d]&&zbuffer[d]<=depth)continue;
        zbuffer[d]=depth;colour[d]=pixel;
      }
  }
  g.putImageData(pixels,0,0);
}
function schedule(){if(!queued){queued=true;requestAnimationFrame(render)}}
function resize(){
  const scale=Math.min(devicePixelRatio,1400/stage.clientWidth,850/stage.clientHeight);
  cv.width=Math.round(stage.clientWidth*scale);cv.height=Math.round(stage.clientHeight*scale);schedule();
}
function reset(){
  yaw=0;pitch=0;distance=shot.radius*1.95*Math.max(1,cv.height/cv.width);schedule();
}
function status(text){
  $('report').textContent=shot.label+' · '+shot.count.toLocaleString('el-GR')+' σημεία · '+text;
}
function select(index){
  shot=data[index];closeGPU();
  buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
  status('Canvas 2D');reset();
}
$('pilot').onchange=async e=>{
  const [file]=e.target.files;
  data=shot=null;closeGPU();g.clearRect(0,0,cv.width,cv.height);
  const id=token;
  for(const button of buttons.concat($('reset')))button.disabled=true;
  try{
    if(!file||file.size>2400000)throw Error('Size');
    const text=await file.text();
    if(token!==id)return;
    data=decodeCloud(text);
    for(const button of buttons.concat($('reset')))button.disabled=false;
    select(1);
  }catch{if(token===id)$('report').textContent='Χρειάζεται η έκδοση Atlas RGBD με 74.207 σημεία.'}
};
buttons.forEach((b,i)=>b.onclick=()=>select(i));
$('reset').onclick=reset;
$('gpu').onclick=async()=>{
  if(gl){closeGPU();status('Canvas 2D');schedule();return}
  const id=++token,current=shot;
  $('gpu').disabled=true;status('Έναρξη Spark…');
  let renderer,spark,mesh;
  try{
    const [T,S]=await Promise.all([import('three'),import('@sparkjsdev/spark')]);
    if(token!==id)return;
    renderer=new T.WebGLRenderer();renderer.setClearColor(0x0b1c29);
    const camera=new T.PerspectiveCamera(60,1,.05,500),scene=new T.Scene();
    mesh=await cloudMesh(T,S,current);
    if(token!==id)throw Error('Cancelled');
    spark=new S.SparkRenderer({renderer,onDirty:()=>{if(token===id)schedule()}});
    scene.add(spark,mesh);gl={camera,scene,mesh,renderer,spark};
    stage.append(renderer.domElement);cv.hidden=true;
    render();status('Spark · συνθετική ακτίνα 0,05 μονάδων');
    $('gpu').setAttribute('aria-pressed','true');$('gpu').disabled=false;
  }catch{
    if(gl&&gl.renderer===renderer)closeGPU();
    else{spark?.dispose();mesh?.dispose();renderer?.dispose();renderer?.forceContextLoss()}
    if(current===shot&&!gl){status('Δεν ξεκίνησε το Spark · Canvas 2D');$('gpu').disabled=false;schedule()}
  }
};
stage.onpointerdown=e=>{
  if(!shot||pointer)return;
  stage.setPointerCapture(e.pointerId);pointer={id:e.pointerId,x:e.clientX,y:e.clientY};
};
stage.onpointermove=e=>{
  if(e.pointerId!==pointer?.id)return;
  yaw-=(e.clientX-pointer.x)*.008;pitch=Math.max(-1.5,Math.min(1.5,pitch+(e.clientY-pointer.y)*.008));
  pointer.x=e.clientX;pointer.y=e.clientY;schedule();
};
stage.onlostpointercapture=()=>pointer=null;
function zoom(f){
  if(shot){distance=Math.max(1,Math.min(160,distance*f));schedule()}
}
$('near').onclick=()=>zoom(.8);
$('far').onclick=()=>zoom(1.25);
stage.onwheel=e=>{if(shot){e.preventDefault();zoom(Math.exp(e.deltaY*.001))}};
window.onkeydown=e=>{if(!e.ctrlKey&&!e.metaKey&&['+','=','-'].includes(e.key))zoom(e.key==='-'?1.15:1/1.15)};
window.onpagehide=closeGPU;
window.onresize=resize;resize();
