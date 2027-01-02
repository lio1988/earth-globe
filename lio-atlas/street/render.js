// A metre-space perspective renderer, also for devices without WebGL. It shares no
// projection matrices or tile state with the Atlas globe. Inverse-depth testing
// and perspective-correct UVs let walls cross the near plane while walking.
import {normal,illumination} from './sun.js';
import {rad,clamp} from './geo.js';
const {sin,cos,tan,ceil,min,max}=Math;
export function nearClip(points,near=.16){
  const out=[];
  let a=points.at(-1);
  for(const b of points){
    const visible=b[2]>=near;
    if((a[2]>=near)!==visible){
      const f=(near-a[2])/(b[2]-a[2]);
      out.push(a.map((x,k)=>x+f*(b[k]-x)));
    }
    if(visible)out.push(b);
    a=b;
  }
  return out;
}
const rgb=(r,g,b)=>0xff000000|(b<<16)|(g<<8)|r;
// Adjacent faces usually belong to the same building. A conservative sphere
// avoids transforming entire batches behind the camera or outside its frustum.
const batches=new WeakMap(),batchSize=48;
function bounds(model){
  if(batches.has(model))return batches.get(model);
  const blocks=[];
  for(let i=0;i<model.length;i+=batchSize){
    let x=Infinity,y=Infinity,z=Infinity,X=-Infinity,Y=-Infinity,Z=-Infinity;
    for(let j=i;j<min(i+batchSize,model.length);j++)for(const p of model[j].p){
      x=min(x,p[0]);y=min(y,p[1]);z=min(z,p[2]);X=max(X,p[0]);Y=max(Y,p[1]);Z=max(Z,p[2]);
    }
    blocks.push({x:(X+x)/2,y:(Y+y)/2,z:(Z+z)/2,r:Math.hypot(X-x,Y-y,Z-z)/2});
  }
  batches.set(model,blocks);return blocks;
}
export function renderer(canvas){
  const ctx=canvas.getContext('2d',{alpha:false});
  let color,depth,image,width,height,highView=0;
  let fogRed=203,fogGreen=217,fogBlue=229;
  function resize(w,h){
    if(w===width&&h===height&&canvas.width===w&&canvas.height===h)return;
    width=canvas.width=w;height=canvas.height=h;
    image=ctx.createImageData(w,h);
    color=new Uint32Array(image.data.buffer);
    depth=new Float32Array(w*h);
  }
  function triangle(a,b,c,mat,light){
    const x0=a[0],y0=a[1],x1=b[0],y1=b[1],x2=c[0],y2=c[1];
    const l=max(0,ceil(min(x0,x1,x2))),r=min(width-1,Math.floor(max(x0,x1,x2)));
    const t=max(0,ceil(min(y0,y1,y2))),bottom=min(height-1,Math.floor(max(y0,y1,y2)));
    if(l>r||t>bottom)return;
    const det=(x1-x0)*(y2-y0)-(y1-y0)*(x2-x0);
    if(Math.abs(det)<.001)return;
    const ax=(y2-y0)/det,bx=(y0-y1)/det,ay=(x0-x2)/det,by=(x1-x0)/det;
    const dz1=b[2]-a[2],dz2=c[2]-a[2],du1=b[3]-a[3],du2=c[3]-a[3],dv1=b[4]-a[4],dv2=c[4]-a[4];
    // Pick a prefiltered level per triangle to suppress distant brick/facade aliasing.
    const level=mat.sharp||mat.levels.length===1?0:clamp(Math.round(.5*Math.log2(Math.abs(
      ((b[3]/b[2]-a[3]/a[2])*(c[4]/c[2]-a[4]/a[2])-(c[3]/c[2]-a[3]/a[2])*(b[4]/b[2]-a[4]/a[2]))/det
    )||1)),0,mat.levels.length-1);
    const {tex,size,land}=mat.levels[level],mask=size-1;
    const dz=ax*dz1+bx*dz2,du=ax*du1+bx*du2,dv=ax*dv1+bx*dv2;
    for(let y=t;y<=bottom;y++){
      // Scan along the span only. Thin triangles such as railings have very large bounding boxes.
      let left=Infinity,right=-Infinity;
      if((y0<=y&&y1>=y||y1<=y&&y0>=y)&&y0!==y1){
        left=right=x0+(x1-x0)*(y-y0)/(y1-y0);
      }
      if((y1<=y&&y2>=y||y2<=y&&y1>=y)&&y1!==y2){
        const x=x1+(x2-x1)*(y-y1)/(y2-y1);left=min(left,x);right=max(right,x);
      }
      if((y2<=y&&y0>=y||y0<=y&&y2>=y)&&y2!==y0){
        const x=x2+(x0-x2)*(y-y2)/(y0-y2);left=min(left,x);right=max(right,x);
      }
      const start=max(l,ceil(left-.0001)),end=min(r,Math.floor(right+.0001));
      if(start>end)continue;
      const m=(start-x0)*ax+(y-y0)*ay,n=(start-x0)*bx+(y-y0)*by;
      let z=a[2]+m*dz1+n*dz2,u=a[3]+m*du1+n*du2,v=a[4]+m*dv1+n*dv2;
      for(let d=y*width+start,stop=d+end-start;d<=stop;d++,z+=dz,u+=du,v+=dv){
        if(z<=depth[d])continue;
        const dist=1/z,px=u*dist,py=v*dist;
        const packed=tex[((py>>level)&mask)*size+((px>>level)&mask)];
        if(mat.cutout&&(packed>>>24)<124)continue;
        depth[d]=z;
        const red=packed&255,green=(packed>>>8)&255,blue=(packed>>>16)&255;
        // Keep the curved fronts distinct from the distant city at the 65 m viewpoint.
        const fog=min(.95,max(0,(dist-24)*(.00355-.00235*highView))+max(0,dist-225)*.006*highView);
        let coeff=light;
        if(land&&dist<70){
          const grid=px*.41,row=py*.57;
          const noise=(((px*16|0)*7919^(py*15|0)*1933)&63)/63-.5;
          if(blue>red+14)coeff+=noise*.23;
          else if(green>red||red<145)coeff+=noise*.10;
          else coeff+=(noise*.073-((row%1<.029||(grid+((row|0)%2)*.5)%1<.023)?.15:0))*(1-dist/70);
        }
        coeff*=1-fog;
        color[d]=rgb(min(255,red*coeff+fog*fogRed)|0,min(255,green*coeff+fog*fogGreen)|0,min(255,blue*coeff+fog*fogBlue)|0);
      }
    }
  }
  function upload(textures,faces){
    const mats={};
    for(const [key,c] of Object.entries(textures)){
      const size=c.width;
      const pixels=c.getContext('2d').getImageData(0,0,size,size);
      const levels=[{tex:new Uint32Array(pixels.data.buffer),size,land:key==='ground'}];
      if(key!=='ground')for(let n=size>>1;n>=32;n>>=1){
        const tmp=document.createElement('canvas');tmp.width=tmp.height=n;
        const g=tmp.getContext('2d');g.imageSmoothingQuality='high';
        g.drawImage(c,0,0,n,n);
        levels.push({size:n,tex:new Uint32Array(g.getImageData(0,0,n,n).data.buffer)});
      }
      mats[key]={levels,size,cutout:key==='balusters'||!!c.cutout,sharp:key.endsWith('Sign')};
    }
    return faces.map(({tex,pts,uv,light,front})=>{
      const mat=mats[tex];
      return {normal:normal(pts),p:pts.map(([x,y,z],i)=>[x,y,z,uv[i][0]*mat.size,uv[i][1]*mat.size]),mat,light,front};
    });
  }
  function draw(model,cam,ground,sun){
    const day=sun?.day??1,glow=sun?.glow??0;
    fogRed=17+186*day+72*glow;fogGreen=30+187*day+9*glow;fogBlue=57+172*day-21*glow;
    const k=height*.5/tan(cam.fov*rad*.5),sy=sin(cam.heading*rad),cy=cos(cam.heading*rad);
    const sp=sin(cam.pitch*rad),cp=cos(cam.pitch*rad),level=ground(cam.x,cam.y)+cam.eye;
    const cx=width/2,cy0=height/2;
    highView=clamp((cam.eye-25)/40,0,1);
    depth.fill(0);
    for(let j=0;j<height;j++){
      const alt=clamp(sp+(cy0-j)*cp/k,0,1),v=Math.sqrt(alt);
      color.fill(rgb((22-16*v)+(200-154*v)*day+102*glow*(1-v),
        (35-23*v)+(197-81*v)*day+18*glow*(1-v),(64-37*v)+(171-3*v)*day-26*glow*(1-v)),j*width,(j+1)*width);
    }
    // Clip entire faces before perspective division. Reuse scratch vertices for the common path.
    const pool=Array.from({length:4},()=>[0,0,0,0,0]);
    const blocks=bounds(model),rx=Math.hypot(cx,k),ry=Math.hypot(cy0,k);
    for(let index=0;index<model.length;index++){
      if(index%batchSize===0){
        const ball=blocks[index/batchSize],a=ball.x-cam.x,b=ball.y-cam.y,c=ball.z-level;
        const forward=a*sy+b*cy,z=forward*cp+c*sp;
        if(z+ball.r<.16||z-ball.r>315||Math.abs(a*cy-b*sy)*k>cx*z+ball.r*rx||
          Math.abs(forward*sp-c*cp)*k>cy0*z+ball.r*ry){
          index+=batchSize-1;continue;
        }
      }
      const {p,mat,light}=model[index];let back=0,mask=31;
      for(let i=0;i<4;i++){
        const vert=p[i],pt=pool[i];
        const dx=vert[0]-cam.x,dy=vert[1]-cam.y,dz=vert[2]-level;
        const forward=dx*sy+dy*cy,x=(dx*cy-dy*sy)*k,y=(forward*sp-dz*cp)*k,z=forward*cp+dz*sp;
        pt[0]=x;pt[1]=y;pt[2]=z;pt[3]=vert[3];pt[4]=vert[4];
        if(z<.16)back++;
        mask&=(x< -cx*z?1:0)|(x>cx*z?2:0)|(y< -cy0*z?4:0)|(y>cy0*z?8:0)|(z>315?16:0);
      }
      if(mask||back===4)continue;
      const brightness=sun?light*illumination(model[index].normal,sun):light;
      const poly=back?nearClip(pool):pool;
      for(const pt of poly){
        const z=1/pt[2];pt[0]=cx+pt[0]*z;pt[1]=cy0+pt[1]*z;pt[2]=z;pt[3]*=z;pt[4]*=z;
      }
      for(let j=2;j<poly.length;j++)triangle(poly[0],poly[j-1],poly[j],mat,brightness);
    }
    ctx.putImageData(image,0,0);
  }
  return {resize,upload,draw};
}
