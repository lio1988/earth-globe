import { cityOrtho, ORTHO, inThessaloniki } from './orthophoto.js';
import { cityImagery } from './sentinel.js';
import { nightGeometry, solarPosition } from './solar.js';
import { createSurface } from './earth-texture.js';

// NASA assets are bundled locally; see assets/README.md for their provenance.
// Native Canvas 2D handles the surface, MapLibre handles navigation and overlays.
export const NASA_IMAGERY = Object.freeze({
  id: 'atlas-earth',
  dayURL: './assets/nasa-blue-marble.webp',
  nightURL: './assets/nasa-black-marble-2016.jpg',
  daySourceURL: 'https://commons.wikimedia.org/wiki/File:Blue_Marble_Next_Generation_%2B_topography_%2B_bathymetry.jpg',
  nightSourceURL: 'https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/',
  regionalStart: 2.8,
  regionalEnd: 4.2,
  attribution: '<a href="https://earthobservatory.nasa.gov/" target="_blank" rel="noopener">NASA Earth Observatory</a> · Blue Marble · <a href="https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/" target="_blank" rel="noopener">Black Marble 2016</a>'
});

// Same EOX source as earth-3d.html, through MapLibre's tile lifecycle.
// The provider's current 2016/2017 attribution is documented in assets/README.md.
export const SATELLITE = Object.freeze({
  id: 'atlas-satellite',
  tiles: 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg',
  maxzoom: 14,
  sourceURL: 'https://maps.eox.at/',
  attribution: '<a href="https://cloudless.eox.at/" target="_blank" rel="noopener">EOxCloudless</a> by <a href="https://maps.eox.at/" target="_blank" rel="noopener">EOX IT Services GmbH</a> (Contains modified Copernicus Sentinel data 2016 &amp; 2017) · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>'
});

export const DESTINATIONS = Object.freeze({
  greece: { bounds: [[19.25, 34.65], [29.75, 41.85]], maxZoom: 6.4 },
  crete: { bounds: [[23.42, 34.76], [26.56, 35.76]], maxZoom: 8.6 },
  thessaloniki: { bounds: [ORTHO.bounds.slice(0,2), ORTHO.bounds.slice(2)], minZoom: ORTHO.start, maxZoom: 12.5 },
  athens: { bounds: [[23.61, 37.90], [23.88, 38.09]], maxZoom: 12.5 }
});

export function presentationOptions(value = {}) {
  return {
    basemap: value.basemap === 'satellite' ? 'satellite' : 'map',
    lighting: ['day', 'night', 'live'].includes(value.lighting) ? value.lighting : 'day',
    atmosphere: value.atmosphere !== false,
    recent: value.recent !== false,
    aerial: value.aerial !== false
  };
}

const empty = () => ({ type: 'FeatureCollection', features: [] });
const SHADE = 'atlas-solar';
const BANDS = [[0,.14],[-6,.17],[-12,.19],[-18,.24]];
const fade = (start,end) => ['interpolate',['linear'],['zoom'],NASA_IMAGERY.regionalStart,start,NASA_IMAGERY.regionalEnd,end];
const land = ['world-land-fill','world-ocean','world-borders','world-regional-fill','world-regional-borders'];

export function createPresentation(map, {
  initial = {}, onChange = () => {}, now = () => new Date(),
  regional = [], makeSurface = createSurface
} = {}) {
  let options = presentationOptions(initial);
  let theme = { dark:false, projection:'globe', labels:false };
  let globalStatus='idle',regionalStatus='idle',nightStatus='idle';
  let sun=null,shadeKey='',timer=null,watchdog=null;
  let visible=true,disposed=false,failures=0,hasTiles=false;
  const satellite=()=>options.basemap==='satellite';
  const near=()=>!map.isCanvasGlobe&&map.getZoom()>=NASA_IMAGERY.regionalStart;
  const usingSurface=()=>satellite()&&globalStatus==='ready';
  let closeUp=near(),cityFlight=false;
  // A healthy aerial layer is opaque. Keep the local ground underneath it
  // instead of filling the browser's image queue with two hidden maps.
  const aerialFirst=()=>satellite()&&options.aerial&&(cityFlight||(
    map.getZoom()>=ORTHO.start&&inThessaloniki(map.getCenter?.())&&
    !['timeout','fallback'].includes(aerialStatus)
  ));
  let scene={status:'idle'},aerialStatus='idle',aerialReceived=false;
  const surface=makeSurface(map,{day:NASA_IMAGERY.dayURL,night:NASA_IMAGERY.nightURL},regional,event=>{
    if(disposed)return;
    if(event==='ready')globalStatus='ready';
    if(event==='error')globalStatus='error';
    if(event==='night')nightStatus='ready';
    if(event==='nightError')nightStatus='error';
    if(event!=='local')synchronize();
    notify();
  });
  const state=()=>({
    ...options,globalStatus,regionalStatus:aerialFirst()?'idle':regionalStatus,
    nightStatus,scene,aerialStatus,aerialReceived,localViews:surface.ids,
    imageryStatus:!satellite()?'idle':near()?regionalStatus:globalStatus,
    solarTime:sun?.timestamp??null
  });
  const notify=()=>{if(!disposed)onChange(state())};
  // Register before the Sentinel moveend listener so it cannot start a
  // catalogue request on the frame in which the user lands in Thessaloniki.
  const aerial=cityOrtho(map,(status,received)=>{
    aerialStatus=status;aerialReceived=received;
    syncUnderlays();notify();
  });
  const recent=cityImagery(map,DESTINATIONS,next=>{scene=next;notify()});
  const clearWait=()=>{clearTimeout(watchdog);watchdog=null};
  function view(id,on){
    const layer=map.getLayer(id);
    if(!layer)return;
    const visibility=map.getLayoutProperty?map.getLayoutProperty(id,'visibility'):layer.layout?.visibility;
    if(visibility!==(on?'visible':'none'))map.setLayoutProperty(id,'visibility',on?'visible':'none');
  }
  function showGround(){
    surface.show(visible&&usingSurface(),options.lighting,sun,options.atmosphere);
  }
  function addRegional(){
    if(map.getSource(SATELLITE.id))return;
    map.addSource(SATELLITE.id,{type:'raster',tiles:[SATELLITE.tiles],tileSize:256,
      minzoom:2,maxzoom:SATELLITE.maxzoom,attribution:SATELLITE.attribution});
    map.addLayer({id:SATELLITE.id,type:'raster',source:SATELLITE.id,minzoom:NASA_IMAGERY.regionalStart,
      layout:{visibility:'none'},paint:{'raster-fade-duration':170,'raster-opacity':fade(0,1),
        'raster-brightness-min':.085,'raster-brightness-max':1,
        'raster-contrast':.075,'raster-saturation':.08,'raster-resampling':'linear'}
    },recent.layerId || (map.getLayer(ORTHO.id)?ORTHO.id:'atlas-streets'));
  }
  function failRegional(){
    clearWait();
    if(disposed||!satellite()||!near())return;
    regionalStatus=hasTiles?'partial':'error';
    // Never persist a basemap switch on network failure. The geographic
    // surface stays underneath incomplete imagery at every zoom.
    view(SATELLITE.id,hasTiles);notify();
  }
  function syncUnderlays(){
    syncRegional();
    recent.show(visible&&satellite()&&options.recent&&!aerialFirst());
  }
  function finishFlight(){
    if(!cityFlight)return;
    cityFlight=false;
    syncUnderlays();
  }
  function syncRegional(){
    const active=satellite()&&near()&&!aerialFirst();
    if(active&&regionalStatus==='idle'){
      regionalStatus='loading';addRegional();
    }
    view(SATELLITE.id,active&&regionalStatus!=='error');
    if(!visible||!active||regionalStatus!=='loading')clearWait();
    else if(!watchdog)watchdog=setTimeout(failRegional,12000);
  }
  function updateSun(){
    const date=now(),key=options.lighting==='live'?Math.floor(date.getTime()/60000):'off';
    if(shadeKey===key)return;
    shadeKey=key;sun=key==='off'?null:solarPosition(date);
    map.getSource(SHADE).setData(sun?nightGeometry(sun):empty());
  }
  function syncTimer(){
    clearInterval(timer);timer=null;
    if(visible&&options.lighting==='live'){
      timer=setInterval(()=>{if(!disposed){updateSun();showGround();notify()}},60000);
    }
  }
  function synchronize(){
    const ground=usingSurface();
    for(const id of land)view(id,!ground);
    view('atlas-streets',!satellite());
    syncRegional();
    const shade=value=>ground&&nightStatus==='ready'?fade(0,value):value;
    // A single translucent background has no longitude seams at any bearing.
    map.setPaintProperty('atlas-night','background-opacity',options.lighting==='night'?shade(.60):0);
    for(const [alt,opacity] of BANDS){
      map.setPaintProperty(SHADE+'-'+alt,'fill-opacity',options.lighting==='live'?shade(opacity):0);
    }
    const dim=theme.dark||options.lighting!=='day';
    const color=dim?'#0c182b':'#f6f7f3';
    map.setSky(ground?{
      'sky-color':'transparent','horizon-color':'transparent','fog-color':'transparent',
      'fog-ground-blend':1,'atmosphere-blend':0
    }:{
      'sky-color':color,'horizon-color':options.atmosphere?'#8fc5f3':color,
      'fog-color':dim?'#153046':'#e5eef4',
      'sky-horizon-blend':options.atmosphere?.65:0,'horizon-fog-blend':options.atmosphere?.55:0,
      'fog-ground-blend':options.atmosphere?.15:0,
      'atmosphere-blend':options.atmosphere&&theme.projection==='globe'
        ?['interpolate',['linear'],['zoom'],0,.95,3,.95,5,0]:0
    });
    const label='world-place-labels',lightInk=ground||options.lighting!=='day';
    view(label,theme.labels);
    map.setPaintProperty(label,'text-color',lightInk?'#f6f7ee':theme.dark?'#bdc9bd':'#536b5e');
    map.setPaintProperty(label,'text-halo-color',lightInk?'#172c35':theme.dark?'#405049':'#e9ecdf');
    showGround();
  }
  function onSource(event){
    if(disposed||event.sourceId!==SATELLITE.id||aerialFirst()||event.tile?.state!=='loaded'||regionalStatus==='error')return;
    hasTiles=true;clearWait();
    const next=failures?'partial':'ready';
    if(regionalStatus!==next){regionalStatus=next;notify()}
  }
  function onError(event){
    if(disposed||event.sourceId!==SATELLITE.id||aerialFirst()||!satellite()||!near()||regionalStatus==='error')return;
    failures++;
    if(hasTiles){
      if(regionalStatus!=='partial'){regionalStatus='partial';notify()}
    }else if(failures>=3)failRegional();
  }
  function onZoom(){
    if(disposed||closeUp===near())return;
    closeUp=near();syncRegional();notify();
  }
  map.addSource(SHADE,{type:'geojson',data:empty(),tolerance:.1});
  for(const [alt] of BANDS)map.addLayer({
    id:SHADE+'-'+alt,type:'fill',source:SHADE,filter:['==',['get','altitude'],alt],
    paint:{'fill-color':'#07142d','fill-opacity':0,'fill-antialias':false,'fill-opacity-transition':{duration:0}}
  },'world-place-labels');
  map.addLayer({id:'atlas-night',type:'background',paint:{
    'background-color':'#07142d','background-opacity':0,'background-opacity-transition':{duration:0}
  }},'world-place-labels');
  map.on('sourcedata',onSource);map.on('error',onError);map.on('zoom',onZoom);
  map.on('moveend',finishFlight);
  const api={
    prepareCity(){
      if(disposed||!satellite()||!options.aerial)return;
      map.stop?.();
      cityFlight=true;
      syncUnderlays();
    },
    reconnect(){
      if(!disposed&&visible)aerial.reconnect();
    },
    getState:state,
    hasLocalCoverage:()=>surface.covers(),
    setOptions(next){
      if(disposed)return;
      options=presentationOptions({...options,...next});
      if(satellite()&&globalStatus==='idle'){
        globalStatus='loading';nightStatus='loading';surface.load();
      }
      updateSun();synchronize();
      aerial.show(visible&&satellite()&&options.aerial);
      syncUnderlays();syncTimer();notify();
    },
    setTheme(next){if(!disposed){theme={...theme,...next};synchronize()}},
    setVisible(value){
      if(disposed||visible===!!value)return;
      visible=!!value;
      if(visible)updateSun();
      aerial.show(visible&&satellite()&&options.aerial);
      syncUnderlays();showGround();syncTimer();notify();
    },
    retryImagery(){
      if(disposed)return;
      if(visible&&satellite()&&options.aerial&&['fallback','timeout'].includes(aerialStatus)){
        aerial.show(true,true);
        return;
      }
      clearWait();
      if(globalStatus==='error')globalStatus='idle';
      if(['error','partial'].includes(regionalStatus)){
        if(map.getLayer(SATELLITE.id))map.removeLayer(SATELLITE.id);
        if(map.getSource(SATELLITE.id))map.removeSource(SATELLITE.id);
        regionalStatus='idle';hasTiles=false;failures=0;
      }
      if(scene.status==='fallback')recent.show(visible&&satellite()&&options.recent,true);
      api.setOptions({basemap:'satellite'});
    },
    destroy(){
      if(disposed)return;
      disposed=true;clearInterval(timer);clearWait();recent.destroy();aerial.destroy();surface.destroy();
      map.off('sourcedata',onSource);map.off('error',onError);map.off('zoom',onZoom);map.off('moveend',finishFlight);
    }
  };
  api.setOptions(options);
  return api;
}
