import test from 'node:test';
import assert from 'node:assert/strict';
import { solarPosition, solarAltitude, nightGeometry } from '../solar.js';

const angularDifference = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

// Independent planar ray casting for the generated narrow GeoJSON polygons.
function inRing(longitude, latitude, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if ((yi > latitude) !== (yj > latitude)
      && longitude < (xj - xi) * (latitude - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function contains(feature, longitude, latitude) {
  return feature.geometry.coordinates.some(polygon => inRing(longitude, latitude, polygon[0]));
}

test('NOAA display approximation tracks equinox and both solstices', () => {
  const march = solarPosition(new Date('2026-03-20T12:00:00Z'));
  const june = solarPosition(new Date('2026-06-21T12:00:00Z'));
  const december = solarPosition(new Date('2026-12-21T12:00:00Z'));
  assert.ok(Math.abs(march.latitude) < 0.6, 'March equinox lies near the equator');
  assert.ok(march.longitude > 1 && march.longitude < 3, 'Equation of time offsets solar noon east of Greenwich in March');
  assert.ok(Math.abs(june.latitude - 23.44) < 0.2);
  assert.ok(Math.abs(december.latitude + 23.44) < 0.2);
});

test('solar noon moves west with UTC time, preserves leap days and wraps longitude', () => {
  const noon = solarPosition('2024-02-29T12:00:00Z');
  const later = solarPosition('2024-02-29T18:00:00Z');
  assert.ok(Math.abs(angularDifference(noon.longitude, later.longitude) - 90) < 0.1);
  for (const date of ['2024-02-29T00:00:00Z', '2026-12-31T23:59:59Z', '2027-01-01T00:00:00Z']) {
    const sun = solarPosition(date);
    assert.ok(sun.longitude >= -180 && sun.longitude < 180);
    assert.ok(Math.abs(sun.latitude) < 24);
    assert.equal(sun.timestamp, Date.parse(date));
  }
  const before = solarPosition('2026-12-31T23:59:59Z');
  const after = solarPosition('2027-01-01T00:00:00Z');
  assert.ok(angularDifference(before.longitude, after.longitude) < 0.01);
  assert.ok(Math.abs(before.latitude - after.latitude) < 0.001);
});

test('solar altitude agrees with subsolar, antisolar, equinox and polar geometry', () => {
  const sun = { longitude: 25, latitude: 23.44 };
  assert.ok(Math.abs(solarAltitude(25, 23.44, sun) - 90) < 1e-6);
  assert.ok(Math.abs(solarAltitude(-155, -23.44, sun) + 90) < 1e-6);
  assert.ok(Math.abs(solarAltitude(120, 90, sun) - 23.44) < 1e-6);
  assert.ok(Math.abs(solarAltitude(-70, -90, sun) + 23.44) < 1e-6);
  assert.ok(Math.abs(solarAltitude(90, 0, { longitude: 0, latitude: 0 })) < 1e-6);
});

test('night polygons classify both sides of the antimeridian and polar seasons', () => {
  const cases = [
    { longitude: 0, latitude: 0 },
    { longitude: 179.4, latitude: 0 },
    { longitude: -178.2, latitude: 23.44 },
    { longitude: 70.3, latitude: -23.44 },
    { longitude: 0.3, latitude: 0.00001 },
    { longitude: -67.7, latitude: -6 },
    { longitude: 47.1, latitude: 12 }
  ];
  for (const sun of cases) {
    const geometry = nightGeometry(sun);
    for (const feature of geometry.features) {
      for (let latitude = -89; latitude <= 89; latitude += 8.9) {
        for (let longitude = -179.7; longitude < 180; longitude += 7.7) {
          const altitude = solarAltitude(longitude, latitude, sun);
          if (Math.abs(altitude - feature.properties.altitude) < 0.6) continue;
          assert.equal(contains(feature, longitude, latitude), altitude < feature.properties.altitude,
            `Sun ${JSON.stringify(sun)}, point ${longitude},${latitude}, band ${feature.properties.altitude}`);
        }
      }
      assert.equal(contains(feature, ((sun.longitude + 360) % 360) - 180, -sun.latitude), true);
      assert.equal(contains(feature, sun.longitude, sun.latitude), false);
    }
  }
});

test('manual Night covers the complete world without changing live Sun calculations', () => {
  const sun = { longitude: 73, latitude: 23.44 };
  const geometry = nightGeometry(sun, { bands: [90] });
  assert.equal(geometry.features.length, 1);
  assert.equal(geometry.features[0].properties.altitude, 90);
  for (const longitude of [-179.9, -90.3, 0.1, 73, 179.9]) {
    for (const latitude of [-89.9, -23.44, 0, 23.44, 89.9]) {
      assert.equal(contains(geometry.features[0], longitude, latitude), true);
    }
  }
});

test('all polygon rings close with finite coordinates, no dateline jumps and small mobile payload', () => {
  for (const date of ['2026-03-20T00:00:00Z', '2026-06-21T12:00:00Z', '2026-12-21T06:00:00Z']) {
    const geometry = nightGeometry(date);
    assert.equal(geometry.features.length, 4);
    let vertices = 0;
    for (const feature of geometry.features) for (const polygon of feature.geometry.coordinates) {
      const ring = polygon[0];
      assert.deepEqual(ring[0], ring.at(-1));
      let area = 0;
      for (let i = 0; i < ring.length; i++) {
        const [longitude, latitude] = ring[i];
        assert.ok(Number.isFinite(longitude) && Number.isFinite(latitude));
        assert.ok(Math.abs(longitude) <= 180 && Math.abs(latitude) <= 90);
        if (i) {
          assert.ok(Math.abs(longitude - ring[i - 1][0]) <= 2.000001);
          area += ring[i - 1][0] * latitude - longitude * ring[i - 1][1];
        }
      }
      assert.ok(area > 0, 'Exterior rings have consistent winding and positive area');
      vertices += ring.length;
    }
    assert.ok(vertices < 6000, `Unexpectedly large geometry: ${vertices} vertices`);
  }
});

test('bad dates, coordinates, band definitions and expensive steps fail explicitly', () => {
  assert.throws(() => solarPosition('not a date'), RangeError);
  assert.throws(() => solarAltitude(0, 100), RangeError);
  assert.throws(() => nightGeometry({ longitude: NaN, latitude: 0 }), RangeError);
  for (const options of [{ step: 0 }, { step: 100 }, { bands: [] }, { bands: [1] }, { bands: [-90] }, { bands: [0, 0] }]) {
    assert.throws(() => nightGeometry(new Date(), options), RangeError);
  }
});
