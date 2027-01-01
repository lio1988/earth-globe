// How the city sources look on the map: congestion lines, aircraft, cameras and places.
// Each add…Layers function adds its layers for one GeoJSON source and returns the
// layer that answers to a click. No data and no application state in here.
// city-canvas.js draws the same things where there is no WebGL, from the sizes
// and icons below.
import { TRAFFIC_COLORS } from './traffic.js';

const INK = '#071a29';
export const CAMERA_BLUE = '#7fe3ff';
export const PLANE_COLORS = Object.freeze({ air: '#ffd45e', ground: '#a9bccb' });
/** Pixel sizes of the icons before scaling. */
export const ICON = Object.freeze({ plane: 30, camera: 32, beam: 120, place: 26 });
/** [zoom, value] pairs, shared by both renderers. */
export const SCALE = Object.freeze({
  plane: [[5, .5], [9, .85], [14, 1.15]], camera: [[4, .55], [11, .8], [14, 1.05]], beam: [[12, .5], [16, 1.25]], place: [[13, .78], [16, 1]],
});
/** Points of interest: [colour, drawing on a 24 by 24 grid]. */
export const PLACE_ICONS = Object.freeze({
  monument: ['#ffcf8a', 'M4 20h16M6 17v-7M10 17v-7M14 17v-7M18 17v-7M4 9.5l8-5 8 5z'],
  museum: ['#d9bdff', 'M4 5h16v14H4zM7 16l4-5 3 3 2-2 2 4'],
  stage: ['#ffa8d0', 'M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-5 0a2.5 2.5 0 1 1 5 0M19 16a2.5 2.5 0 1 1-5 0a2.5 2.5 0 1 1 5 0'],
  metro: ['#a9c4ff', 'M4 19V6l8 9 8-9v13'],
  station: ['#a9c4ff', 'M6 4h12v12H6zM6 10h12M8.5 16L6 20.5M15.5 16l2.5 4.5'],
  airport: ['#a9c4ff', 'M12 2.5v19M12 9l-9 5.5M12 9l9 5.5M12 18.5l-4 3M12 18.5l4 3'],
  hospital: ['#ff9d95', 'M12 5v14M5 12h14'],
  learning: ['#f2e58f', 'M2 10l10-5 10 5-10 5zM6 12.5V17c3 2.5 9 2.5 12 0v-4.5'],
  market: ['#ffb37a', 'M4 9l2-5h12l2 5zM5.5 9v11h13V9M10 20v-6h4v6'],
  green: ['#9be4a6', 'M12 21v-7M12 3l5.5 7h-3l3.5 4H6l3.5-4h-3z'],
  sport: ['#9be4a6', 'M3 12a9 5.5 0 1 0 18 0a9 5.5 0 1 0-18 0M8 12a4 2 0 1 0 8 0a4 2 0 1 0-8 0'],
});
/** Road lines: [zoom, width of the smallest road, extra width per road rank] and [zoom, sideways shift of a two-way road]. */
export const ROAD = Object.freeze({
  base: 1.5, width: [[10, .7, .35], [13, 1.5, .6], [18, 7, 2.2]], side: [[11, .8], [14, 2.4], [18, 8]],
});

/** Draw a small icon once, sharp on high-density screens. */
function icon(map, name, size, draw) {
  if (map.hasImage(name)) return;
  const ratio = 3, canvas = document.createElement('canvas');
  canvas.width = canvas.height = size * ratio;
  const context = canvas.getContext('2d');
  context.scale(ratio, ratio);
  context.lineJoin = context.lineCap = 'round';
  draw(context, size);
  map.addImage(name, context.getImageData(0, 0, size * ratio, size * ratio), { pixelRatio: ratio });
}

let shape = null;
export const plane = color => (context, size) => {
  shape ??= new Path2D('M12 1.6c.9 0 1.5 1.2 1.5 2.9v4.2l8 5v2.1l-8-2.5v4.9l2.3 1.8v1.7L12 20.6l-3.8 1.1V20l2.3-1.8v-4.9l-8 2.5v-2.1l8-5V4.5c0-1.7.6-2.9 1.5-2.9Z');
  context.scale(size / 24, size / 24);
  context.strokeStyle = INK; context.lineWidth = 2; context.stroke(shape);
  context.fillStyle = color; context.fill(shape);
};

export const camera = live => (context, size) => {
  const c = size / 2;
  context.beginPath(); context.arc(c, c, 12.5, 0, 7); context.fillStyle = INK; context.fill();
  context.lineWidth = 2; context.strokeStyle = CAMERA_BLUE; context.stroke();
  context.fillStyle = '#f3fbff';
  context.beginPath(); context.roundRect(c - 7, c - 4.5, 9, 9, 2); context.fill();
  context.beginPath(); context.moveTo(c + 3, c - .8); context.lineTo(c + 7.2, c - 3.8); context.lineTo(c + 7.2, c + 3.8); context.lineTo(c + 3, c + .8); context.fill();
  if (live) {
    context.beginPath(); context.arc(c + 9.5, c - 9.5, 4.2, 0, 7); context.fillStyle = '#ff4d5e'; context.fill();
    context.lineWidth = 1.5; context.strokeStyle = INK; context.stroke();
  }
};

/** The direction a camera looks at, as a soft beam pointing north before rotation. */
export function beam(context, size) {
  const c = size / 2, light = context.createRadialGradient(c, c, 8, c, c, c);
  light.addColorStop(0, 'rgba(127,227,255,.62)'); light.addColorStop(1, 'rgba(127,227,255,0)');
  context.fillStyle = light;
  context.beginPath(); context.moveTo(c, c); context.arc(c, c, c, -Math.PI / 2 - .48, -Math.PI / 2 + .48); context.fill();
}

const drawings = new Map();
/** A square tile, so that it cannot be taken for a camera. */
export const place = name => (context, size) => {
  const [color, path] = PLACE_ICONS[name], scale = (size - 11) / 24;
  if (!drawings.has(name)) drawings.set(name, new Path2D(path));
  context.beginPath(); context.roundRect(1.5, 1.5, size - 3, size - 3, 7);
  context.fillStyle = INK; context.fill();
  context.lineWidth = 1.5; context.strokeStyle = color; context.stroke();
  context.translate(5.5, 5.5); context.scale(scale, scale);
  context.lineWidth = 1.7 / scale; context.stroke(drawings.get(name));
};

const flat = { 'icon-rotation-alignment': 'map', 'icon-pitch-alignment': 'map', 'icon-allow-overlap': true, 'icon-ignore-placement': true };
const byZoom = stops => ['interpolate', ['linear'], ['zoom'], ...stops.flat()];

export function addTrafficLayers(map, source) {
  const level = ['get', 'level'], rank = ['get', 'rank'];
  const color = ['match', level, 3, TRAFFIC_COLORS[3], 2, TRAFFIC_COLORS[2], TRAFFIC_COLORS[1]];
  const curve = ['interpolate', ['exponential', ROAD.base], ['zoom']];
  const width = (scale, extra = 0) => [...curve, ...ROAD.width.flatMap(([zoom, least, step]) => [zoom, ['+', extra, ['*', scale, ['+', least, ['*', step, rank]]]]])];
  // Two-way roads: each direction on its own right-hand side.
  const offset = [...curve, ...ROAD.side.flatMap(([zoom, shift]) => [zoom, ['case', ['==', ['get', 'oneway'], 1], 0, shift]])];
  const line = { 'line-cap': 'round', 'line-join': 'round', 'line-sort-key': level };
  map.addLayer({ id: `${source}-glow`, type: 'line', source, minzoom: 9, filter: ['>=', level, 2], layout: line,
    paint: { 'line-color': color, 'line-width': width(2, 5), 'line-blur': 6, 'line-opacity': .42, 'line-offset': offset } });
  map.addLayer({ id: `${source}-lines`, type: 'line', source, minzoom: 9, layout: line,
    paint: { 'line-color': color, 'line-width': width(1), 'line-opacity': ['match', level, 1, .72, 1], 'line-offset': offset } });
  // Thin lines are hard to hit with a finger.
  map.addLayer({ id: `${source}-hit`, type: 'line', source, minzoom: 11, layout: line, paint: { 'line-width': width(1, 12), 'line-opacity': 0, 'line-offset': offset } });
  return `${source}-hit`;
}

export function addAircraftLayers(map, source) {
  icon(map, 'atlas-plane', ICON.plane, plane(PLANE_COLORS.air));
  icon(map, 'atlas-plane-ground', ICON.plane, plane(PLANE_COLORS.ground));
  map.addLayer({ id: `${source}-planes`, type: 'symbol', source, layout: { ...flat,
    'icon-image': ['case', ['get', 'ground'], 'atlas-plane-ground', 'atlas-plane'], 'icon-rotate': ['get', 'track'],
    'icon-size': byZoom(SCALE.plane) } });
  return `${source}-planes`;
}

export function addCameraLayers(map, source) {
  icon(map, 'atlas-camera', ICON.camera, camera(false));
  icon(map, 'atlas-camera-live', ICON.camera, camera(true));
  icon(map, 'atlas-beam', ICON.beam, beam);
  map.addLayer({ id: `${source}-beams`, type: 'symbol', source, minzoom: SCALE.beam[0][0], filter: ['==', ['typeof', ['get', 'heading']], 'number'],
    layout: { ...flat, 'icon-image': 'atlas-beam', 'icon-rotate': ['get', 'heading'], 'icon-size': byZoom(SCALE.beam) } });
  map.addLayer({ id: `${source}-selected`, type: 'circle', source, filter: ['==', ['get', 'id'], ''],
    paint: { 'circle-radius': 21, 'circle-color': CAMERA_BLUE, 'circle-opacity': .28, 'circle-stroke-width': 2, 'circle-stroke-color': CAMERA_BLUE } });
  map.addLayer({ id: `${source}-pins`, type: 'symbol', source, layout: {
    'icon-image': ['case', ['get', 'live'], 'atlas-camera-live', 'atlas-camera'], 'icon-allow-overlap': true, 'icon-ignore-placement': true,
    'symbol-sort-key': ['case', ['get', 'live'], 1, 0], // live video on top of a neighbour
    'icon-size': byZoom(SCALE.camera) } });
  return `${source}-pins`;
}

export function addPlaceLayers(map, source) {
  for (const name of Object.keys(PLACE_ICONS)) icon(map, `atlas-place-${name}`, ICON.place, place(name));
  // Each place carries the zoom from which there is room for it: places.js. Street names make way.
  map.addLayer({ id: `${source}-pins`, type: 'symbol', source, minzoom: SCALE.place[0][0], filter: ['>=', ['zoom'], ['get', 'from']], layout: {
    'icon-image': ['concat', 'atlas-place-', ['get', 'icon']], 'icon-allow-overlap': true, 'symbol-sort-key': ['get', 'fame'], 'icon-size': byZoom(SCALE.place) } });
  return `${source}-pins`;
}

/** Highlight one camera, or none with an empty id, on either renderer. */
export function selectCamera(map, source, id = '') {
  if (map.getLayer(`${source}-selected`)) map.setFilter(`${source}-selected`, ['==', ['get', 'id'], id]);
  else map.setLayoutProperty(`${source}-canvas`, 'selected', id);
}
