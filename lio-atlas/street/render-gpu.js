// Draws the street scene on the graphics card (WebGL 2), without libraries.
// Same interface, camera, sunlight, fog, sky and paving as render.js. Returns null when WebGL 2
// is missing or only emulated by the processor, so that render.js takes over (see engine.js).
import {rad,clamp} from './geo.js';
import {normal} from './sun.js';
const SCENE=`#version 300 es
in vec3 place,face;in vec2 uv;in float light;
uniform vec3 eye,sun;uniform vec4 turn;uniform vec2 zoom,shine;
out vec2 at;out float lit;out float dist;
void main(){
  vec3 d=place-eye;
  float forward=d.x*turn.x+d.y*turn.y,z=forward*turn.w+d.z*turn.z;
  at=uv;dist=z;lit=light*(shine.x+shine.y*max(0.,dot(face,sun)));
  const float near=.16,far=900.;
  gl_Position=vec4((d.x*turn.y-d.y*turn.x)*zoom.x,(d.z*turn.w-forward*turn.z)*zoom.y,(z*(far+near)-2.*far*near)/(far-near),z);
}`;
const PAINT=`#version 300 es
precision highp float;precision highp int;
uniform sampler2D tex;uniform vec3 haze;uniform float high,size;uniform bool land,cutout;
in vec2 at;in float lit;in float dist;out vec4 color;
void main(){
  vec4 c=texture(tex,at);
  if(cutout&&c.a<.486)discard;
  float k=lit;
  if(land&&dist<70.){
    vec2 q=at*size;
    float row=q.y*.57,grid=q.x*.41+mod(floor(row),2.)*.5;
    float noise=float((int(q.x*16.)*7919^int(q.y*15.)*1933)&63)/63.-.5;
    if(c.b>c.r+.055)k+=noise*.23;
    else if(c.g>c.r||c.r<.569)k+=noise*.10;
    else{
      // Joints fade out instead of flickering once they are thinner than a pixel.
      float a=max(fwidth(q.y*.57),.0001),b=max(fwidth(q.x*.41),.0001);
      float joint=max((1.-smoothstep(.029,.029+a,fract(row)))*min(1.,.029/a),(1.-smoothstep(.023,.023+b,fract(grid)))*min(1.,.023/b));
      k+=(noise*.073-joint*.15)*(1.-dist/70.);
    }
  }
  float fog=min(.95,max(0.,(dist-24.)*(.00355-.00235*high))+max(0.,dist-225.)*.006*high);
  color=vec4(min(vec3(1),c.rgb*k*(1.-fog)+fog*haze),1);
}`;
const SKY=`#version 300 es
uniform vec2 tilt;uniform float reach;out float alt;
void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);alt=tilt.x+p.y*reach*tilt.y;gl_Position=vec4(p,0,1);}`;
const AIR=`#version 300 es
precision highp float;uniform float day,dusk;in float alt;out vec4 color;
void main(){
  float v=sqrt(clamp(alt,0.,1.));
  vec3 night=vec3(22.-16.*v,35.-23.*v,64.-37.*v),light=vec3(200.-154.*v,197.-81.*v,171.-3.*v);
  color=vec4((night+light*day+vec3(102,18,-26)*(1.-v)*dusk)/255.,1);
}`;
const made=new WeakMap();
export function renderer(canvas){
  if(made.has(canvas))return made.get(canvas);
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'high-performance',failIfMajorPerformanceCaveat:true});
  if(!gl)return null;
  let scene,sky,empty,smooth,steps,images,ready,last,width=0,height=0;
  function program(vertex,fragment){
    const p=gl.createProgram(),at={};
    for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
      const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);gl.attachShader(p,s);
    }
    gl.linkProgram(p);
    if(!gl.getProgramParameter(p,gl.LINK_STATUS)&&!gl.isContextLost())throw Error(gl.getProgramInfoLog(p)||'Shader');
    for(let i=0;i<(gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS)||0);i++){const {name}=gl.getActiveUniform(p,i);at[name]=gl.getUniformLocation(p,name)}
    return {p,at};
  }
  function setup(){
    scene=program(SCENE,PAINT);sky=program(SKY,AIR);empty=gl.createVertexArray();
    smooth=gl.getExtension('EXT_texture_filter_anisotropic');
    steps=smooth?Math.min(8,gl.getParameter(smooth.MAX_TEXTURE_MAX_ANISOTROPY_EXT)):1;
    images=new Map();ready=null;
  }
  setup();
  canvas.addEventListener('webglcontextlost',e=>e.preventDefault());
  canvas.addEventListener('webglcontextrestored',()=>{setup();if(last)draw(...last)});
  function resize(w,h){
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
    width=w;height=h;
  }
  // Nothing goes to the card here. Faces stay valid for a second canvas, such as the photo comparison.
  function upload(textures,faces){
    const mats={};
    for(const [key,source] of Object.entries(textures)){
      const mat=mats[key]={source,size:source.width,land:key==='ground',cutout:key==='balusters'||!!source.cutout,version:0};
      // The moving sun repaints the ground: main.js replaces the pixels of this level.
      mat.levels=[{land:mat.land,size:mat.size,set tex(pixels){mat.source=new Uint8Array(pixels.buffer);mat.version++}}];
    }
    return faces.map(({tex,pts,uv,light,front})=>({mat:mats[tex],normal:normal(pts),pts,uv,light,front}));
  }
  function image(mat){
    let entry=images.get(mat);
    if(!entry)images.set(mat,entry={tex:gl.createTexture(),version:-1});
    gl.bindTexture(gl.TEXTURE_2D,entry.tex);
    if(entry.version===mat.version)return;
    entry.version=mat.version;
    if(mat.source instanceof Uint8Array)gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,mat.size,mat.size,0,gl.RGBA,gl.UNSIGNED_BYTE,mat.source);
    else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,mat.source);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    if(smooth)gl.texParameterf(gl.TEXTURE_2D,smooth.TEXTURE_MAX_ANISOTROPY_EXT,steps);
  }
  // One buffer for the scene, ordered by material. Rebuilt only when the list of faces changes.
  function build(model){
    if(ready){gl.deleteBuffer(ready.buffer);gl.deleteVertexArray(ready.array)}
    const groups=new Map(),data=new Float32Array(model.length*54),parts=[];let n=0;
    for(const f of model){if(!groups.has(f.mat))groups.set(f.mat,[]);groups.get(f.mat).push(f)}
    for(const [mat,list] of groups){
      const first=n/9;
      for(const f of list)for(const i of [0,1,2,0,2,3]){data.set(f.pts[i],n);data.set(f.normal,n+3);data.set(f.uv[i],n+6);data[n+8]=f.light;n+=9}
      parts.push({mat,first,count:n/9-first});
    }
    for(const [mat,entry] of images)if(!groups.has(mat)){gl.deleteTexture(entry.tex);images.delete(mat)}
    const array=gl.createVertexArray(),buffer=gl.createBuffer();
    gl.bindVertexArray(array);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
    for(const [name,size,offset] of [['place',3,0],['face',3,12],['uv',2,24],['light',1,32]]){
      const at=gl.getAttribLocation(scene.p,name);gl.enableVertexAttribArray(at);gl.vertexAttribPointer(at,size,gl.FLOAT,false,36,offset);
    }
    ready={model,array,buffer,parts};
  }
  function draw(model,cam,ground,sun){
    last=[model,cam,ground,sun];
    if(gl.isContextLost())return;
    if(ready?.model!==model)build(model);
    const day=sun?.day??1,dusk=sun?.glow??0,reach=Math.tan(cam.fov*rad*.5),h=cam.heading*rad,p=cam.pitch*rad;
    gl.viewport(0,0,width,height);gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);gl.useProgram(sky.p);gl.bindVertexArray(empty);
    gl.uniform2f(sky.at.tilt,Math.sin(p),Math.cos(p));gl.uniform1f(sky.at.reach,reach);
    gl.uniform1f(sky.at.day,day);gl.uniform1f(sky.at.dusk,dusk);gl.drawArrays(gl.TRIANGLES,0,3);
    gl.enable(gl.DEPTH_TEST);gl.useProgram(scene.p);gl.bindVertexArray(ready.array);
    gl.uniform3f(scene.at.eye,cam.x,cam.y,ground(cam.x,cam.y)+cam.eye);
    gl.uniform4f(scene.at.turn,Math.sin(h),Math.cos(h),Math.sin(p),Math.cos(p));
    gl.uniform2f(scene.at.zoom,height/width/reach,1/reach);
    gl.uniform1f(scene.at.high,clamp((cam.eye-25)/40,0,1));
    gl.uniform3f(scene.at.haze,(17+186*day+72*dusk)/255,(30+187*day+9*dusk)/255,(57+172*day-21*dusk)/255);
    // Same numbers as illumination() in sun.js. Without a sun the faces keep their own light.
    gl.uniform3f(scene.at.sun,sun?.east??0,sun?.north??0,sun?.up??0);
    gl.uniform2f(scene.at.shine,sun?.34+.49*day:1,sun?.38*sun.beam:0);
    for(const {mat,first,count} of ready.parts){
      image(mat);
      gl.uniform1f(scene.at.size,mat.size);gl.uniform1i(scene.at.land,mat.land);gl.uniform1i(scene.at.cutout,mat.cutout);
      gl.drawArrays(gl.TRIANGLES,first,count);
    }
  }
  // Full sharpness also while moving: no smaller picture is needed.
  const engine={resize,upload,draw,limit:2600000};
  made.set(canvas,engine);return engine;
}
