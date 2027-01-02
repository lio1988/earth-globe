// Detail pass using the same WebGL context, world units and depth buffer as the city.
// Coordinates passed to the GPU are metres east, north, up around the local square.
const vertex=`
attribute vec3 p;
attribute vec2 uv;
attribute vec2 value;
varying vec2 t;
varying vec3 world;
varying float lum;
varying float distanceToEye;
uniform vec4 proj;
uniform vec4 spin;
uniform vec4 eye;
uniform vec3 lens;
uniform float mode;
uniform float active;
varying float chosen;
void main(){
 world=p; t=uv; lum=value.x; chosen=abs(value.y-active)<.25?1.:0.;
 distanceToEye=0.;
 if(mode<0.5){
   vec2 local=vec2(-7.99531246+.99968824*p.x-.02206129*p.y,-37.45351096-.02206135*p.x-.99968824*p.y);
   vec2 rel=local-proj.xy;
   float dz=dot(rel,spin.yx);
   float dx=dot(rel,vec2(spin.x,-spin.y));
   float dy=p.z*spin.w-dz*spin.z;
   gl_Position=vec4(dx*proj.z,dy*proj.w,-(dz*spin.w+p.z*spin.z)/18000.,1.);
 }else if(mode<1.5){
   vec3 q=p-eye.xyz;
   float fw=q.x*spin.x+q.y*spin.y;
   float z=fw*spin.w+q.z*spin.z;
   distanceToEye=z;
   gl_Position=vec4((q.x*spin.y-q.y*spin.x)*lens.x,(q.z*spin.w-fw*spin.z)*lens.y,1.00061*z-.240073,z);
 }else{
   gl_Position=vec4((p.xy+p.z*vec2(.67,.81)-vec2(20.,32.))/156.,.8-p.z*.031,1.);
 }
}`;
const fragment=`
precision highp float;
varying vec2 t;
varying vec3 world;
varying float lum;
varying float distanceToEye;
varying float chosen;
uniform sampler2D paint;
uniform sampler2D shade;
uniform float mode;
uniform float surface;
uniform float stepSize;
uniform float photo;
float occluded(vec2 v){
 vec2 data=texture2D(shade,v).rg;
 float h=(data.x+data.y/255.)*55.;
 return smoothstep(.33,.56,h-world.z);
}
void main(){
 vec4 col=texture2D(paint,t);
 if(col.a<.48 || world.z<-.005) discard;
 if(mode>1.5){
    float h=max(world.z,0.)/55.;
    gl_FragColor=vec4(h-fract(255.*h)/255.,fract(255.*h),0.,1.);return;
 }
 vec2 s=(world.xy+world.z*vec2(.67,.81)-vec2(20.,32.))/312.+.5;
 float shadow=0.;
 if(min(min(s.x,s.y),min(1.-s.x,1.-s.y))>.001){
   vec2 d=vec2(stepSize,0.);
   shadow=(occluded(s)*2.+occluded(s+d)+occluded(s-d)+occluded(s+d.yx)+occluded(s-d.yx))/6.;
 }
 vec3 rgb=col.rgb;
 if(surface>.5){
   vec2 edge=abs(world.xy);
   if(mode<.5 && max(edge.x,edge.y)>144.)discard;
   if(distanceToEye<80.){
     vec2 grid=vec2(.792*world.x-.61*world.y,.61*world.x+.792*world.y)*vec2(1.3,1.8);
     grid.x+=floor(grid.y)*.5;
     float line=step(min(fract(grid.x),fract(grid.y)),.025);
     rgb*=1.-line*.14*(1.-distanceToEye/80.);
   }
 }
 float low=mix(.85,1.,smoothstep(0.,3.2,world.z));
 if(surface>.5)low=1.;
 float sunlight=clamp(.24+lum*.82,.42,1.12);
 vec3 light=mix(vec3(1.015,1.,.96),vec3(.58,.65,.76),shadow);
 vec3 base=rgb*sunlight*light*low;
 if(surface>.5 && mode>.5){
   vec2 local=vec2(.792*world.x-.61*world.y,.61*world.x+.792*world.y);
   if(local.y> -49. && local.y<50. && abs(local.x)<36.){
    float wear=fract(sin(dot(floor(local*90.),vec2(12.9898,78.233)))*43758.54);
    base*=.98+.038*wear;
   }
 }
 if(photo>.5)base=rgb*mix(vec3(1.),light,.28)*min(1.0,lum+.12);
 base=mix(base,vec3(1.,.46,.17),chosen*.64);
 if(surface>.5 && mode>.5){
   vec2 local=vec2(.79229*world.x-.61014*world.y,.61014*world.x+.79229*world.y);
   if(local.y< -69.75 && abs(local.x)<170.){
     float waves=sin(18.*local.y+.8*sin(1.7*local.x)+cos(7.*local.y-.37*local.x));
     float ripple=sin(8.*local.y+4.*sin(4.5*local.x+local.y));
     base=mix(vec3(.032,.21,.205),vec3(.11,.40,.55),smoothstep(80.,315.,distanceToEye))
       +.021*waves+.018*ripple+vec3(.053)*max(0.,waves*ripple);
   }
 }
 float haze=smoothstep(130.,470.,distanceToEye);
 gl_FragColor=vec4(mix(base,vec3(.785,.84,.885),haze*.96),1.);
}`;
function program(gl,vert,frag){
 const pr=gl.createProgram();
 function attach(type,src){
   const shader=gl.createShader(type);gl.shaderSource(shader,src);gl.compileShader(shader);
   if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
   gl.attachShader(pr,shader);gl.deleteShader(shader);
 }
 attach(gl.VERTEX_SHADER,vert);attach(gl.FRAGMENT_SHADER,frag);gl.linkProgram(pr);
 if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(pr));
 return pr
}
export function gpu(gl,d){
 const pr=program(gl,vertex,fragment),attr=['p','uv','value'].map(n=>gl.getAttribLocation(pr,n));
 const loc=Object.fromEntries(['proj','spin','eye','lens','active','mode','paint','shade','stepSize','surface','photo'].map(n=>[n,gl.getUniformLocation(pr,n)]));
 const texCache=new Map();
 function material(name){
   if(texCache.has(name))return texCache.get(name);
   const tex=gl.createTexture();gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,d.art[name]);
   gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
   const ext=gl.getExtension('EXT_texture_filter_anisotropic');
   if(ext&&d.art[name].width>64)gl.texParameterf(gl.TEXTURE_2D,ext.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(4,gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
   if(name==='ground')for(const p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,p,gl.CLAMP_TO_EDGE);
   texCache.set(name,tex);return tex;
 }
 function upload(faces){
   const groups=new Map();
   for(const f of faces){if(!groups.has(f.tex))groups.set(f.tex,[]);groups.get(f.tex).push(f)}
   const arr=new Float32Array(faces.length*6*7),calls=[];let k=0;
   for(const [name,list] of groups){
     calls.push([material(name),k/7,list.length*6,name==='ground',name.startsWith('photo_')]);
     for(const f of list){
       const id=(d.byOwner.get(f.owner)??-2)+1;
       for(const i of [0,1,2,0,2,3]){
         const p=f.pts[i],uv=f.uv[i];
         arr[k++]=p[0];arr[k++]=p[1];arr[k++]=p[2];arr[k++]=uv[0];arr[k++]=uv[1];arr[k++]=f.light;arr[k++]=id
       }
     }
   }
   const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,arr,gl.STATIC_DRAW);
   return function(){
     gl.bindBuffer(gl.ARRAY_BUFFER,buf);
     for(const [i,at] of attr.entries()){gl.enableVertexAttribArray(at);gl.vertexAttribPointer(at,i===0?3:2,gl.FLOAT,false,28,[0,12,20][i])}
     for(const [tex,offset,len,surface,photo] of calls){
       gl.bindTexture(gl.TEXTURE_2D,tex);gl.uniform1f(loc.surface,+surface);gl.uniform1f(loc.photo,+photo);gl.drawArrays(gl.TRIANGLES,offset,len);
     }
   }
 }
 const blocks=upload(d.faces),floor=upload(d.surfaceFaces),patch={},mapFloor=upload(d.groundOutput());
 let edges;
 const res=Math.min(2048,gl.getParameter(gl.MAX_TEXTURE_SIZE),gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
 const sh=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,sh);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,res,res,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
 for(const p of [gl.TEXTURE_MAG_FILTER,gl.TEXTURE_MIN_FILTER])gl.texParameteri(gl.TEXTURE_2D,p,gl.NEAREST);
 const fbo=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,sh,0);
 const rb=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,rb);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,res,res);
 gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,rb);
 if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE){gl.bindFramebuffer(gl.FRAMEBUFFER,null);throw Error('Shadow buffer')}
 gl.useProgram(pr);gl.uniform1i(loc.paint,0);gl.uniform1i(loc.shade,1);gl.uniform1f(loc.stepSize,.82/res);
 gl.uniform1f(loc.mode,2);gl.viewport(0,0,res,res);
 gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,material('roof'));gl.activeTexture(gl.TEXTURE0);
 const shadowStart=performance.now();
 gl.clearColor(0,0,0,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.disable(gl.DITHER);blocks();gl.enable(gl.DITHER);
 // One completion check on our static, off-screen depth map before releasing it.
 // Use elapsed time only, without collecting any information identifying the GPU.
 gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
 const heavy=performance.now()-shadowStart>82;
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.deleteFramebuffer(fbo);gl.deleteRenderbuffer(rb);
 function activate(street,active=0){
   gl.useProgram(pr);gl.uniform1f(loc.mode,+street);gl.uniform1f(loc.active,active);
   gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,sh);gl.activeTexture(gl.TEXTURE0);
 }
 function drawPhotos(photos){
   for(const name of photos)if(d.photo[name]){
     patch[name]??=upload(d.photo[name]);patch[name]()
   }
 }
 return {
   heavy,
   map(view,w,h,active,photos){
     activate(false,active+1);
     gl.uniform4f(loc.proj,view.x,view.z,2*view.zoom/w,2*view.zoom/h);
     gl.uniform4f(loc.spin,Math.cos(view.a),Math.sin(view.a),Math.cos(view.t),Math.sin(view.t));
     mapFloor();blocks();drawPhotos(photos)
   },
   street(cam,w,h,photos){
     const a=cam.heading*Math.PI/180,t=cam.pitch*Math.PI/180,k=1/Math.tan(cam.fov*Math.PI/360);
     gl.viewport(0,0,w,h);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
     activate(true);gl.uniform4f(loc.eye,cam.x,cam.y,cam.eye,0);
     gl.uniform4f(loc.spin,Math.sin(a),Math.cos(a),Math.sin(t),Math.cos(t));
     gl.uniform3f(loc.lens,k*h/w,k,0);
     edges??=upload(d.outskirts());
     floor();edges();blocks();drawPhotos(photos);
   }
 }
}
