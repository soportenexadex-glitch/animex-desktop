const fs = require('fs');
const path = require('path');
const { app } = require('electron');

const DEFAULT_SOURCES = [
  {
    id: 'monoschinos',
    name: 'MonosChinos',
    baseUrl: 'https://vww.monoschinos2.net',
    type: 'monoschinos',
    enabled: true,
    builtin: true,
  },
  {
    id: 'jkanime',
    name: 'JKanime (ani-es)',
    baseUrl: 'https://jkanime.net',
    type: 'jkanime',
    enabled: true,
    builtin: true,
  },
];

const DEFAULT_LISTS = [
  { id: 'later', name: 'Ver más tarde' },
];

// Temas de apariencia (Ajustes → Apariencia). Alternan los dos wallpapers.
const THEME_IDS = ['habitacion', 'clasico', 'sakura', 'oceano'];
const DEFAULT_THEME = 'habitacion';
function normalizeTheme(t) {
  return THEME_IDS.includes(t) ? t : DEFAULT_THEME;
}

const DEFAULT_PLAYER = {
  speed: 1,
  skipIntro: 85,
  subtitleSize: 24,
  subtitleColor: '#ffffff',
  subtitleOffset: 0,
  autoNext: true,
  alwaysOnTop: false,
  autoSkipIntro: false,
};

function getSessionPath() {
  return path.join(app.getPath('userData'), 'ani-es-session.json');
}

function getSessionUid() {
  try {
    const raw = fs.readFileSync(getSessionPath(), 'utf-8');
    const uid = (JSON.parse(raw || '{}') || {}).uid;
    return String(uid || '');
  } catch {
    return '';
  }
}

const LEGACY_FILE = 'ani-es-data.json';
function fileFor(uid) {
  const dir = app.getPath('userData');
  return path.join(dir, uid ? `ani-es-data-${uid}.json` : LEGACY_FILE);
}

// La cuenta activa decide el fichero: cada cuenta tiene el suyo y nunca se mezclan.
let activeUid = getSessionUid();

function getStorePath() {
  return fileFor(activeUid);
}

// Cambia de cuenta: guarda a qué fichero toca y olvida lo cargado en memoria
// (todo cambio se guarda al momento, así que en disco ya está al día).
// La primera vez que una cuenta entra en este equipo hereda la copia local
// anterior; después el fichero común se vacía para que la siguiente cuenta
// empiece de cero.
function setActiveFile(uid) {
  const next = String(uid || '');
  if (next === activeUid) return { changed: false };
  activeUid = next;
  try {
    fs.mkdirSync(path.dirname(getSessionPath()), { recursive: true });
    fs.writeFileSync(getSessionPath(), JSON.stringify({ uid: next }), 'utf-8');
  } catch {}
  if (next && !fs.existsSync(fileFor(next))) {
    const legacy = fileFor('');
    if (fs.existsSync(legacy)) {
      try { fs.copyFileSync(legacy, fileFor(next)); } catch {}
    }
    if (!fs.existsSync(fileFor(next))) {
      try { fs.writeFileSync(fileFor(next), JSON.stringify({ ...defaultData(), updatedAt: 0 }, null, 2), 'utf-8'); } catch {}
    }
    // El legado ya vive en la cuenta: se vacía para no filtrarse a la siguiente.
    try { fs.writeFileSync(legacy, JSON.stringify({ ...defaultData(), updatedAt: 0 }, null, 2), 'utf-8'); } catch {}
  }
  data = null;
  return { changed: true };
}

function defaultData() {
  return {
    updatedAt: 0,
    // { [animeUrl]: { title, image, url, lastEpisode, progress, duration, updatedAt,
    //                 sourceId, episodeCount, episodes: { [ep]: { progress, duration, completed, updatedAt } } } }
    history: {},
    // { [animeUrl]: { title, image, url, addedAt, sourceId, episodeCount, newEpisodes } }
    favorites: {},
    // { later: { [animeUrl]: {...} }, ... customs ... }
    // Solo existe "Ver más tarde" por defecto; las personalizadas viven en
    // listNames { [id]: { name } }.
    lists: { later: {} },
    listNames: {},
    settings: {
      activeSourceId: 'monoschinos',
      sources: DEFAULT_SOURCES,
      theme: DEFAULT_THEME,
      changelogSeen: '',
      player: { ...DEFAULT_PLAYER },
      checkUpdatesOnStart: true,
      appUpdates: { auto: true },
      discord: { enabled: false, clientId: '1577593715021713450' },
    },
    recentSearches: [],
    aniskipIds: {},
  };
}

function mergeDefaults(data) {
  const base = defaultData();
  const d = { ...base, ...(data || {}) };
  d.history = data?.history || {};
  d.favorites = data?.favorites || {};
  d.settings = { ...base.settings, ...(data?.settings || {}) };
  d.settings.theme = normalizeTheme(data?.settings?.theme);
  if (typeof data?.settings?.changelogSeen !== 'string') d.settings.changelogSeen = '';
  d.settings.player = { ...DEFAULT_PLAYER, ...(data?.settings?.player || {}) };
  d.settings.appUpdates = { auto: true, ...((data?.settings || {}).appUpdates || {}) };
  d.settings.discord = { enabled: false, clientId: '1577593715021713450', ...(data?.settings?.discord || {}) };
  d.recentSearches = Array.isArray(data?.recentSearches)
    ? data.recentSearches.filter(q => typeof q === 'string').slice(0, 16)
    : [];
  d.aniskipIds = (data?.aniskipIds && typeof data.aniskipIds === 'object') ? data.aniskipIds : {};

  d.lists = data?.lists || {};
  for (const list of DEFAULT_LISTS) {
    if (!d.lists[list.id] || typeof d.lists[list.id] !== 'object') d.lists[list.id] = {};
  }
  d.listNames = (data?.listNames && typeof data.listNames === 'object') ? data.listNames : {};
  // Migración antigua (una sola vez): pausa/terminado se mudan a "Ver más
  // tarde". Las demás claves desconocidas se conservan como personalizadas.
  for (const key of Object.keys(d.lists)) {
    if (DEFAULT_LISTS.some(l => l.id === key)) continue;
    if (key === 'paused' || key === 'done') {
      const old = d.lists[key];
      if (old && typeof old === 'object' && !Array.isArray(old)) {
        for (const [url, item] of Object.entries(old)) {
          if (url && item && typeof item === 'object' && !d.lists.later[url]) {
            d.lists.later[url] = item;
          }
        }
      }
      delete d.lists[key];
      delete d.listNames[key];
      continue;
    }
    if (!d.lists[key] || typeof d.lists[key] !== 'object' || Array.isArray(d.lists[key])) {
      d.lists[key] = {};
    }
    const nm = d.listNames[key];
    d.listNames[key] = (nm && typeof nm === 'object' && nm.name) ? { name: String(nm.name).slice(0, 60) } : { name: key };
  }
  for (const key of Object.keys(d.listNames)) {
    if (!d.lists[key]) delete d.listNames[key];
  }

  // Ensure builtin sources exist; keep user custom sources
  const existing = Array.isArray(d.settings.sources) ? d.settings.sources : [];
  const byId = new Map(existing.map(s => [s.id, s]));
  for (const def of DEFAULT_SOURCES) {
    if (!byId.has(def.id)) byId.set(def.id, def);
    else byId.set(def.id, { ...def, ...byId.get(def.id), builtin: true, type: def.type });
  }
  d.settings.sources = Array.from(byId.values());
  if (!d.settings.sources.find(s => s.id === d.settings.activeSourceId)) {
    d.settings.activeSourceId = 'monoschinos';
  }
  return d;
}

function load() {
  const p = getStorePath();
  try {
    if (fs.existsSync(p)) {
      const raw = fs.readFileSync(p, 'utf-8');
      return mergeDefaults(JSON.parse(raw));
    }
  } catch (e) {
    console.error('Failed to load store:', e);
  }
  return defaultData();
}

function save(data, { touch = true } = {}) {
  const p = getStorePath();
  if (touch) data.updatedAt = Date.now();
  else if (!Number(data.updatedAt)) data.updatedAt = Date.now();
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(data, null, 2), 'utf-8');
}

let data = null;
function ensure() {
  if (!data) data = load();
  return data;
}

function getHistory() { return ensure().history; }
function getHistoryItem(animeUrl) { return ensure().history[animeUrl] || null; }

function saveProgress({ animeUrl, title, image, episode, progress, duration, sourceId, episodeCount }) {
  const d = ensure();
  const ep = Number(episode) || 1;
  const prevEntry = d.history[animeUrl] || {};
  const entry = {
    ...prevEntry,
    title: title || prevEntry.title || '',
    image: image || prevEntry.image || '',
    url: animeUrl,
    lastEpisode: ep,
    sourceId: sourceId || prevEntry.sourceId || d.settings.activeSourceId,
    updatedAt: Date.now(),
  };

  entry.episodes = { ...(prevEntry.episodes || {}) };
  const prevEp = entry.episodes[ep] || {};
  let p = Number(progress) || 0;
  let dur = Number(duration) || 0;
  // No borrar el progreso ya guardado al abrir un episodio desde cero.
  if (p <= 0 && prevEp.progress > 0) p = prevEp.progress;
  if (!dur && prevEp.duration) dur = prevEp.duration;

  const completed = !!prevEp.completed
    || (dur > 0 && p > 0 && (dur - p <= 30 || p / dur >= 0.92));

  entry.episodes[ep] = {
    progress: p,
    duration: dur,
    completed,
    updatedAt: Date.now(),
  };

  entry.progress = p;
  entry.duration = dur;
  if (episodeCount) entry.episodeCount = Number(episodeCount) || entry.episodeCount;
  else if (prevEntry.episodeCount) entry.episodeCount = prevEntry.episodeCount;

  d.history[animeUrl] = entry;
  save(d);
  return entry;
}

function markEpisode({ animeUrl, title, image, episode, sourceId, completed = true }) {
  const d = ensure();
  const ep = Number(episode) || 1;
  const prevEntry = d.history[animeUrl] || {};
  const entry = {
    ...prevEntry,
    title: title || prevEntry.title || '',
    image: image || prevEntry.image || '',
    url: animeUrl,
    lastEpisode: prevEntry.lastEpisode || ep,
    sourceId: sourceId || prevEntry.sourceId || d.settings.activeSourceId,
    updatedAt: Date.now(),
  };
  entry.episodes = { ...(prevEntry.episodes || {}) };
  const prevEp = entry.episodes[ep] || {};
  entry.episodes[ep] = {
    progress: completed ? (prevEp.duration || 0) : prevEp.progress || 0,
    duration: prevEp.duration || 0,
    completed: !!completed,
    updatedAt: Date.now(),
  };
  d.history[animeUrl] = entry;
  save(d);
  return entry;
}

function removeHistory(animeUrl) {
  const d = ensure();
  delete d.history[animeUrl];
  save(d);
}

// Sustituye las fuentes por la lista compartida de la nube (solo la escribe el
// admin). Las integradas siempre existen; la nube puede traer personalizadas
// y ajustes de las integradas (URL base, habilitada). Si la activa deja de
// valer, se pasa a la primera habilitada.
function replaceSharedSources(list) {
  const d = ensure();
  const incoming = Array.isArray(list) ? list : [];
  const clean = [];
  const seen = new Set();
  for (const s of incoming) {
    const id = String((s && s.id) || '').trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    clean.push({
      id,
      name: String((s && s.name) || id).trim(),
      baseUrl: normalizeBaseUrl((s && s.baseUrl) || ''),
      type: String((s && s.type) || 'generic'),
      enabled: (s && s.enabled) !== false,
      builtin: !!DEFAULT_SOURCES.find(b => b.id === id),
    });
  }
  const byId = new Map(clean.map(s => [s.id, s]));
  for (const def of DEFAULT_SOURCES) {
    if (!byId.has(def.id)) byId.set(def.id, { ...def });
    else byId.set(def.id, { ...def, ...byId.get(def.id), builtin: true, type: def.type });
  }
  d.settings.sources = Array.from(byId.values());
  if (!d.settings.sources.find(s => s.id === d.settings.activeSourceId && s.enabled)) {
    const first = d.settings.sources.find(s => s.enabled);
    d.settings.activeSourceId = first ? first.id : 'monoschinos';
  }
  save(d);
  return d.settings.sources;
}

// Vacía por completo el fichero de la cuenta activa (para empezar de cero).
function resetActive() {
  data = defaultData();
  data.updatedAt = Date.now();
  save(data);
  return { ok: true };
}

function getFavorites() { return ensure().favorites; }
function isFavorite(animeUrl) { return !!ensure().favorites[animeUrl]; }

function toggleFavorite({ animeUrl, title, image, sourceId, episodeCount }) {
  const d = ensure();
  if (d.favorites[animeUrl]) {
    delete d.favorites[animeUrl];
    save(d);
    return { favorite: false };
  }
  d.favorites[animeUrl] = {
    title: title || '',
    image: image || '',
    url: animeUrl,
    sourceId: sourceId || d.settings.activeSourceId,
    addedAt: Date.now(),
    episodeCount: Number(episodeCount) || 0,
    newEpisodes: 0,
  };
  save(d);
  return { favorite: true };
}

function updateFavoriteMeta(animeUrl, meta = {}) {
  const d = ensure();
  const fav = d.favorites[animeUrl];
  if (!fav) return null;
  const prevCount = Number(fav.episodeCount) || 0;
  const nextCount = Number(meta.episodeCount) || 0;
  if (meta.title) fav.title = meta.title;
  if (meta.image) fav.image = meta.image;
  if (nextCount > 0) {
    fav.episodeCount = nextCount;
    if (prevCount > 0 && nextCount > prevCount) {
      fav.newEpisodes = Math.max(Number(fav.newEpisodes) || 0, nextCount - prevCount);
    }
  }
  save(d);
  return fav;
}

function clearFavoriteNews(animeUrl) {
  const d = ensure();
  const fav = d.favorites[animeUrl];
  if (!fav) return;
  fav.newEpisodes = 0;
  save(d);
}

function getLists() {
  const d = ensure();
  const out = DEFAULT_LISTS.map(l => ({
    ...l,
    count: Object.keys(d.lists[l.id] || {}).length,
  }));
  for (const [id, meta] of Object.entries(d.listNames || {})) {
    if (DEFAULT_LISTS.some(l => l.id === id)) continue;
    if (!d.lists[id] || typeof d.lists[id] !== 'object') continue;
    out.push({
      id,
      name: (meta && meta.name) || id,
      count: Object.keys(d.lists[id]).length,
      custom: true,
    });
  }
  return out;
}

function createList(name) {
  const d = ensure();
  const clean = String(name || '').trim().slice(0, 60);
  if (!clean) throw new Error('Ponle un nombre a la lista');
  let id = 'lista-' + clean.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (!id || id === 'lista-') id = 'lista';
  let n = 0;
  let finalId = id;
  while (d.lists[finalId] || DEFAULT_LISTS.some(l => l.id === finalId)) {
    n += 1;
    finalId = `${id}-${n}`;
  }
  d.lists[finalId] = {};
  d.listNames[finalId] = { name: clean };
  save(d);
  return { id: finalId, name: clean };
}

function deleteList(listId) {
  const d = ensure();
  if (DEFAULT_LISTS.some(l => l.id === listId)) throw new Error('No se puede eliminar esta lista');
  delete d.lists[listId];
  if (d.listNames) delete d.listNames[listId];
  save(d);
  return { ok: true };
}

function getListItems(listId) {
  const d = ensure();
  return Object.values(d.lists[listId] || {}).sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
}

function findListFor(animeUrl) {
  const d = ensure();
  return Object.keys(d.lists || {}).filter(id => d.lists[id] && d.lists[id][animeUrl]);
}

function toggleListItem({ listId, animeUrl, title, image, sourceId }) {
  const d = ensure();
  if (!d.lists[listId]) throw new Error('Lista no encontrada');
  const list = d.lists[listId];
  if (list[animeUrl]) {
    delete list[animeUrl];
    save(d);
    return { added: false, listId };
  }
  list[animeUrl] = {
    title: title || '',
    image: image || '',
    url: animeUrl,
    sourceId: sourceId || d.settings.activeSourceId,
    addedAt: Date.now(),
  };
  save(d);
  return { added: true, listId };
}

function removeListItem({ listId, animeUrl }) {
  const d = ensure();
  if (d.lists[listId]) {
    delete d.lists[listId][animeUrl];
    save(d);
  }
}

function getSettings() {
  const d = ensure();
  return JSON.parse(JSON.stringify(d.settings));
}

function getSources() { return getSettings().sources; }
function getActiveSourceId() { return getSettings().activeSourceId; }

function setActiveSourceId(sourceId) {
  const d = ensure();
  if (!d.settings.sources.find(s => s.id === sourceId && s.enabled)) {
    throw new Error('Fuente no encontrada o deshabilitada');
  }
  d.settings.activeSourceId = sourceId;
  save(d);
  return d.settings.activeSourceId;
}

function updatePlayerSettings(patch = {}) {
  const d = ensure();
  d.settings.player = { ...DEFAULT_PLAYER, ...(d.settings.player || {}), ...patch };
  save(d);
  return d.settings.player;
}

function setCheckUpdatesOnStart(value) {
  const d = ensure();
  d.settings.checkUpdatesOnStart = !!value;
  save(d);
  return d.settings.checkUpdatesOnStart;
}

function getTheme() {
  return normalizeTheme(ensure().settings.theme);
}

function setTheme(theme) {
  const d = ensure();
  d.settings.theme = normalizeTheme(theme);
  save(d);
  return d.settings.theme;
}

function getChangelogSeen() {
  return String(ensure().settings.changelogSeen || '');
}

function setChangelogSeen(version) {
  const d = ensure();
  d.settings.changelogSeen = String(version || '');
  save(d);
  return d.settings.changelogSeen;
}

function getAppUpdatesAuto() {
  const d = ensure();
  if (!d.settings.appUpdates) d.settings.appUpdates = { auto: true };
  return d.settings.appUpdates.auto !== false;
}

function setAppUpdatesAuto(value) {
  const d = ensure();
  d.settings.appUpdates = { auto: !!value };
  save(d);
  return d.settings.appUpdates.auto;
}

function getDiscordSettings() {
  const d = ensure();
  const saved = { enabled: false, clientId: '', ...(d.settings.discord || {}) };
  // Migración: instalaciones antiguas sin ID usan el oficial integrado.
  if (!/^\d{5,25}$/.test(saved.clientId || '')) saved.clientId = '1577593715021713450';
  return saved;
}

function setDiscordSettings(patch = {}) {
  const d = ensure();
  const current = getDiscordSettings();
  d.settings.discord = {
    ...current,
    enabled: patch.enabled !== undefined ? !!patch.enabled : !!current.enabled,
    clientId: patch.clientId !== undefined
      ? (/^\d{5,25}$/.test(String(patch.clientId).trim()) ? String(patch.clientId).trim() : current.clientId)
      : (current.clientId || '1577593715021713450'),
  };
  save(d);
  return d.settings.discord;
}

function getRecentSearches() {
  return ensure().recentSearches || [];
}

function addRecentSearch(query) {
  const q = String(query || '').trim();
  if (!q) return getRecentSearches();
  const d = ensure();
  const list = (d.recentSearches || []).filter(item => item.toLowerCase() !== q.toLowerCase());
  list.unshift(q);
  d.recentSearches = list.slice(0, 12);
  save(d);
  return d.recentSearches;
}

function clearRecentSearches() {
  const d = ensure();
  d.recentSearches = [];
  save(d);
  return [];
}

function upsertSource(source) {
  const d = ensure();
  const id = (source.id || '').trim() || slugId(source.name);
  const existing = d.settings.sources.find(s => s.id === id);
  if (existing && existing.builtin) {
    // only allow toggling enabled/baseUrl for builtins? allow baseUrl+enabled
    existing.enabled = source.enabled !== false;
    if (source.baseUrl) existing.baseUrl = normalizeBaseUrl(source.baseUrl);
    if (source.name) existing.name = source.name.trim();
    save(d);
    return existing;
  }
  const entry = {
    id,
    name: (source.name || id).trim(),
    baseUrl: normalizeBaseUrl(source.baseUrl || ''),
    type: source.type || 'generic',
    enabled: source.enabled !== false,
    builtin: false,
  };
  if (!entry.baseUrl) throw new Error('La URL base es requerida');
  if (existing) Object.assign(existing, entry);
  else d.settings.sources.push(entry);
  save(d);
  return entry;
}

function removeSource(sourceId) {
  const d = ensure();
  const src = d.settings.sources.find(s => s.id === sourceId);
  if (!src) return;
  if (src.builtin) throw new Error('No se puede eliminar una fuente integrada');
  d.settings.sources = d.settings.sources.filter(s => s.id !== sourceId);
  if (d.settings.activeSourceId === sourceId) d.settings.activeSourceId = 'monoschinos';
  save(d);
}

function getAnilistId(animeUrl) {
  return ensure().aniskipIds[animeUrl] || null;
}
function setAnilistId(animeUrl, id) {
  const d = ensure();
  if (!animeUrl) return null;
  d.aniskipIds[animeUrl] = Number(id) || 0;
  save(d);
  return d.aniskipIds[animeUrl];
}

// Estadísticas calculadas del historial.
function getStats() {
  const d = ensure();
  let episodesSeen = 0;
  let episodesCompleted = 0;
  let seconds = 0;
  for (const entry of Object.values(d.history)) {
    for (const ep of Object.values(entry.episodes || {})) {
      if ((ep.progress || 0) > 30 || ep.completed) episodesSeen += 1;
      if (ep.completed) episodesCompleted += 1;
      seconds += Number(ep.progress) || 0;
    }
  }
  return {
    animes: Object.keys(d.history).length,
    favorites: Object.keys(d.favorites).length,
    episodesSeen,
    episodesCompleted,
    seconds,
  };
}

function exportData() {
  return JSON.parse(JSON.stringify(ensure()));
}

function importData(raw, { merge = true } = {}) {
  const incoming = mergeDefaults(raw || {});
  if (!merge) {
    // Reemplazo total (sincronización con la nube): se conserva la marca de
    // tiempo que traiga el blob para no perder el "quién es más nuevo".
    const stamp = Number((raw || {}).updatedAt) || 0;
    if (stamp) incoming.updatedAt = stamp;
    data = incoming;
    save(data, { touch: !stamp });
    return { ok: true, replaced: true };
  }
  const d = ensure();
  d.history = { ...incoming.history, ...d.history };
  d.favorites = { ...incoming.favorites, ...d.favorites };
  for (const list of DEFAULT_LISTS) {
    d.lists[list.id] = { ...(incoming.lists[list.id] || {}), ...(d.lists[list.id] || {}) };
  }
  // Listas personalizadas: se mezclan por id sin perder ningún lado.
  d.listNames = { ...(incoming.listNames || {}), ...(d.listNames || {}) };
  for (const key of Object.keys(incoming.lists || {})) {
    if (DEFAULT_LISTS.some(l => l.id === key)) continue;
    d.lists[key] = { ...(incoming.lists[key] || {}), ...(d.lists[key] || {}) };
  }
  d.settings.player = { ...incoming.settings.player, ...d.settings.player };
  if (incoming.settings && incoming.settings.theme) d.settings.theme = normalizeTheme(incoming.settings.theme);
  d.recentSearches = Array.from(new Set([
    ...(d.recentSearches || []),
    ...(incoming.recentSearches || []),
  ])).slice(0, 12);
  d.aniskipIds = { ...(incoming.aniskipIds || {}), ...(d.aniskipIds || {}) };
  save(d);
  return { ok: true, replaced: false };
}

function slugId(name) {
  return String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `src-${Date.now()}`;
}
function normalizeBaseUrl(u) {
  let s = String(u || '').trim();
  if (!s) return '';
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  return s.replace(/\/+$/, '');
}

module.exports = {
  DEFAULT_LISTS,
  storePath: getStorePath,
  setActiveFile,
  getHistory, getHistoryItem, saveProgress, markEpisode, removeHistory,
  getFavorites, isFavorite, toggleFavorite, updateFavoriteMeta, clearFavoriteNews,
  getLists, getListItems, findListFor, toggleListItem, removeListItem,
  createList, deleteList,
  getSettings, getSources, getActiveSourceId, setActiveSourceId,
  updatePlayerSettings, setCheckUpdatesOnStart, getTheme, setTheme,
  getChangelogSeen, setChangelogSeen,
  getAppUpdatesAuto, setAppUpdatesAuto,
  getDiscordSettings, setDiscordSettings,
  getRecentSearches, addRecentSearch, clearRecentSearches,
  upsertSource, removeSource,
  getAnilistId, setAnilistId,
  getStats, exportData, importData,
  resetActive, replaceSharedSources,
};
