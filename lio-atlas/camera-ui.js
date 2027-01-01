// Camera viewer: one camera, or a wall of four. Nothing is requested from a
// camera host before the visitor opens a camera, and closing stops the stream.
import { cameraCredit, cameraFeed, cameraMedia } from './cameras.js';

const WALL = 4;
const SNAPSHOT_MS = 60_000;
const element = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

const link = (text, address, className) => {
  const node = element('a', className, text);
  node.href = address; node.target = '_blank'; node.rel = 'noopener noreferrer';
  return node;
};

function picture({ src, alt, href }) {
  // The provider's embed code, attribute for attribute.
  const anchor = document.createElement('a'), image = document.createElement('img');
  anchor.href = href; anchor.target = '_blank';
  image.src = src; image.alt = alt;
  anchor.append(image);
  return anchor;
}

function player({ src }, title) {
  const frame = document.createElement('iframe');
  frame.title = title;
  frame.allow = 'autoplay; fullscreen; picture-in-picture';
  frame.allowFullscreen = true;
  frame.referrerPolicy = 'strict-origin-when-cross-origin';
  frame.sandbox = 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation';
  frame.src = src;
  return frame;
}

export function createCameraViewer({ t, onShow = () => {}, onClose = () => {} }) {
  const $ = id => document.getElementById(id);
  const root = $('camera-viewer'), tiles = $('camera-tiles');
  let cameras = [], index = -1, wall = false, language = 'el', opener = null, timer = null;
  const text = value => value?.[language] ?? value?.el ?? '';
  const count = () => wall ? WALL : 1;

  function describe(tile, camera) {
    const info = tile.querySelector('.camera-info'), feed = cameraFeed(camera);
    const source = link(`${camera.operator.name} ↗`, camera.operator.url, 'camera-source');
    const meta = element('p', 'camera-meta');
    meta.append(element('span', `camera-kind ${feed}`, t(`feed_${feed}`)), source);
    if (camera.approximate && !wall) meta.append(element('span', 'camera-approximate', t('approximatePosition')));
    info.replaceChildren(wall ? element('h3', '', text(camera.name)) : element('p', 'camera-view', text(camera.view)), meta);
    const credit = cameraCredit(camera).flatMap(([name, address], position) => [position ? ' — ' : '', link(name, address)]);
    if (credit.length) { const line = element('p', 'camera-credit'); line.append(...credit); info.append(line); }
    tile.querySelector('iframe')?.setAttribute('title', text(camera.name));
    const frame = tile.querySelector('.camera-frame');
    if (frame.dataset.loading) frame.dataset.loading = t('cameraLoading');
  }

  function createTile(camera) {
    const tile = element('article', 'camera-tile'), frame = element('div', 'camera-frame');
    tile.dataset.camera = camera.id;
    const media = cameraMedia(camera);
    frame.append(media.type === 'picture' ? picture(media) : player(media, text(camera.name)));
    frame.dataset.loading = t('cameraLoading');
    const content = frame.querySelector('img, iframe');
    content.addEventListener('load', () => delete frame.dataset.loading);
    content.addEventListener('error', () => { delete frame.dataset.loading; frame.replaceChildren(element('p', 'camera-error', t('cameraError'))); });
    tile.append(frame, element('div', 'camera-info'));
    return tile;
  }

  function render() {
    const visible = index < 0 ? [] : cameras.slice(index, index + count());
    root.hidden = !visible.length;
    root.classList.toggle('wall', wall);
    // Keep the players that are already running; restarting a stream is slow.
    const running = new Map([...tiles.children].map(tile => [tile.dataset.camera, tile]));
    for (const camera of visible) if (!running.has(camera.id)) tiles.append(createTile(camera));
    for (const [id, tile] of running) if (!visible.some(camera => camera.id === id)) tile.remove();
    visible.forEach((camera, position) => {
      const tile = [...tiles.children].find(item => item.dataset.camera === camera.id);
      tile.style.order = position; // moving a player in the page would restart it
      describe(tile, camera);
    });
    if (!visible.length) return;
    $('camera-heading').textContent = wall ? t('cameraWall') : text(visible[0].name);
    $('camera-position').textContent = wall ? `${index + 1}–${index + visible.length} / ${cameras.length}` : `${index + 1} / ${cameras.length}`;
    $('camera-wall').setAttribute('aria-pressed', String(wall));
    for (const [id, key] of [['camera-wall', wall ? 'oneCamera' : 'cameraWall'], ['camera-close', 'close'], ['camera-previous', 'previousCamera'], ['camera-next', 'nextCamera']]) {
      $(id).title = t(key); $(id).setAttribute('aria-label', t(key));
    }
  }

  function refreshSnapshots() {
    if (document.hidden) return;
    for (const tile of tiles.children) {
      const camera = cameras.find(item => item.id === tile.dataset.camera);
      if (!camera || cameraFeed(camera) !== 'snapshot') continue;
      const next = picture(cameraMedia(camera));
      next.firstChild.addEventListener('load', () => {
        const frame = tile.querySelector('.camera-frame');
        delete frame.dataset.loading;
        frame.replaceChildren(next);
      });
    }
  }

  function show(next) {
    if (!cameras.length) return;
    index = next - next % count();
    timer ??= setInterval(refreshSnapshots, SNAPSHOT_MS);
    render();
    onShow(wall ? null : cameras[index]);
  }

  /** One camera or one wall page forwards or backwards, around the ends. */
  function step(direction) {
    const pages = Math.ceil(cameras.length / count());
    show((index / count() + direction + pages) % pages * count());
  }

  function close({ restoreFocus = true } = {}) {
    if (index < 0) return;
    index = -1;
    clearInterval(timer); timer = null;
    render();
    onClose();
    if (restoreFocus && opener?.isConnected) opener.focus({ preventScroll: true });
    opener = null;
  }

  function open(id) {
    const at = cameras.findIndex(camera => camera.id === id);
    if (at < 0) return false;
    if (index < 0) opener = document.activeElement;
    wall = false;
    show(at);
    root.focus({ preventScroll: true });
    return true;
  }

  $('camera-close').addEventListener('click', () => close());
  $('camera-previous').addEventListener('click', () => step(-1));
  $('camera-next').addEventListener('click', () => step(1));
  $('camera-wall').addEventListener('click', () => { wall = !wall; show(index); });
  root.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.stopPropagation(); close(); }
    if (event.key === 'ArrowLeft') step(-1);
    if (event.key === 'ArrowRight') step(1);
  });

  return {
    open, close,
    openWall() { if (!cameras.length) return; if (index < 0) opener = document.activeElement; wall = true; show(Math.max(0, index)); root.focus({ preventScroll: true }); },
    isOpen: () => index >= 0,
    isWall: () => wall && index >= 0,
    update(nextCameras, nextLanguage) {
      const id = cameras[index]?.id;
      cameras = nextCameras; language = nextLanguage;
      if (index < 0) return;
      index = cameras.findIndex(camera => camera.id === id);
      if (index < 0) { index = 0; close(); } else render();
    },
  };
}
