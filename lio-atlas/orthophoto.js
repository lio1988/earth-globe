// Display the provider's original tiles in the current viewport. No export,
// offline tile storage, colour adjustment or change to the imagery itself.
export const CITY_ARCHIVE = Object.freeze({
  url:'https://www.lifo.gr/now/greece/i-doryforiki-fotografia-tis-thessalonikis-poy-dimosieyse-i-eyropaiki-ypiresia-kopernikos',
  credit:'Contains modified Copernicus Sentinel data 2019'
});

// A portable build supplies its verified public release URL. Carry only the
// view in the fragment, never a custom source or the parent preview address.
export function cityWebLink(base,center,zoom,lighting){
  if(!base||!inThessaloniki(center)||!Number.isFinite(zoom))return '';
  const coordinates=[center.lng,center.lat,zoom].map(n=>n.toFixed(5)).join(',');
  const light=['day','night','live'].includes(lighting)?lighting:'day';
  return base+'#view='+coordinates+'&basemap=satellite&aerial=1&recent=1&lighting='+light;
}

const service='https://tiles-eu1.arcgis.com/40tFGWzosjaLJpmn/arcgis/rest/services/Greece_Basemap_v2/MapServer';
export const ORTHO = Object.freeze({
  id:'atlas-thessaloniki-ortho',
  tiles:service+'/tile/{z}/{y}/{x}',
  url:'https://www.arcgis.com/home/item.html?id=53ddfbdef7fd43128e6d6c5fb40e59fb',
  terms:'https://www.ktimatologio.gr/e-services/22',
  credit:'Πηγή δεδομένων: Ν.Π.Δ.Δ. ΕΛΛΗΝΙΚΟ ΚΤΗΜΑΤΟΛΟΓΙΟ',
  // Only a camera centred on the city can activate this layer. The tile
  // bounds include its surroundings so wide and tall frames have no sharp
  // cut at the edges of the destination rectangle.
  bounds:[22.84,40.55,23.06,40.71],
  tileBounds:[20.9,39.2,25,42],
  start:8.5, maxzoom:19
});

export const LANDMARKS = Object.freeze({
  tower: [22.94838,40.62636],
  square: [22.94087,40.63238],
  rotunda: [22.95298,40.63328]
});

export function inThessaloniki(point) {
  const [w,s,e,n]=ORTHO.bounds;
  return !!point && point.lng>=w && point.lng<=e && point.lat>=s && point.lat<=n;
}

function middle(p,z) {
  const n=2**z;
  return z+'/'+Math.floor((p.lng+180)/360*n)+'/'+Math.floor(
    (1-Math.asinh(Math.tan(p.lat*Math.PI/180))/Math.PI)*n/2);
}

// The extra layer sits over Sentinel/EOX, underneath the light and event
// overlays. A successful response for an edge tile never certifies the centre.
export function cityOrtho(map,publish) {
  let enabled=false, mounted=false, state='idle', focus='', destroyed=false;
  let received=false, credited=false, slowTimer, limitTimer, retryTimer;
  let retried=false, deferred=false;
  const seen=new Map();
  function clearWait(){
    clearTimeout(slowTimer);
    clearTimeout(limitTimer);
  }
  function set(status){
    if(!['loading','slow','retrying'].includes(status))clearWait();
    if(status===state&&credited===received)return;
    state=status;credited=received;
    publish(status,received);
  }
  function wait(status){
    clearWait();
    set(status);
    slowTimer=setTimeout(()=>set('slow'),5000);
    // Keep listening. A slow success can still replace the local overview.
    limitTimer=setTimeout(()=>set('timeout'),16000);
  }
  function release(){
    clearWait();clearTimeout(retryTimer);retryTimer=null;
    if(mounted){
      mounted=false;
      if(map.getLayer(ORTHO.id))map.removeLayer(ORTHO.id);
      if(map.getSource(ORTHO.id))map.removeSource(ORTHO.id);
    }
    deferred=false;focus='';seen.clear();received=false;
  }
  function coordinates(key){
    const [z,x,y]=key.split('/').map(Number);
    return {z,x,y};
  }
  function retry(automatic=false){
    if(!enabled||destroyed)return;
    clearTimeout(retryTimer);retryTimer=null;
    deferred=false;
    const target=focus && coordinates(focus);
    // A real timeout may still have a hung request which refreshTiles skips.
    // Only remount on explicit recovery from this condition or a missing API.
    if(!mounted||!target||state==='timeout'||!map.refreshTiles){
      release();refresh();return;
    }
    const failed=[];
    for(const [key,value] of seen){
      if(value==='ready'||(automatic&&value==='blocked'))continue;
      const tile=coordinates(key);
      if(tile.z!==target.z)continue;
      failed.push(tile);
      seen.delete(key);
    }
    if(!automatic&&state!=='ready'&&!failed.some(t=>t.x===target.x&&t.y===target.y))failed.unshift(target);
    if(!failed.length)return;
    retried=automatic;
    if(state!=='ready')wait(automatic?'retrying':'loading');
    // Both renderers ignore off-screen coordinates. Never pass an empty list
    // or drop the decoded tiles just to recover a missing part of the view.
    try{map.refreshTiles(ORTHO.id,failed)}
    catch{if(state!=='ready')set('fallback')}
  }
  // Coalesce transient failures into one recovery batch per settled view.
  function scheduleRetry(){
    if(retried||!map.refreshTiles||globalThis.navigator?.onLine===false)return false;
    if(!retryTimer)retryTimer=setTimeout(()=>{
      retryTimer=null;
      if(mounted&&map.isMoving?.()&&globalThis.navigator?.onLine!==false){deferred=true;return;}
      if(!mounted||globalThis.navigator?.onLine===false){
        if(state==='retrying')set('fallback');
        return;
      }
      retry(true);
    },900);
    return true;
  }
  function refresh(){
    if(destroyed)return;
    const point=map.getCenter?.();
    if(!enabled || map.getZoom()<ORTHO.start || !inThessaloniki(point)){
      release();set('idle');return;
    }
    if(!mounted){
      try{
        map.addSource(ORTHO.id,{
          type:'raster',tileSize:256,tiles:[ORTHO.tiles],bounds:[...ORTHO.tileBounds],
          minzoom:Math.floor(ORTHO.start+1),maxzoom:ORTHO.maxzoom,
          attribution:'<a href="'+ORTHO.terms+'" target="_blank" rel="noopener">'+ORTHO.credit+'</a>'
        });
        mounted=true;
        map.addLayer({id:ORTHO.id,type:'raster',source:ORTHO.id,minzoom:ORTHO.start,
          paint:{'raster-fade-duration':80,'raster-resampling':'linear'}},'atlas-streets');
      }catch{release();set('fallback');return;}
    }
    // Canvas can reduce the level for large viewports. MapLibre uses its
    // native 512 px world with this service's 256 px tiles.
    const z=map.getRasterZoom?.(ORTHO.id) ?? Math.min(ORTHO.maxzoom,Math.round(map.getZoom()+1));
    const key=middle(point,z);
    if(focus===key){
      if(deferred&&!map.isMoving?.()&&globalThis.navigator?.onLine!==false)retry(true);
      return;
    }
    deferred=false;
    clearTimeout(retryTimer);retryTimer=null;retried=false;
    focus=key;
    const previous=seen.get(key);
    if(previous==='ready')set('ready');
    else if(previous==='blocked')set('fallback');
    else if(previous==='error'){clearWait();set(scheduleRetry()?'retrying':'fallback')}
    else wait('loading');
  }
  function record(event,status){
    if(!mounted||event.sourceId!==ORTHO.id)return;
    const coord=event.tile?.tileID?.canonical;
    if(!coord){
      if(status!=='ready'&&state!=='ready')set('fallback');
      return;
    }
    const key=coord.z+'/'+coord.x+'/'+coord.y;
    seen.delete(key);seen.set(key,status);
    if(seen.size>256)seen.delete(seen.keys().next().value);
    if(status==='ready')received=true;
    if(key===focus){
      if(status==='ready'){
        set('ready');
        if([...seen].some(([k,v])=>v==='error'&&k.startsWith(coord.z+'/')))scheduleRetry();
      }
      else {
        clearWait();
        set(status==='error'&&scheduleRetry()?'retrying':'fallback');
      }
    }else if(status==='error'&&state==='ready'&&focus.startsWith(coord.z+'/')){
      scheduleRetry();
    }else if(received!==credited)set(state);
  }
  const loaded=e=>{if(e.tile?.state==='loaded')record(e,'ready')};
  const failed=e=>{
    const code=e.error?.status;
    record(e,code>=400&&code<500&&code!==408?'blocked':'error');
  };
  function reconnect(){
    if(!mounted||!enabled||destroyed)return;
    if(state!=='ready'||[...seen.values()].includes('error'))retry();
  }
  const leaving=()=>{if(mounted&&map.getZoom()<ORTHO.start)refresh()};
  map.on('moveend',refresh);map.on('resize',refresh);map.on('zoom',leaving);
  map.on('sourcedata',loaded);map.on('error',failed);
  return {
    show(value,force=false){
      enabled=value;
      if(force&&value)retry();
      else refresh();
    },
    reconnect,
    destroy(){
      destroyed=true;
      map.off('moveend',refresh);map.off('resize',refresh);map.off('zoom',leaving);
      map.off('sourcedata',loaded);map.off('error',failed);
      release();
    }
  };
}
