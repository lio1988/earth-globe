/**
 * Approximate geometric sunlight for a world-map display (not an ephemeris).
 * NOAA's fractional-year, equation-of-time and declination equations:
 * https://gml.noaa.gov/grad/solcalc/solareqns.PDF
 * Conventions: longitude positive east; UTC; no atmospheric refraction.
 * Twilight bands are cumulative regions: altitude <= 0, -6, -12, -18 degrees.
 * The special threshold 90 shades the complete world for a forced Night mode.
 */
const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;
const DAY = 86400000;
const EPS = 1e-11;

const wrap = longitude => ((longitude + 180) % 360 + 360) % 360 - 180;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function solarPosition(date = new Date()) {
  const instant = date instanceof Date ? date : new Date(date);
  const timestamp = instant.getTime();
  if (!Number.isFinite(timestamp)) throw new RangeError('A valid UTC date is required.');
  const year = instant.getUTCFullYear();
  const start = new Date(timestamp);
  start.setUTCMonth(0, 1);
  start.setUTCHours(0, 0, 0, 0);
  const days = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 366 : 365;
  const fractionalDay = (timestamp - start.getTime()) / DAY;
  const gamma = 2 * Math.PI / days * (fractionalDay - 0.5);
  const equationOfTime = 229.18 * (0.000075 + 0.001868 * Math.cos(gamma)
    - 0.032077 * Math.sin(gamma) - 0.014615 * Math.cos(2 * gamma)
    - 0.040849 * Math.sin(2 * gamma));
  const declination = 0.006918 - 0.399912 * Math.cos(gamma)
    + 0.070257 * Math.sin(gamma) - 0.006758 * Math.cos(2 * gamma)
    + 0.000907 * Math.sin(2 * gamma) - 0.002697 * Math.cos(3 * gamma)
    + 0.00148 * Math.sin(3 * gamma);
  const utcMinutes = instant.getUTCHours() * 60 + instant.getUTCMinutes()
    + instant.getUTCSeconds() / 60 + instant.getUTCMilliseconds() / 60000;
  return {
    longitude: wrap(180 - (utcMinutes + equationOfTime) / 4),
    latitude: declination * DEG,
    timestamp
  };
}

function position(value) {
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    if (!Number.isFinite(value.longitude) || !Number.isFinite(value.latitude)
      || Math.abs(value.latitude) > 90) throw new RangeError('Invalid subsolar coordinates.');
    return { longitude: wrap(value.longitude), latitude: value.latitude };
  }
  return solarPosition(value);
}

export function solarAltitude(longitude, latitude, dateOrPosition = new Date()) {
  if (!Number.isFinite(longitude) || !Number.isFinite(latitude) || Math.abs(latitude) > 90) {
    throw new RangeError('Invalid geographic coordinates.');
  }
  const sun = position(dateOrPosition);
  const declination = sun.latitude * RAD;
  const phi = latitude * RAD;
  return Math.asin(clamp(Math.sin(phi) * Math.sin(declination)
    + Math.cos(phi) * Math.cos(declination) * Math.cos((longitude - sun.longitude) * RAD), -1, 1)) * DEG;
}

// For thresholds <= 0, the shaded part of a meridian is a single interval.
// Solve A*cos(latitude) + B*sin(latitude) <= sin(threshold) analytically.
function latitudeInterval(longitude, sun, threshold) {
  if (threshold === 90) return [-90, 90];
  const a = Math.cos(sun.latitude * RAD) * Math.cos((longitude - sun.longitude) * RAD);
  const b = Math.sin(sun.latitude * RAD);
  const limit = Math.sin(threshold * RAD);
  const radius = Math.hypot(a, b);
  if (radius < EPS) return limit >= -EPS ? [-90, 90] : null;
  const boundaries = [-Math.PI / 2, Math.PI / 2];
  if (Math.abs(limit) <= radius + EPS) {
    const phase = Math.atan2(b, a);
    const angle = Math.acos(clamp(limit / radius, -1, 1));
    for (const sign of [-1, 1]) for (const cycle of [-1, 0, 1]) {
      const root = phase + sign * angle + cycle * 2 * Math.PI;
      if (root > -Math.PI / 2 + EPS && root < Math.PI / 2 - EPS) boundaries.push(root);
    }
  }
  boundaries.sort((x, y) => x - y);
  let low = null;
  let high = null;
  for (let i = 0; i < boundaries.length - 1; i++) {
    const left = boundaries[i];
    const right = boundaries[i + 1];
    const middle = (left + right) / 2;
    if (right - left > EPS && a * Math.cos(middle) + b * Math.sin(middle) <= limit + EPS) {
      low ??= left;
      high = right;
    }
  }
  return low === null ? null : [clamp(low * DEG, -90, 90), clamp(high * DEG, -90, 90)];
}

function longitudeBreaks(sun, threshold, step) {
  const points = [-180, 180];
  for (let longitude = -180 + step; longitude < 180; longitude += step) points.push(longitude);
  // Insert exact tangent meridians. Otherwise a very thin twilight cap could
  // fall entirely between sampling meridians, or be joined across daylight.
  const b = Math.sin(sun.latitude * RAD);
  const limit = Math.sin(threshold * RAD);
  const cosDeclination = Math.cos(sun.latitude * RAD);
  if (Math.abs(b) <= -limit + EPS && Math.abs(cosDeclination) > EPS) {
    const cosine = Math.sqrt(Math.max(0, limit * limit - b * b)) / cosDeclination;
    const halfWidth = Math.acos(clamp(cosine, -1, 1)) * DEG;
    points.push(wrap(sun.longitude + 180 - halfWidth), wrap(sun.longitude + 180 + halfWidth));
  }
  points.sort((a, b) => a - b);
  return points.filter((point, index) => !index || point - points[index - 1] > 1e-8);
}

/**
 * Antimeridian-safe GeoJSON for MapLibre fill layers, in both projections.
 * One MultiPolygon per altitude; its narrow longitude strips never wrap.
 * Set fill-antialias:false to prevent seams between adjacent strips.
 * Each band includes all deeper night; stacking opacities softens twilight.
 * bands:[90] covers the full world for a manual Night presentation mode.
 * Latitude +/-90 closes polar caps; renderers clip them to their map extent.
 */
export function nightGeometry(dateOrPosition = new Date(), { step = 2, bands = [0, -6, -12, -18] } = {}) {
  if (!Number.isFinite(step) || step < 0.25 || step > 10) throw new RangeError('Longitude step must be between 0.25 and 10 degrees.');
  if (!Array.isArray(bands) || !bands.length || bands.length > 12
    || bands.some(value => !Number.isFinite(value) || (value !== 90 && (value > 0 || value <= -90)))
    || new Set(bands).size !== bands.length) throw new RangeError('Use distinct altitude bands between -90 and 0 degrees, or 90 for full night.');
  const sun = position(dateOrPosition);
  const features = bands.map(altitude => {
    const longitudes = longitudeBreaks(sun, altitude, step);
    const polygons = [];
    for (let i = 0; i < longitudes.length - 1; i++) {
      const west = longitudes[i];
      const east = longitudes[i + 1];
      const middle = (west + east) / 2;
      const center = latitudeInterval(middle, sun, altitude);
      if (!center || center[1] - center[0] < 1e-8) continue;
      const inward = Math.min(1e-6, (east - west) / 1000);
      const left = latitudeInterval(west, sun, altitude) || latitudeInterval(west + inward, sun, altitude);
      const right = latitudeInterval(east, sun, altitude) || latitudeInterval(east - inward, sun, altitude);
      if (!left || !right) continue;
      const ring = [
        [west, left[0]], [middle, center[0]], [east, right[0]],
        [east, right[1]], [middle, center[1]], [west, left[1]], [west, left[0]]
      ];
      polygons.push([ring]);
    }
    return { type: 'Feature', properties: { altitude }, geometry: { type: 'MultiPolygon', coordinates: polygons } };
  });
  return { type: 'FeatureCollection', features };
}
