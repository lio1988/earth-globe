import test from 'node:test';
import assert from 'node:assert/strict';
import { atZoom, paintAircraft, paintCameras, paintPlaces, paintTraffic, shiftLine } from '../city-canvas.js';
import { CanvasMap } from '../canvas-map.js';
import { TRAFFIC_COLORS } from '../traffic.js';

globalThis.Path2D ??= class { constructor(path) { this.path = path; } };
/** A 2D context that only remembers each call together with the style at that moment. */
function recorder() {
  const calls = [], style = {};
  const context = new Proxy(style, {
    get: (_, key) => key in style ? style[key] : (...values) => { calls.push({ call: key, values, ...style }); return { addColorStop() {} }; },
    set: (_, key, value) => { style[key] = value; return true; },
  });
  return { context, of: name => calls.filter(({ call }) => call === name) };
}
const project = place => place === 'behind the globe' ? null : { x: place[0], y: place[1] };
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} is not ${expected}`);

test('sizes between two zoom levels match MapLibre, linear and exponential', () => {
  const stops = [[10, 2], [14, 10]];
  assert.deepEqual([atZoom(stops, 3), atZoom(stops, 12), atZoom(stops, 20)], [2, 6, 10]);
  near(atZoom(stops, 12, 2), 2 + 8 * (2 ** 2 - 1) / (2 ** 4 - 1));
  near(atZoom([[1, 0], [2, 1], [3, 5]], 2), 1);
});

test('a two-way road is drawn on the right-hand side of its direction', () => {
  assert.deepEqual(shiftLine([{ x: 0, y: 0 }, { x: 10, y: 0 }], 3), [{ x: 0, y: 3 }, { x: 10, y: 3 }]); // east: south of it
  assert.deepEqual(shiftLine([{ x: 0, y: 10 }, { x: 0, y: 0 }], 3), [{ x: 3, y: 10 }, { x: 3, y: 0 }]); // north: east of it
  const line = [{ x: 1, y: 1 }, { x: 1, y: 1 }];
  assert.equal(shiftLine(line, 0), line);
  assert.deepEqual(shiftLine(line, 3), line); // no direction, no shift
});

const road = (level, coordinates = [[0, level * 20], [100, level * 20]]) => ({ properties: { level, rank: 2, oneway: 1 }, geometry: { coordinates } });

test('heavy traffic is drawn last and answers to a click first', () => {
  const { context, of } = recorder(), features = [road(3), road(1), road(2), road(3, [[0, 0], 'behind the globe'])];
  const areas = paintTraffic(context, { features, project, zoom: 13 });
  assert.deepEqual(of('stroke').map(call => call.strokeStyle), [1, 2, 2, 3, 3].map(level => TRAFFIC_COLORS[level]));
  assert.deepEqual(areas.map(area => area.feature.properties.level), [1, 2, 3]);
  assert.deepEqual(paintTraffic(recorder().context, { features, project, zoom: 10 }), []); // visible, but too thin to tap
  const far = recorder(); paintTraffic(far.context, { features, project, zoom: 8 });
  assert.equal(far.of('stroke').length, 0);
});

test('aircraft point where they fly and vanish behind the globe', () => {
  const { context, of } = recorder(), plane = (coordinates, track) => ({ properties: { track, ground: false }, geometry: { coordinates } });
  const areas = paintAircraft(context, { features: [plane([40, 50], 90), plane('behind the globe', 10)], project, zoom: 9 });
  assert.deepEqual(areas.map(({ x, y }) => [x, y]), [[40, 50]]);
  near(of('rotate')[0].values[0], Math.PI / 2);
});

test('live cameras lie on top, beams need a known direction, one camera is marked', () => {
  const camera = (id, live, heading) => ({ properties: { id, live, heading }, geometry: { coordinates: [10, 10] } });
  const features = [camera('a', true, 180), camera('b', false, null), camera('c', false, 90)];
  const close = recorder(), areas = paintCameras(close.context, { features, project, zoom: 14, selected: 'b' });
  assert.deepEqual(areas.map(area => area.feature.properties.id), ['b', 'c', 'a']);
  assert.equal(close.of('createRadialGradient').length, 2);
  assert.equal(close.of('arc').filter(call => call.values[2] === 21).length, 1);
  const far = recorder(); paintCameras(far.context, { features, project, zoom: 9 });
  assert.equal(far.of('createRadialGradient').length + far.of('arc').filter(call => call.values[2] === 21).length, 0);
});

test('places wait for their zoom level, and the best known one lies on top', () => {
  const spot = (id, from, fame, icon = 'museum') => ({ properties: { id, from, fame, icon }, geometry: { coordinates: [10, 10] } });
  const features = [spot('known', 13, 30), spot('small', 15, 1, 'metro'), spot('other', 13, 4)];
  const ids = zoom => paintPlaces(recorder().context, { features, project, zoom }).map(area => area.feature.properties.id);
  assert.deepEqual([ids(12.9), ids(14.99), ids(15)], [[], ['other', 'known'], ['small', 'other', 'known']]);
});

test('the Canvas map gives a click to the topmost visible city layer, with the place that was hit', () => {
  const events = {}, center = { lng: 22.95, lat: 40.63 }, answers = [];
  const canvas = { width: 400, height: 300, addEventListener: (name, handler) => { events[name] = handler; } };
  const map = Object.assign(Object.create(CanvasMap.prototype), {
    canvas, center, zoom: 15, globe: true, padding: { left: 0, right: 0, top: 0, bottom: 0 }, layers: [],
    events: new Map(), clicks: new Map(), sources: new Map(), redraw() {}, stop() {} });
  map.update(); map.controls();
  const add = (name, draw) => {
    map.addSource(name, { type: 'geojson', data: { type: 'FeatureCollection', features: [{ id: name }] } });
    map.addLayer({ id: `${name}-canvas`, type: 'canvas', source: name, draw });
    map.on('click', `${name}-canvas`, event => answers.push([event.features[0].id, event.lngLat]));
  };
  add('road', (_, { features: [feature] }) => [{ line: [{ x: 0, y: 150 }, { x: 400, y: 150 }], r: 2, feature }]);
  add('pin', (_, { features: [feature], project: place }) => [{ ...place([22.95, 40.63]), r: 10, feature }]);
  const click = (x, y) => { answers.length = 0; map.markers(recorder().context, map.transform); events.click({ offsetX: x, offsetY: y }); return answers[0]; };
  const [id, place] = click(200, 150);
  assert.equal(id, 'pin'); near(place.lng, 22.95); near(place.lat, 40.63);
  assert.equal(click(40, 157)[0], 'road');
  assert.equal(click(40, 160), undefined);
  map.setLayoutProperty('pin-canvas', 'visibility', 'none');
  assert.equal(click(200, 150)[0], 'road');
});
