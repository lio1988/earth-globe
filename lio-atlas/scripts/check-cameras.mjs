// Is every camera in the catalogue still publishing? Needs the network, so it is
// not part of `npm test`. Exit code 1 when a camera needs attention.
//   npm run check:cameras
//
// It sees that new pictures arrive, not what they show. Look at a new camera
// yourself before adding it: one "Old Port" camera was filming a desk.
import { readFile, readdir } from 'node:fs/promises';
import { cameraProblem } from '../cameras.js';

const folder = new URL('../assets/cameras/', import.meta.url);
const MAX_AGE = { windy: 180, skyline: 60 }; // minutes
const get = (url, method = 'GET') => fetch(url, { method, headers: { 'User-Agent': 'Mozilla/5.0 (public camera check)' }, signal: AbortSignal.timeout(20_000) });
const minutes = time => Math.round((Date.now() - time) / 60_000);

async function newest({ embed: { kind, id, player } }) {
  if (kind === 'skyline') {
    const response = await get(`https://embed.skylinewebcams.com/img/${id}.jpg`, 'HEAD');
    return response.ok ? { age: minutes(Date.parse(response.headers.get('last-modified'))) } : { problem: `HTTP ${response.status}` };
  }
  if (kind === 'youtube-live') {
    const page = await (await get(`https://www.youtube.com/channel/${id}/live`)).text();
    if (!/"isLive":true/.test(page)) return { problem: 'not live now' };
    return /"playableInEmbed":false/.test(page) ? { problem: 'embedding switched off' } : { age: 0 };
  }
  const page = await (await get(`https://webcams.windy.com/webcams/public/embed/player?webcamId=${id}&playerType=day`)).text();
  const frames = [...page.matchAll(/original\/(\d{10})\.jpg/g)].map(match => match[1] * 1000);
  if (!frames.length) return { problem: 'no pictures, or the camera was removed' };
  return { age: minutes(Math.max(...frames)), note: player === 'live' ? 'live player' : '' };
}

let failures = 0;
for (const name of (await readdir(folder)).filter(file => file.endsWith('.json'))) {
  const { cameras } = JSON.parse(await readFile(new URL(name, folder), 'utf8'));
  const results = await Promise.all(cameras.map(async camera => {
    const invalid = cameraProblem(camera);
    if (invalid) return { camera, problem: `catalogue: ${invalid}` };
    const [picture, source] = await Promise.all([
      newest(camera).catch(error => ({ problem: error.message })),
      get(camera.operator.url).then(response => response.status, error => error.cause?.code ?? error.message),
    ]);
    const old = picture.age > (MAX_AGE[camera.embed.kind] ?? Infinity) || Number.isNaN(picture.age);
    return { camera, source, ...picture, problem: picture.problem ?? (old ? `last picture ${picture.age} min ago` : '') };
  }));
  console.log(`\n${name}`);
  for (const { camera, problem, age, note, source } of results) {
    if (problem) failures++;
    console.log(`${problem ? 'CHECK' : 'ok   '} ${camera.id.padEnd(18)} ${camera.embed.kind.padEnd(13)} ${problem || `${age} min`}${note ? ` · ${note}` : ''} · operator page ${source}`);
  }
}
console.log(failures ? `\n${failures} camera(s) need attention.` : '\nAll cameras are publishing.');
process.exitCode = failures ? 1 : 0;
