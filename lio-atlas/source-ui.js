import { registerSource, removeSource, refreshSource, sourceStatus, setSourceEnabled } from './app.js';
import { readSources, saveSources, createSource, loadCustomSource } from './sources.js';

const form = document.getElementById('add-source-form');
const list = document.getElementById('custom-source-list');
const feedback = document.getElementById('custom-source-feedback');
let configurations = readSources();
let language = document.documentElement.lang === 'en' ? 'en' : 'el';
const words = {
  el: { enabled: 'Ενεργή στον χάρτη', remove: 'Αφαίρεση', refresh: 'Ανανέωση', adding: 'Η πηγή προστέθηκε. Ελέγχεται η σύνδεση…', storage: 'Η πηγή προστέθηκε για αυτή τη συνεδρία. Ο browser δεν επιτρέπει αποθήκευση.', failed: 'Δεν προστέθηκε η πηγή:', idle: 'Αναμονή', loading: 'Λήψη δεδομένων…', error: 'Η πηγή δεν είναι διαθέσιμη', success: 'Συνδεδεμένη', points: 'σημεία', fetched: 'Λήψη', limits: 'Δημόσιες πηγές GeoJSON · έως 10 πηγές', removed: 'Η πηγή αφαιρέθηκε.', details: 'Λεπτομέρειες πηγής', skipped: 'παραλείφθηκαν', truncated: 'Εμφανίζονται έως 3.000 σημεία' },
  en: { enabled: 'Visible on the map', remove: 'Remove', refresh: 'Refresh', adding: 'Source added. Checking the connection…', storage: 'Source added for this session. This browser does not allow saving.', failed: 'Source not added:', idle: 'Waiting', loading: 'Fetching data…', error: 'Source unavailable', success: 'Connected', points: 'points', fetched: 'Fetched', limits: 'Public GeoJSON feeds · up to 10 sources', removed: 'Source removed.', details: 'Source details', skipped: 'skipped', truncated: 'Showing up to 3,000 points' }
};
const t = key => words[language][key] || key;
const metadata = new Map();

function register(configuration) {
  registerSource({ id: configuration.id, label: configuration.name, provider: 'GeoJSON', url: configuration.url, color: '#5487a0', enabled: configuration.enabled, refreshMs: configuration.refreshMinutes * 60_000 }, async () => {
    const result = await loadCustomSource(configuration);
    metadata.set(configuration.id, { skipped: result.skipped, truncated: result.truncated });
    return result;
  });
}

function button(text, action) {
  const element = document.createElement('button');
  element.type = 'button'; element.textContent = text; element.addEventListener('click', action);
  return element;
}

function render() {
  const statuses = sourceStatus();
  const fragment = document.createDocumentFragment();
  for (const configuration of configurations) {
    const state = statuses[configuration.id] || { status: 'idle', count: 0 };
    const card = document.createElement('section');
    card.className = 'custom-source-item';
    card.setAttribute('aria-label', configuration.name);
    const title = document.createElement('strong'); title.textContent = configuration.name;
    const link = document.createElement('a'); link.href = configuration.url; link.textContent = configuration.url;
    link.target = '_blank'; link.rel = 'noopener noreferrer';
    const status = document.createElement('p');
    const time = state.fetchedAt ? new Date(state.fetchedAt).toLocaleTimeString(language === 'el' ? 'el-GR' : 'en-GB', { hour: '2-digit', minute: '2-digit' }) : '';
    status.textContent = `${t(state.status)}${state.status === 'success' ? ` · ${state.count} ${t('points')}` : ''}${time ? ` · ${t('fetched')} ${time}` : ''}`;
    if (state.error) { status.textContent += ` · ${state.error}`; status.className = 'source-status-error'; }
    const info = metadata.get(configuration.id);
    if (info?.skipped) status.textContent += ` · ${info.skipped} ${t('skipped')}`;
    if (info?.truncated) status.textContent += ` · ${t('truncated')}`;
    const toggle = button(t('enabled'), () => setSourceEnabled(configuration.id, !sourceStatus()[configuration.id]?.enabled));
    toggle.setAttribute('aria-pressed', String(Boolean(state.enabled)));
    const refresh = button(t('refresh'), () => refreshSource(configuration.id));
    refresh.disabled = state.status === 'loading';
    const remove = button(t('remove'), () => {
      configurations = configurations.filter(item => item.id !== configuration.id);
      metadata.delete(configuration.id); saveSources(configurations); removeSource(configuration.id);
      feedback.textContent = t('removed'); render();
    });
    card.append(title, link, status, toggle, refresh, remove);
    fragment.append(card);
  }
  list.replaceChildren(fragment);
}

for (const configuration of configurations) register(configuration);

form.addEventListener('submit', event => {
  event.preventDefault();
  try {
    const configuration = createSource(form.elements.name.value, form.elements.url.value, configurations);
    configurations = [...configurations, configuration];
    const saved = saveSources(configurations);
    register(configuration);
    feedback.textContent = t(saved ? 'adding' : 'storage');
    form.reset(); render();
  } catch (error) { feedback.textContent = `${t('failed')} ${error.message}`; }
});

window.addEventListener('atlas:sources-changed', () => {
  const statuses = sourceStatus();
  let changed = false;
  configurations = configurations.map(item => {
    const enabled = statuses[item.id]?.enabled;
    if (typeof enabled !== 'boolean' || item.enabled === enabled) return item;
    changed = true; return { ...item, enabled };
  });
  if (changed) saveSources(configurations);
  render();
});
document.addEventListener('atlas-language', event => {
  language = event.detail.language === 'en' ? 'en' : 'el'; render();
});
render();
