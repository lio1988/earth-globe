// Look up low-cloud visual scenes only at settled city views. EOX remains
// underneath the entire time, including at the edges of a Sentinel footprint.
const BASE = 'https://planetarycomputer.microsoft.com';
const COLLECTION = 'sentinel-2-l2a';
export const SENTINEL_CATALOG = BASE + '/api/stac/v1/collections/' + COLLECTION;
const AGE = 60 * 86400000;
const MAX_CLOUD = 10;
const MIN_ZOOM = 9;
const MAX_ZOOM = 14;

function onProvider(value) {
  try {
    const url = new URL(value);
    return url.origin === BASE && !url.username && !url.password &&
      url.pathname.startsWith('/api/data/v1/item/');
  } catch { return false; }
}

function insideRing(ring, x, y) {
  let inside = false;
  for (let i=0, j=ring.length-1; i<ring.length; j=i++) {
    const [a,b]=ring[i], [c,d]=ring[j];
    if ((b>y)!==(d>y) && x < (c-a)*(y-b)/(d-b)+a) inside=!inside;
  }
  return inside;
}

function covers(geometry, x, y) {
  const polygons = geometry?.type==='Polygon' ? [geometry.coordinates]
    : geometry?.type==='MultiPolygon' ? geometry.coordinates : [];
  return polygons.some(([outer,...holes])=>insideRing(outer,x,y) &&
    !holes.some(ring=>insideRing(ring,x,y)));
}

function validBounds(bounds) {
  return Array.isArray(bounds) && bounds.length===4 && bounds.every(Number.isFinite) &&
    bounds[0]>=-180 && bounds[2]<=180 && bounds[1]>=-85 && bounds[3]<=85 &&
    bounds[0]<bounds[2] && bounds[1]<bounds[3];
}
export function selectScene(features, point, now, frame) {
  const matches = [];
  for (const feature of features) {
    const cloud = feature?.properties?.['eo:cloud_cover'];
    const date = Date.parse(feature?.properties?.datetime);
    if (feature?.collection!==COLLECTION || typeof feature.id!=='string' || !/^[\w.-]{5,180}$/.test(feature.id) ||
        !Number.isFinite(date) || date>now || date<now-AGE ||
        !Number.isFinite(cloud) || cloud<0 || cloud>MAX_CLOUD ||
        !feature.assets?.visual || !covers(feature.geometry,...point)) continue;
    const url = feature.assets.tilejson?.href;
    if (url && !onProvider(url)) continue;
    const params = new URLSearchParams({collection:COLLECTION,item:feature.id,
      assets:'visual',asset_bidx:'visual|1,2,3',nodata:'0',format:'png'});
    const corners=frame ? frame.flatMap(([x])=>frame.map(([,y])=>[x,y])) : [];
    const coverage=corners.filter(corner=>covers(feature.geometry,...corner)).length;
    const bounds=validBounds(feature.bbox) ? feature.bbox : undefined;
    matches.push({id:feature.id, date, cloud, coverage, bounds,
      url:url || BASE+'/api/data/v1/item/tilejson.json?'+params});
  }
  return matches.sort((a,b)=>b.coverage-a.coverage || b.date-a.date || a.cloud-b.cloud)[0] || null;
}

export async function fetchScene(point, now, signal, request=fetch, frame) {
  const [x,y]=point;
  // Use a stable interval during the UTC day so repeat visits can share a
  // cached search. The exact rolling 60-day window is enforced by selectScene.
  const start = new Date(now-AGE).toISOString().slice(0,10)+'T00:00:00Z';
  const query=new URLSearchParams({
    collections:COLLECTION, bbox:[x-.002,y-.002,x+.002,y+.002].map(v=>v.toFixed(4)).join(','),
    datetime:start+'/..',
    query:JSON.stringify({'eo:cloud_cover':{lte:MAX_CLOUD}}),limit:'50'
  });
  async function get(url,stage) {
    try {
      const response=await request(url,{signal,credentials:'omit',referrerPolicy:'no-referrer'});
      if (!response.ok) throw new Error('HTTP '+response.status);
      return await response.json();
    } catch (error) {
      if (signal?.aborted) throw error;
      throw Object.assign(new Error('Sentinel-2 '+stage+' unavailable', {cause:error}),{stage});
    }
  }
  const result=await get(BASE+'/api/stac/v1/search?'+query,'catalog');
  if (!Array.isArray(result?.features)) throw Object.assign(new Error('Invalid STAC response'),{stage:'catalog'});
  const scene=selectScene(result.features,point,now,frame);
  if (!scene) return null;
  const data=await get(scene.url,'tiles');
  const tile=(Array.isArray(data?.tiles)?data.tiles:[])
    .filter(t=>typeof t==='string' && onProvider(t))
    .map(t=>t.replace(/%7B([xyz])%7D/gi,'{$1}'))
    .find(t=>new URL(t).pathname.startsWith('/api/data/v1/item/tiles/') &&
      ['{z}','{x}','{y}'].every(piece=>t.includes(piece)));
  if (!tile) throw Object.assign(new Error('Invalid TileJSON template'),{stage:'tiles'});
  const maxzoom=Number.isInteger(data.maxzoom) ? Math.min(MAX_ZOOM,data.maxzoom) : MAX_ZOOM;
  if (maxzoom<MIN_ZOOM) throw Object.assign(new Error('No city tiles at this zoom'),{stage:'tiles'});
  const bounds=scene.bounds || (validBounds(data.bounds) ? data.bounds : undefined);
  return {id:scene.id, date:scene.date, cloud:scene.cloud, tile, maxzoom,bounds};
}

// Tile events from a different part of a footprint must not decide whether
// the city centre has a newer image. Use canonical (un-overzoomed) XYZ data.
function centralTile(tile, map) {
  const coord=tile?.tileID?.canonical;
  if (!coord) return true;
  const {lng,lat}=map.getCenter(), size=2**coord.z;
  return Math.floor((lng+180)/360*size)===coord.x &&
    Math.floor((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*size/2)===coord.y;
}

export function cityImagery(map, destinations, publish, find=fetchScene) {
  const cities=['athens','thessaloniki'];
  const cache=new Map();
  let active=null, enabled=false, serial=0;
  function reset() {
    if (!active) return;
    const {id,abort,timer}=active;
    active=null;
    clearTimeout(timer);
    abort.abort();
    if (map.getLayer(id)) map.removeLayer(id);
    if (map.getSource(id)) map.removeSource(id);
  }
  function fail(task,reason='tiles') {
    if (task!==active || task.failed) return;
    reset();
    // Do not retry on every lighting or map style change.
    active={...task, failed:true};
    cache.delete(task.city);
    publish({city:task.city,status:'fallback',reason});
  }
  async function load(task) {
    const {city,id,abort}=task, [[w,s],[e,n]]=destinations[city].bounds;
    const now=Date.now();
    const cached=cache.get(city);
    try {
      // Only a fixed city centre is submitted, never a user's precise position.
      const scene=cached && now-cached.at<900000 ? cached.scene :
        await find([(w+e)/2,(s+n)/2],now,abort.signal,undefined,destinations[city].bounds);
      if (active!==task) return;
      if (!scene) return fail(task,'empty');
      cache.set(city,{scene,at:now});
      task.scene=scene;
      map.addSource(id,{type:'raster',tiles:[scene.tile],tileSize:256,
        minzoom:MIN_ZOOM,maxzoom:scene.maxzoom,...(scene.bounds?{bounds:scene.bounds}:{}),
        attribution:'<a href="https://planetarycomputer.microsoft.com/dataset/sentinel-2-l2a" target="_blank" rel="noopener">Contains modified Copernicus Sentinel data ('+
          new Date(scene.date).getUTCFullYear()+') · Microsoft Planetary Computer</a>'});
      if (active!==task) return;
      map.addLayer({id,type:'raster',source:id,minzoom:MIN_ZOOM,paint:{
        'raster-fade-duration':220,'raster-resampling':'linear',
        'raster-brightness-min':.035,'raster-contrast':.04
      }},'atlas-streets');
    } catch (error) {
      if(active!==task)return;
      const reason=error?.stage || (task.scene?'tiles':'catalog');
      console.warn('Atlas Sentinel-2',reason,error?.cause?.message || error?.message);
      fail(task,reason);
    }
  }
  function sync(force=false) {
    const p=enabled && map.getZoom()>=MIN_ZOOM && map.getCenter?.();
    const city=p && cities.find(key=>{
      const [[w,s],[e,n]]=destinations[key].bounds;
      return p.lng>=w && p.lng<=e && p.lat>=s && p.lat<=n;
    });
    if (!city) {
      if (active) {reset(); publish({status:'idle'});}
      return;
    }
    if (!force && city===active?.city) return;
    reset();
    if (force) cache.delete(city);
    const task=active={id:'atlas-sentinel-'+(++serial),city,abort:new AbortController()};
    task.timer=setTimeout(()=>fail(task,'timeout'),18000);
    publish({city,status:'loading'});
    load(task);
  }
  const settled=()=>sync();
  const zoom=()=>{if (active && map.getZoom()<MIN_ZOOM) sync();};
  const source=event=>{
    if (!active || active.failed || active.ready || event.sourceId!==active.id ||
        event.tile?.state!=='loaded' || !active.scene || !centralTile(event.tile,map)) return;
    clearTimeout(active.timer);
    active.ready=true;
    const {date,cloud,id}=active.scene;
    publish({city:active.city,status:'ready',date,cloud,id});
  };
  const error=event=>{
    if (active && event.sourceId===active.id && centralTile(event.tile,map)) fail(active);
  };
  map.on('moveend',settled); map.on('zoom',zoom);
  map.on('sourcedata',source); map.on('error',error);
  return {
    get layerId(){return active?.id && map.getLayer(active.id) ? active.id : null;},
    show(value,force=false){enabled=value;sync(force);},
    destroy(){
      map.off('moveend',settled); map.off('zoom',zoom);
      map.off('sourcedata',source); map.off('error',error);
      reset();cache.clear();
    }
  };
}
