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
  const out=[];
  for (let y=Math.floor(top*n);y<Math.ceil(bottom*n);y++) {
    const py=y*size-corner.y*worldSize;
    for (let x=Math.floor(left*n);x<Math.ceil(right*n);x++) {
      const px=x*size-corner.x*worldSize;
      const dx=px+size/2-(tr.centerPoint?.x ?? width/2);
      const dy=py+size/2-(tr.centerPoint?.y ?? height/2);
      // Round shared edges, including at fractional zoom, to prevent seams.
      const rect=[Math.round(px),Math.round(py),Math.round(px+size)-Math.round(px),Math.round(py+size)-Math.round(py)];
      out.push({x,y,z,rect,distance:dx*dx+dy*dy});
    }
  }
  return out.sort((a,b)=>a.distance-b.distance).slice(0,CAPACITY/2);
}

export function createTiles(redraw, emit) {
  const cache=new Map();
  let destroyed=false;
  function discard(key,entry) {
    cache.delete(key);
    if (entry.state==='loading') {
      clearTimeout(entry.timer);
      entry.image.onload=entry.image.onerror=null;
      entry.image.removeAttribute?.('src');
    }
  }
  function start({key,id,template,x,y,z}) {
    const image=new Image();
    const entry={id,image,state:'loading'};
    cache.set(key,entry);
    const finish=state=>{
      if (destroyed || cache.get(key)!==entry || entry.state!=='loading') return;
      clearTimeout(entry.timer);
      image.onload=image.onerror=null;
      entry.state=state;
      const tile={state,tileID:{canonical:{x,y,z}}};
      emit(state==='loaded'?'sourcedata':'error',{sourceId:id,tile});
      if (!destroyed) redraw();
    };
    image.crossOrigin='anonymous';
    image.decoding='async';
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
            if (!entry&&request) queue.push({...tile,key,id,template});
            continue;
          }
          cache.delete(key);
          cache.set(key,entry);
          ctx.drawImage(entry.image,...rect);
        }
        ctx.restore();
      }
    }
    let slots=CONCURRENT, activeAerial=0;
    const pendingBase=[];
    for (const [key,entry] of cache) {
      if (entry.state!=='loading') continue;
      if (!needed.has(key)){discard(key,entry);continue;}
      slots--;
      if(entry.id===ORTHO.id)activeAerial++;
      else pendingBase.push([key,entry]);
    }
    // The base can already have all ten slots when the aerial layer appears.
    // Keep room for both and reclaim only the slots needed for visible detail.
    queue.sort((a,b)=>a.distance-b.distance);
    const aerial=queue.filter(tile=>tile.id===ORTHO.id);
    const base=queue.filter(tile=>tile.id!==ORTHO.id);
    const reserve=Math.min(aerial.length,Math.max(0,AERIAL_SLOTS-activeAerial));
    while(slots<reserve && pendingBase.length){
      discard(...pendingBase.pop());slots++;
    }
    const next=[...aerial.slice(0,reserve),...base,...aerial.slice(reserve)].slice(0,slots);
    // Each layer has a bounded footprint. On wide screens three visible
    // rasters can exceed the normal cache limit, leaving no evictable tile.
    const limit=Math.max(CAPACITY,needed.size);
    for (const [key,entry] of cache) {
      if (cache.size+next.length<=limit) break;
      if (!needed.has(key)) discard(key,entry);
    }
    for (const tile of next)start(tile);
  }
  function remove(id) {
    for (const [key,entry] of cache) if (entry.id===id) discard(key,entry);
  }
  function destroy() {
    destroyed=true;
    for (const [key,entry] of cache) discard(key,entry);
  }
  return {paint,remove,destroy};
}
