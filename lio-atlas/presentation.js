import {SATELLITE,DESTINATIONS,defaultPresentation,readPresentationHash,writePresentationHash,wrapLongitude,subsolarPoint,illustrativeSun,MERCATOR_LIMIT,lightingPixels,cloudPixels,cloudOpacity} from './presentation-data.js';

const TEXT={
 el:{
  title:'Δορυφόρος και παρουσίαση',map:'Βασικός χάρτης',satellite:'Δορυφόρος 2016',presentation:'Παρουσίαση 3D',
  exit:'Έξοδος από παρουσίαση',settings:'Ρυθμίσεις',quick:'Γρήγορη προβολή',destinations:'Γρήγοροι προορισμοί',
  satelliteNote:'Ιστορικό δορυφορικό μωσαϊκό Sentinel-2 του 2016. Δεν είναι ζωντανή παρατήρηση. Σε πολύ κοντινή μεγέθυνση δεν προστίθεται νέα δορυφορική λεπτομέρεια.',
  start:'Ενεργοποίηση παρουσίασης υδρογείου',
  intro:'Προαιρετική παρουσίαση στον ίδιο χάρτη. Τα στρώματα σεισμών, φυσικών φαινομένων και οι πηγές σας παραμένουν διαθέσιμα.',
  lighting:'Φωτισμός',cycle:'Μέρα και νύχτα (εικαστικό)',now:'Τρέχουσα ώρα',day:'Πλήρες φως',
  cycleNote:'Εικαστικός φωτισμός μέρας και νύχτας, προσαρμοσμένος στην προβολή.',
  nowNote:'Η θέση του Ήλιου υπολογίζεται προσεγγιστικά από το ρολόι της συσκευής.',
  dayNote:'Ολόκληρη η Γη εμφανίζεται φωτισμένη.',
  clouds:'Εικαστικά σύννεφα',cloudNote:'Τα σύννεφα είναι εικαστική απεικόνιση, όχι τρέχων καιρός. Υποχωρούν στις κοντινές λήψεις.',
  atmosphere:'Ατμόσφαιρα',rotate:'Αυτόματη περιστροφή',pause:'Παύση περιστροφής',reset:'Επαναφορά παρουσίασης',
  error:'Ορισμένες δορυφορικές εικόνες δεν φορτώθηκαν. Εκεί παραμένει ο βασικός χάρτης.',
  retry:'Επανάληψη φόρτωσης',loading:'Φόρτωση δορυφορικών εικόνων 2016…',ready:'Δορυφορικές εικόνες 2016 διαθέσιμες.',
  badgeSatellite:'Ιστορικό δορυφορικό μωσαϊκό 2016 · όχι ζωντανή εικόνα',
  badgeClouds:'Εικαστικά σύννεφα · όχι τρέχων καιρός',
  source:'Δορυφορικός χάρτης 2016',effectError:'Δεν ήταν δυνατή η εμφάνιση ενός εφέ. Ο βασικός χάρτης παραμένει διαθέσιμος.',
  license:'Άδεια', },
 en:{
  title:'Satellite and presentation',map:'Main map',satellite:'Satellite 2016',presentation:'3D presentation',
  exit:'Exit presentation',settings:'Settings',quick:'Quick view',destinations:'Quick destinations',
  satelliteNote:'Historical Sentinel-2 satellite mosaic from 2016. Not a live observation. Zooming in further does not add new satellite detail.',
  start:'Enable globe presentation',
  intro:'Optional presentation on the same map. Earthquake and natural event layers and your sources remain available.',
  lighting:'Lighting',cycle:'Day and night (illustrative)',now:'Current time',day:'Full light',
  cycleNote:'Illustrative day and night lighting, relative to the current view.',
  nowNote:'The position of the Sun is approximated from the device clock.',
  dayNote:'The entire Earth is fully lit.',
  clouds:'Illustrative clouds',cloudNote:'Clouds are an artistic illustration, not current weather. They fade out in close-up views.',
  atmosphere:'Atmosphere',rotate:'Automatic rotation',pause:'Pause rotation',reset:'Reset presentation',
  error:'Some satellite images could not be loaded. The main map remains visible there.',
  retry:'Retry loading',loading:'Loading 2016 satellite images…',ready:'2016 satellite images available.',
  badgeSatellite:'Historical satellite mosaic 2016 · not a live image',
  badgeClouds:'Illustrative clouds · not current weather',
  source:'Satellite map 2016',effectError:'An effect could not be displayed. The main map remains available.',
  license:'License', }
};

const SAT='atlas-satellite', LIGHT='atlas-presentation-light', CLOUD='atlas-presentation-clouds';

export function createPresentation(ctx) {
 const $=id=>document.getElementById(id);
 let state=defaultPresentation();
 try {state=readPresentationHash(new URLSearchParams(location.hash.slice(1)),state);} catch {/* Keep defaults. */}
 let attached=false, rotating=false, rotationFrame=0, lastFrame=0, selfRotation=false;
 let rotationToken=0;
 let nightImage=null,nightRequested=false;
 let failed=false, loaded=false, effectFailed=false, applied=false;
 let entryBasemap=null, cycleTimer=0, cloudCache=null, lightCache=null;
 const t=key=>TEXT[ctx.language()==='en'?'en':'el'][key]||key;
 const el=(tag,attrs={},text)=>{
   const n=document.createElement(tag);
   for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
   if(text!==undefined)n.textContent=text;
   return n;
 };
 const button=(id,handler,cls='')=>{
   const b=el('button',{type:'button',class:cls});if(id)b.id=id;
   b.addEventListener('click',handler);return b;
 };
 const link=(text,url)=>{const a=el('a',{href:url,target:'_blank',rel:'noopener noreferrer'},text);return a;};

 const quick=el('div',{id:'atlas-quick',class:'atlas-quick',role:'group'});
 const modes=el('div',{class:'atlas-quick-row'});
 const quickMap=button('quick-map',()=>setBasemap('map'));
 const quickSat=button('quick-satellite',()=>setBasemap(SATELLITE.id));
 const quickPresentation=button('quick-presentation',()=>setPresentation(!state.presentation));
 const quickSettings=button('quick-settings',()=>{
   ctx.openPanel('layers');
   section.scrollIntoView({block:'start',behavior:ctx.reducedMotion?'auto':'smooth'});
   $('presentation-toggle').focus({preventScroll:true});
 });
 modes.append(quickMap,quickSat,quickPresentation,quickSettings);
 const destinations=el('div',{class:'atlas-quick-row',role:'group'});
 const destinationButtons=[];
 for(const d of DESTINATIONS.slice(0,4)) {
   const b=button('quick-'+d.id,()=>go(d.id));destinations.append(b);destinationButtons.push([b,d]);
 }
 const badge=el('div',{id:'presentation-badge',class:'presentation-badge',role:'status'});
 quick.append(modes,destinations,badge);
 const mobileSettings=button('mobile-presentation-settings',()=>quickSettings.click());
 $('workspace').append(quick,mobileSettings);

 const section=el('section',{id:'presentation-section',class:'presentation-section','aria-labelledby':'presentation-title'});
 const heading=el('h3',{id:'presentation-title',class:'eyebrow'});
 const basePicker=el('div',{class:'basemap-picker',role:'group'});
 const panelMap=button('basemap-map',()=>setBasemap('map'));
 const panelSat=button('basemap-satellite',()=>setBasemap(SATELLITE.id));
 basePicker.append(panelMap,panelSat);
 const satNote=el('p',{id:'satellite-note',class:'presentation-note'});
 const credits=el('p',{id:'satellite-credits',class:'presentation-note'});
 credits.append(link('EOxCloudless',SATELLITE.provider),document.createTextNode(' https://cloudless.eox.at by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016 & 2017). '),link('CC BY 4.0',SATELLITE.license));
 const satStatus=el('p',{id:'satellite-status',class:'presentation-note',role:'status'});
 const retry=button('satellite-retry',()=>{
   if(!attached)return;
   removeLayer(SAT);failed=false;loaded=false;apply();render();
 },'presentation-action');
 const intro=el('p',{class:'presentation-note'});
 const toggle=button('presentation-toggle',()=>setPresentation(!state.presentation),'presentation-action primary');
 const options=el('div',{id:'presentation-options'});
 const lightLabel=el('label',{for:'presentation-light',class:'presentation-select-label'});
 const lightSelect=el('select',{id:'presentation-light'});
 for(const mode of ['cycle','now','day'])lightSelect.append(el('option',{value:mode}));
 lightSelect.addEventListener('change',()=>{state.lighting=lightSelect.value;changed();});
 const lightNote=el('p',{class:'presentation-note'});

 function switchRow(id,key) {
   const row=el('label',{class:'appearance-row'});
   const text=el('span',{},'');
   const input=el('input',{type:'checkbox',id,role:'switch'});
   const sw=el('span',{class:'switch','aria-hidden':'true'});
   input.addEventListener('change',()=>{state[key]=input.checked;changed();});
   row.append(text,input,sw);return {row,text,input};
 }
 const clouds=switchRow('presentation-clouds','clouds');
 const atmosphere=switchRow('presentation-atmosphere','atmosphere');
 const cloudNote=el('p',{class:'presentation-note'});
 const rotate=button('presentation-rotate',()=>rotating?stopRotation():startRotation(),'presentation-action');
 const reset=button('presentation-reset',()=>resetPresentation(),'presentation-action');
 const actions=el('div',{class:'presentation-actions'});actions.append(rotate,reset);
 const effectStatus=el('p',{class:'presentation-note',role:'status'});
 const nightNote=el('p',{id:'night-lights-note',class:'presentation-note'});
 options.append(nightNote);
 options.append(lightLabel,lightSelect,lightNote,atmosphere.row,clouds.row,cloudNote,actions,effectStatus);
 section.append(el('div',{class:'section-divider'}),heading,basePicker,satNote,credits,satStatus,retry,intro,toggle,options);
 const appearance=document.querySelector('#layers-panel [data-i18n="mapAppearance"]');
 appearance.parentNode.insertBefore(section,appearance);
 section.append(el('div',{class:'section-divider'}));

 const explore=el('div',{id:'quick-destinations',class:'quick-destinations'});
 const exploreTitle=el('h3',{class:'eyebrow destinations-heading'});
 const exploreGrid=el('div',{class:'quick-destination-grid'});
 for(const d of DESTINATIONS){const b=button('explore-'+d.id,()=>go(d.id));exploreGrid.append(b);destinationButtons.push([b,d]);}
 explore.append(exploreTitle,exploreGrid);
 $('destination-list').before(explore);

 const sourceCard=el('div',{id:'satellite-source-card',class:'source-status-card'});
 $('builtin-source-list').after(sourceCard);
 const about=el('p',{id:'about-satellite',class:'presentation-note'});
 $('about-dialog').append(about);

 function removeLayer(id) {
   const map=ctx.map();if(!map)return;
   if(map.getLayer(id))map.removeLayer(id);
   if(map.getSource(id))map.removeSource(id);
 }
 function beforeSymbol() {
   const map=ctx.map();
   for(const id of ['world-place-labels',CLOUD,LIGHT,'atlas-grid'])if(map.getLayer(id))return id;
   return undefined;
 }
 function dataURL(width,height,pixels) {
   const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
   const c=canvas.getContext('2d');
   const image=c.createImageData(width,height);image.data.set(pixels);c.putImageData(image,0,0);
   return canvas.toDataURL('image/png');
 }
 const coordinates=[[-180,MERCATOR_LIMIT],[180,MERCATOR_LIMIT],[180,-MERCATOR_LIMIT],[-180,-MERCATOR_LIMIT]];
 function setImage(id,url,before) {
   const map=ctx.map();
   const existing=map.getSource(id);
   if(existing)existing.updateImage({url});
   else {
     map.addSource(id,{type:'image',url,coordinates});
     map.addLayer({id,type:'raster',source:id,paint:{'raster-opacity':id===CLOUD?['interpolate',['linear'],['zoom'],0,1,2.5,1,5,0]:['interpolate',['linear'],['zoom'],0,1,4,1,8,.4],'raster-fade-duration':0}},map.getLayer(before)?before:undefined);
   }
 }
 function loadNightLights() {
   if(nightRequested)return;
   nightRequested=true;
   const image=new Image();
   image.onload=()=>{nightImage=image;lightCache=null;updateLighting();render();};
   image.onerror=()=>{/* Day/night lighting still works without city lights. */};
   image.src=new URL('./assets/night-lights-2016.webp',import.meta.url).href;
 }
 function lightingURL(pixels) {
   if(!nightImage)return dataURL(360,240,pixels);
   const size=1024;
   const shade=document.createElement('canvas');shade.width=360;shade.height=240;
   const sc=shade.getContext('2d');
   const data=sc.createImageData(360,240);data.data.set(pixels);sc.putImageData(data,0,0);
   const lights=document.createElement('canvas');lights.width=size;lights.height=size;
   const lc=lights.getContext('2d');
   lc.drawImage(nightImage,0,0,size,size);
   lc.globalCompositeOperation='destination-in';
   lc.drawImage(shade,0,0,size,size);
   const canvas=document.createElement('canvas');canvas.width=size;canvas.height=size;
   const c=canvas.getContext('2d');
   c.drawImage(shade,0,0,size,size);
   c.drawImage(lights,0,0);
   return canvas.toDataURL('image/png');
 }
 function updateLighting() {
   if(!attached||!state.presentation)return;
   const map=ctx.map();
   if(state.lighting==='day'){removeLayer(LIGHT);return;}
   loadNightLights();
   const center=map.getCenter().wrap();
   const sun=state.lighting==='now'?subsolarPoint(new Date()):illustrativeSun(center);
   try {
     const key=[state.lighting,sun.lng.toFixed(2),sun.lat.toFixed(2),nightImage?'night':'none'].join(':');
     if(!lightCache||lightCache.key!==key)lightCache={key,url:lightingURL(lightingPixels(360,240,sun))};
     else if(map.getSource(LIGHT))return;
     setImage(LIGHT,lightCache.url,'atlas-grid');
   } catch {effectFailed=true;}
 }
 function applySky() {
   if(!attached)return;
   const map=ctx.map();
   if(!state.presentation)return;
   try {
     map.setSky({
       'sky-color':'#030914','horizon-color':state.atmosphere?'#6fb4ff':'#030914',
       'fog-color':'#030914','sky-horizon-blend':.55,'horizon-fog-blend':.8,
       'atmosphere-blend':state.atmosphere?['interpolate',['linear'],['zoom'],0,1,4,.65,7,0]:0
     });
   } catch {effectFailed=true;}
 }
 function applyLabels() {
   if(!attached)return;
   const map=ctx.map();
   if(map.getLayer('world-place-labels')&&(state.presentation||state.basemap===SATELLITE.id)) {
     map.setPaintProperty('world-place-labels','text-color','#ffffff');
     map.setPaintProperty('world-place-labels','text-halo-color','#12202b');
     map.setPaintProperty('world-place-labels','text-halo-width',1.3);
   }
 }
 function apply() {
   document.body.classList.toggle('atlas-presentation',state.presentation);
   if(!attached)return;
   const map=ctx.map();
   const satellite=state.basemap===SATELLITE.id;
   try {
     if(satellite&&!map.getSource(SAT)) {
       map.addSource(SAT,{type:'raster',tiles:[SATELLITE.tiles],tileSize:256,maxzoom:SATELLITE.maxzoom,attribution:SATELLITE.attribution});
       map.addLayer({id:SAT,type:'raster',source:SAT,paint:{'raster-fade-duration':ctx.reducedMotion?0:200}},beforeSymbol());
     } else if(!satellite) {
       removeLayer(SAT);failed=false;loaded=false;
     }
     if(map.getLayer('atlas-streets'))map.setLayoutProperty('atlas-streets','visibility',satellite?'none':'visible');
   } catch {failed=true;}
   effectFailed=false;
   if(state.presentation) {
     try {
       if(state.clouds) {
         cloudCache??=dataURL(512,320,cloudPixels(512,320));
         if(!map.getSource(CLOUD))setImage(CLOUD,cloudCache,map.getLayer(LIGHT)?LIGHT:'atlas-grid');
       } else removeLayer(CLOUD);
     } catch {effectFailed=true;}
     updateLighting();
   } else {
     removeLayer(CLOUD);removeLayer(LIGHT);
   }
   applied=true;
   ctx.applyTheme();
 }
 function pressed(b,value){b.setAttribute('aria-pressed',String(value));b.classList.toggle('active',value);}
 function renderSatelliteStatus() {
   const satellite=state.basemap===SATELLITE.id;
   satStatus.hidden=!satellite;
   satStatus.textContent=satellite?(failed?t('error'):loaded?t('ready'):t('loading')):'';
   satStatus.classList.toggle('source-status-error',failed);
   retry.hidden=!(satellite&&failed);
   const notices=[];
   if(satellite)notices.push(failed?t('error'):t('badgeSatellite'));
   if(state.presentation&&state.clouds&&(!attached||cloudOpacity(ctx.map().getZoom())>0))notices.push(t('badgeClouds'));
   const nightVisible=Boolean(state.presentation&&state.lighting!=='day'&&nightImage);
   const value=notices.join('\n');
   const badgeKey=value+'|'+nightVisible;
   if(badge.dataset.content!==badgeKey){badge.dataset.content=badgeKey;badge.replaceChildren(...notices.map(n=>el('span',{},n)));if(nightVisible)badge.append(link('NASA GIBS · Black Marble 2016','https://earthdata.nasa.gov/gibs'));}
   badge.hidden=!notices.length&&!nightVisible;
 }
 function render() {
   const lang=ctx.language()==='en'?'en':'el';
   quick.setAttribute('aria-label',t('quick'));destinations.setAttribute('aria-label',t('destinations'));
   heading.textContent=t('title').toLocaleUpperCase(lang);
   basePicker.setAttribute('aria-label',t('title'));
   for(const b of [quickMap,panelMap]){b.textContent=t('map');pressed(b,state.basemap==='map');}
   for(const b of [quickSat,panelSat]){b.textContent=t('satellite');pressed(b,state.basemap===SATELLITE.id);}
   quickPresentation.textContent=t('presentation');pressed(quickPresentation,state.presentation);
   quickSettings.textContent=t('settings');mobileSettings.textContent=t('settings');
   for(const [b,d] of destinationButtons)b.textContent=d[lang];
   exploreTitle.textContent=t('destinations').toLocaleUpperCase(lang);
   satNote.textContent=t('satelliteNote');
   intro.textContent=t('intro');
   toggle.textContent=state.presentation?t('exit'):t('start');pressed(toggle,state.presentation);
   options.hidden=!state.presentation;
   nightNote.replaceChildren(document.createTextNode(lang==='el'?'Νυχτερινά φώτα πόλεων: ':'Night-time city lights: '),link('NASA GIBS · VIIRS Black Marble 2016','https://earthdata.nasa.gov/gibs'),document.createTextNode(lang==='el'?', ιστορικό σύνθετο, όχι ζωντανή παρατήρηση.':', historical composite, not a live observation.'));
   nightNote.hidden=!nightImage;
   lightLabel.textContent=t('lighting');
   for(const option of lightSelect.options)option.textContent=t(option.value);
   lightSelect.value=state.lighting;lightNote.textContent=t(state.lighting+'Note');
   clouds.text.textContent=t('clouds');clouds.input.checked=state.clouds;
   atmosphere.text.textContent=t('atmosphere');atmosphere.input.checked=state.atmosphere;
   cloudNote.textContent=t('cloudNote');
   rotate.textContent=rotating?t('pause'):t('rotate');pressed(rotate,rotating);
   reset.textContent=t('reset');
   effectStatus.textContent=effectFailed?t('effectError'):'';
   effectStatus.hidden=!effectFailed;
   sourceCard.replaceChildren(el('strong',{},t('source')+' · EOX'),el('small',{},t('satelliteNote')),link('EOxCloudless · Sentinel-2 2016',SATELLITE.provider),link(t('license')+' · CC BY 4.0',SATELLITE.license));
   about.replaceChildren(document.createTextNode(t('satelliteNote')+' '),link('EOxCloudless',SATELLITE.provider),document.createTextNode(' by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016 & 2017). '),link('CC BY 4.0',SATELLITE.license),document.createTextNode(' '+t('cloudNote')));
   renderSatelliteStatus();
 }
 function changed() {apply();render();ctx.writeHash();}

 function setBasemap(value) {
   entryBasemap=null;
   state.basemap=value===SATELLITE.id?SATELLITE.id:'map';
   changed();
 }
 function setPresentation(enabled) {
   if(enabled===state.presentation)return;
   if(enabled) {
     entryBasemap=state.basemap;
     state.presentation=true;
     state.basemap=SATELLITE.id;
     if(ctx.projection()!=='globe')ctx.setProjection('globe');
   } else {
     stopRotation(false);
     state.presentation=false;
     if(entryBasemap!==null)state.basemap=entryBasemap;
     entryBasemap=null;
   }
   changed();
 }
 function clearMarkers(){ctx.clearMarkers();}
 function go(id) {
   const d=DESTINATIONS.find(item=>item.id===id);if(!d)return;
   stopRotation(false);
   if(!attached){ctx.unavailable();return;}
   clearMarkers();
   const map=ctx.map();
   const camera=map.cameraForBounds(d.bounds,{padding:0,bearing:0});
   // Keep the existing map padding, which already accounts for the side panel.
   if(camera) {
     map.flyTo({center:camera.center,zoom:Math.min(19,camera.zoom),bearing:0,pitch:0,padding:ctx.padding(),duration:ctx.reducedMotion?0:1800,essential:false});
   } else {
     map.fitBounds(d.bounds,{padding:0,bearing:0,duration:ctx.reducedMotion?0:1800,essential:false});
   }
   ctx.closeMobile();
 }
 function resetPresentation() {
   stopRotation(false);
   Object.assign(state,{presentation:true,basemap:SATELLITE.id,lighting:'now',clouds:true,atmosphere:true});
   if(ctx.projection()!=='globe')ctx.setProjection('globe');
   changed();
   if(attached){clearMarkers();ctx.map().flyTo({center:[20,30],zoom:ctx.mobile()?.8:1.28,bearing:0,pitch:0,padding:ctx.padding(),duration:ctx.reducedMotion?0:1200,essential:false});}
   ctx.closeMobile();
 }
 function stopRotation(update=true) {
   const was=rotating;rotating=false;rotationToken++;
   if(rotationFrame)cancelAnimationFrame(rotationFrame);
   rotationFrame=0;lastFrame=0;
   if(was) {
     pressed(rotate,false);rotate.textContent=t('rotate');
     if(attached)ctx.writeHash();
   } else if(update&&rotate) {rotate.textContent=t('rotate');}
 }
 function startRotation() {
   if(!attached||!state.presentation||rotating)return;
   const map=ctx.map();
   if(map.getZoom()>4.5) {
     map.flyTo({center:map.getCenter(),zoom:1.5,bearing:0,pitch:0,duration:ctx.reducedMotion?0:1000,essential:false});
     rotating=true;
   } else rotating=true;
   const token=++rotationToken;
   const begin=()=>{
     if(!rotating||token!==rotationToken)return;
     lastFrame=0;
     rotationFrame=requestAnimationFrame(step);
   };
   if(map.isMoving())map.once('moveend',begin);else begin();
   pressed(rotate,true);rotate.textContent=t('pause');
   // Let the user see the rotating globe on a phone.
   ctx.closeMobile();
 }
 function step(now) {
   rotationFrame=0;
   if(!rotating||!attached)return;
   if(document.hidden){stopRotation();return;}
   const map=ctx.map();
   const dt=lastFrame?Math.min(100,now-lastFrame):0;lastFrame=now;
   const c=map.getCenter().wrap();
   selfRotation=true;
   try {map.jumpTo({center:[wrapLongitude(c.lng+dt*.004),c.lat]});}
   finally {selfRotation=false;}
   rotationFrame=requestAnimationFrame(step);
 }
 function attach() {
   const map=ctx.map();attached=true;
   map.on('error',e=>{if(e.sourceId===SAT&&state.basemap===SATELLITE.id){failed=true;renderSatelliteStatus();}});
   map.on('sourcedata',e=>{
     if(e.sourceId===SAT&&e.tile?.state==='loaded'&&!loaded){loaded=true;renderSatelliteStatus();}
   });
   map.on('zoom',renderSatelliteStatus);
   map.on('moveend',()=>{
     if(state.presentation&&state.lighting==='cycle'&&!cycleTimer) {
       cycleTimer=setTimeout(()=>{cycleTimer=0;updateLighting();},selfRotation?700:180);
     }
   });
   const container=map.getCanvasContainer();
   for(const event of ['pointerdown','wheel','touchstart'])container.addEventListener(event,()=>stopRotation(),{passive:true});
   map.getCanvas().addEventListener('keydown',()=>stopRotation());
   map.on('movestart',e=>{
     if(rotating&&!selfRotation&&e.originalEvent)stopRotation();
   });
   document.addEventListener('click',e=>{
     const target=e.target instanceof Element?e.target:null;
     if(target?.closest('#home-tool,#greece-tool,#north-tool,#zoom-in,#zoom-out,#search-tool,.destination-button,.search-result,.activity-item'))stopRotation();
   },true);
   document.addEventListener('visibilitychange',()=>{if(document.hidden)stopRotation();else if(state.presentation&&state.lighting==='now')updateLighting();});
   window.addEventListener('pagehide',()=>stopRotation());
   document.addEventListener('atlas-language',render);
   setInterval(()=>{if(!document.hidden&&state.presentation&&state.lighting==='now')updateLighting();},60000);
   apply();render();
 }
 render();
 return {
   attach,applySky,applyLabels,render,stopRotation,go,
   isRotating:()=>rotating,
   isSelfRotation:()=>selfRotation,
   writeHash:p=>writePresentationHash(p,state),
   projectionChanged:value=>{if(value==='mercator'&&state.presentation)setPresentation(false);else if(attached)applySky();},
   satelliteBefore:()=>attached&&ctx.map().getLayer(SAT)?SAT:undefined
 };
}
