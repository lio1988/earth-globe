// How the city sources look on the map: congestion lines, aircraft and cameras.
// Each function adds its layers for one GeoJSON source and returns the layer
// that answers to a click. No data and no application state in here.
import { TRAFFIC_COLORS } from './traffic.js';

const INK = '#071a29';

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

const PLANE = new Path2D('M12 1.6c.9 0 1.5 1.2 1.5 2.9v4.2l8 5v2.1l-8-2.5v4.9l2.3 1.8v1.7L12 20.6l-3.8 1.1V20l2.3-1.8v-4.9l-8 2.5v-2.1l8-5V4.5c0-1.7.6-2.9 1.5-2.9Z');
function plane(color) {
  return (context, size) => {
    context.scale(size / 24, size / 24);
    context.strokeStyle = INK; context.lineWidth = 2; context.stroke(PLANE);
    context.fillStyle = color; context.fill(PLANE);
  };
}

function camera(live) {
  return (context, size) => {
    const c = size / 2;
    context.beginPath(); context.arc(c, c, 12.5, 0, 7); context.fillStyle = INK; context.fill();
    context.lineWidth = 2; context.strokeStyle = '#7fe3ff'; context.stroke();
    context.fillStyle = '#f3fbff';
    context.beginPath(); context.roundRect(c - 7, c - 4.5, 9, 9, 2); context.fill();
    context.beginPath(); context.moveTo(c + 3, c - .8); context.lineTo(c + 7.2, c - 3.8); context.lineTo(c + 7.2, c + 3.8); context.lineTo(c + 3, c + .8); context.fill();
    if (live) {
      context.beginPath(); context.arc(c + 9.5, c - 9.5, 4.2, 0, 7); context.fillStyle = '#ff4d5e'; context.fill();
      context.lineWidth = 1.5; context.strokeStyle = INK; context.stroke();
    }
  };
}

/** The direction a camera looks at, as a soft beam pointing north before rotation. */
function beam(context, size) {
  const c = size / 2, light = context.createRadialGradient(c, c, 8, c, c, c);
  light.addColorStop(0, 'rgba(127,227,255,.62)'); light.addColorStop(1, 'rgba(127,227,255,0)');
  context.fillStyle = light;
  context.beginPath(); context.moveTo(c, c); context.arc(c, c, c, -Math.PI / 2 - .48, -Math.PI / 2 + .48); context.fill();
}

const flat = { 'icon-rotation-alignment': 'map', 'icon-pitch-alignment': 'map', 'icon-allow-overlap': true, 'icon-ignore-placement': true };

export function addTrafficLayers(map, source) {
  const level = ['get', 'level'], rank = ['get', 'rank'];
  const color = ['match', level, 3, TRAFFIC_COLORS[3], 2, TRAFFIC_COLORS[2], TRAFFIC_COLORS[1]];
  const width = (scale, extra = 0) => ['interpolate', ['exponential', 1.5], ['zoom'],
    10, ['+', extra, ['*', scale, ['+', .7, ['*', .35, rank]]]], 13, ['+', extra, ['*', scale, ['+', 1.5, ['*', .6, rank]]]],
    18, ['+', extra, ['*', scale, ['+', 7, ['*', 2.2, rank]]]]];
  // Two-way roads: each direction on its own right-hand side.
  const side = (one, two) => ['case', ['==', ['get', 'oneway'], 1], one, two];
  const offset = ['interpolate', ['exponential', 1.5], ['zoom'], 11, side(0, .8), 14, side(0, 2.4), 18, side(0, 8)];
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
  icon(map, 'atlas-plane', 30, plane('#ffd45e'));
  icon(map, 'atlas-plane-ground', 30, plane('#a9bccb'));
  map.addLayer({ id: `${source}-planes`, type: 'symbol', source, layout: { ...flat,
    'icon-image': ['case', ['get', 'ground'], 'atlas-plane-ground', 'atlas-plane'], 'icon-rotate': ['get', 'track'],
    'icon-size': ['interpolate', ['linear'], ['zoom'], 5, .5, 9, .85, 14, 1.15] } });
  return `${source}-planes`;
}

export function addCameraLayers(map, source) {
  icon(map, 'atlas-camera', 32, camera(false));
  icon(map, 'atlas-camera-live', 32, camera(true));
  icon(map, 'atlas-beam', 120, beam);
  map.addLayer({ id: `${source}-beams`, type: 'symbol', source, minzoom: 12, filter: ['==', ['typeof', ['get', 'heading']], 'number'],
    layout: { ...flat, 'icon-image': 'atlas-beam', 'icon-rotate': ['get', 'heading'], 'icon-size': ['interpolate', ['linear'], ['zoom'], 12, .5, 16, 1.25] } });
  map.addLayer({ id: `${source}-selected`, type: 'circle', source, filter: ['==', ['get', 'id'], ''],
    paint: { 'circle-radius': 21, 'circle-color': '#7fe3ff', 'circle-opacity': .28, 'circle-stroke-width': 2, 'circle-stroke-color': '#7fe3ff' } });
  map.addLayer({ id: `${source}-pins`, type: 'symbol', source, layout: {
    'icon-image': ['case', ['get', 'live'], 'atlas-camera-live', 'atlas-camera'], 'icon-allow-overlap': true, 'icon-ignore-placement': true,
    'symbol-sort-key': ['case', ['get', 'live'], 1, 0], // live video on top of a neighbour
    'icon-size': ['interpolate', ['linear'], ['zoom'], 4, .55, 11, .8, 14, 1.05] } });
  return `${source}-pins`;
}

export function selectCamera(map, source, id) {
  if (map.getLayer(`${source}-selected`)) map.setFilter(`${source}-selected`, ['==', ['get', 'id'], id || '']);
}
