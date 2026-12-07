/* Puente window.api para Android (Capacitor). Solo se instala fuera de
 * Electron y dentro de la app nativa; el renderer no cambia.
 * Incluye: fetch nativo (sin CORS), store local, providers directos,
 * respaldo JKanime, mega en iframe y aviso de updates vía GitHub.
 */
import { Buffer as Buf } from 'buffer';
import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import { App } from '@capacitor/app';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import * as store from './store-mobile.js';
import { getProviderForSource } from '../providers/index.js';
import * as aniskip from '../aniskip.js';

if (typeof window !== 'undefined') {
  window.Buffer = window.Buffer || Buf;
  window.global = window;
  window.process = window.process || { env: {} };
}

const UA = 'Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

// ---- fetch nativo (evita el CORS del WebView) con respaldo a fetch normal ----
const nativeFetch = ('fetch' in window) ? window.fetch.bind(window) : null;

function headersToObject(headers) {
  const out = {};
  if (!headers) return out;
  if (typeof headers.forEach === 'function') {
    headers.forEach((v, k) => { out[k] = v; });
    return out;
  }
  if (Array.isArray(headers)) {
    for (const [k, v] of headers) out[k] = v;
    return out;
  }
  return { ...headers };
}

async function nativeFetchWrap(url, init = {}) {
  const method = (init.method || 'GET').toUpperCase();
  const headers = headersToObject(init.headers);
  let body = init.body;
  if (body !== undefined && body !== null && typeof body !== 'string' && !(body instanceof ArrayBuffer) && !(body instanceof Uint8Array)) {
    try { body = JSON.stringify(body); } catch { body = String(body); }
  }
  const res = await CapacitorHttp.request({
    url: String(url),
    method,
    headers,
    data: body,
    responseType: 'arraybuffer',
    connectTimeout: 20000,
    readTimeout: 20000,
  });
  const buf = res.data instanceof ArrayBuffer ? res.data : new Uint8Array(res.data || []).buffer;
  const hMap = {};
  for (const [k, v] of Object.entries(res.headers || {})) hMap[String(k).toLowerCase()] = Array.isArray(v) ? v.join(', ') : String(v);
  const text = () => Promise.resolve(new TextDecoder().decode(buf));
  const json = async () => JSON.parse(await text());
  const reader = () => {
    let done = false;
    return {
      read: async () => {
        if (done) return { done: true, value: undefined };
        done = true;
        return { done: false, value: new Uint8Array(buf) };
      },
      cancel: async () => { done = true; },
      releaseLock: () => {},
    };
  };
  return {
    ok: res.status >= 200 && res.status < 300,
    status: res.status,
    headers: { get: (n) => hMap[String(n).toLowerCase()] ?? null, raw: () => res.headers || {} },
    text, json,
    arrayBuffer: async () => buf,
    body: { getReader: reader },
  };
}

async function mobileFetch(url, init = {}) {
  if (!isDirectFetch()) {
    try {
      if (Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform()) {
        return await nativeFetchWrap(url, init);
      }
    } catch {}
  }
  if (!nativeFetch) throw new Error('fetch no disponible');
  return nativeFetch(url, init);
}

function isDirectFetch() {
  try { return localStorage.getItem('animex.mobile.directFetch') === '1'; } catch { return false; }
}

if (typeof window !== 'undefined' && typeof window.fetch === 'function') {
  try {
    const origFetch = window.fetch.bind(window);
    window.__animexOrigFetch = origFetch;
    window.fetch = (url, init) => mobileFetch(url, init).catch(() => origFetch(url, init));
  } catch {}
}

// ---- utilidades ----
function esc(s) { return String(s == null ? '' : s); }
function cleanTitle(title) {
  return String(title || '')
    .replace(/\.{3,}\s*$/g, '')
    .replace(/\s*[\(\[]?\b(audio\s+)?(latino|castellano|cast|espa[nñ]ol|sub\s*espa[nñ]ol)\b[\)\]]?\s*$/i, '')
    .trim();
}

function getActiveProvider(sourceId) {
  const settings = store.getSettings();
  const id = sourceId || settings.activeSourceId;
  const source = settings.sources.find(s => s.id === id) || settings.sources.find(s => s.enabled) || settings.sources[0];
  return { provider: getProviderForSource(source), source };
}

const storeListeners = new Set();
function emitStoreChanged() {
  for (const cb of [...storeListeners]) { try { cb(); } catch {} }
}
let emitTimer = null;
function emitStoreSoon() {
  clearTimeout(emitTimer);
  emitTimer = setTimeout(emitStoreChanged, 300);
}

function done(payload, source) {
  return { ...payload, sourceId: source.id, sourceName: source.name };
}

async function jkFallback(animeUrl, episode, title, excluded) {
  const settings = store.getSettings();
  const jkSource = settings.sources.find(s => s.type === 'jkanime' && s.enabled);
  if (!jkSource || !title) return null;
  const clean = cleanTitle(title);
  const titlesToTry = [...new Set([clean, String(title).trim()].filter(Boolean))];
  for (const t of titlesToTry) {
    try {
      const jkProvider = getProviderForSource(jkSource);
      const jkDetail = await jkProvider.getAnimeDetails(t);
      const jkRes = await jkProvider.getEpisodeStream(jkDetail.url, episode, { exclude: excluded });
      if (jkRes && jkRes.url) {
        if (excluded.includes(jkRes.url)) continue;
        return { ...jkRes, sourceId: jkSource.id, sourceName: `${jkSource.name} (respaldo)`, fallbackFrom: 'MonosChinos' };
      }
    } catch {}
  }
  return null;
}

function pickEmbedServer(servers, excluded, preferServer) {
  let list = (servers || []).filter(s => !excluded.includes(s.embedUrl || s.url));
  if (preferServer && preferServer !== 'auto') {
    const idx = list.findIndex(s => (s.embedUrl || s.url) === preferServer || s.name === preferServer);
    if (idx > 0) list = [list[idx], ...list.slice(0, idx), ...list.slice(idx + 1)];
  }
  return list;
}

// ---- API compatible con preload de Electron ----
const TYPE_ALIASES = {
  anime: ['anime', 'serie', 'series', 'tv', ''],
  pelicula: ['pelicula', 'movie', 'film'],
  ova: ['ova'],
  ona: ['ona'],
  especial: ['especial', 'especiales', 'special', 'specials'],
  corto: ['corto', 'cortos', 'short'],
  donghua: ['donghua'],
  'audio-japones': ['audio'],
};
function normTypeValue(v) {
  try {
    return String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  } catch {
    return String(v || '').toLowerCase().trim();
  }
}
function filterByType(results, type) {
  const t = String(type || '').trim();
  if (!t) return results;
  const allowed = TYPE_ALIASES[t] || [t];
  return (results || []).filter(it => allowed.includes(normTypeValue(it.type)));
}

const api = {
  search: async (query, page = 1, sourceId, filters) => {
    const { provider, source } = getActiveProvider(sourceId);
    const f = filters || {};
    const genres = Array.isArray(f.genre) ? f.genre.map(g => String(g || '').trim()).filter(Boolean) : (f.genre ? [String(f.genre)] : []);
    const applyType = (res) => {
      if (source.type !== 'monoschinos') res.results = filterByType(res.results, f.type);
      return res;
    };
    if (genres.length <= 1) {
      const res = await provider.search(query || '', page || 1, { ...f, genre: genres[0] || '' });
      const out = { ...res, sourceId: source.id, sourceName: source.name };
      return applyType(out);
    }
    const seen = new Set();
    const merged = [];
    let hasNext = false;
    let firstErr = null;
    for (const g of genres) {
      try {
        const r = await provider.search(query || '', page || 1, { ...f, genre: g });
        for (const it of (r.results || [])) {
          const k = it.url || it.href || it.title;
          if (!k || seen.has(k)) continue;
          seen.add(k);
          merged.push(it);
        }
        hasNext = hasNext || !!r.hasNext;
      } catch (e) {
        if (!firstErr) firstErr = e;
      }
    }
    if (!merged.length && firstErr) throw firstErr;
    const outMerged = { results: merged, page: page || 1, hasNext, query: query || '', sourceId: source.id, sourceName: source.name };
    return applyType(outMerged);
  },

  getAnimeDetails: async (payload) => {
    const { url, title, href, sourceId } = payload || {};
    const { provider, source } = getActiveProvider(sourceId);
    const res = await provider.getAnimeDetails(url || href || title, href || url);
    return { ...res, sourceId: source.id, sourceName: source.name };
  },

  getEpisodeStream: async (payload) => {
    const { animeUrl, episode, sourceId, title, preferServer, exclude } = payload || {};
    const { provider, source } = getActiveProvider(sourceId);
    const excluded = Array.isArray(exclude) ? exclude.filter(Boolean) : [];

    if (preferServer === 'jkanime' && source.type === 'monoschinos') {
      const jk = await jkFallback(animeUrl, episode, title, excluded);
      if (jk) return jk;
    }

    const res = await provider.getEpisodeStream(animeUrl, episode, { exclude: excluded });
    if (res.type === 'iframe' || res.type === 'none') {
      let embeds = pickEmbedServer(res.servers, excluded, preferServer);
      if (source.type !== 'jkanime' && source.type !== 'animeflv') {
        embeds = pickEmbedServer((res.servers || []).filter(s =>
          /streamwish|lulustream/i.test(`${s.name} ${s.url}`)), excluded, preferServer);
      } else {
        const pref = ['mp4upload', 'filemoon', 'mixdrop', 'voe', 'dood', 'streamtape', 'streamwish', 'lulustream', 'uqload'];
        const score = (s) => {
          const hay = `${s.name || ''} ${s.url || ''}`.toLowerCase();
          if (hay.includes('mega')) return 998;
          const i = pref.findIndex(p => hay.includes(p));
          return i === -1 ? 999 : i;
        };
        embeds = [...embeds].sort((a, b) => score(a) - score(b));
      }
      // Sin ventana oculta en móvil: se devuelve el mejor embed directo y,
      // como último recurso, Mega en iframe.
      const mega = (res.servers || []).find(s =>
        /mega/i.test(`${s.name} ${s.url}`) && !excluded.includes(s.embedUrl || s.url));
      const first = embeds.find(s => !/mega/i.test(`${s.name} ${s.url}`));
      if (first) {
        const u = first.embedUrl || first.url;
        return done({ ...res, url: u, type: 'iframe', source: first.name || 'embed', serverUrl: u }, source);
      }
      if (mega) {
        const mu = mega.embedUrl || mega.url;
        return done({ ...res, url: mu, type: 'iframe', source: mega.name || 'Mega', serverUrl: mu }, source);
      }
      if (source.type === 'monoschinos') {
        const jk = await jkFallback(animeUrl, episode, title, excluded);
        if (jk) return jk;
      }
    } else if (preferServer === 'jkanime') {
      const jk = await jkFallback(animeUrl, episode, title, excluded);
      if (jk) return jk;
    }
    return done(res, source);
  },

  getHistory: async () => {
    const h = store.getHistory();
    return Object.values(h).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  },
  getHistoryItem: async (animeUrl) => store.getHistoryItem(animeUrl),
  saveProgress: async (payload) => { const r = store.saveProgress(payload); emitStoreSoon(); return r; },
  markEpisode: async (payload) => { const r = store.markEpisode(payload); emitStoreSoon(); return r; },
  removeHistory: async (animeUrl) => { store.removeHistory(animeUrl); emitStoreSoon(); return { ok: true }; },

  getFavorites: async () => {
    const f = store.getFavorites();
    return Object.values(f).sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
  },
  isFavorite: async (animeUrl) => ({ favorite: store.isFavorite(animeUrl) }),
  toggleFavorite: async (payload) => { const r = store.toggleFavorite(payload); emitStoreSoon(); return r; },
  updateFavoriteMeta: async (animeUrl, meta) => store.updateFavoriteMeta(animeUrl, meta),
  clearFavoriteNews: async (animeUrl) => { store.clearFavoriteNews(animeUrl); return { ok: true }; },

  getLists: async () => store.getLists(),
  getListItems: async (listId) => store.getListItems(listId),
  listsFor: async (animeUrl) => store.findListFor(animeUrl),
  toggleListItem: async (payload) => { const r = store.toggleListItem(payload); emitStoreSoon(); return r; },
  removeListItem: async (payload) => { store.removeListItem(payload); emitStoreSoon(); return { ok: true }; },
  createList: async ({ name }) => { const r = store.createList(name); emitStoreSoon(); return r; },
  deleteList: async ({ listId }) => { const r = store.deleteList(listId); emitStoreSoon(); return r; },

  checkUpdates: async () => {
    const sources = store.getSettings().sources;
    const favorites = Object.values(store.getFavorites());
    const updates = [];
    for (const fav of favorites) {
      const source = sources.find(s => s.id === fav.sourceId && s.enabled) || sources.find(s => s.enabled);
      if (!source) continue;
      try {
        const provider = getProviderForSource(source);
        const detail = await provider.getAnimeDetails(fav.url, fav.url);
        const count = Number(detail.episodeCount) || 0;
        const prev = Number(fav.episodeCount) || 0;
        store.updateFavoriteMeta(fav.url, {
          episodeCount: count, title: detail.title || fav.title, image: detail.image || fav.image,
        });
        if (prev > 0 && count > prev) updates.push({ url: fav.url, title: fav.title, newCount: count - prev, total: count });
      } catch {}
      await new Promise(r => setTimeout(r, 350));
    }
    return { updates, favorites: Object.values(store.getFavorites()) };
  },

  getRecentSearches: async () => store.getRecentSearches(),
  addRecentSearch: async (query) => store.addRecentSearch(query),
  clearRecentSearches: async () => store.clearRecentSearches(),

  setDiscord: async () => ({ enabled: false, status: { connected: false } }),
  setDiscordActivity: async () => ({ connected: false }),

  aniskipGet: async (payload) => {
    try {
      const { animeUrl, title, episode, episodeLength } = payload || {};
      const ep = Number(episode) || 0;
      if (!ep) return { anilistId: null, skip: null };
      let id = animeUrl ? store.getAnilistId(animeUrl) : null;
      if (!id && title) {
        const found = await aniskip.findAnilistId(title);
        if (found && found.id) {
          id = found.id;
          if (animeUrl) store.setAnilistId(animeUrl, id);
        }
      }
      const manual = aniskip.getManualSkip(animeUrl, ep);
      if (!id && !manual) return { anilistId: null, skip: null };
      let skip = null;
      if (id) {
        try { skip = await aniskip.getSkipTimes(id, ep, episodeLength); } catch {}
      }
      if (manual && manual.op) {
        skip = {
          op: manual.op,
          ed: (skip && skip.ed) || null,
          episodeLength: (skip && skip.episodeLength) || Number(episodeLength) || 0,
        };
        return { anilistId: id, skip, manual: true };
      }
      return { anilistId: id, skip };
    } catch {
      return { anilistId: null, skip: null };
    }
  },

  ocrRecognize: async () => ({ error: 'OCR no disponible en la app móvil' }),
  onOcrProgress: () => () => {},

  openSubtitles: async () => new Promise((resolve) => {
    try {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.srt,.vtt,.txt';
      input.onchange = () => {
        const file = input.files && input.files[0];
        if (!file) { resolve({ canceled: true }); return; }
        if (file.size > 5 * 1024 * 1024) { resolve({ error: 'El archivo es demasiado grande (máx. 5 MB)' }); return; }
        const reader = new FileReader();
        reader.onload = () => resolve({ name: file.name, content: String(reader.result || '') });
        reader.onerror = () => resolve({ error: 'No se pudo leer el archivo' });
        reader.readAsText(file);
      };
      input.oncancel = () => resolve({ canceled: true });
      input.click();
    } catch (e) {
      resolve({ error: String((e && e.message) || e) });
    }
  }),
  downloadEpisode: async (payload) => {
    const url = payload && payload.url;
    if (!/^https?:\/\//i.test(url || '')) throw new Error('URL no válida');
    await Browser.open({ url });
    return { ok: true, external: true };
  },
  openDownloadFolder: async () => ({ ok: true }),
  onDownloadProgress: () => () => {},

  getStats: async () => store.getStats(),
  exportData: async () => ({ canceled: true, mobile: true }),
  importData: async () => ({ canceled: true, mobile: true }),

  dataGet: async () => store.exportData(),
  dataReplace: async (raw) => {
    if (!raw || typeof raw !== 'object' || typeof raw.history !== 'object') throw new Error('Datos no válidos');
    const { email, displayName, photoURL, providers, updatedBy, updatedAtBy, ...clean } = raw;
    store.importData(clean, { merge: false });
    return { ok: true };
  },
  dataReset: async () => store.resetActive(),

  googleSignIn: async () => {
    try {
      const res = await FirebaseAuthentication.signIn({ providerId: 'google.com' });
      const idToken = res && (res.idToken || (res.user && res.user.idToken));
      if (!idToken || !window.firebase || !window.firebase.auth) throw new Error('Sin token de Google');
      const cred = window.firebase.auth.GoogleAuthProvider.credential(idToken, null);
      await window.firebase.auth().signInWithCredential(cred);
      emitStoreChanged();
      return { ok: true };
    } catch (e) {
      throw new Error('No se pudo entrar con Google: ' + ((e && e.message) || e));
    }
  },
  onStoreChanged: (cb) => {
    const handler = () => cb();
    storeListeners.add(handler);
    return () => storeListeners.delete(handler);
  },

  setAlwaysOnTop: async () => ({ value: false }),
  updatePlayerSettings: async (patch) => store.updatePlayerSettings(patch || {}),
  setCheckUpdatesOnStart: async ({ value }) => ({ value: store.setCheckUpdatesOnStart(value) }),
  setTheme: async ({ theme }) => ({ theme: store.setTheme(theme) }),
  setChangelogSeen: async ({ version }) => ({ version: store.setChangelogSeen(version) }),
  authSwitchUid: async ({ uid } = {}) => store.setActiveFile(uid),
  replaceSources: async (sources) => store.replaceSharedSources(sources || []),

  getSettings: async () => store.getSettings(),
  getSources: async () => store.getSources(),
  setActiveSource: async ({ sourceId }) => ({ activeSourceId: store.setActiveSourceId(sourceId) }),
  upsertSource: async (source) => store.upsertSource(source),
  removeSource: async (sourceId) => { store.removeSource(sourceId); return { ok: true }; },

  openExternal: async ({ url }) => {
    if (/^https?:/.test(url || '')) await Browser.open({ url });
    return { ok: true };
  },

  getAppVersion: async () => {
    try {
      const info = await App.getInfo();
      return info.version || '0.0.0-mobile';
    } catch { return '0.0.0-mobile'; }
  },
  getUpdateStatus: async () => ({ state: 'idle' }),
  checkAppUpdate: async () => {
    try {
      const info = await App.getInfo().catch(() => ({ version: '0.0.0-mobile' }));
      const r = await (window.__animexOrigFetch || fetch)('https://api.github.com/repos/soportenexadex-glitch/animex-desktop/releases/latest', { headers: { 'User-Agent': 'animex-android' } });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      const cmp = compareVersions(String(j.tag_name || '').replace(/^v/, ''), String(info.version || '').replace(/^v/, ''));
      if (cmp > 0) {
        const apk = (j.assets || []).find(a => /apk$/i.test(a.name || '')) || (j.assets || [])[0];
        return { state: 'available', version: j.tag_name, url: apk ? apk.browser_download_url : j.html_url };
      }
      return { state: 'none' };
    } catch (e) {
      return { state: 'error', message: String((e && e.message) || e).slice(0, 120) };
    }
  },
  downloadAppUpdate: async () => {
    const st = await api.checkAppUpdate();
    const url = st && st.url;
    if (!url || st.state !== 'available') throw new Error('No hay actualización disponible');
    await Browser.open({ url });
    return { ok: true, external: true };
  },
  installAppUpdate: async () => {
    const st = await api.checkAppUpdate();
    const url = st && st.url;
    if (!url) throw new Error('No hay actualización disponible');
    await Browser.open({ url });
    return { ok: true };
  },
  getAppUpdatesAuto: async () => ({ value: store.getAppUpdatesAuto() }),
  setAppUpdatesAuto: async (value) => ({ value: store.setAppUpdatesAuto(value) }),

  __mobile: true,

  // Diagnóstico de red: compara fetch directo del WebView contra el puente
  // nativo y prueba el endpoint de Firebase. Para el botón "Diagnosticar".
  netDiag: async () => {
    const out = {
      online: (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean') ? navigator.onLine : null,
      ua: (typeof navigator !== 'undefined' && navigator.userAgent) || '',
      directFetch: isDirectFetch(),
      isNative: false,
      plain: null,
      native: null,
      firebase: null,
    };
    try { out.isNative = !!(Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform()); } catch {}
    const t = async (fn) => {
      const t0 = Date.now();
      try {
        const r = await fn();
        return { ok: true, status: r && r.status, ms: Date.now() - t0 };
      } catch (e) {
        return { ok: false, error: String((e && e.message) || e).slice(0, 140), ms: Date.now() - t0 };
      }
    };
    const probe = 'https://www.google.com/generate_204';
    if (typeof window.__animexOrigFetch === 'function') {
      out.plain = await t(() => window.__animexOrigFetch(probe, { method: 'GET', signal: AbortSignal.timeout(10000) }));
    } else {
      out.plain = { ok: false, error: 'sin fetch original' };
    }
    if (out.isNative) {
      out.native = await t(async () => {
        const r = await CapacitorHttp.request({ url: probe, method: 'GET', responseType: 'text', connectTimeout: 10000, readTimeout: 10000 });
        if (r.status !== 200 && r.status !== 204) throw new Error('HTTP ' + r.status);
        return { status: r.status };
      });
    } else {
      out.native = { ok: false, error: 'no nativo' };
    }
    out.firebase = await t(async () => {
      const r = await window.fetch('https://identitytoolkit.googleapis.com/', { method: 'GET', signal: AbortSignal.timeout(10000) });
      return { status: r.status };
    });
    return out;
  },
  setDirectFetch: async (value) => {
    try { localStorage.setItem('animex.mobile.directFetch', value ? '1' : '0'); } catch {}
    return { directFetch: isDirectFetch() };
  },
};

function compareVersions(a, b) {
  const pa = String(a || '').split('.').map(x => parseInt(x, 10) || 0);
  const pb = String(b || '').split('.').map(x => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0) ? 1 : -1;
  }
  return 0;
}

// Solo fuera de Electron y dentro de la app nativa.
try {
  if (typeof window !== 'undefined' && window.Capacitor && !window.api) {
    let native = false;
    try { native = !!(Capacitor.isNativePlatform && Capacitor.isNativePlatform()); } catch {}
    if (native) window.api = api;
  }
} catch {}
