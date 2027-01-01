import { nightGeometry, solarPosition } from './solar.js';
import { createEarthTexture, MERCATOR_LATITUDE_LIMIT } from './earth-texture.js';

// NASA assets are bundled locally; see assets/README.md for their provenance.
// A single CanvasSource keeps the original MapLibre map, data and interactions.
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
  athens: { bounds: [[23.61, 37.90], [23.88, 38.09]], maxZoom: 12.5 }
});

export function presentationOptions(value = {}) {
  return {
    basemap: value.basemap === 'satellite' ? 'satellite' : 'map',
    lighting: ['day', 'night', 'live'].includes(value.lighting) ? value.lighting : 'day',
    atmosphere: value.atmosphere !== false
  };
}

const empty = () => ({ type: 'FeatureCollection', features: [] });
const SHADE = 'atlas-solar';
const BANDS = [[0, .14], [-6, .17], [-12, .19], [-18, .24], [90, .64]];
const fade = (start, end) => ['interpolate', ['linear'], ['zoom'], NASA_IMAGERY.regionalStart, start, NASA_IMAGERY.regionalEnd, end];

/** One map instance; on-demand imagery; one minute timer for current-time light. */
export function createPresentation(map, {
  initial = {}, onChange = () => {}, now = () => new Date(), loadTexture = createEarthTexture
} = {}) {
  let options = presentationOptions(initial);
  let theme = { dark: false, projection: 'globe', labels: true };
  let globalStatus = 'idle';
  let regionalStatus = 'idle';
  let fallback = false;
  let texture = null;
  let textureRequest = null;
  let textureKey = '';
  let canvasPause = null;
  let sun = null;
  let hasRegionalImagery = false;
  let failures = 0;
  let visible = true;
  let disposed = false;
  let timer = null;
  let watchdog = null;
  let shadeKey = '';
  const wantsRegional = () => map.getZoom() >= NASA_IMAGERY.regionalStart;
  let regionalView = wantsRegional();
  const state = () => ({
    ...options, globalStatus, regionalStatus,
    imageryStatus: fallback ? 'error' : options.basemap === 'map' ? 'idle' : (wantsRegional() ? regionalStatus : globalStatus),
    solarTime: sun?.timestamp ?? null
  });
  const notify = () => { if (!disposed) onChange(state()); };
  const clearWatchdog = () => { clearTimeout(watchdog); watchdog = null; };

  function stopCanvas() {
    if (canvasPause) map.off('render', canvasPause);
    canvasPause = null;
    map.getSource(NASA_IMAGERY.id)?.pause();
  }

  function uploadCanvas() {
    const source = map.getSource(NASA_IMAGERY.id);
    if (!source || disposed || !visible || options.basemap !== 'satellite') return;
    stopCanvas();
    // In MapLibre 5.6.1 a static canvas requires play() to upload changed pixels.
    // Pause on the next render: do not leave a perpetual animation loop running.
    canvasPause = () => { source.pause(); canvasPause = null; };
    map.once('render', canvasPause);
    source.play();
  }

  function renderGlobal(force = false) {
    if (!texture || !visible || options.basemap !== 'satellite') return;
    const key = options.lighting === 'live' ? `live:${Math.floor((sun?.timestamp ?? 0) / 60000)}` : options.lighting;
    if (key !== textureKey) {
      texture.render(options.lighting, sun);
      textureKey = key;
      force = true;
    }
    if (force) uploadCanvas();
  }

  function addGlobal() {
    if (!texture || map.getSource(NASA_IMAGERY.id)) return;
    const limit = MERCATOR_LATITUDE_LIMIT;
    map.addSource(NASA_IMAGERY.id, {
      type: 'canvas', canvas: texture.canvas, animate: false,
      coordinates: [[-180, limit], [180, limit], [180, -limit], [-180, -limit]]
    });
    map.addLayer({ id: NASA_IMAGERY.id, type: 'raster', source: NASA_IMAGERY.id,
      layout: { visibility: 'none' }, paint: { 'raster-fade-duration': 0 }
    }, 'world-place-labels');
  }

  function addRegional() {
    if (map.getSource(SATELLITE.id)) return;
    map.addSource(SATELLITE.id, {
      type: 'raster', tiles: [SATELLITE.tiles], tileSize: 256,
      minzoom: 2, maxzoom: SATELLITE.maxzoom, attribution: SATELLITE.attribution
    });
    map.addLayer({ id: SATELLITE.id, type: 'raster', source: SATELLITE.id,
      minzoom: NASA_IMAGERY.regionalStart, layout: { visibility: 'none' },
      paint: { 'raster-fade-duration': 150 }
    }, 'atlas-streets');
  }

  function paintShading() {
    for (const [altitude, opacity] of BANDS) {
      // Shade the regional/map layers below NASA. The canvas already contains
      // its own day/night blend, so it must remain above this geographic shade.
      map.setPaintProperty(`${SHADE}-${altitude}`, 'fill-opacity', opacity);
    }
    if (map.getLayer(SATELLITE.id)) map.setPaintProperty(SATELLITE.id, 'raster-opacity', 1);
    if (map.getLayer(NASA_IMAGERY.id)) {
      // Keep the overview until some closeup imagery has actually loaded.
      const regionalReady = regionalStatus === 'ready' || regionalStatus === 'partial';
      map.setPaintProperty(NASA_IMAGERY.id, 'raster-opacity', regionalReady ? fade(1, 0) : 1);
    }
  }

  function syncLayers() {
    const satellite = options.basemap === 'satellite';
    if (satellite) {
      addGlobal();
      if (wantsRegional()) {
        addRegional();
        if (regionalStatus === 'idle') regionalStatus = 'loading';
      }
    }
    if (map.getLayer(NASA_IMAGERY.id)) map.setLayoutProperty(NASA_IMAGERY.id, 'visibility', satellite ? 'visible' : 'none');
    if (map.getLayer(SATELLITE.id)) map.setLayoutProperty(SATELLITE.id, 'visibility', satellite && wantsRegional() ? 'visible' : 'none');
    map.setLayoutProperty('atlas-streets', 'visibility', satellite ? 'none' : 'visible');
    if (!satellite) stopCanvas();
    paintShading();
  }

  function useFallbackIfNeeded() {
    if (options.basemap !== 'satellite') return;
    const activeStatus = wantsRegional() ? regionalStatus : globalStatus;
    if (activeStatus === 'error') { options.basemap = 'map'; fallback = true; }
  }

  function failRegional() {
    clearWatchdog();
    if (disposed || options.basemap !== 'satellite' || !wantsRegional()) return;
    regionalStatus = hasRegionalImagery ? 'partial' : 'error';
    useFallbackIfNeeded(); syncLayers(); paintSkyAndLabels(); notify();
  }

  function syncWatchdog() {
    clearWatchdog();
    if (visible && options.basemap === 'satellite' && wantsRegional() && regionalStatus === 'loading') {
      // Public endpoint: no automatic retry loop. Retry remains an explicit action.
      watchdog = setTimeout(failRegional, 15000);
    }
  }

  function startGlobal() {
    if (globalStatus !== 'idle') return;
    globalStatus = 'loading';
    const controller = new AbortController();
    textureRequest = controller;
    Promise.resolve().then(() => loadTexture({
      dayURL: new URL(NASA_IMAGERY.dayURL, import.meta.url).href,
      nightURL: new URL(NASA_IMAGERY.nightURL, import.meta.url).href,
      size: 1024, signal: controller.signal
    })).then(result => {
      if (disposed || controller.signal.aborted) return;
      texture = result; textureKey = ''; globalStatus = 'ready'; textureRequest = null;
      syncLayers(); renderGlobal(true); notify();
    }).catch(() => {
      if (disposed || controller.signal.aborted) return;
      texture = null; globalStatus = 'error'; textureRequest = null;
      stopCanvas();
      if (map.getLayer(NASA_IMAGERY.id)) map.removeLayer(NASA_IMAGERY.id);
      if (map.getSource(NASA_IMAGERY.id)) map.removeSource(NASA_IMAGERY.id);
      useFallbackIfNeeded(); syncLayers(); syncWatchdog(); paintSkyAndLabels(); notify();
    });
  }

  function updateSun(force = false) {
    const date = now();
    const key = options.lighting === 'live' ? `live:${Math.floor(date.getTime() / 60000)}` : options.lighting;
    if (!force && shadeKey === key) return;
    shadeKey = key;
    sun = options.lighting === 'live' ? solarPosition(date) : null;
    const geometry = options.lighting === 'day' ? empty()
      : options.lighting === 'night' ? nightGeometry({ longitude: 0, latitude: 0 }, { bands: [90] })
        : nightGeometry(sun);
    map.getSource(SHADE).setData(geometry);
    renderGlobal(); notify();
  }

  function syncTimer() {
    clearInterval(timer); timer = null;
    if (!disposed && visible && options.lighting === 'live') {
      updateSun();
      timer = setInterval(() => updateSun(), 60000);
    }
  }

  function paintSkyAndLabels() {
    const satellite = options.basemap === 'satellite';
    const dim = theme.dark || satellite || options.lighting !== 'day';
    map.setSky({
      'sky-color': dim ? '#0c182b' : '#f6f7f3',
      'horizon-color': options.atmosphere ? '#8fc5f3' : (dim ? '#0c182b' : '#f6f7f3'),
      'fog-color': dim ? '#153046' : '#e5eef4',
      'sky-horizon-blend': options.atmosphere ? .65 : 0,
      'horizon-fog-blend': options.atmosphere ? .55 : 0,
      'fog-ground-blend': options.atmosphere ? .15 : 0,
      'atmosphere-blend': options.atmosphere && theme.projection === 'globe'
        ? ['interpolate', ['linear'], ['zoom'], 0, .95, 3, .95, 5, 0] : 0
    });
    if (map.getLayer('world-place-labels')) {
      map.setLayoutProperty('world-place-labels', 'visibility', theme.labels ? 'visible' : 'none');
      map.setPaintProperty('world-place-labels', 'text-color', satellite || options.lighting !== 'day' ? '#f6f7ee' : theme.dark ? '#bdc9bd' : '#536b5e');
      map.setPaintProperty('world-place-labels', 'text-halo-color', satellite || options.lighting !== 'day' ? '#172c35' : theme.dark ? '#405049' : '#e9ecdf');
    }
  }

  const onSource = event => {
    if (disposed || event.sourceId !== SATELLITE.id) return;
    if (event.tile?.state === 'loaded') {
      hasRegionalImagery = true; clearWatchdog();
      const next = failures ? 'partial' : 'ready';
      if (next !== regionalStatus) { regionalStatus = next; paintShading(); notify(); }
    }
  };
  const onError = event => {
    if (disposed || options.basemap !== 'satellite' || !wantsRegional() || event.sourceId !== SATELLITE.id) return;
    failures += 1;
    if (hasRegionalImagery) { regionalStatus = 'partial'; notify(); }
    else if (failures >= 3) failRegional();
  };
  const onZoom = () => {
    if (disposed || regionalView === wantsRegional()) return;
    regionalView = wantsRegional();
    useFallbackIfNeeded(); syncLayers(); syncWatchdog(); paintSkyAndLabels(); renderGlobal(true); notify();
  };

  map.addSource(SHADE, { type: 'geojson', data: empty(), tolerance: .1 });
  for (const [altitude, opacity] of BANDS) map.addLayer({
    id: `${SHADE}-${altitude}`, type: 'fill', source: SHADE,
    filter: ['==', ['get', 'altitude'], altitude],
    paint: { 'fill-color': '#07142d', 'fill-opacity': opacity, 'fill-antialias': false }
  }, 'world-place-labels');
  map.on('sourcedata', onSource); map.on('error', onError); map.on('zoom', onZoom);

  const api = {
    getState: state,
    setOptions(next) {
      if (disposed) return;
      if (next.basemap) fallback = false;
      options = presentationOptions({ ...options, ...next });
      if (options.basemap === 'satellite') startGlobal();
      useFallbackIfNeeded();
      syncLayers(); paintSkyAndLabels(); updateSun(); renderGlobal(true); syncTimer(); syncWatchdog(); notify();
    },
    setTheme(next) { if (!disposed) { theme = { ...theme, ...next }; paintSkyAndLabels(); } },
    setVisible(value) {
      if (disposed || visible === Boolean(value)) return;
      visible = Boolean(value);
      if (!visible) stopCanvas();
      syncWatchdog(); syncTimer();
      if (visible) renderGlobal(true);
    },
    retryImagery() {
      if (disposed) return;
      clearWatchdog();
      if (globalStatus === 'error') globalStatus = 'idle';
      if (regionalStatus === 'error' || regionalStatus === 'partial') {
        if (map.getLayer(SATELLITE.id)) map.removeLayer(SATELLITE.id);
        if (map.getSource(SATELLITE.id)) map.removeSource(SATELLITE.id);
        regionalStatus = 'idle'; hasRegionalImagery = false; failures = 0;
      }
      api.setOptions({ basemap: 'satellite' });
    },
    destroy() {
      if (disposed) return;
      disposed = true; clearInterval(timer); clearWatchdog(); stopCanvas(); textureRequest?.abort();
      map.off('sourcedata', onSource); map.off('error', onError); map.off('zoom', onZoom);
    }
  };
  api.setOptions(options);
  return api;
}
