import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { drawFrame, createSurface } from '../earth-texture.js';

const radians = Math.PI / 180;
const day = [210, 180, 139, 255];
const night = [36, 36, 66, 255];

function texture(w, h, color) {
  const bytes = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    bytes.set(typeof color === 'function' ? color(x, y) : color, (y * w + x) * 4);
  }
  return { w, h, bytes };
}
const solid = color => texture(2, 2, color);
const world = { day: solid(day), night: solid(night) };

// Predecoded samples of the bundled NASA images. Each cell contains RGB at
// floor((x + 0.5) * width / 12), floor((y + 0.5) * height / 6), from north
// to south. Node does not need a browser, WebP decoder or JPEG dependency.
function sampleGrid(rows) {
  const rgb = Buffer.from(rows.replace(/\s/g, ''), 'hex');
  assert.equal(rgb.length, 12 * 6 * 3);
  return texture(12, 6, (x, y) => {
    const i = (y * 12 + x) * 3;
    return [rgb[i], rgb[i + 1], rgb[i + 2], 255];
  });
}
const nasa = {
  day: sampleGrid(`
    1f4a79 0e254f 184379 1f4a80 fcfffe 1d4577 1d467f 204d84 1e4c81 484731 1f4870 24518b
    02081a 091a3b 726a49 273d16 041029 0a142e 28402b 645c3d 796e4f 9e8665 1a2f11 02081a
    03091b 040a1f 0d2b51 0b1838 0e204a 9e8c65 c7af8a 8c7d5d 525331 565c36 010b21 03091b
    02081a 081834 091d3d 73705c 433d1f 0e264b 634e35 0c2755 02081a 02081a 564128 051735
    02081a 01061b 0e2148 1c4e88 02081a 0b274d 00041d 183d70 0d2349 0d2045 05112b 070f25
    0d224b bbbbbb f1f1f1 eff2f1 204d86 edf3f8 eff1f3 eff2f1 ebf2f4 eff2f1 edf1f2 233e79`),
  night: sampleGrid(`
    05050f 05050f 04040e 05050f 2a3050 05050f 05050f 05050f 05050f 2f3255 05050f 05050f
    05050f 05050f 17182d 2d2926 05050f 05050f 15151f 131524 16142a 1e1b36 0a0a14 05050f
    05050f 05050f 05050f 070711 05050f 191a2f 24213e 171731 151723 313244 05050f 05050f
    05050f 05050f 05050f 141332 111022 05050f 15132b 05050f 05050f 05050f 121025 05050f
    05050f 05050f 05050f 05050f 05050f 05050f 05050f 05050f 05050f 05050f 05050f 05050f
    05050f 2a3354 2a3354 2a3354 05050f 2a3354 2a3354 2a3354 2a3354 2a3354 2a3354 06050d`)
};

test('NASA textures match the documented Blue Marble and Black Marble files', () => {
  for (const [file, hash] of [
    ['nasa-blue-marble.webp', '4a8b31164a6801813e97a829af47c9998b4d6f65defa693352d4f4fb39367fc6'],
    ['nasa-black-marble-2016.jpg', 'd87de751a264e4f8ff69c68de5dab9606daee87a6f15ae743c93200743bd7ec1']
  ]) {
    const data = readFileSync(new URL('../assets/' + file, import.meta.url));
    assert.equal(createHash('sha256').update(data).digest('hex'), hash, file);
  }
});

// Pinhole camera three Earth radii from the origin with an off-center
// principal point, as on a map with a left-hand panel. From Greenwich at
// zero latitude, 30 degrees on either axis projects exactly 28 pixels away.
const cx = 66, cy = 60;
function globe(lng = 0, lat = 0) {
  const l = lng * radians, p = lat * radians;
  const outward = [Math.cos(p) * Math.sin(l), Math.sin(p), Math.cos(p) * Math.cos(l)];
  const east = [Math.cos(l), 0, -Math.sin(l)];
  const north = [-Math.sin(p) * Math.sin(l), Math.cos(p), -Math.sin(p) * Math.cos(l)];
  const focal = 28 * (3 - Math.cos(30 * radians)) / Math.sin(30 * radians);
  const centerPoint = { x: cx + .5, y: cy + .5 };
  return {
    isGlobeRendering: true, zoom: 2, width: 129, height: 121, centerPoint,
    center: { lng, lat }, cameraPosition: outward.map(n => 3 * n),
    getRayDirectionFromPixel({ x, y }) {
      const ray = outward.map((n, i) =>
        -focal * n + (x - centerPoint.x) * east[i] - (y - centerPoint.y) * north[i]);
      const length = Math.hypot(...ray);
      return ray.map(n => n / length);
    }
  };
}

function flat(width, height, zoom = 2) {
  return {
    width, height, zoom, isGlobeRendering: false,
    screenPointToMercatorCoordinate: ({ x, y }) => ({ x: x / width, y: y / height })
  };
}
function render(tr, { images = world, views = [], mode = 'day', sun = null, air = false, fast = false } = {}) {
  let frame;
  const ctx = {
    canvas: {}, createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData(image, x, y) {
      assert.deepEqual([x, y], [0, 0]);
      frame = image.data;
    }
  };
  drawFrame(ctx, tr, images, views, mode, sun, air, tr.width, tr.height, fast);
  assert.deepEqual([ctx.canvas.width, ctx.canvas.height], [tr.width, tr.height]);
  assert.equal(frame.length, 4 * tr.width * tr.height);
  return (x, y) => {
    const i = (y * tr.width + x) * 4;
    return [...frame.subarray(i, i + 4)];
  };
}

test('the distant globe paints nonblack NASA pixels in day, night and live modes', () => {
  const original = structuredClone(nasa);
  const sun = { longitude: 15, latitude: 15 };
  for (const mode of ['day', 'night', 'live']) {
    const pixel = render(globe(15, 15), { images: nasa, mode, sun });
    assert.deepEqual(pixel(cx, cy), mode === 'night' ? [36, 33, 62, 255] : [199, 175, 138, 255]);
    assert.deepEqual(pixel(0, 0), [0, 0, 0, 0], 'space must stay transparent');
    let visible = 0, black = 0;
    for (let y = 0; y < 121; y++) for (let x = 0; x < 129; x++) {
      const [r, g, b, alpha] = pixel(x, y);
      if (alpha) { visible++; if (r + g + b === 0) black++; }
    }
    assert.ok(visible > 5500 && visible < 5700, 'expected a complete disk');
    assert.equal(black, 0, mode);
  }
  assert.deepEqual(nasa, original, 'drawing must not alter decoded source pixels');
});

test('the padded camera keeps east on the right, north up and the center on Greenwich', () => {
  const grid = texture(12, 6, (x, y) => [20 + x * 20, 30 + y * 30, 116, 255]);
  const pixel = render(globe(), { images: { day: grid } });
  assert.deepEqual(pixel(cx, cy), [130, 105, 116, 255]);
  assert.deepEqual(pixel(cx + 28, cy), [150, 105, 116, 255]);
  assert.deepEqual(pixel(cx - 28, cy), [110, 105, 116, 255]);
  assert.deepEqual(pixel(cx, cy - 28), [130, 75, 116, 255]);
  assert.deepEqual(pixel(cx, cy + 28), [130, 135, 116, 255]);
});

test('live sunlight follows longitude and crosses twilight smoothly in both render paths', () => {
  const sun = { longitude: 90, latitude: 0 };
  for (const fast of [false, true]) {
    const pixel = render(globe(), { mode: 'live', sun, fast });
    assert.deepEqual(pixel(cx + 28, cy), day);
    assert.deepEqual(pixel(cx - 28, cy), night);
    const row = Array.from({ length: 17 }, (_, i) => pixel(cx - 16 + i, cy)[0]);
    assert.equal(row[0], night[0]);
    assert.equal(row.at(-1), day[0]);
    assert.ok(row.some(r => r > 90 && r < 150));
    assert.ok(row.slice(1).every((r, i) => r >= row[i] && r - row[i] < 30));
    const opposite = render(globe(180, 0), { mode: 'live', sun: { longitude: 0, latitude: 0 }, fast });
    assert.deepEqual(opposite(cx, cy), night);
  }
});

test('atmosphere tints the limb without changing the center or painting the sky', () => {
  const pixel = render(globe(), { air: true });
  assert.deepEqual(pixel(cx, cy), day);
  assert.ok(pixel(cx + 42, cy)[2] > day[2]);
  assert.equal(pixel(cx + 43, cy)[3], 0);
});

test('Mercator wraps across the antimeridian and samples the 60° N parallel at its projected row', () => {
  const seam = render(flat(4, 1), { images: { day: texture(2, 1, x => [x * 200, 40, 0, 255]) } });
  assert.deepEqual([0, 1, 2, 3].map(x => seam(x, 0)[0]), [50, 50, 150, 150]);
  const stripe = texture(1, 180, (_, y) => [0, Math.abs(89.5 - y - 60) <= 1 ? 255 : 0, 0, 255]);
  const pixel = render(flat(1, 512), { images: { day: stripe } });
  assert.equal(pixel(0, 148)[1], 255);
  assert.equal(pixel(0, 85)[1], 0);
  assert.equal(pixel(0, 363)[1], 0);
});

test('solstice lighting puts the polar regions on opposite sides of the terminator', () => {
  for (const latitude of [23.44, -23.44]) {
    const pixel = render(flat(11, 99), { mode: 'live', sun: { longitude: 0, latitude } });
    for (const x of [0, 5, 10]) {
      assert.deepEqual(pixel(x, 0), latitude > 0 ? day : night);
      assert.deepEqual(pixel(x, 98), latitude > 0 ? night : day);
    }
  }
});

test('regional crops appear by zoom, blend at borders and leave distant places uncovered', () => {
  const greece = [80, 110, 140, 255], crete = [200, 50, 40, 255];
  const views = [
    { id: 'greece', bounds: [19, 33, 30, 42], image: solid(greece) },
    { id: 'crete', bounds: [23, 34, 27, 36], image: solid(crete) }
  ];
  function at(zoom, lng, fast = false) {
    const tr = flat(3, 3, zoom);
    tr.screenPointToMercatorCoordinate = ({ x, y }) => ({
      x: .5 + lng / 360 + (x - 1.5) * .00001,
      y: .5 - Math.asinh(Math.tan(35 * radians)) / (2 * Math.PI) + (y - 1.5) * .00001
    });
    return render(tr, { views, fast })(1, 1);
  }
  for (const fast of [false, true]) {
    assert.deepEqual(at(2, 25, fast), day);
    assert.deepEqual(at(5, 25, fast), greece);
    assert.deepEqual(at(8, 25, fast), crete);
    assert.deepEqual(at(8, 23, fast), greece);
    assert.deepEqual(at(8, 23.125, fast), [140, 80, 90, 255]);
    assert.deepEqual(at(8, -80, fast), day);
  }
});

test('a missing night texture leaves daytime imagery visible, even with live lighting', () => {
  for (const mode of ['night', 'live']) {
    const pixel = render(globe(), { images: { day: world.day }, mode, sun: { longitude: 180, latitude: 0 } });
    assert.deepEqual(pixel(cx, cy), day);
  }
});

// Minimal DOM with controlled decodes and animation frames. The renderer and
// its real load/retry/destroy logic run unchanged, including the 2D copy.
function surfaceFixture(t) {
  const images = [], events = [], frames = new Map(), listeners = new Map();
  let serial = 0, ground;
  const canvas = () => {
    const node = { setAttribute() {}, remove() { node.removed = true; } };
    let decoded;
    const ctx = {
      canvas: node,
      drawImage(img) { decoded = img.url === 'night' ? night : day; },
      getImageData() { return { data: solid(decoded).bytes }; },
      createImageData(w, h) { return { data: new Uint8ClampedArray(w * h * 4) }; },
      putImageData({ data }) {
        if (node.fail) throw Error('Test drawing failure');
        const i = (cy * node.width + cx) * 4;
        node.pixel = [...data.slice(i, i + 4)];
      }
    };
    node.getContext = type => type === '2d' ? ctx : null;
    return node;
  };
  const globals = {
    document: { createElement: canvas }, window: { devicePixelRatio: 1 },
    Image: class {
      naturalWidth = 2;
      naturalHeight = 2;
      set src(url) { this.requestMode = this.crossOrigin; this.url = url; images.push(this); }
    },
    requestAnimationFrame(fn) { frames.set(++serial, fn); return serial; },
    cancelAnimationFrame(id) { frames.delete(id); }
  };
  for (const [key, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original);
      else delete globalThis[key];
    });
  }
  const gl = { parentNode: { insertBefore(node, anchor) { assert.equal(anchor, gl); ground = node; } } };
  const map = {
    transform: globe(), getCanvas: () => gl, isMoving: () => false,
    on(name, fn) { listeners.set(name, fn); },
    off(name, fn) { assert.equal(listeners.get(name), fn); listeners.delete(name); }
  };
  const surface = createSurface(map, { day: 'day', night: 'night' }, [], name => events.push(name));
  function paint() {
    for (const [id, fn] of [...frames]) { frames.delete(id); fn(); }
  }
  return { surface, images, events, ground, frames, listeners, paint };
}

test('redirectable textures request readable pixels before src is assigned and allow retry', async t => {
  const { surface, images, events, ground, paint } = surfaceFixture(t);
  const warnings = t.mock.method(console, 'warn', () => {});
  surface.show(true, 'day', null, false);
  const failed = surface.load();
  assert.equal(images[0].requestMode, 'anonymous');
  images[0].onerror();
  await failed;
  assert.deepEqual(events, ['error']);
  assert.equal(warnings.mock.callCount(), 1);
  const retry = surface.load();
  images[1].onload();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(images[2].requestMode, 'anonymous');
  images[2].onload();
  await retry;
  paint();
  assert.deepEqual(events, ['error', 'ready', 'night']);
  assert.deepEqual(ground.pixel, day);
  surface.destroy();
});

test('the 2D ground survives a failed night decode and a drawing retry without duplicate loads', async t => {
  const { surface, images, events, ground, paint, frames, listeners } = surfaceFixture(t);
  const errors = t.mock.method(console, 'error', () => {});
  surface.show(true, 'night', null, false);
  const task = surface.load();
  images[0].onload();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(images.map(img => img.url), ['day', 'night']);
  ground.fail = true;
  paint();
  assert.ok(ground.hidden);
  assert.equal(errors.mock.callCount(), 1);
  assert.deepEqual(events, ['ready', 'error']);
  ground.fail = false;
  await surface.load();
  surface.show(true, 'night', null, false);
  images[1].onerror();
  await task;
  paint();
  assert.equal(images.length, 2);
  assert.deepEqual(events, ['ready', 'error', 'ready', 'nightError']);
  assert.equal(ground.hidden, false);
  assert.deepEqual(ground.pixel, day);
  listeners.get('move')();
  assert.equal(frames.size, 1);
  surface.destroy();
  assert.equal(frames.size, 0);
  assert.equal(listeners.size, 0);
  assert.ok(ground.removed);
});

test('destroying during image load cancels decoding without events or retained handlers', async t => {
  const { surface, images, events } = surfaceFixture(t);
  const pending = surface.load();
  surface.destroy();
  await pending;
  assert.equal(images.length, 1);
  assert.equal(images[0].onload, null);
  assert.equal(images[0].onerror, null);
  assert.deepEqual(events, []);
});

test('Thessaloniki offline crop overrides broad Greece at city zooms only',()=>{
  const source=readFileSync(new URL('../app.js',import.meta.url),'utf8');
  const views=JSON.parse(source.match(/const regionalImages=(\[[\s\S]*?\]);/)[1]);
  const city=views.find(v=>v.id==='thessaloniki');
  const data=readFileSync(new URL('../'+city.url,import.meta.url));
  assert.equal(createHash('sha256').update(data).digest('hex'),'d9fc8125ce2205233191445887d430e18d3047ac84e9ed2ac236f8835c29f351');
  const overview=[170,155,122,255],country=[45,121,160,255];
  const layers=views.filter(v=>['greece','thessaloniki'].includes(v.id))
    .map(v=>({...v,image:solid(v.id==='greece'?country:overview)}));
  for(const [z,lng,lat,expected] of [[6,22.95,40.63,country],[9.89,22.95,40.63,overview],
    [11.14,22.95,40.63,overview],[11.14,23.72,37.98,country]]){
    const tr=flat(3,3,z);
    tr.screenPointToMercatorCoordinate=({x,y})=>({
      x:.5+lng/360+(x-1.5)*.00001,y:.5-Math.asinh(Math.tan(lat*radians))/(2*Math.PI)+(y-1.5)*.00001});
    assert.deepEqual(render(tr,{views:layers})(1,1),expected);
  }
});
