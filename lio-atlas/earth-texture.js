/**
 * NASA equirectangular textures -> the square Web Mercator world used by a
 * MapLibre CanvasSource. Pixel centers are sampled, north stays at the top,
 * and +/-180 degrees is a wrapped seam rather than a stretched image edge.
 * Projection reference: https://wiki.openstreetmap.org/wiki/Slippy_map_tilenames
 * This module has no map instance, network provider, animation loop or timer
 * after its initial image-loading timeouts have settled.
 */
const RAD = Math.PI / 180;
export const MERCATOR_LATITUDE_LIMIT = Math.atan(Math.sinh(Math.PI)) / RAD;
export const MAX_TEXTURE_SIZE = 1024;
const coordinateCache = new Map();
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function checkSize(size) {
  if (!Number.isInteger(size) || size < 1 || size > MAX_TEXTURE_SIZE) {
    throw new RangeError(`Texture size must be an integer from 1 to ${MAX_TEXTURE_SIZE}.`);
  }
}

function checkPixels(data, width, height, label) {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1
    || !Number.isSafeInteger(width * height * 4)) throw new RangeError(`Invalid ${label} dimensions.`);
  if (!(data instanceof Uint8Array || data instanceof Uint8ClampedArray)
    || data.length !== width * height * 4) throw new RangeError(`${label} must contain exactly four RGBA bytes per pixel.`);
}

function coordinates(size) {
  let grid = coordinateCache.get(size);
  if (grid) return grid;
  const latitude = new Float64Array(size);
  const sinLatitude = new Float64Array(size);
  const cosLatitude = new Float64Array(size);
  const sinLongitude = new Float64Array(size);
  const cosLongitude = new Float64Array(size);
  for (let index = 0; index < size; index++) {
    const fraction = (index + 0.5) / size;
    const phi = Math.atan(Math.sinh(Math.PI * (1 - 2 * fraction)));
    const lambda = Math.PI * (2 * fraction - 1);
    latitude[index] = phi;
    sinLatitude[index] = Math.sin(phi);
    cosLatitude[index] = Math.cos(phi);
    sinLongitude[index] = Math.sin(lambda);
    cosLongitude[index] = Math.cos(lambda);
  }
  grid = { latitude, sinLatitude, cosLatitude, sinLongitude, cosLongitude };
  // Keep the mobile and desktop grids without retaining arbitrarily many sizes.
  if (coordinateCache.size >= 3) coordinateCache.delete(coordinateCache.keys().next().value);
  coordinateCache.set(size, grid);
  return grid;
}

/** Bilinear sampling from a full-world equirectangular RGBA image. */
export function projectEquirectangular(data, width, height, { size = 1024 } = {}) {
  checkSize(size);
  checkPixels(data, width, height, 'Equirectangular image');
  const { latitude } = coordinates(size);
  const result = new Uint8ClampedArray(size * size * 4);
  const west = new Int32Array(size);
  const east = new Int32Array(size);
  const fractionX = new Float64Array(size);
  for (let x = 0; x < size; x++) {
    const sourceX = (x + 0.5) / size * width - 0.5;
    const left = Math.floor(sourceX);
    west[x] = ((left % width) + width) % width;
    east[x] = (west[x] + 1) % width;
    fractionX[x] = sourceX - left;
  }
  for (let y = 0; y < size; y++) {
    const sourceY = clamp((0.5 - latitude[y] / Math.PI) * height - 0.5, 0, height - 1);
    const north = Math.floor(sourceY);
    const south = Math.min(north + 1, height - 1);
    const fractionY = sourceY - north;
    for (let x = 0; x < size; x++) {
      const topLeft = (north * width + west[x]) * 4;
      const topRight = (north * width + east[x]) * 4;
      const bottomLeft = (south * width + west[x]) * 4;
      const bottomRight = (south * width + east[x]) * 4;
      const target = (y * size + x) * 4;
      for (let channel = 0; channel < 4; channel++) {
        const top = data[topLeft + channel] + (data[topRight + channel] - data[topLeft + channel]) * fractionX[x];
        const bottom = data[bottomLeft + channel] + (data[bottomRight + channel] - data[bottomLeft + channel]) * fractionX[x];
        result[target + channel] = top + (bottom - top) * fractionY;
      }
    }
  }
  return result;
}

/**
 * Blend actual day and night imagery; no procedural or invented city lights.
 * In live mode the day image remains unchanged at solar altitude >= 0, and
 * the night image is complete at <= -12 degrees. A smoothstep in the solar
 * dot product blends the intervening twilight with zero slope at both ends.
 */
export function blendEarth(dayRGBA, nightRGBA, { size = 1024, mode = 'day', sun } = {}) {
  checkSize(size);
  checkPixels(dayRGBA, size, size, 'Day texture');
  checkPixels(nightRGBA, size, size, 'Night texture');
  if (!['day', 'night', 'live'].includes(mode)) throw new RangeError('Lighting mode must be day, night or live.');
  if (mode === 'day') return new Uint8ClampedArray(dayRGBA);
  if (mode === 'night') return new Uint8ClampedArray(nightRGBA);
  if (!sun || !Number.isFinite(sun.longitude) || !Number.isFinite(sun.latitude) || Math.abs(sun.latitude) > 90) {
    throw new RangeError('Live lighting requires valid subsolar longitude and latitude.');
  }
  const grid = coordinates(size);
  const longitude = (((sun.longitude + 180) % 360 + 360) % 360 - 180) * RAD;
  const declination = sun.latitude * RAD;
  const sinDeclination = Math.sin(declination);
  const cosDeclination = Math.cos(declination);
  const cosLongitude = Math.cos(longitude);
  const sinLongitude = Math.sin(longitude);
  const longitudeLight = new Float64Array(size);
  const twilightRange = Math.sin(12 * RAD);
  for (let x = 0; x < size; x++) {
    longitudeLight[x] = cosDeclination * (grid.cosLongitude[x] * cosLongitude + grid.sinLongitude[x] * sinLongitude);
  }
  const result = new Uint8ClampedArray(dayRGBA.length);
  for (let y = 0; y < size; y++) {
    const baseLight = grid.sinLatitude[y] * sinDeclination;
    const latitudeLight = grid.cosLatitude[y];
    for (let x = 0; x < size; x++) {
      const dot = baseLight + latitudeLight * longitudeLight[x];
      const transition = clamp(-dot / twilightRange, 0, 1);
      const night = transition * transition * (3 - 2 * transition);
      const offset = (y * size + x) * 4;
      for (let channel = 0; channel < 4; channel++) {
        result[offset + channel] = dayRGBA[offset + channel]
          + (nightRGBA[offset + channel] - dayRGBA[offset + channel]) * night;
      }
    }
  }
  return result;
}

function abortError() {
  const error = new Error('Earth texture loading was cancelled.');
  error.name = 'AbortError';
  return error;
}

function loadImage(url, label, signal, timeoutMs) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(abortError()); return; }
    const image = new Image();
    let settled = false;
    let timer = null;
    const abort = () => finish(abortError());
    const finish = error => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
      image.onload = null; image.onerror = null;
      if (error) { image.src = ''; reject(error); }
      else resolve(image);
    };
    image.crossOrigin = 'anonymous';
    image.onload = () => finish(image.naturalWidth && image.naturalHeight ? null : new Error(`NASA ${label} image is empty.`));
    image.onerror = () => finish(new Error(`Could not load the NASA ${label} image.`));
    signal.addEventListener('abort', abort, { once: true });
    timer = setTimeout(() => finish(new Error(`NASA ${label} image loading timed out.`)), timeoutMs);
    try { image.src = url; }
    catch (error) { finish(new Error(`Could not start loading the NASA ${label} image.`, { cause: error })); }
  });
}

/** Load the two local image assets once and redraw the same canvas on demand. */
export async function createEarthTexture({ dayURL, nightURL, size = 1024, signal, timeoutMs = 15000 } = {}) {
  checkSize(size);
  if (!dayURL || !nightURL) throw new TypeError('Both NASA day and night image URLs are required.');
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new RangeError('Image timeout must be positive.');
  if (typeof document === 'undefined' || typeof Image !== 'function') throw new Error('Earth textures require a browser with canvas support.');
  if (signal?.aborted) throw abortError();
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort, { once: true });
  try {
    const [dayImage, nightImage] = await Promise.all([
      loadImage(dayURL, 'Blue Marble', controller.signal, timeoutMs),
      loadImage(nightURL, 'Black Marble', controller.signal, timeoutMs)
    ]);
    const scratch = document.createElement('canvas');
    const readImage = (image, label) => {
      scratch.width = image.naturalWidth; scratch.height = image.naturalHeight;
      const context = scratch.getContext('2d', { willReadFrequently: true });
      if (!context) throw new Error('A 2D canvas is unavailable for the NASA textures.');
      try {
        context.drawImage(image, 0, 0);
        const pixels = context.getImageData(0, 0, scratch.width, scratch.height).data;
        return projectEquirectangular(pixels, scratch.width, scratch.height, { size });
      } catch (error) {
        throw new Error(`Could not read the NASA ${label} image pixels. Use locally served or CORS-enabled images.`, { cause: error });
      }
    };
    const day = readImage(dayImage, 'Blue Marble');
    const night = readImage(nightImage, 'Black Marble');
    scratch.width = 1; scratch.height = 1;
    const canvas = document.createElement('canvas');
    canvas.width = size; canvas.height = size;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('A 2D canvas is unavailable for the NASA textures.');
    const image = context.createImageData(size, size);
    const render = (mode = 'day', sun) => {
      image.data.set(blendEarth(day, night, { size, mode, sun }));
      context.putImageData(image, 0, 0);
      return canvas;
    };
    render();
    return { canvas, render };
  } catch (error) {
    controller.abort();
    throw error;
  } finally {
    signal?.removeEventListener('abort', abort);
  }
}
