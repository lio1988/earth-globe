import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { qualityKey, qualityOf } from '../quality.js';
import { currentAircraft } from '../gateway/live.js';
import { parseAircraft } from '../aircraft.js';
import { parseEarthquakes } from '../data.js';

const app = await readFile(new URL('../app.js', import.meta.url), 'utf8');
const NOON = Date.UTC(2027, 0, 1, 10, 20);

test('every layer of the app says what kind of data it holds, in both languages', () => {
  const layers = [...app.matchAll(/^  \['(\w+)', \{id:'(\w+)'/gm)].map(([, key, id]) => { assert.equal(key, id); return id; });
  assert.ok(layers.length >= 10, 'the layers could not be read from app.js');
  const named = [...app.matchAll(/qualityOf\('(\w+)'/g)].map(([, id]) => id);
  assert.ok(named.includes('heights') && named.includes('aerial'));
  for (const id of [...layers, ...named]) {
    const greek = qualityOf(id, 'el'), english = qualityOf(id, 'en');
    assert.notEqual(greek.kind, 'unstated', `${id} has no line in quality.js`);
    assert.equal(greek.kind, english.kind);
    assert.ok(greek.note && english.note && greek.note !== english.note && greek.word !== english.word, id);
  }
});

test('models, orbits and vehicle counts are estimates; only what was measured or photographed is observed', () => {
  const kinds = ids => ids.map(id => qualityOf(id).kind);
  assert.deepEqual(kinds(['traffic', 'wind', 'rain', 'waves', 'weather', 'iss', 'heights', 'sun']), Array(8).fill('estimated'));
  assert.deepEqual(kinds(['cameras', 'aircraft', 'quakes', 'mosaic', 'scene', 'archive', 'aerial']), Array(7).fill('observed'));
  assert.deepEqual(kinds(['places', 'natural', 'streets']), Array(3).fill('recorded'));
  assert.deepEqual(qualityKey('el').map(entry => entry.word), ['παρατήρηση', 'εκτίμηση', 'καταγραφή']);
  assert.ok(qualityKey('en').every(entry => entry.note));
});

test('a source without a line, such as a visitor\'s own GeoJSON, is never given a kind', () => {
  for (const id of ['', 'my-points', 'constructor', undefined]) assert.equal(qualityOf(id).kind, 'unstated');
  assert.equal(qualityOf('quakes', 'el', 'something-new').kind, 'observed', 'an unknown detail falls back to its layer');
  assert.match(qualityOf('', 'en').note, /does not say/);
});

test('an aircraft position is observed only when the aircraft sent it', () => {
  const types = ['adsb_icao', 'adsb_icao_nt', 'adsr_icao', 'adsc', 'mlat', 'tisb_trackfile', 'other', undefined];
  const ac = types.map((type, index) => ({ hex: `4692d${index}`, lat: 40.6, lon: 22.9, alt_baro: 3000, seen_pos: 2, type }));
  const aircraft = currentAircraft({ now: NOON, ac }, NOON);
  assert.deepEqual(aircraft.map(plane => plane.position), ['sent', 'sent', 'sent', 'sent', 'calculated', 'calculated', 'unknown', 'unknown']);
  const features = parseAircraft({ aircraft: [...aircraft, { ...aircraft[0], position: undefined }] });
  assert.deepEqual(features.map(({ properties }) => qualityOf('aircraft', 'el', properties.basis).kind),
    ['observed', 'observed', 'observed', 'observed', 'estimated', 'estimated', 'unstated', 'unstated', 'unstated']);
});

test('an earthquake says whether a human has reviewed it', () => {
  const quake = (id, status) => ({ type: 'Feature', id, geometry: { type: 'Point', coordinates: [22, 40, 8] }, properties: { mag: 4, time: NOON - 1000, place: 'x', status } });
  const { features } = parseEarthquakes({ type: 'FeatureCollection', features: [quake('a', 'automatic'), quake('b', 'reviewed'), quake('c')] }, NOON);
  const notes = Object.fromEntries(features.map(({ properties }) => [properties.id, qualityOf('quakes', 'en', properties.basis).note]));
  assert.match(notes.a, /not reviewed by a human/);
  assert.match(notes.b, /^from seismographs, reviewed by a human/);
  assert.equal(notes.c, qualityOf('quakes', 'en').note);
});
