import { ORTHO } from './orthophoto.js';

// North-up Mercator raster overlay for the Canvas renderer. No speculative
// requests: a tile is queued only while it intersects the visible viewport.
const CAPACITY = 192;
const CONCURRENT = 10;
const AERIAL_SLOTS = 6;
const TILE_TIMEOUT = 12000;
const mercatorY = lat => (1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2;

function opacityAt(layer, zoom) {
  const opacity=layer.paint?.['raster-opacity'] ?? 1;
  if (typeof opacity==='number') return opacity;
  // Both Atlas fades use a linear zoom expression with two stops.
  const [a,start,b,end]=opacity.slice(3);
  return start+(end-start)*Math.max(0,Math.min(1,(zoom-a)/(b-a)));
}

function permitted(template) {
  try {
    const url=new URL(template);
    return !url.username && !url.password && (
      template===ORTHO.tiles ||
      url.origin==='https://tile.openstreetmap.org' ||
      url.origin==='https://tiles.maps.eox.at' ||
      (url.origin==='https://planetarycomputer.microsoft.com' &&
       url.pathname.startsWith('/api/data/v1/item/tiles/')));
  } catch { return false; }
}

// The focus indicator must watch the same source level the renderer uses.
export function rasterZoom(tr, source) {
  const {width,height,worldSize}=tr;
  const min=source.minzoom ?? 0;
  let z=Math.min(source.maxzoom ?? 19, Math.round(Math.log2(worldSize/(source.tileSize || 256))));
  // Keep the working set of both satellite layers within the cache on
  // wide displays. The native source maximum also applies during overzoom.
  while (z>min && (Math.ceil(width*2**z/worldSize)+1)*(Math.ceil(height*2**z/worldSize)+1)>CAPACITY/2) z--;
  return z;
}

function visibleTiles(tr, source, corner) {
  const {width,height,worldSize}=tr;
  const z=rasterZoom(tr,source);
  if (z<(source.minzoom ?? 0)) return [];
  const n=2**z, size=worldSize/n;
  const [west,south,east,north]=source.bounds || [-180,-85.051129,180,85.051129];
  const left=Math.max(corner.x,(west+180)/360,0);
  const top=Math.max(corner.y,mercatorY(north),0);
  const right=Math.min(corner.x+width/worldSize,(east+180)/360,1);
  const bottom=Math.min(corner.y+height/worldSize,mercatorY(south),1);
  if (left>=right || top>=bottom) return [];
  const cx=tr.centerPoint?.x ?? width/2, cy=tr.centerPoint?.y ?? height/2;
  const focusX=Math.floor((corner.x+cx/worldSize)*n);
  const focusY=Math.floor((corner.y+cy/worldSize)*n);
  const out=[];
  for (let y=Math.floor(top*n);y<Math.ceil(bottom*n);y++) {
    const py=y*size-corner.y*worldSize;
    for (let x=Math.floor(left*n);x<Math.ceil(right*n);x++) {
      const px=x*size-corner.x*worldSize;
      const dx=px+size/2-cx, dy=py+size/2-cy;
      const focus=x===focusX&&y===focusY;
      // Round shared edges, including at fractional zoom, to prevent seams.
      const rect=[Math.round(px),Math.round(py),Math.round(px+size)-Math.round(px),Math.round(py+size)-Math.round(py)];
      out.push({x,y,z,rect,focus,distance:focus ? -1 : dx*dx+dy*dy});
    }
  }
  return out.sort((a,b)=>a.distance-b.distance).slice(0,CAPACITY/2);
}

export function createTiles(redraw, emit, isCurrent=()=>true) {
  const cache=new Map(), active=new Map();
  let destroyed=false, refill=null;
  function discard(key,entry) {
    cache.delete(key);
    if (entry.state==='loading') {
      active.delete(key);
      clearTimeout(entry.timer);
      entry.image.onload=entry.image.onerror=null;
      entry.image.removeAttribute?.('src');
    }
  }
  function start({key,id,template,x,y,z,focus}) {
    const image=new Image();
    const entry={id,image,state:'loading'};
    cache.set(key,entry);
    active.set(key,entry);
    const finish=state=>{
      if (destroyed || cache.get(key)!==entry || entry.state!=='loading') return;
      clearTimeout(entry.timer);
      image.onload=image.onerror=null;
      entry.state=state;
      active.delete(key);
      const tile={state,tileID:{canonical:{x,y,z}}};
      emit(state==='loaded'?'sourcedata':'error',{sourceId:id,tile});
      // Reuse a free connection before the next animation frame. A failure
      // waits for a new paint so offline errors cannot drain the whole queue.
      if (state==='loaded') refill?.();
      if (!destroyed) redraw();
    };
    image.crossOrigin='anonymous';
    image.decoding='async';
    if(id===ORTHO.id&&focus)image.fetchPriority='high';
    image.onload=()=>finish('loaded');
    image.onerror=()=>finish('errored');
    entry.timer=setTimeout(()=>{
      finish('errored');
      image.removeAttribute?.('src');
    },TILE_TIMEOUT);
    image.src=template.replaceAll('{z}',z).replaceAll('{x}',x).replaceAll('{y}',y);
  }
  function paint(ctx,tr,layers,sources,request=true) {
    if (destroyed) return;
    refill=null;
    const needed=new Set(), queue=[];
    if (!tr.isGlobeRendering && tr.width>0 && tr.height>0 && tr.worldSize>0) {
      const corner=tr.screenPointToMercatorCoordinate({x:0,y:0});
      for (const layer of layers) {
        if (layer.type!=='raster' || layer.layout?.visibility==='none' ||
            tr.zoom<layer.minzoom || tr.zoom>=layer.maxzoom) continue;
        const id=layer.source, source=sources.get(id), template=source?.tiles?.[0];
        if (!template || !permitted(template)) continue;
        const opacity=opacityAt(layer,tr.zoom);
        if (!(opacity>0)) continue;
        ctx.save();
        ctx.globalAlpha=opacity;
        ctx.imageSmoothingEnabled=true;
        const paint=layer.paint || {};
        const brightness=1+(paint['raster-brightness-min'] || 0);
        const contrast=1+(paint['raster-contrast'] || 0);
        const saturation=1+(paint['raster-saturation'] || 0);
        ctx.filter=brightness===1 && contrast===1 && saturation===1 ? 'none' :
          'brightness('+brightness+') contrast('+contrast+') saturate('+saturation+')';
        for (const tile of visibleTiles(tr,source,corner)) {
          const {x,y,z,rect}=tile,key=id+'/'+z+'/'+x+'/'+y;
          needed.add(key);
          const entry=cache.get(key);
          if (entry?.state!=='loaded') {
            // During a zoom keep an already visible parent sharp enough to
            // navigate until the new detail arrives, without fetching parents.
            if(id===ORTHO.id){
              for(let dz=1;dz<=3&&z-dz>=source.minzoom;dz++){
                const cells=2**dz;
                const parent=cache.get(id+'/'+(z-dz)+'/'+Math.floor(x/cells)+'/'+Math.floor(y/cells));
                if(parent?.state!=='loaded')continue;
                const step=source.tileSize/cells;
                ctx.drawImage(parent.image,(x%cells)*step,(y%cells)*step,step,step,...rect);
                break;
              }
            }
            if (!entry&&request) queue.push({...tile,key,id,template,layer});
            if (entry?.state==='loading') entry.distance=tile.distance;
            continue;
          }
          cache.delete(key);
          cache.set(key,entry);
          ctx.drawImage(entry.image,...rect);
        }
        ctx.restore();
      }
    }
    for (const [key,entry] of active) if (!needed.has(key)) discard(key,entry);
    // Wide screens may need more than the usual limit while several
    // layers overlap. Drop old tiles as soon as the viewport shrinks.
    const limit=Math.max(CAPACITY,needed.size);
    function trim(extra=0) {
      if (cache.size+extra<=limit) return;
      for (const [key,entry] of cache) {
        if (!needed.has(key)) discard(key,entry);
        if (cache.size+extra<=limit) break;
      }
    }
    trim();
    if (!queue.length) return;
    // The base can already have all ten slots when the aerial layer appears.
    // Keep room for both and reclaim only the slots needed for visible detail.
    queue.sort((a,b)=>a.distance-b.distance);
    const aerial=queue.filter(tile=>tile.id===ORTHO.id);
    const base=queue.filter(tile=>tile.id!==ORTHO.id);
    const pendingBase=[...active].filter(([,entry])=>entry.id!==ORTHO.id);
    const activeAerial=active.size-pendingBase.length;
    const reserve=Math.min(aerial.length,Math.max(0,AERIAL_SLOTS-activeAerial));
    while(CONCURRENT-active.size<reserve && pendingBase.length){
      discard(...pendingBase.pop());
    }
    // On a short pan all ten old tiles may still overlap the viewport.
    // Give the new centre a slot even if an old peripheral tile has stalled.
    if (aerial[0]?.focus && active.size===CONCURRENT) {
      const pool=pendingBase.length ? pendingBase : [...active];
      discard(...pool.sort((a,b)=>a[1].distance-b[1].distance).pop());
    }
    refill=()=>{
      if (!isCurrent(tr)) {refill=null;return;}
      let detail=0;
      for (const entry of active.values()) if (entry.id===ORTHO.id) detail++;
      while (active.size<CONCURRENT && (aerial.length||base.length)) {
        const preferDetail=aerial.length && (aerial[0].focus || detail<AERIAL_SLOTS || !base.length);
        const tile=(preferDetail ? aerial : base).shift();
        if (cache.has(tile.key) || tile.layer.layout?.visibility==='none' ||
            sources.get(tile.id)?.tiles?.[0]!==tile.template) continue;
        trim(1);
        if (preferDetail) detail++;
        start(tile);
      }
      if (!aerial.length&&!base.length) refill=null;
    };
    refill();
  }
  function clearFailed(id,tiles) {
    const keys=tiles && new Set(tiles.map(({z,x,y})=>id+'/'+z+'/'+x+'/'+y));
    for (const [key,entry] of cache) {
      if (entry.id!==id || entry.state!=='errored' || (keys&&!keys.has(key))) continue;
      refill=null;
      discard(key,entry);
    }
  }
  function remove(id) {
    refill=null;
    for (const [key,entry] of cache) if (entry.id===id) discard(key,entry);
  }
  function destroy() {
    destroyed=true;refill=null;
    for (const [key,entry] of cache) discard(key,entry);
  }
  return {paint,remove,clearFailed,destroy};
}
