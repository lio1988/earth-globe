// North-up, portable rendering path for clients without a WebGL context.
// This implements the subset of camera, layer and event operations used by
// this app. The NASA renderer, imagery sources and UI remain shared.
import { anchoredView, canvasCamera } from './canvas-camera.js';
import { createTiles, rasterZoom } from './canvas-tiles.js';
import { drawFrame } from './earth-texture.js';
import { solarAltitude, solarPosition } from './solar.js';

const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
const wrap=v=>((v+180)%360+360)%360-180;
const point=ll=>Array.isArray(ll)?{lng:ll[0],lat:ll[1]}:ll;
const visible=layer=>layer && layer.layout?.visibility!=='none';

function countryPath(ctx,collection,project){
  for(const {geometry:g} of collection.features){
    const polygons=g.type==='Polygon'?[g.coordinates]:g.coordinates;
    for(const rings of polygons){
      ctx.beginPath();
      for(const ring of rings){
        let first=true;
        for(const [lng,lat] of ring){
          const {x,y}=project({lng,lat});
          if(first)ctx.moveTo(x,y);else ctx.lineTo(x,y);
          first=false;
        }
        ctx.closePath();
      }
      ctx.fill('evenodd');ctx.stroke();
    }
  }
}

function atlasTexture(collection,water,land,outline){
  const c=document.createElement('canvas'), w=c.width=2048,h=c.height=1024;
  const ctx=c.getContext('2d');
  ctx.fillStyle=water;ctx.fillRect(0,0,w,h);
  ctx.strokeStyle=outline;ctx.lineWidth=.6;ctx.fillStyle=land;
  countryPath(ctx,collection,({lng,lat})=>({x:(lng+180)*w/360,y:(90-lat)*h/180}));
  const bytes=ctx.getImageData(0,0,w,h).data;
  return {w,h,bytes};
}

function opacity(value,z) {
  if(typeof value==='number')return value;
  if(value?.[0]==='interpolate')return value[4]+(value[6]-value[4])*clamp((z-value[3])/(value[5]-value[3]),0,1);
  return 0;
}

// Pixels from a click to a point, or to the nearest part of a line.
function distanceTo({x,y,line},at){
  if(!line)return Math.hypot(at.x-x,at.y-y);
  let best=Infinity;
  for(let i=1;i<line.length;i++){
    const a=line[i-1],dx=line[i].x-a.x,dy=line[i].y-a.y;
    const k=clamp(((at.x-a.x)*dx+(at.y-a.y)*dy)/(dx*dx+dy*dy||1),0,1);
    best=Math.min(best,Math.hypot(a.x+k*dx-at.x,a.y+k*dy-at.y));
  }
  return best;
}

export class CanvasMap {
  constructor({container,style,center,zoom}){
    this.host=document.getElementById(container);
    this.host.replaceChildren();
    this.host.classList.add('canvas-mode');
    this.canvas=document.createElement('canvas');
    this.canvas.className='canvas-overlay';
    this.canvas.tabIndex=0;
    this.canvas.setAttribute('aria-label',this.host.getAttribute('aria-label'));
    this.ctx=this.canvas.getContext('2d');
    this.host.append(this.canvas);
    this.layers=style.layers;
    this.sources=new Map();
    this.events=new Map();this.clicks=new Map();
    this.center=point(center);this.zoom=zoom;this.globe=true;
    this.padding={top:0,bottom:0,left:0,right:0};
    this.tiles=createTiles(()=>this.redraw(),(name,event)=>this.emit(name,event),
      tr=>!this.moving&&tr===this.transform);
    this.resize();
    this.controls();
    for(const [key,source] of Object.entries(style.sources))this.addSource(key,source);
    this.observer=new ResizeObserver(()=>this.resize());
    this.observer.observe(this.host);
    requestAnimationFrame(()=>this.emit('load'));
  }
  on(name,id,fn){
    if(fn){if(name==='click')this.clicks.set(id,fn);return;}
    if(!this.events.has(name))this.events.set(name,new Set());
    this.events.get(name).add(id);
  }
  off(name,fn){this.events.get(name)?.delete(fn);}
  emit(name,event={}){for(const handler of this.events.get(name)||[])handler(event);}
  getStyle(){return {layers:this.layers};}
  getSource(id){return this.sources.get(id);}
  isSourceLoaded(id){return Array.isArray(this.getSource(id)?.data?.features);}
  addSource(id,spec){
    const source={...spec,setData:data=>{source.data=data;this.redraw();}};
    this.sources.set(id,source);
    if(spec.type==='geojson'&&id.startsWith('world-')&&id!=='world-labels'){
      const publish=data=>{
        if(this.getSource(id)!==source)return;
        source.setData(data);
        this.emit('sourcedata',{sourceId:id,tile:{state:'loaded'}});
      };
      if(typeof spec.data==='string')fetch(spec.data).then(r=>r.json()).then(publish)
        .catch(()=>this.emit('error',{sourceId:id}));
      else queueMicrotask(()=>publish(spec.data));
    }
    this.redraw();
  }
  refreshTiles(id,tiles){
    if(!tiles.length)return;
    this.tiles.clearFailed(id,tiles);
    this.redraw();
  }
  removeSource(id){this.tiles.remove(id);this.sources.delete(id);this.redraw();}
  getLayer(id){return this.layers.find(layer=>layer.id===id);}
  addLayer(layer,before){
    const index=this.layers.findIndex(l=>l.id===before);
    this.layers.splice(index<0?this.layers.length:index,0,layer);this.redraw();
  }
  removeLayer(id){this.layers=this.layers.filter(l=>l.id!==id);this.clicks.delete(id);this.redraw();}
  setPaintProperty(id,key,value){const l=this.getLayer(id);if(l){(l.paint??={})[key]=value;this.redraw();}}
  setLayoutProperty(id,key,value){const l=this.getLayer(id);if(l){(l.layout??={})[key]=value;this.redraw();}}
  setLayerZoomRange(id,minzoom,maxzoom){const l=this.getLayer(id);if(l)Object.assign(l,{minzoom,maxzoom});}
  setSky(sky){this.sky=sky;this.redraw();}
  setProjection({type}){this.globe=type==='globe';this.update();this.emit('projectiontransition');}
  // The fallback is always north-up and unpitched.
  setPitch(){}
  getPitch(){return 0;}
  getBearing(){return 0;}
  getCanvas(){return this.canvas;}
  getCenter(){return {...this.center,wrap:()=>({...this.center})};}
  get isCanvasGlobe(){return this.transform?.isGlobeRendering;}
  getZoom(){return this.zoom;}
  getRasterZoom(id){
    const source=this.getSource(id);
    if(this.transform&&source)return rasterZoom(this.transform,source);
  }
  isMoving(){return !!this.moving;}
  project(ll){return this.transform.project(point(ll));}
  resize(){
    const w=this.host.clientWidth,h=this.host.clientHeight;
    if(!w||!h)return;
    if(w===this.canvas.width&&h===this.canvas.height&&this.transform)return;
    this.canvas.width=w;this.canvas.height=h;
    this.update();this.emit('resize');
  }
  update(){
    this.transform=canvasCamera({width:this.canvas.width,height:this.canvas.height,
      center:this.center,zoom:this.zoom,padding:this.padding,globe:this.globe});
    this.redraw();
  }
  jumpTo({center=this.center,zoom=this.zoom,padding=this.padding}={}){
    const p=point(center),old=this.zoom;
    this.center={lng:wrap(p.lng),lat:clamp(p.lat,-85,85)};
    this.padding=padding;this.zoom=clamp(zoom,0,19);
    this.update();
    if(old!==this.zoom)this.emit('zoom');
    this.emit('move');
    if(!this.moving)this.emit('moveend');
  }
  stop(){clearTimeout(this.endTimer);cancelAnimationFrame(this.flight);this.moving=false;}
  flyTo(opts){
    this.stop();
    const camera=this.transform,start=this.center,end=point(opts.center||start),z=this.zoom;
    const delta=wrap(end.lng-start.lng),duration=Math.min(opts.duration??300,650);
    if(!duration){this.jumpTo(opts.anchor?anchoredView(camera,opts.zoom,opts.anchor):opts);return;}
    const startTime=performance.now();
    const step=time=>{
      const t=clamp((time-startTime)/duration,0,1),k=t*t*(3-2*t);
      this.moving=t<1;
      const zoom=z+((opts.zoom??z)-z)*k;
      this.jumpTo(opts.anchor?anchoredView(camera,zoom,opts.anchor):
        {center:[start.lng+delta*k,start.lat+(end.lat-start.lat)*k],zoom,padding:opts.padding});
      if(this.moving)this.flight=requestAnimationFrame(step);
    };
    this.flight=requestAnimationFrame(step);
  }
  easeTo(opts){this.flyTo(opts);}
  zoomIn(opts){this.flyTo({...opts,zoom:this.zoom+1});}
  zoomOut(opts){this.flyTo({...opts,zoom:this.zoom-1});}
  controls(){
    const c=this.canvas,contacts=new Map();
    const pixel=e=>{
      const rect=c.getBoundingClientRect();
      return {x:(e.clientX-rect.left)*c.width/rect.width,y:(e.clientY-rect.top)*c.height/rect.height};
    };
    const pinch=()=>{
      const [a,b]=contacts.values();
      return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,distance:Math.hypot(a.x-b.x,a.y-b.y)};
    };
    const finish=()=>{this.moving=false;this.emit('moveend');this.redraw();};
    let travelled=0;
    c.addEventListener('pointerdown',e=>{
      if(e.button!==0||contacts.size>=2)return;
      if(!contacts.size)this.stop();
      c.setPointerCapture(e.pointerId);
      contacts.set(e.pointerId,pixel(e));
      travelled=contacts.size>1?10:0;
    });
    c.addEventListener('pointermove',e=>{
      const p=contacts.get(e.pointerId);if(!p)return;
      const before=contacts.size===2?pinch():null, next=pixel(e);
      const dx=next.x-p.x,dy=next.y-p.y;
      contacts.set(e.pointerId,next);
      travelled+=Math.hypot(dx,dy);if(travelled<3)return;
      this.moving=true;
      if(before){
        const after=pinch();
        if(before.distance&&after.distance){
          const zoom=this.zoom+Math.log2(after.distance/before.distance);
          this.jumpTo(anchoredView(this.transform,zoom,before,after));
        }
        return;
      }
      if(this.zoom>=5){this.jumpTo(anchoredView(this.transform,this.zoom,p,next));return;}
      const {lng,lat}=this.center,scale=360/this.transform.worldSize;
      this.jumpTo({center:[lng-dx*scale,lat+dy*scale*Math.cos(lat*Math.PI/180)]});
    });
    const up=e=>{if(contacts.delete(e.pointerId)&&!contacts.size)finish();};
    c.addEventListener('pointerup',up);c.addEventListener('pointercancel',up);
    c.addEventListener('lostpointercapture',up);
    c.addEventListener('click',e=>{
      if(travelled>5)return;
      // What was drawn last is on top and answers first.
      const at={x:e.offsetX,y:e.offsetY},hit=[...this.hits||[]].reverse().find(p=>distanceTo(p,at)<=p.r+6);
      if(!hit){this.popup?.remove();return;}
      const m=this.transform.screenPointToMercatorCoordinate(at);
      const lngLat=m&&{lng:m.x*360-180,lat:Math.atan(Math.sinh(Math.PI*(1-2*m.y)))*180/Math.PI};
      this.clicks.get(hit.id)?.({features:[hit.feature],lngLat});
    });
    c.addEventListener('wheel',e=>{
      e.preventDefault();this.stop();this.moving=true;
      const zoom=this.zoom-clamp(e.deltaY*(e.deltaMode?16:1)*.003,-1,1);
      this.jumpTo(anchoredView(this.transform,zoom,pixel(e)));
      this.endTimer=setTimeout(finish,140);
    },{passive:false});
    c.addEventListener('dblclick',e=>{
      if(this.zoom<5||travelled>5)return;
      e.preventDefault();
      const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      this.flyTo({anchor:pixel(e),zoom:clamp(this.zoom+(e.shiftKey?-1:1),0,19),duration:reduced?0:240});
    });
    c.addEventListener('keydown',e=>{
      const dir={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowDown:[0,-1],ArrowUp:[0,1]}[e.key];
      if(dir){e.preventDefault();this.stop();const k=22000/this.transform.worldSize;
        this.jumpTo({center:[this.center.lng+k*dir[0],this.center.lat+k*dir[1]]});}
      if(e.key==='+'||e.key==='=')this.zoomIn();
      if(e.key==='-')this.zoomOut();
    });
  }
  addCredits(credits) {
    const details=document.createElement('details'),summary=document.createElement('summary');
    details.className='canvas-credits';summary.textContent='ⓘ';summary.setAttribute('aria-label','Credits');
    const copy=document.createElement('div');
    // Only the app's fixed attribution strings are used here.
    copy.innerHTML=credits.join(' · ');
    details.append(summary,copy);this.host.append(details);
  }
  pin(coords,content){
    const box=document.createElement('div');
    box.className=content?'canvas-popup':'canvas-pin';
    if(content){
      this.popup?.remove();
      const close=document.createElement('button');close.type='button';close.textContent='×';
      close.setAttribute('aria-label','Close');close.onclick=()=>pin.remove();box.append(close,content);
    }
    const position=()=>{
      const p=this.project(coords);box.hidden=this.transform.isLocationOccluded(point(coords));
      box.style.left=p.x+'px';box.style.top=p.y+'px';
    };
    const pin={
      remove:()=>{this.off('move',position);this.off('resize',position);box.remove();},
      // The same few calls as a MapLibre popup, so a card can follow an aircraft.
      isOpen:()=>box.isConnected,
      setLngLat(next){coords=next;position();return pin;},
      setDOMContent(next){content.replaceWith(next);content=next;return pin;}
    };
    this.host.append(box);this.on('move',position);this.on('resize',position);position();
    if(content)this.popup=pin;
    return pin;
  }
  redraw(){
    if(this.frame)return;
    this.frame=requestAnimationFrame(()=>{this.frame=null;this.paint();});
  }
  paint(){
    const tr=this.transform;if(!tr)return;
    const {width:w,height:h}=tr,ctx=this.ctx;
    ctx.clearRect(0,0,w,h);
    const ocean=this.getLayer('world-ocean');
    if(visible(ocean)){
      const fine=this.zoom>=2.5&&this.isSourceLoaded('world-regional');
      const data=this.getSource(fine?'world-regional':'world-land')?.data;
      const water=ocean.paint['background-color'];
      const land=this.getLayer('world-land-fill').paint['fill-color'];
      const stroke=this.getLayer('world-borders').paint['line-color'];
      if(data?.features){
        if(tr.isGlobeRendering||this.zoom<3){
          const key=[water,land,stroke,fine].join();
          if(this.textureKey!==key){this.texture=atlasTexture(data,water,land,stroke);this.textureKey=key;}
          drawFrame(ctx,tr,{day:this.texture},[],'day',null,true,w,h,this.moving);
        }else{
          ctx.fillStyle=water;ctx.fillRect(0,0,w,h);
          ctx.fillStyle=land;ctx.strokeStyle=stroke;ctx.lineWidth=.7;
          countryPath(ctx,data,ll=>tr.project(ll));
        }
      }
    }
    this.tiles.paint(ctx,tr,this.layers,this.sources,!this.moving);
    this.shade(ctx,tr);
    this.markers(ctx,tr);
  }
  shade(ctx,tr){
    const night=opacity(this.getLayer('atlas-night')?.paint['background-opacity'],this.zoom);
    const live=opacity(this.getLayer('atlas-solar-0')?.paint['fill-opacity'],this.zoom);
    if(!night&&!live)return;
    ctx.save();ctx.fillStyle='#06132b';
    if(tr.isGlobeRendering){
      const d=1.5*tr.height,r=d/Math.sqrt(Math.hypot(...tr.cameraPosition)**2-1);
      ctx.beginPath();ctx.arc(tr.centerPoint.x,tr.centerPoint.y,r,0,Math.PI*2);ctx.clip();
    }
    if(night){ctx.globalAlpha=night;ctx.fillRect(0,0,tr.width,tr.height);}
    else{
      const sun=solarPosition(new Date()),step=8;
      for(let y=0;y<tr.height;y+=step)for(let x=0;x<tr.width;x+=step){
        const m=tr.screenPointToMercatorCoordinate({x:x+step/2,y:y+step/2});
        if(!m)continue;
        const lat=Math.atan(Math.sinh(Math.PI*(1-2*m.y)))*180/Math.PI;
        const alt=solarAltitude(m.x*360-180,lat,sun);
        if(alt>=0)continue;
        ctx.globalAlpha=Math.min(.68,live*5)*clamp(-alt/16,0,1);
        ctx.fillRect(x,y,step,step);
      }
    }
    ctx.restore();
  }
  markers(ctx,tr){
    const project=coords=>{
      const ll=point(coords);
      return tr.isLocationOccluded(ll)?null:tr.project(ll);
    };
    if(visible(this.getLayer('atlas-grid'))){
      ctx.lineWidth=.7;ctx.strokeStyle='#94c2ce80';
      for(const line of this.getSource('atlas-grid').data.features){
        ctx.beginPath();let last=null;
        for(const pair of line.geometry.coordinates){
          const p=project(pair);
          if(p){if(!last)ctx.moveTo(p.x,p.y);else ctx.lineTo(p.x,p.y);}
          last=p;
        }
        ctx.stroke();
      }
    }
    this.hits=[];
    for(const layer of this.layers){
      if(!visible(layer))continue;
      if(layer.type==='canvas'){
        // The app draws this layer itself (city-canvas.js) and says where it can be clicked.
        ctx.save();
        const features=this.getSource(layer.source)?.data?.features||[];
        for(const hit of layer.draw(ctx,{features,project,zoom:this.zoom,selected:layer.layout?.selected}))this.hits.push({...hit,id:layer.id});
        ctx.restore();continue;
      }
      if(layer.type!=='circle'||!layer.id.endsWith('-dots'))continue;
      for(const feature of this.getSource(layer.source).data.features){
        const p=project(feature.geometry.coordinates);
        if(!p||p.x<0||p.y<0||p.x>tr.width||p.y>tr.height)continue;
        const r=typeof layer.paint['circle-radius']==='number'?layer.paint['circle-radius']:
          clamp((feature.properties.magnitude??3)*1.5,3,14);
        ctx.fillStyle=layer.paint['circle-color'];ctx.strokeStyle=layer.paint['circle-stroke-color'];ctx.lineWidth=1.3;
        ctx.globalAlpha=.22;ctx.beginPath();ctx.arc(p.x,p.y,r+4,0,2*Math.PI);ctx.fill();
        ctx.globalAlpha=.98;ctx.beginPath();ctx.arc(p.x,p.y,r,0,2*Math.PI);ctx.fill();ctx.stroke();
        this.hits.push({...p,r,id:layer.id,feature});
      }
    }
    ctx.globalAlpha=1;
  }
}
