import test from 'node:test';
import assert from 'node:assert/strict';
import { projectEquirectangular, blendEarth, createEarthTexture, MERCATOR_LATITUDE_LIMIT } from '../earth-texture.js';

function pixels(width, height, color) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    data.set(typeof color === 'function' ? color(x, y) : color, (y * width + x) * 4);
  }
  return data;
}
const pixel = (data, size, x, y) => [...data.slice((y * size + x) * 4, (y * size + x + 1) * 4)];

test('projection preserves Greenwich/equator and east-west/north-south orientation', () => {
  const source = pixels(9, 9, (x, y) => [x * 25, y * 25, 30, 255]);
  const projected = projectEquirectangular(source, 9, 9, { size: 9 });
  assert.deepEqual(pixel(projected, 9, 4, 4), [100, 100, 30, 255]);
  assert.equal(pixel(projected, 9, 2, 4)[0], 50, 'Western longitudes remain west');
  assert.equal(pixel(projected, 9, 6, 4)[0], 150, 'Eastern longitudes remain east');
  assert.ok(pixel(projected, 9, 4, 2)[1] < 50, 'Mercator upper quarter samples farther north than an unprojected image');
  assert.ok(pixel(projected, 9, 4, 6)[1] > 150, 'Southern latitudes remain south');
  assert.ok(Math.abs(MERCATOR_LATITUDE_LIMIT - 85.0511287798066) < 1e-10);
});

test('known 60-degree geographic parallel is projected near its Mercator row', () => {
  // Bright stripe from 59 to 61 degrees north in a one-degree source grid.
  const source = pixels(360, 180, (_, y) => [0, Math.abs((89.5 - y) - 60) <= 1 ? 255 : 0, 0, 255]);
  const projected = projectEquirectangular(source, 360, 180, { size: 512 });
  const expectedRow = 148; // Web Mercator y(60 N) = 0.2904... of the world.
  assert.ok(pixel(projected, 512, 256, expectedRow)[1] > 200);
  assert.equal(pixel(projected, 512, 256, 85)[1], 0, 'Simple vertical stretching would put the stripe here');
  assert.equal(pixel(projected, 512, 256, 363)[1], 0, 'North must not be flipped to south');
});

test('bilinear sampling wraps longitudes at the antimeridian and clamps latitude edges', () => {
  const source = pixels(2, 1, x => [x * 200, 40, 0, 255]);
  const projected = projectEquirectangular(source, 2, 1, { size: 4 });
  assert.deepEqual([0, 1, 2, 3].map(x => pixel(projected, 4, x, 2)[0]), [50, 50, 150, 150]);
  const poles = projectEquirectangular(pixels(1, 2, (_, y) => [0, y * 200, 0, 255]), 1, 2, { size: 4 });
  assert.equal(pixel(poles, 4, 1, 0)[1], 0);
  assert.equal(pixel(poles, 4, 1, 3)[1], 200);
});

test('manual modes preserve original NASA pixels and never mutate their input arrays', () => {
  const day = pixels(3, 3, (x, y) => [x * 60, y * 60, 170, 255]);
  const night = pixels(3, 3, (x, y) => [x * 30, 30, y * 30, 255]);
  const beforeDay = day.slice(); const beforeNight = night.slice();
  const dayResult = blendEarth(day, night, { size: 3, mode: 'day' });
  const nightResult = blendEarth(day, night, { size: 3, mode: 'night' });
  assert.deepEqual(dayResult, day); assert.notEqual(dayResult, day);
  assert.deepEqual(nightResult, night); assert.notEqual(nightResult, night);
  blendEarth(day, night, { size: 3, mode: 'live', sun: { longitude: 0, latitude: 0 } });
  assert.deepEqual(day, beforeDay); assert.deepEqual(night, beforeNight);
});

test('live lighting keeps the subsolar hemisphere bright and both dateline edges in night', () => {
  const size = 361;
  const day = pixels(size, size, [200, 150, 80, 255]);
  const night = pixels(size, size, [8, 25, 50, 255]);
  const lit = blendEarth(day, night, { size, mode: 'live', sun: { longitude: 0, latitude: 0 } });
  assert.deepEqual(pixel(lit, size, 180, 180), [200, 150, 80, 255]);
  assert.deepEqual(pixel(lit, size, 0, 180), [8, 25, 50, 255]);
  assert.deepEqual(pixel(lit, size, 360, 180), [8, 25, 50, 255]);
  const aroundDateline = blendEarth(day, night, { size, mode: 'live', sun: { longitude: 180, latitude: 0 } });
  assert.deepEqual(pixel(aroundDateline, size, 0, 180), [200, 150, 80, 255]);
  assert.deepEqual(pixel(aroundDateline, size, 360, 180), [200, 150, 80, 255]);
  assert.deepEqual(pixel(aroundDateline, size, 180, 180), [8, 25, 50, 255]);
});

test('twilight is smooth, monotone and restricted to the geographic night side', () => {
  const size = 361;
  const day = pixels(size, size, [240, 240, 240, 255]);
  const night = pixels(size, size, [0, 0, 0, 255]);
  const result = blendEarth(day, night, { size, mode: 'live', sun: { longitude: 0, latitude: 0 } });
  const row = Array.from({ length: 20 }, (_, i) => pixel(result, size, 267 + i, 180)[0]);
  assert.equal(row[0], 240, 'Daylight before the terminator is unchanged');
  assert.equal(row.at(-1), 0, 'Full night follows nautical twilight');
  assert.ok(row.some(value => value > 80 && value < 160), 'Twilight contains intermediate brightness');
  for (let i = 1; i < row.length; i++) assert.ok(row[i] <= row[i - 1]);
  assert.ok(Math.max(...row.slice(1).map((value, i) => Math.abs(value - row[i]))) < 35, 'No hard day-night seam');
});

test('solstice lighting follows latitude, including polar day and polar night', () => {
  const size = 99;
  const day = pixels(size, size, [200, 200, 200, 255]);
  const night = pixels(size, size, [5, 5, 5, 255]);
  const summer = blendEarth(day, night, { size, mode: 'live', sun: { longitude: 0, latitude: 23.44 } });
  const winter = blendEarth(day, night, { size, mode: 'live', sun: { longitude: 0, latitude: -23.44 } });
  for (const x of [0, 25, 49, 74, 98]) {
    assert.equal(pixel(summer, size, x, 0)[0], 200);
    assert.equal(pixel(summer, size, x, 98)[0], 5);
    assert.equal(pixel(winter, size, x, 0)[0], 5);
    assert.equal(pixel(winter, size, x, 98)[0], 200);
  }
});

test('bad input images, excessive output sizes and invalid live coordinates fail clearly', async () => {
  const rgba = pixels(2, 2, [1, 2, 3, 255]);
  assert.throws(() => projectEquirectangular(rgba, 4, 4, { size: 2 }), /RGBA/);
  assert.throws(() => projectEquirectangular(rgba, 2, 2, { size: 2048 }), /size/);
  assert.throws(() => projectEquirectangular(rgba, 0, 2, { size: 2 }), /dimensions/);
  assert.throws(() => blendEarth(rgba, rgba, { size: 2, mode: 'live' }), /subsolar/);
  assert.throws(() => blendEarth(rgba, rgba, { size: 2, mode: 'live', sun: { longitude: 0, latitude: 91 } }), /subsolar/);
  assert.throws(() => blendEarth(rgba, rgba, { size: 2, mode: 'automatic' }), /mode/);
  await assert.rejects(createEarthTexture({}), /URLs/);
  await assert.rejects(createEarthTexture({ dayURL: 'day.jpg', nightURL: 'night.jpg' }), /browser/);
});

function browserImageFixture(t, failImmediately = false) {
  const documentDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const imageDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'Image');
  const images = [];
  Object.defineProperty(globalThis, 'document', { configurable: true, value: {} });
  Object.defineProperty(globalThis, 'Image', { configurable: true, value: class {
    constructor() { images.push(this); }
    set src(value) {
      this.url = value;
      if (value && failImmediately) queueMicrotask(() => this.onerror?.());
    }
  } });
  t.after(() => {
    if (documentDescriptor) Object.defineProperty(globalThis, 'document', documentDescriptor);
    else delete globalThis.document;
    if (imageDescriptor) Object.defineProperty(globalThis, 'Image', imageDescriptor);
    else delete globalThis.Image;
  });
  return images;
}

test('a failed NASA asset rejects clearly and cancels the other image load', async t => {
  const images = browserImageFixture(t, true);
  await assert.rejects(createEarthTexture({ dayURL: 'day.jpg', nightURL: 'night.jpg', size: 2 }), /Could not load the NASA/);
  assert.equal(images.length, 2);
  assert.ok(images.every(image => image.url === '' && image.onload === null && image.onerror === null));
});

test('image timeouts and explicit cancellation settle without retained image handlers', async t => {
  const images = browserImageFixture(t);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const timeout = assert.rejects(createEarthTexture({ dayURL: 'day.jpg', nightURL: 'night.jpg', size: 2, timeoutMs: 1000 }), /timed out/);
  t.mock.timers.tick(1001);
  await timeout;
  const controller = new AbortController();
  const cancelled = assert.rejects(createEarthTexture({ dayURL: 'day.jpg', nightURL: 'night.jpg', size: 2, signal: controller.signal }), { name: 'AbortError' });
  controller.abort();
  await cancelled;
  assert.ok(images.every(image => image.url === '' && image.onload === null && image.onerror === null));
});
