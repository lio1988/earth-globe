/** Custom public GeoJSON sources. All requests run in the visitor's browser. */
export const SOURCE_STORAGE_KEY = 'lio-atlas:custom-sources:v1';
export const MAX_SOURCES = 10;
export const MAX_FEATURES = 3000;
const MAX_BYTES = 5 * 1024 * 1024;

export function validateSourceUrl(value) {
  let url;
  try { url = new URL(String(value).trim()); } catch { throw new Error('Enter a valid public HTTPS GeoJSON URL.'); }
  const host = url.hostname.toLowerCase();
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Use HTTPS without a username, password or private credentials.');
  // This static app never proxies requests to private services.
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal') || !host.includes('.') || /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(':')) {
    throw new Error('Use a public HTTPS domain, not an IP address or local service.');
  }
  if (url.href.length > 2000) throw new Error('The source URL is too long.');
  if ([...url.searchParams.keys()].some(key => /^(api[-_]?key|token|access[-_]?token|secret|password|signature|sig)$/i.test(key))) {
    throw new Error('Do not put API keys or secrets in a public browser source. Use a protected backend for that provider.');
  }
  url.hash = '';
  return url.href;
}

export function createSource(name, url, current = []) {
  const label = String(name ?? '').trim();
  if (!label || label.length > 80) throw new Error('Enter a source name of 1–80 characters.');
  if (current.length >= MAX_SOURCES) throw new Error(`Up to ${MAX_SOURCES} custom sources are supported.`);
  const href = validateSourceUrl(url);
  if (current.some(item => item.url === href)) throw new Error('That source has already been added.');
  const random = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return { id: `custom-${random}`, name: label, url: href, enabled: true, refreshMinutes: 5 };
}

export function readSources(storage) {
  try {
    if (storage === undefined) storage = globalThis.localStorage;
    const stored = JSON.parse(storage?.getItem(SOURCE_STORAGE_KEY) || '[]');
    if (!Array.isArray(stored)) return [];
    const seen = new Set();
    return stored.slice(0, MAX_SOURCES).flatMap(item => {
      if (!item || typeof item.id !== 'string' || !/^custom-[a-zA-Z0-9-]{1,80}$/.test(item.id) || typeof item.name !== 'string' || !item.name.trim() || seen.has(item.id)) return [];
      try {
        const url = validateSourceUrl(item.url);
        seen.add(item.id);
        return [{ id: item.id, name: item.name.trim().slice(0, 80), url, enabled: item.enabled !== false, refreshMinutes: Math.min(60, Math.max(5, Number(item.refreshMinutes) || 5)) }];
      } catch { return []; }
    });
  } catch { return []; }
}

export function saveSources(sources, storage) {
  try { if (storage === undefined) storage = globalThis.localStorage; storage?.setItem(SOURCE_STORAGE_KEY, JSON.stringify(sources.slice(0, MAX_SOURCES))); return Boolean(storage); }
  catch { return false; }
}

function safeText(value, fallback = '') {
  return (typeof value === 'string' || typeof value === 'number' ? String(value) : String(fallback)).slice(0, 500);
}
function safeLink(value) {
  try { const url = new URL(String(value)); return url.protocol === 'https:' && !url.username && !url.password ? url.href : ''; }
  catch { return ''; }
}
function validCoordinate(coords) {
  return Array.isArray(coords) && coords.length >= 2 && typeof coords[0] === 'number' && typeof coords[1] === 'number' && Number.isFinite(coords[0]) && Number.isFinite(coords[1]) && coords[0] >= -180 && coords[0] <= 180 && coords[1] >= -90 && coords[1] <= 90;
}
function timeValue(value) {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 8640000000000000) return value;
  if (typeof value !== 'string') return null;
  const result = Date.parse(value);
  return Number.isFinite(result) ? result : null;
}

export function normalizeGeoJSON(input, source) {
  if (!input || (input.type !== 'FeatureCollection' && input.type !== 'Feature')) throw new Error('Expected GeoJSON FeatureCollection or Feature. RSS and HTML pages need a separate adapter.');
  const rows = input.type === 'Feature' ? [input] : input.features;
  if (!Array.isArray(rows)) throw new Error('The GeoJSON features field must be an array.');
  const features = [];
  let skipped = 0;
  let truncated = false;
  for (let index = 0; index < rows.length; index += 1) {
    const item = rows[index];
    if (!item || item.type !== 'Feature' || !item.geometry) { skipped++; continue; }
    const { type, coordinates } = item.geometry;
    const points = type === 'Point' ? [coordinates] : type === 'MultiPoint' && Array.isArray(coordinates) ? coordinates : [];
    if (!points.length) { skipped++; continue; }
    const props = item.properties && typeof item.properties === 'object' && !Array.isArray(item.properties) ? item.properties : {};
    for (let pointIndex = 0; pointIndex < points.length; pointIndex += 1) {
      const point = points[pointIndex];
      if (!validCoordinate(point)) { skipped++; continue; }
      if (features.length >= MAX_FEATURES) { truncated = true; break; }
      const id = `${source.id}:${safeText(item.id ?? props.id, index)}:${pointIndex}`;
      const title = safeText(props.title ?? props.name ?? props.place, `${source.name} ${index + 1}`);
      const detail = safeText(props.description ?? props.detail ?? props.summary, source.name);
      features.push({ type: 'Feature', id, geometry: { type: 'Point', coordinates: point.slice(0, 2) }, properties: {
        id, title, detail, kind: 'custom', sourceId: source.id, sourceName: source.name,
        time: timeValue(props.time ?? props.timestamp ?? props.date),
        url: safeLink(props.url ?? props.link),
        ...(typeof props.mag === 'number' && Number.isFinite(props.mag) ? { magnitude: props.mag } : {})
      } });
    }
    if (truncated) break;
  }
  if (rows.length && !features.length) throw new Error('No valid Point or MultiPoint features were found. Coordinates must be [longitude, latitude].');
  return { features, skipped, truncated };
}

export async function loadCustomSource(source, { fetchImpl = globalThis.fetch, timeout = 15000 } = {}) {
  const url = validateSourceUrl(source.url);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetchImpl(url, { signal: controller.signal, credentials: 'omit', headers: { Accept: 'application/geo+json, application/json' } });
    if (!response.ok) throw new Error(`Source returned HTTP ${response.status}.`);
    if (Number(response.headers.get('content-length')) > MAX_BYTES) throw new Error('Source exceeds the 5 MB browser limit.');
    let text;
    if (response.body?.getReader) {
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      const chunks = [];
      let total = 0;
      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          total += value.byteLength;
          if (total > MAX_BYTES) { await reader.cancel(); throw new Error('Source exceeds the 5 MB browser limit.'); }
          chunks.push(decoder.decode(value, { stream: true }));
        }
        chunks.push(decoder.decode()); text = chunks.join('');
      } finally { reader.releaseLock(); }
    } else {
      text = await response.text();
      if (new TextEncoder().encode(text).byteLength > MAX_BYTES) throw new Error('Source exceeds the 5 MB browser limit.');
    }
    let json;
    try { json = JSON.parse(text); } catch { throw new Error('Source did not return valid JSON. Check the URL and provider CORS settings.'); }
    return { ...normalizeGeoJSON(json, source), fetchedAt: Date.now(), source: source.name, sourceUrl: url };
  } catch (error) {
    if (error?.name === 'AbortError') throw new Error('Source timed out. Try again later.');
    if (error instanceof TypeError) throw new Error('Cannot reach source. It may be offline or may not allow browser requests (CORS).');
    throw error;
  } finally { clearTimeout(timer); }
}
