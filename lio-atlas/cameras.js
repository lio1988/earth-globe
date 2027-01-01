// Public cameras: catalogue rules and embed addresses. No DOM here.
//
// The catalogue (assets/cameras/<city>.json) holds only cameras that their
// operator publishes for everyone. A camera is always shown through the host's
// own embed, never by fetching or storing its picture. The JSON carries an id,
// not an address: the addresses below are the only ones the app can load.
import { DataSourceError, fetchJSON, isValidCoordinates, safeUrl } from './data.js';

const KINDS = {
  // YouTube's "current live stream of this channel" player. It survives restarts.
  'youtube-live': { id: /^UC[\w-]{22}$/, feed: () => 'video',
    media: ({ id }) => ({ type: 'frame', src: `https://www.youtube-nocookie.com/embed/live_stream?channel=${id}&autoplay=1&mute=1&playsinline=1&rel=0` }) },
  // Windy allows its player on other sites free of charge: https://api.windy.com/webcams
  windy: { id: /^\d{9,11}$/, feed: ({ player }) => player === 'live' ? 'video' : 'images',
    media: ({ id, player }) => ({ type: 'frame', src: `https://webcams.windy.com/webcams/public/embed/player?webcamId=${id}&playerType=${player === 'live' ? 'live' : 'day'}` }),
    // The line their terms ask for: https://api.windy.com/webcams/terms
    credit: [['Webcams provided by windy.com', 'https://www.windy.com/'], ['add a webcam', 'https://www.windy.com/webcams/add']] },
  // The unmodified code of SkylineWebcams' Embed button: a picture that links to
  // the live video. Their terms allow exactly this: /en/terms-of-use.html
  skyline: { id: /^\d{1,6}$/, feed: () => 'snapshot', host: 'https://www.skylinewebcams.com',
    media: ({ id, title }, href) => ({ type: 'picture', src: `https://embed.skylinewebcams.com/img/${id}.jpg`, alt: title, href }) },
};
const ID = /^[a-z][a-z0-9-]{2,39}$/;
const words = (value, limit) => typeof value?.el === 'string' && typeof value?.en === 'string'
  && value.el.length > 0 && value.en.length > 0 && value.el.length <= limit && value.en.length <= limit;

/** Why an entry is not accepted, or an empty string. Shared by the app, the tests and the live check. */
export function cameraProblem(camera) {
  if (typeof camera?.id !== 'string' || !ID.test(camera.id)) return 'id';
  if (!words(camera.name, 60) || !words(camera.view, 120)) return 'name or view in both languages';
  if (!isValidCoordinates(camera.lon, camera.lat)) return 'coordinates';
  if (camera.heading !== undefined && !(camera.heading >= 0 && camera.heading < 360)) return 'heading';
  if (!camera.operator?.name || !safeUrl(camera.operator.url)) return 'operator name and page';
  const kind = Object.hasOwn(KINDS, camera.embed?.kind) ? KINDS[camera.embed.kind] : null;
  if (!kind) return 'embed kind';
  if (typeof camera.embed.id !== 'string' || !kind.id.test(camera.embed.id)) return 'embed id';
  if (camera.embed.player !== undefined && !['day', 'live'].includes(camera.embed.player)) return 'embed player';
  if (kind.host && (new URL(camera.operator.url).origin !== kind.host || !camera.embed.title)) return 'embed page and title';
  return '';
}

export function parseCameras(payload) {
  if (!Array.isArray(payload?.cameras)) throw new DataSourceError('Μη έγκυρος κατάλογος καμερών.', 'schema');
  const seen = new Set();
  return payload.cameras.filter(camera => !cameraProblem(camera) && !seen.has(camera.id) && seen.add(camera.id));
}

/** What to put on the page: {type:'frame',src} or {type:'picture',src,alt,href}. */
export const cameraMedia = camera => KINDS[camera.embed.kind].media(camera.embed, camera.operator.url);
/** [text, address] links that the host asks for next to its player. */
export const cameraCredit = camera => KINDS[camera.embed.kind].credit ?? [];
/** 'video' (live stream), 'images' (new picture every few minutes) or 'snapshot'. */
export const cameraFeed = camera => KINDS[camera.embed.kind].feed(camera.embed);

export function cameraFeatures(cameras, lang = 'el') {
  return cameras.map(camera => {
    const id = `camera-${camera.id}`;
    return { type: 'Feature', id, geometry: { type: 'Point', coordinates: [camera.lon, camera.lat] },
      properties: { id, kind: 'camera', title: camera.name[lang] ?? camera.name.el, detail: camera.view[lang] ?? camera.view.el,
        live: cameraFeed(camera) === 'video', heading: camera.heading ?? null, url: camera.operator.url, camera } };
  });
}

export async function loadCameras({ lang = 'el', base = import.meta.url, ...options } = {}) {
  const payload = await fetchJSON(new URL('./assets/cameras/thessaloniki.json', base).href, options);
  return { features: cameraFeatures(parseCameras(payload), lang), fetchedAt: Date.now(), checkedAt: payload.checkedAt };
}
