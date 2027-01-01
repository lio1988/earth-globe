// Direct 2D ground for a transparent MapLibre viewport. MapLibre still owns the
// camera, online tiles, labels, events, grid and all interactions. No canvas is
// copied into a WebGL texture. The file embeds equirectangular images.
const RAD = Math.PI / 180;
const clamp = (x, lo=0, hi=1) => Math.max(lo,Math.min(hi,x));
const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const stops={'greece':3.75,'crete':5.45,'athens':6.25,'central-athens':9.1,thessaloniki:7.6};
// A small, bounded luminance adjustment leaves whites and the original files intact.
function enhance(image) {
  const {w,h,bytes}=image,lum=new Float32Array(w*h);
  for(let i=0,k=0;i<lum.length;i++,k+=4)lum[i]=.2126*bytes[k]+.7152*bytes[k+1]+.0722*bytes[k+2];
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
    const i=y*w+x,L=lum[i],diff=L-(lum[i-1]+lum[i+1]+lum[i-w]+lum[i+w])*.25;
    const gain=1+.22*(1-L/255),edge=clamp(.27*diff,-9,9);
    for(let n=i*4;n<i*4+3;n++)bytes[n]=bytes[n]*gain+edge;
  }
  return image;
}
async function pixels(url, signal) {
  const img = new Image();
  // Static hosts may redirect a same-origin path to a separate image CDN.
  // Request CORS before assigning src so the resulting canvas stays readable.
  if (!/^(?:data|blob):/i.test(url)) img.crossOrigin='anonymous';
  await new Promise((ok,fail)=>{
    const stop = ()=>done(new Error('Image load cancelled'));
    const timer=setTimeout(()=>done(new Error('Image load timed out')),15000);
    function done(error) {
      clearTimeout(timer);
      img.onload=img.onerror=null;
      signal.removeEventListener('abort',stop);
      if(error) fail(error); else ok();
    }
    img.onload=()=>done();
    img.onerror=()=>done(new Error('Image download or decoding failed'));
    signal.addEventListener('abort',stop,{once:true});
    if (signal.aborted) stop(); else img.src=url;
  });
  const w=img.naturalWidth,h=img.naturalHeight;
  const temp=document.createElement('canvas');
  temp.width=w;temp.height=h;
  const ctx=temp.getContext('2d',{willReadFrequently:true});
  try {
    ctx.drawImage(img,0,0);
    return {w,h,bytes:ctx.getImageData(0,0,w,h).data};
  } finally { temp.width=temp.height=1; }
}

// Recover rays from the same camera as the markers. Remove normalization
// before interpolation so each pixel follows the correct perspective ray.
function sphereRays(tr,w,h) {
  const P=tr.centerPoint,normal=tr.getRayDirectionFromPixel(P);
  function ray(x,y) {
    const n=tr.getRayDirectionFromPixel({x,y}), s=1/dot(n,normal);
    return [s*n[0],s*n[1],s*n[2]];
  }
  const a=ray(0,0),b=ray(tr.width,0),c=ray(0,tr.height);
  const dx=a.map((v,i)=>(b[i]-v)/w),dy=a.map((v,i)=>(c[i]-v)/h);
  const origin=a.map((v,i)=>v+(dx[i]+dy[i])*.5);
  return {origin,dx,dy,C:tr.cameraPosition};
}
// Keep motion samples cheap. In particular, do not fetch or interpolate
// three additional neighbours when only the nearest texel will be used.
function sample(im,u,v,d,k,weight,wrap,fast) {
  const {w,h,bytes}=im;
  if(fast) {
    // All coordinates are normalized. Truncation also clamps the first
    // half-pixel of a bounded crop; the world wraps at the date line.
    const x=u*w-.5, i=wrap&&x<0?w-1:x|0;
    const l=(((v*h-.5)|0)*w+i)*4;
    if(weight===1) {
      d[k]=bytes[l];d[k+1]=bytes[l+1];d[k+2]=bytes[l+2];
    } else {
      for(let n=0;n<3;n++)d[k+n]=bytes[l+n]*weight+d[k+n]*(1-weight);
    }
    return;
  }
  const px=wrap?((u*w-.5+w)%w):clamp(u*w-.5,0,w-1),py=clamp(v*h-.5,0,h-1);
  const i=px|0,j=py|0,l=(j*w+i)*4;
  const r=i<w-1?l+4:wrap?l-(w-1)*4:l;
  const down=j===h-1?0:w*4,fx=px-i,fy=py-j;
  for(let n=0;n<3;n++) {
    const a=bytes[l+n],top=a+(bytes[r+n]-a)*fx;
    const bottom=bytes[l+down+n]+(bytes[r+down+n]-bytes[l+down+n])*fx;
    const value=top+(bottom-top)*fy;
    d[k+n]=weight===1?value:value*weight+d[k+n]*(1-weight);
  }
}
function coverage(view,lng,lat,zoom) {
  const [W,S,E,N]=view.bounds;
  return zoom>=stops[view.id]&&lng>=W&&lng<=E&&lat>=S&&lat<=N;
}
function regionalLayers(views,z) {
  return views.filter(v=>z>stops[v.id]).map(v=>{
    const [west,south,east,north]=v.bounds;
    return {image:v.image,west,south,east,north,width:east-west,height:north-south,
            feather:v.id==='greece'?12:v.id==='thessaloniki'?26:16, opacity:clamp((z-stops[v.id])*3)};
  });
}
// Search from the highest-resolution crop downwards. Only at a feathered
// border or during a fade must we also draw the lower-resolution image.
function regionalPixel(f,k,u,v,lng,lat,index,night) {
  const layers=f.layers;
  for(let i=index;i>=0;i--) {
    const layer=layers[i];
    if(lng<layer.west||lng>layer.east||lat<layer.south||lat>layer.north)continue;
    const fx=(lng-layer.west)/layer.width,fy=(layer.north-lat)/layer.height;
    const edge=clamp(Math.min(fx,1-fx,fy,1-fy)*layer.feather);
    const weight=edge*edge*(3-2*edge)*layer.opacity;
    if(weight<1)regionalPixel(f,k,u,v,lng,lat,i-1,night);
    sample(layer.image,fx,fy,f.d,k,weight,false,f.fast);
    return;
  }
  if(night<1)sample(f.day,u,v,f.d,k,1,true,f.fast);
  if(night>0)sample(f.night,u,v,f.d,k,night,true,f.fast);
}
const twilight=Math.sin(12*RAD);
function nightWeight(f,x,y,z) {
  if(!f.live)return f.nightMix;
  const s=clamp(-(x*f.sx+y*f.sy+z*f.sz)/twilight);
  return s*s*(3-2*s)*f.nightMix;
}
function groundPixel(f,k,u,v,night) {
  if(f.layers.length) {
    regionalPixel(f,k,u,v,(u-.5)*360,(.5-v)*180,f.layers.length-1,night);
  } else {
    if(night<1)sample(f.day,u,v,f.d,k,1,true,f.fast);
    if(night>0)sample(f.night,u,v,f.d,k,night,true,f.fast);
  }
  f.d[k+3]=255;
}
function sphereRow(f,rays,row) {
  const {origin:a,dx:b,dy:c,C,q}=rays;
  const cx=C[0],cy=C[1],cz=C[2],bx=b[0],by=b[1],bz=b[2];
  let ux=a[0]+c[0]*row,uy=a[1]+c[1]*row,uz=a[2]+c[2]*row;
  const d=f.d,end=(row+1)*f.w*4;
  let entered=false;
  for(let k=row*f.w*4;k<end;k+=4,ux+=bx,uy+=by,uz+=bz) {
    const length=ux*ux+uy*uy+uz*uz,dc=ux*cx+uy*cy+uz*cz;
    const disc=dc*dc-length*q;
    if(disc<=0||dc>=0){
      if(entered)break; // The projected sphere intersects a row at most once.
      continue;
    }
    entered=true;
    const t=q/(-dc+Math.sqrt(disc));
    const x=cx+ux*t,y=cy+uy*t,z=cz+uz*t;
    const u=.5+Math.atan2(x,z)/(2*Math.PI);
    const v=.5-Math.asin(clamp(y,-1,1))/Math.PI;
    const night=nightWeight(f,x,y,z);
    groundPixel(f,k,u,v,night);
    // Fractional limb coverage avoids a jagged stair-step at the edge.
    if(!f.fast&&disc<.014*length){
      const gx=2*(dc*(bx*cx+by*cy+bz*cz)-q*(bx*ux+by*uy+bz*uz));
      const gy=2*(dc*(c[0]*cx+c[1]*cy+c[2]*cz)-q*(c[0]*ux+c[1]*uy+c[2]*uz));
      d[k+3]=255*clamp(.5+disc/Math.max(1e-14,Math.hypot(gx,gy)));
    }
    if(f.atmosphere&&disc<.65*.65*length){
      const limb=1-Math.sqrt(disc/length),square=limb*limb;
      const edge=square*square*square*square*(.66-.18*night);
      d[k]+=edge*(142-d[k]);d[k+1]+=edge*(199-d[k+1]);d[k+2]+=edge*(250-d[k+2]);
    }
  }
}
const latitudeV=my=>.5-Math.atan(Math.sinh(Math.PI*(1-2*my)))/Math.PI;
function mercatorRow(f,tr,row) {
  const y=tr.height*(row+.5)/f.h;
  const left=tr.screenPointToMercatorCoordinate({x:0,y});
  const right=tr.screenPointToMercatorCoordinate({x:tr.width,y});
  if(!left||!right)return;
  const stepX=(right.x-left.x)/f.w,stepY=(right.y-left.y)/f.w;
  let u=left.x+stepX*.5,my=left.y+stepY*.5;
  // At zero bearing latitude stays constant along an entire scanline.
  const rowV=latitudeV(my),end=(row+1)*f.w*4;
  // Common close-up case: the whole row lies inside one opaque crop.
  // Compute vertical mapping and coverage once, not once for every pixel.
  if(!stepY&&f.layers.length&&my>=0&&my<=1){
    const lat=(.5-rowV)*180,west=(Math.min(left.x,right.x)-.5)*360,east=(Math.max(left.x,right.x)-.5)*360;
    for(let i=f.layers.length-1;i>=0;i--){
      const layer=f.layers[i];
      if(lat<layer.south||lat>layer.north||east<layer.west||west>layer.east)continue;
      const fy=(layer.north-lat)/layer.height;
      if(layer.opacity===1&&Math.min(fy,1-fy,(west-layer.west)/layer.width,(layer.east-east)/layer.width)>1/layer.feather){
        for(let k=row*f.w*4;k<end;k+=4,u+=stepX){
          sample(layer.image,((u-.5)*360-layer.west)/layer.width,fy,f.d,k,1,false,f.fast);
          f.d[k+3]=255;
        }
        return;
      }
      break;
    }
  }
  for(let k=row*f.w*4;k<end;k+=4,u+=stepX,my+=stepY) {
    if(u<0||u>1||my<0||my>1)continue;
    const v=stepY===0?rowV:latitudeV(my);
    let night=f.nightMix;
    if(f.live){
      const phi=(.5-v)*Math.PI,lambda=(u-.5)*Math.PI*2;
      const cos=Math.cos(phi);
      night=nightWeight(f,cos*Math.sin(lambda),Math.sin(phi),cos*Math.cos(lambda));
    }
    groundPixel(f,k,u,v,night);
  }
}
export function drawFrame(ctx,tr,world,views,mode,sun,atmosphere,w,h,fast) {
  const frame=ctx.createImageData(w,h),z=tr.zoom;
  const nightMix=mode!=='day'&&world.night&&(mode==='night'||sun)?1-clamp((z-2.8)/1.4):0;
  const live=!!(nightMix&&mode!=='night'&&sun);
  const f={d:frame.data,w,h,fast,atmosphere,day:world.day,night:world.night,
           layers:regionalLayers(views,z),nightMix,live,
           sx:live?Math.sin(sun.longitude*RAD)*Math.cos(sun.latitude*RAD):0,
           sy:live?Math.sin(sun.latitude*RAD):0,
           sz:live?Math.cos(sun.longitude*RAD)*Math.cos(sun.latitude*RAD):0};
  if(tr.isGlobeRendering){
    const rays=sphereRays(tr,w,h);
    rays.q=dot(rays.C,rays.C)-1;
    for(let row=0;row<h;row++)sphereRow(f,rays,row);
  }else{
    for(let row=0;row<h;row++)mercatorRow(f,tr,row);
  }
  if(ctx.canvas.width!==w||ctx.canvas.height!==h){ctx.canvas.width=w;ctx.canvas.height=h}
  ctx.putImageData(frame,0,0);
}
// At high zoom a new crop for another city must not invalidate the frame.
// The unpitched Mercator viewport has exact corner bounds. Globe bounds can
// miss the extremum of a curved edge, so keep its zoom-eligible crops.
function visibleViews(tr,views) {
  const active=views.filter(v=>tr.zoom>stops[v.id]);
  if(!active.length||tr.isGlobeRendering||tr.pitch||!tr.getBounds)return active;
  const b=tr.getBounds();
  return active.filter(({bounds:[w,s,e,n]})=>
    e>=b.getWest()&&w<=b.getEast()&&n>=b.getSouth()&&s<=b.getNorth());
}
export function createSurface(map,images,regional,onUpdate) {
  const node=document.createElement('canvas');
  node.className='atlas-ground';
  node.setAttribute('aria-hidden','true');
  node.hidden=true;
  const gl=map.getCanvas();
  gl.parentNode.insertBefore(node,gl);
  const world={},views=[];
  const request=new AbortController();
  const events=['move','moveend','resize','projectiontransition','render'];
  let active=false,mode='day',sun=null,atmosphere=true,disposed=false,lastKey='',scheduled=0;
  let ctx=null,started=false,renderFailed=false,nightStatus='';
  function refresh(){
    if(!active||disposed||!world.day||scheduled)return;
    scheduled=requestAnimationFrame(()=>{
      scheduled=0;
      if(!active||disposed||!world.day)return;
      try{
        const tr=map.transform,fast=map.isMoving(),center=tr.center;
        if(!tr.width||!tr.height)return;
        const crops=visibleViews(tr,views);
        const light=world.night&&tr.zoom<4.2?mode:'day';
        // At street scale the bundled city crop is already enlarged many
        // times. Spend fewer CPU pixels on the temporary ground only. Native
        // aerial tiles and labels render at their own resolution above it.
        const coarse=tr.zoom>=13&&crops.some(v=>v.id==='thessaloniki');
        const budget=coarse?(fast?90000:320000):(fast?235000:1900000);
        const scale=Math.min(fast?.65:Math.max(1,window.devicePixelRatio||1),Math.sqrt(budget/(tr.width*tr.height)));
        const w=Math.max(1,Math.round(tr.width*scale)),h=Math.max(1,Math.round(tr.height*scale));
        const key=[center.lng,center.lat,tr.zoom,tr.bearing,tr.pitch,tr.roll,tr.width,tr.height,
          tr.centerPoint.x,tr.centerPoint.y,tr.isGlobeRendering,fast,w,h,light,
          light==='live'?sun?.longitude:null,light==='live'?sun?.latitude:null,
          tr.isGlobeRendering&&atmosphere,...crops.map(v=>v.id)].join('|');
        if(lastKey===key)return;
        ctx??=node.getContext('2d',{willReadFrequently:true});
        drawFrame(ctx,tr,world,crops,light,sun,atmosphere,w,h,fast);
        node.hidden=false;
        lastKey=key;
      }catch(err){
        active=false; node.hidden=true; lastKey=''; ctx=null; renderFailed=true;
        console.error('Atlas surface',err);
        onUpdate('error');
      }
    });
  }
  async function load(){
    if(disposed)return;
    if(started){
      // A retry can arrive while a different crop is still decoding. Restore
      // the status and use the same images and pending requests exactly once.
      if(renderFailed&&world.day){
        renderFailed=false;
        onUpdate('ready');
        if(!disposed&&nightStatus)onUpdate(nightStatus);
        refresh();
      }
      return;
    }
    started=true;
    try{world.day=await pixels(images.day,request.signal);}
    catch(error){
      if(!disposed){
        started=false;
        console.warn('Atlas Blue Marble:',error.message);
        onUpdate('error');
      }
      return;
    }
    if(disposed)return;
    onUpdate('ready');refresh();
    const night=(async()=>{
      try{
        if(!images.night)throw new Error('No night image');
        world.night=await pixels(images.night,request.signal);
        nightStatus='night';
      }catch(error){
        if(!disposed)console.warn('Atlas Black Marble:',error.message);
        nightStatus='nightError';
      }
      if(disposed)return;
      onUpdate(nightStatus);
      if(world.night&&mode!=='day')refresh();
    })();
    for(const entry of regional){
      if(disposed)return;
      let image;
      try{image=enhance(await pixels(entry.url,request.signal))}
      catch{continue}
      if(disposed)return;
      views.push({image,bounds:entry.bounds,id:entry.id});
      onUpdate('local');
      if(map.getZoom()>stops[entry.id])refresh();
    }
    await night;
  }
  for(const name of events)map.on(name,refresh);
  return {
    load, get ids(){return views.map(v=>v.id)},
    covers(){const p=map.getCenter();return views.some(v=>coverage(v,p.lng,p.lat,map.getZoom()))},
    show(enabled,light,position,air){
      active=enabled;mode=light;sun=position;atmosphere=air;
      if(!active){node.hidden=true;lastKey='';return}
      refresh();
    },
    destroy(){
      disposed=true;request.abort();cancelAnimationFrame(scheduled);
      for(const name of events)map.off(name,refresh);
      node.remove();
    }
  };
}
