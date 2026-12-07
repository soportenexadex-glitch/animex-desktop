const { app, BrowserWindow, ipcMain, shell, session, dialog } = require('electron');
const crypto = require('crypto');
const http = require('http');
const path = require('path');
const fs = require('fs');
// Dónde guarda la caché de hosts caídos la validación HLS (también la lee
// la app móvil empaquetada a través de esta variable).
process.env.ANIMEX_DEADHOSTS_PATH = process.env.ANIMEX_DEADHOSTS_PATH
  || path.join(app.getPath('userData'), 'ani-es-dead-hosts.json');
const store = require('./store');
const updater = require('./updater');
const discord = require('./discord');
const aniskip = require('./aniskip');
const ocr = require('./ocr');
const { isValidHls, isHostDead, noteHost, isTimeoutErr } = require('./hlsvalidate');
const { getProviderForSource } = require('./providers');

let mainWindow;

function createWindow() {
  const iconPath = path.join(__dirname, '..', 'assets', 'animex-logo.png');
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 980,
    minHeight: 640,
    backgroundColor: '#0b0f17',
    title: 'AnimeX',
    ...(fs.existsSync(iconPath) ? { icon: iconPath } : {}),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
    show: false,
  });

  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.setMenuBarVisibility(false);
  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));

  // Registra errores del renderer en la consola principal para poder diagnosticar.
  mainWindow.webContents.on('console-message', (_event, level, message, line, sourceId) => {
    if (level >= 2) console.log(`[renderer] ${message} (${sourceId}:${line})`);
  });

  // Los reproductores embebidos intentan abrir ventanas de publicidad.
  // Las bloqueamos todas; los enlaces "Abrir en navegador" usan shell.openExternal vía IPC.
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  // Evita que un iframe de terceros redirija la app completa a una web de anuncios.
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!/^file:\/\//i.test(url)) event.preventDefault();
  });
}

// Redes de publicidad habituales en los reproductores de estos sitios.
const AD_HOSTS = /(^|\.)(wingsmob\.com|waust\.at|cortahewt\.com|dirdumaigre\.com|sxlzbz\.com|popads\.net|popcash\.net|onclickads\.net|exoclick\.com|juicyads\.com|propellerads\.com|adsterra\.com|doubleclick\.net|googlesyndication\.com|googletagmanager\.com)$/i;

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

// Resolución de embeds (streamwish y familia) a HLS directo usando una ventana oculta.
// Así el reproductor nativo gana seek/progreso y evitamos anuncios del iframe.
const pendingEmbedResolvers = new Map();

function resolveEmbedStream(url, timeoutMs = 12000) {
  return new Promise((resolve) => {
    let settled = false;
    const win = new BrowserWindow({
      show: false,
      width: 1280,
      height: 720,
      webPreferences: { contextIsolation: true, sandbox: true },
    });
    // UA de Chrome normal: algunos WAF (Filemoon y familia) bloquean el UA
    // con token "Electron" y el reproductor ni siquiera arranca.
    try { win.webContents.setUserAgent(UA); } catch {}
    // Muda: si cuela algún anuncio con audio en la ventana oculta, que no suene.
    try { win.webContents.setAudioMuted(true); } catch {}
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    const id = win.webContents.id;
    let timer = null;
    let deadTimer = null;

    const finish = (result) => {
      if (settled) return;
      settled = true;
      pendingEmbedResolvers.delete(id);
      if (timer) clearTimeout(timer);
      if (deadTimer) clearTimeout(deadTimer);
      try { win.destroy(); } catch {}
      resolve(result);
    };

    pendingEmbedResolvers.set(id, { finish, embedUrl: url });
    timer = setTimeout(() => finish(null), timeoutMs);

    // Si el mirror avisa de que el vídeo ya no existe, no esperamos al timeout.
    deadTimer = setTimeout(async () => {
      if (settled) return;
      try {
        const text = await win.webContents.executeJavaScript(
          `document.body ? document.body.innerText.slice(0, 400) : ''`
        );
        if (/no longer available|has been deleted|file was deleted|video is not found|file expired/i.test(text || '')) {
          finish(null);
        }
      } catch {}
    }, 5000);

    // Algunos mirrors redirigen por JS y la carga inicial aborta; no es un fallo,
    // la navegación continúa y la playlist llega después.
    win.loadURL(url).catch(() => {});
  });
}

// Prueba varios embeds en paralelo y se queda con el primero reproducible.
async function resolveFirstHls(urls, timeoutMs = 15000) {
  const list = (urls || []).filter(Boolean).slice(0, 4);
  if (!list.length) return null;

  return new Promise((resolve) => {
    let done = false;
    let pending = list.length;
    const finish = (result) => {
      if (done) return;
      done = true;
      clearTimeout(globalTimer);
      resolve(result);
    };
    const globalTimer = setTimeout(() => finish(null), timeoutMs);
    const settleOne = () => {
      pending -= 1;
      if (pending <= 0) finish(null);
    };

    for (const u of list) {
      resolveEmbedStream(u, timeoutMs)
        .then(async (cand) => {
          if (done) return;
          if (!cand || !cand.url) return settleOne();
          const ok = await isValidHls(cand.url, cand.referer);
          if (done) return;
          if (ok) return finish(cand);
          settleOne();
        })
        .catch(() => settleOne());
    }
  });
}

function setupHeaders() {
  const filter = { urls: ['*://*/*'] };

  session.defaultSession.webRequest.onBeforeRequest(filter, (details, callback) => {
    if (pendingEmbedResolvers.size) {
      const entry = pendingEmbedResolvers.get(details.webContentsId);
      if (entry && entry.finish) {
        const resolver = entry.finish;
        // Algunos mirrors (Filemoon y familia) exigen el Referer de su propia
        // página en la playlist y los segmentos: sin él, la validación los
        // descarta aunque en un navegador sí reproducen.
        const referer = entry.embedUrl;
        // Algunos mirrors sirven la playlist como .txt (p. ej. master.txt).
        if (/(\.m3u8(\?|$)|(master|playlist|index)\.txt(\?|$))/i.test(details.url)) {
          resolver({ url: details.url, type: 'hls', referer });
        }
        // En ventanas de resolución no se bloquea nada: algunos reproductores
        // no arrancan si les faltan sus scripts/anuncios. La ventana va muda
        // y se destruye al resolver, así que no molesta.
        return callback({});
      }
    }
    try {
      if (AD_HOSTS.test(new URL(details.url).hostname)) return callback({ cancel: true });
    } catch {}
    callback({});
  });

  // Respaldo: detectar la playlist por su content-type.
  session.defaultSession.webRequest.onHeadersReceived(filter, (details, callback) => {
    if (pendingEmbedResolvers.size) {
      const entry = pendingEmbedResolvers.get(details.webContentsId);
      const resolver = entry && entry.finish;
      const referer = entry && entry.embedUrl;
      const raw = details.responseHeaders || {};
      const ct = (raw['Content-Type'] || raw['content-type'] || [''])[0] || '';
      if (resolver && /mpegurl/i.test(ct)) resolver({ url: details.url, type: 'hls', referer });
    }

    const headers = { ...details.responseHeaders };
    headers['Access-Control-Allow-Origin'] = ['*'];
    headers['Access-Control-Allow-Headers'] = ['*'];
    delete headers['x-frame-options'];
    delete headers['X-Frame-Options'];
    delete headers['content-security-policy'];
    delete headers['Content-Security-Policy'];
    callback({ responseHeaders: headers });
  });

  session.defaultSession.webRequest.onBeforeSendHeaders(filter, (details, callback) => {
    const headers = { ...details.requestHeaders };
    let host = '';
    try { host = new URL(details.url).hostname.toLowerCase(); } catch {}

    // Hosts de los reproductores embebidos de MonosChinos.
    const monoEmbed = /(^|\.)(monoschinos2?\.net|mp4upload\.com|streamwish\.to|hglamioz\.com|niramirus\.com|luluvdo\.com|voe\.sx|mixdrop\.[a-z]+|bysesukior\.com|filemoon\.[a-z]+|vidhide\.com|filelions\.top|uqload\.[a-z]+|doodstream\.com|dooodster\.com|rpmplayer\.rpmvip\.com|streamtape\.com)$/i;
    // Hosts propios de JKanime y su CDN de vídeo.
    const jkEmbed = /(^|\.)(jkanime\.net|mediafire\.com|playmudos\.com)$/i;

    if (/mp4upload\.com$/i.test(host)) {
      headers['Referer'] = 'https://mp4upload.com/';
      headers['Origin'] = 'https://mp4upload.com';
    } else if (monoEmbed.test(host)) {
      // Solo Referer: reescribir Origin rompe el CORS de los CDN de vídeo.
      headers['Referer'] = 'https://vww.monoschinos2.net/';
    } else if (jkEmbed.test(host)) {
      headers['Referer'] = 'https://jkanime.net/';
    }
    headers['User-Agent'] = headers['User-Agent'] || UA;
    callback({ requestHeaders: headers });
  });
}

function getActiveProvider(sourceId) {
  const settings = store.getSettings();
  const id = sourceId || settings.activeSourceId;
  const source = settings.sources.find(s => s.id === id) || settings.sources.find(s => s.enabled) || settings.sources[0];
  return { provider: getProviderForSource(source), source };
}

// El filtro de género puede venir como string (un género) o como array
// (varios géneros desde el selector múltiple). Siempre se devuelve array.
function normalizeGenreFilter(genre) {
  const arr = Array.isArray(genre) ? genre : (genre ? [genre] : []);
  return arr.map(g => String(g || '').trim()).filter(g => g && g !== 'todos' && g !== 'all');
}

// Filtro de tipo en la orquestación (los proveedores no se tocan): para las
// fuentes que ignoran el filtro (JKanime), se filtra por el `type` que trae
// cada resultado. MonosChinos ya filtra en servidor y no se vuelve a tocar.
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

// Estado de un enlace de Mega vía su API pública: 'alive' | 'dead' | 'unknown'.
// (Un iframe de Mega caído no emite error detectable, así que se valida antes
// de ponerlo; ante duda de red se permite: mejor intentar que bloquear.)
async function megaLinkState(embedUrl) {
  try {
    const m = String(embedUrl || '').match(/mega\.nz\/(?:embed\/|file\/)([^#?\/]+)/i);
    const handle = m && m[1];
    if (!handle) return 'unknown';
    const id = Math.floor(Math.random() * 1e9);
    const res = await fetch('https://g.api.mega.co.nz/cs?id=' + id, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify([{ a: 'g', g: 1, p: handle }]),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return 'unknown';
    const j = await res.json();
    if (Array.isArray(j)) {
      if (j.some(x => x && typeof x === 'object')) return 'alive';
      if (j.length && j.every(x => typeof x === 'number')) return 'dead';
    }
    return 'unknown';
  } catch {
    return 'unknown';
  }
}

// Detecta páginas de embed muertas (p. ej. mp4upload "Video removed") por su
// <title>: un iframe así se quedaría en negro sin avisar. Solo descarta ante
// prueba clara; Mega ya se valida con su API y aquí se omite.
const DEAD_EMBED_TITLE = /video removed|file (was |has been )?deleted|file removed|not found|no longer available|has left the building/i;
async function isDeadEmbed(url) {
  try {
    if (!/^https?:\/\//i.test(url || '')) return false;
    if (/mega\.nz\//i.test(url)) return false;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36' },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return false;
    const reader = res.body.getReader();
    let html = '';
    try {
      for (let i = 0; i < 4; i++) {
        const { done, value } = await reader.read();
        if (value) html += Buffer.from(value).toString('utf-8').slice(0, 4000);
        if (done || html.length > 16000) break;
      }
    } finally { try { await reader.cancel(); } catch {} }
    const m = html.match(/<title[^>]*>([^<]{1,120})<\/title>/i);
    return !!(m && DEAD_EMBED_TITLE.test(m[1]));
  } catch {
    return false;
  }
}

// Fallo de red real (caída, bloqueo, DNS): distingue de un 404 o un error
// de la propia página, para no marcar muerto un host que responde.
function isNetErr(e) {
  if (!e) return false;
  if (isTimeoutErr(e)) return true;
  let s = '';
  try { s = String((e && e.message) || e); } catch {}
  try {
    const c = e && e.cause;
    if (c) s += ' ' + String((c && (c.message || c.code)) || '');
    if (e && e.code) s += ' ' + String(e.code);
  } catch {}
  return /fetch failed|ECONNREFUSED|ENOTFOUND|EAI_AGAIN|EHOSTUNREACH|ENETUNREACH|UND_ERR_CONNECT|UND_ERR_SOCKET/i.test(s);
}

function sourceBaseUrl(source) {
  try { return String((source && source.baseUrl) || '').trim(); } catch { return ''; }
}

// Lanza si el host está marcado como caído (falla rápido en vez de colgar
// 20 s por intento). Registra éxitos y caídas de red reales.
function checkSourceUp(source) {
  const base = sourceBaseUrl(source);
  if (base && isHostDead(base)) {
    throw new Error('Fuente no disponible ahora mismo (bloqueada o caída). Prueba con otra fuente.');
  }
}

function noteSourceOk(source) {
  const base = sourceBaseUrl(source);
  if (base) { try { noteHost(base, true, false); } catch {} }
}

function noteSourceErr(source, e) {
  const base = sourceBaseUrl(source);
  if (!base) return;
  try {
    const msg = String((e && e.message) || e);
    // El 429 (límite de peticiones) también enfría el host 3 min.
    if (isNetErr(e) || /HTTP 429/.test(msg)) noteHost(base, false, true);
  } catch {}
}

function isRateLimited(e) {
  try { return /HTTP 429/.test(String((e && e.message) || e)); } catch { return false; }
}

function rateLimitErr() {
  return new Error('Límite de peticiones del servidor. Espera unos minutos e inténtalo de nuevo.');
}

function registerIpc() {
  ipcMain.handle('search', async (_e, { query, page, sourceId, filters }) => {
    const { provider, source } = getActiveProvider(sourceId);
    const genres = normalizeGenreFilter(filters && filters.genre);
    const runOnce = async (f) => {
      // Un fallo puntual de red no tumba la búsqueda: se reintenta una vez.
      // Si el host está marcado como caído, se falla rápido sin colgarse.
      // Ante un 429 no se reintenta: se enfría y se avisa claro.
      let lastErr = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          checkSourceUp(source);
          const res = await provider.search(query || '', page || 1, f || {});
          noteSourceOk(source);
          return { ...res, sourceId: source.id, sourceName: source.name };
        } catch (e) {
          lastErr = e;
          noteSourceErr(source, e);
          if (isRateLimited(e)) { lastErr = rateLimitErr(); break; }
          if (attempt === 0 && !isHostDead(sourceBaseUrl(source))) await new Promise(r => setTimeout(r, 800));
        }
      }
      throw lastErr;
    };
    if (genres.length <= 1) {
      const res = await runOnce({ ...(filters || {}), genre: genres[0] || '' });
      if (source.type !== 'monoschinos') res.results = filterByType(res.results, (filters || {}).type);
      return res;
    }
    // Varios géneros: una búsqueda por género y se mezclan sin duplicados
    // (página N de cada género). Los proveedores no se tocan.
    const seen = new Set();
    const merged = [];
    let hasNext = false;
    let firstErr = null;
    for (const g of genres) {
      try {
        const r = await runOnce({ ...(filters || {}), genre: g });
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
    const out = { results: merged, page: page || 1, hasNext, query: query || '', sourceId: source.id, sourceName: source.name };
    if (source.type !== 'monoschinos') out.results = filterByType(out.results, (filters || {}).type);
    return out;
  });

  ipcMain.handle('get-anime-details', async (_e, { url, title, href, sourceId }) => {
    const { provider, source } = getActiveProvider(sourceId);
    // Respaldo de ficha: si MonosChinos falla (bloqueado), se intenta el
    // mismo anime en JKanime igual que ya se hace con los streams.
    const jkDetailFallback = async () => {
      if (source.type !== 'monoschinos') return null;
      const jkSource = store.getSettings().sources.find(s => s.type === 'jkanime' && s.enabled);
      if (!jkSource) return null;
      const clean = String(title || '')
        .replace(/\.{3,}\s*$/g, '')
        .replace(/\s*[\(\[]?\b(audio\s+)?(latino|castellano|cast|espa[nñ]ol|sub\s*espa[nñ]ol)\b[\)\]]?\s*$/i, '')
        .trim();
      for (const t of [...new Set([clean, String(title || '').trim()].filter(Boolean))]) {
        try {
          if (isHostDead(sourceBaseUrl(jkSource))) return null;
          const jkProvider = getProviderForSource(jkSource);
          const jkDetail = await jkProvider.getAnimeDetails(t);
          if (jkDetail && jkDetail.url) {
            noteSourceOk(jkSource);
            return {
              ...jkDetail,
              sourceId: jkSource.id,
              sourceName: `${jkSource.name} (respaldo)`,
              fallbackFrom: source.name,
            };
          }
        } catch (e) { noteSourceErr(jkSource, e); }
      }
      return null;
    };
    // Un fallo puntual de red no tumba la ficha: se reintenta una vez.
    // Si el host está marcado como caído, se falla rápido sin colgarse.
    let lastErr = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        checkSourceUp(source);
        const res = await provider.getAnimeDetails(url || href || title, href || url);
        noteSourceOk(source);
        return { ...res, sourceId: source.id, sourceName: source.name };
      } catch (e) {
        lastErr = e;
        noteSourceErr(source, e);
        if (isRateLimited(e)) { lastErr = rateLimitErr(); break; }
        if (attempt === 0 && !isHostDead(sourceBaseUrl(source))) await new Promise(r => setTimeout(r, 800));
      }
    }
    const jk = await jkDetailFallback();
    if (jk) return jk;
    throw lastErr;
  });

  ipcMain.handle('get-episode-stream', async (_e, { animeUrl, episode, sourceId, title, preferServer, exclude }) => {
    const { provider, source } = getActiveProvider(sourceId);
    const done = (payload) => ({ ...payload, sourceId: source.id, sourceName: source.name });
    const excluded = Array.isArray(exclude) ? exclude.filter(Boolean) : [];
    const excludeUrl = (u) => { if (u && !excluded.includes(u)) excluded.push(u); };

    const jkFallback = async () => {
      if (source.type !== 'monoschinos' || !title) return null;
      const jkSource = store.getSettings().sources.find(s => s.type === 'jkanime' && s.enabled);
      if (!jkSource) return null;
      // "Naruto Castellano" no existe en JKanime: prueba también sin el sufijo de idioma.
      const clean = String(title)
        .replace(/\.{3,}\s*$/g, '')
        .replace(/\s*[\(\[]?\b(audio\s+)?(latino|castellano|cast|espa[nñ]ol|sub\s*espa[nñ]ol)\b[\)\]]?\s*$/i, '')
        .trim();
      const titlesToTry = [...new Set([clean, String(title).trim()].filter(Boolean))];
      for (const t of titlesToTry) {
        try {
          const jkProvider = getProviderForSource(jkSource);
          const jkDetail = await jkProvider.getAnimeDetails(t);
          const jkRes = await jkProvider.getEpisodeStream(jkDetail.url, episode, { exclude: excluded });
          if (jkRes && jkRes.url) {
            if (excluded.includes(jkRes.url)) continue;
            return {
              ...jkRes,
              sourceId: jkSource.id,
              sourceName: `${jkSource.name} (respaldo)`,
              fallbackFrom: source.name,
            };
          }
        } catch {}
      }
      return null;
    };

    // El usuario forzó el respaldo de JKanime desde el selector de servidor.
    if (preferServer === 'jkanime' && source.type === 'monoschinos') {
      const jk = await jkFallback();
      if (jk) return jk;
    }

    let res = await provider.getEpisodeStream(animeUrl, episode, { exclude: excluded });

    // Elección explícita del usuario desde el selector (no 'auto' ni 'jkanime'):
    // manda sobre el automático. Mega va directo en iframe; el resto se
    // resuelve con el elegido primero y el directo queda como último recurso.
    const explicit = (preferServer && preferServer !== 'auto' && preferServer !== 'jkanime') ? preferServer : null;
    const serverMatches = (s) => !!s && ((s.embedUrl || s.url) === explicit || (explicit && s.name === explicit));
    if (explicit) {
      const chosen = (res.servers || []).find(serverMatches);
      if (chosen && /mega/i.test(`${chosen.name || ''} ${chosen.url || ''}`)
        && !excluded.includes(chosen.embedUrl || chosen.url)) {
        const megaUrl = chosen.embedUrl || chosen.url;
        // Si ese Mega está caído, no se devuelve un iframe muerto: se excluye
        // y se sigue con la resolución normal (otro servidor o directo).
        if (await megaLinkState(megaUrl) !== 'dead') {
          return done({ ...res, url: megaUrl, type: 'iframe', source: chosen.name || 'Mega', serverUrl: megaUrl });
        }
        excludeUrl(megaUrl);
      }
    }
    const chosenIsDirect = !!(explicit && res.url && res.type !== 'iframe' && res.type !== 'none'
      && ([res.url, res.embedUrl, res.serverUrl].filter(Boolean).includes(explicit)
        || (res.source && res.source === explicit)));
    // Elección explícita no directa (ni Mega): se intenta ESE servidor en
    // exclusiva primero, con más margen (40 s). Antes era una carrera y el
    // elegido podía perder aunque funcionara. Si falla, se excluye y se sigue.
    if (explicit && !chosenIsDirect) {
      const chosen = (res.servers || []).find(serverMatches);
      const curl = chosen && (chosen.embedUrl || chosen.url);
      const chosenMega = curl && /mega/i.test(`${chosen.name || ''} ${chosen.url || ''}`);
      if (curl && !chosenMega && !excluded.includes(curl)) {
        // Algunos hosts (Filemoon y familia) tardan en soltar la playlist:
        // se le da margen de sobra antes de pasar a los demás.
        const solo = await resolveFirstHls([curl], 40000);
        if (solo && solo.url) {
          return done({ ...res, url: solo.url, type: 'hls', source: chosen.name || 'embed', serverUrl: curl });
        }
        excludeUrl(curl);
      }
    }
    if (res.type === 'iframe' || res.type === 'none' || (explicit && !chosenIsDirect)) {
      // Si el proveedor devolvió un iframe directo, se comprueba que no sea
      // una página de "vídeo eliminado": en ese caso se descarta y se sigue
      // con el resto (otro aviso claro en vez de un iframe negro eterno).
      if (res.type === 'iframe' && res.url && await isDeadEmbed(res.url)) {
        res = { ...res, url: '' };
      }
      // Intentar los embeds hasta obtener un HLS con segmentos realmente
      // descargables. Se omiten los que ya fallaron (failover del reproductor).
      // Para JKanime y AnimeFLV se prueban todos sus servidores; Mega no
      // expone HLS y queda como último recurso en iframe.
      let embedServers = (res.servers || []).filter(s => !excluded.includes(s.embedUrl || s.url));
      if (source.type !== 'jkanime' && source.type !== 'animeflv') {
        embedServers = embedServers.filter(s => /streamwish|lulustream/i.test(`${s.name} ${s.url}`));
        // Elección explícita de otro servidor (p. ej. Voe en MonosChinos):
        // se incluye el primero para intentarlo; si falla, sigue el flujo.
        if (explicit && !chosenIsDirect) {
          const chosen = (res.servers || []).find(serverMatches);
          const curl = chosen && (chosen.embedUrl || chosen.url);
          if (curl && !excluded.includes(curl)
            && !embedServers.some(s => (s.embedUrl || s.url) === curl)) {
            embedServers = [chosen, ...embedServers];
          }
        }
      } else {
        const pref = ['streamwish', 'lulustream', 'filemoon', 'mixdrop', 'voe', 'dood', 'uqload', 'streamtape', 'mp4upload'];
        const score = (s) => {
          const hay = `${s.name || ''} ${s.url || ''}`.toLowerCase();
          if (hay.includes('mega')) return 998;
          const i = pref.findIndex(p => hay.includes(p));
          return i === -1 ? 999 : i;
        };
        embedServers = [...embedServers].sort((a, b) => score(a) - score(b));
      }
      if (preferServer && preferServer !== 'auto') {
        const idx = embedServers.findIndex(s => (s.embedUrl || s.url) === preferServer || s.name === preferServer);
        if (idx > 0) embedServers = [embedServers[idx], ...embedServers.slice(0, idx), ...embedServers.slice(idx + 1)];
      }
      const hlsServers = (source.type === 'jkanime' || source.type === 'animeflv')
        ? embedServers.filter(s => !/mega/i.test(`${s.name} ${s.url}`))
        : embedServers;
      const hls = await resolveFirstHls(hlsServers.map(s => s.embedUrl || s.url));
      if (hls && hls.url) {
        const used = hlsServers.find(s => (s.embedUrl || s.url) === hls.url) || hlsServers[0];
        const usedUrl = used?.embedUrl || used?.url;
        return done({ ...res, url: hls.url, type: 'hls', source: used?.name || 'embed', serverUrl: usedUrl });
      }

      // Mega como último recurso: su embed reproduce en iframe, pero solo si
      // el enlace sigue vivo (un iframe caído no avisa y dejaría negro).
      const mega = (res.servers || []).find(s =>
        /mega/i.test(`${s.name} ${s.url}`) && !excluded.includes(s.embedUrl || s.url)
      );
      if (mega) {
        const megaUrl = mega.embedUrl || mega.url;
        if (await megaLinkState(megaUrl) !== 'dead') {
          return done({ ...res, url: megaUrl, type: 'iframe', source: mega.name || 'Mega', serverUrl: megaUrl });
        }
        excludeUrl(megaUrl);
      }

      // 2) Respaldo: mismo episodio en JKanime (solo para MonosChinos).
      const jk = await jkFallback();
      if (jk) return jk;
    } else if (preferServer === 'jkanime') {
      const jk = await jkFallback();
      if (jk) return jk;
    }

    return done(res);
  });

  ipcMain.handle('history:get', async () => {
    const h = store.getHistory();
    return Object.values(h).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  });
  ipcMain.handle('history:get-item', async (_e, { animeUrl }) => store.getHistoryItem(animeUrl));
  ipcMain.handle('history:save-progress', async (_e, payload) => store.saveProgress(payload));
  ipcMain.handle('history:mark-episode', async (_e, payload) => store.markEpisode(payload));
  ipcMain.handle('history:remove', async (_e, { animeUrl }) => { store.removeHistory(animeUrl); return { ok: true }; });

  ipcMain.handle('favorites:get', async () => {
    const f = store.getFavorites();
    return Object.values(f).sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
  });
  ipcMain.handle('favorites:is', async (_e, { animeUrl }) => ({ favorite: store.isFavorite(animeUrl) }));
  ipcMain.handle('favorites:toggle', async (_e, payload) => store.toggleFavorite(payload));
  ipcMain.handle('favorites:update-meta', async (_e, { animeUrl, meta }) => store.updateFavoriteMeta(animeUrl, meta));
  ipcMain.handle('favorites:clear-news', async (_e, { animeUrl }) => { store.clearFavoriteNews(animeUrl); return { ok: true }; });

  ipcMain.handle('lists:get', async () => store.getLists());
  ipcMain.handle('lists:get-items', async (_e, { listId }) => store.getListItems(listId));
  ipcMain.handle('lists:for', async (_e, { animeUrl }) => store.findListFor(animeUrl));
  ipcMain.handle('lists:toggle', async (_e, payload) => store.toggleListItem(payload));
  ipcMain.handle('lists:remove', async (_e, payload) => { store.removeListItem(payload); return { ok: true }; });
  ipcMain.handle('lists:create', async (_e, { name }) => store.createList(name));
  ipcMain.handle('lists:delete', async (_e, { listId }) => store.deleteList(listId));

  // Comprueba si los favoritos tienen episodios nuevos.
  ipcMain.handle('updates:check', async () => {
    const sources = store.getSettings().sources;
    const favorites = Object.values(store.getFavorites());
    const updates = [];
    for (const fav of favorites) {
      const source = sources.find(s => s.id === fav.sourceId && s.enabled)
        || sources.find(s => s.enabled);
      if (!source) continue;
      try {
        const provider = getProviderForSource(source);
        const detail = await provider.getAnimeDetails(fav.url, fav.url);
        const count = Number(detail.episodeCount) || 0;
        const prev = Number(fav.episodeCount) || 0;
        store.updateFavoriteMeta(fav.url, {
          episodeCount: count,
          title: detail.title || fav.title,
          image: detail.image || fav.image,
        });
        if (prev > 0 && count > prev) {
          updates.push({ url: fav.url, title: fav.title, newCount: count - prev, total: count });
        }
      } catch {}
      await new Promise(r => setTimeout(r, 350));
    }
    return { updates, favorites: Object.values(store.getFavorites()) };
  });

  ipcMain.handle('subtitles:open', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
      title: 'Cargar subtítulos',
      properties: ['openFile'],
      filters: [
        { name: 'Subtítulos', extensions: ['srt', 'vtt', 'txt'] },
        { name: 'Todos los archivos', extensions: ['*'] },
      ],
    });
    if (canceled || !filePaths?.length) return { canceled: true };
    const file = filePaths[0];
    const stat = fs.statSync(file);
    if (stat.size > 5 * 1024 * 1024) throw new Error('El archivo es demasiado grande (máx. 5 MB)');
    const content = fs.readFileSync(file, 'utf-8');
    return { name: path.basename(file), content };
  });

  ipcMain.handle('download:start', async (event, { url, filename, referer }) => {
    if (!/^https?:\/\//i.test(url || '')) throw new Error('URL no válida');
    const safe = String(filename || 'episodio.mp4').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 110);
    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
      title: 'Guardar episodio',
      defaultPath: path.join(app.getPath('downloads'), /\.mp4$/i.test(safe) ? safe : `${safe}.mp4`),
      filters: [{ name: 'Vídeo MP4', extensions: ['mp4'] }],
    });
    if (canceled || !filePath) return { canceled: true };

    const res = await fetch(url, {
      headers: { 'User-Agent': UA, 'Referer': referer || 'https://mp4upload.com/' },
    });
    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
    const total = Number(res.headers.get('content-length')) || 0;

    await new Promise(async (resolve, reject) => {
      const out = fs.createWriteStream(filePath);
      out.on('error', reject);
      out.on('finish', resolve);
      let received = 0;
      try {
        const reader = res.body.getReader();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          received += value.length;
          if (!out.write(Buffer.from(value))) {
            await new Promise(r => out.once('drain', r));
          }
          event.sender.send('download:progress', { received, total });
        }
        out.end();
      } catch (e) {
        try { out.destroy(); } catch {}
        reject(e);
      }
    });

    return { ok: true, path: filePath };
  });

  ipcMain.handle('downloads:open-folder', async (_e, { filePath }) => {
    shell.showItemInFolder(filePath);
    return { ok: true };
  });

  ipcMain.handle('stats:get', async () => store.getStats());

  ipcMain.handle('data:export', async () => {
    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
      title: 'Exportar datos',
      defaultPath: path.join(app.getPath('documents'), 'ani-es-backup.json'),
      filters: [{ name: 'JSON', extensions: ['json'] }],
    });
    if (canceled || !filePath) return { canceled: true };
    fs.writeFileSync(filePath, JSON.stringify(store.exportData(), null, 2), 'utf-8');
    return { ok: true, path: filePath };
  });

  ipcMain.handle('data:import', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
      title: 'Importar datos',
      properties: ['openFile'],
      filters: [{ name: 'JSON', extensions: ['json'] }],
    });
    if (canceled || !filePaths?.length) return { canceled: true };
    const raw = JSON.parse(fs.readFileSync(filePaths[0], 'utf-8'));
    store.importData(raw, { merge: true });
    return { ok: true };
  });

  ipcMain.handle('window:always-on-top', async (_e, { value }) => {
    const v = !!value;
    if (mainWindow) mainWindow.setAlwaysOnTop(v);
    store.updatePlayerSettings({ alwaysOnTop: v });
    return { value: v };
  });

  ipcMain.handle('player:update-settings', async (_e, patch) => {
    const player = store.updatePlayerSettings(patch || {});
    if (mainWindow && typeof patch?.alwaysOnTop === 'boolean') {
      mainWindow.setAlwaysOnTop(patch.alwaysOnTop);
    }
    return player;
  });

  ipcMain.handle('settings:check-updates-on-start', async (_e, { value }) => ({
    value: store.setCheckUpdatesOnStart(value),
  }));

  ipcMain.handle('settings:set-theme', async (_e, { theme }) => ({
    theme: store.setTheme(theme),
  }));

  ipcMain.handle('settings:set-changelog-seen', async (_e, { version }) => ({
    version: store.setChangelogSeen(version),
  }));

  // Actualizaciones de la app (GitHub Releases). En desarrollo no aplica.
  ipcMain.handle('app:get-version', async () => updater.getAppVersion());
  ipcMain.handle('app:get-update-status', async () => updater.getStatus());
  ipcMain.handle('app:check-update', async () => updater.checkForUpdates());
  ipcMain.handle('app:download-update', async () => updater.downloadUpdate());
  ipcMain.handle('app:install-update', async () => { updater.quitAndInstall(); return { ok: true }; });
  ipcMain.handle('settings:get-app-updates-auto', async () => ({ value: store.getAppUpdatesAuto() }));
  ipcMain.handle('settings:set-app-updates-auto', async (_e, { value }) => ({ value: store.setAppUpdatesAuto(value) }));

  ipcMain.handle('discord:set', async (_e, cfg) => {
    const saved = store.setDiscordSettings(cfg || {});
    if (saved.enabled) {
      // El ID oficial va integrado; si falta por lo que sea, discord.enable usa el suyo por defecto.
      const status = await discord.enable(saved.clientId || undefined);
      return { ...saved, status };
    }
    discord.disable();
    return { ...saved, status: discord.status() };
  });

  ipcMain.handle('discord:activity', async (_e, activity) => {
    if (activity) {
      // Reconexión automática: si Discord se abrió después o se cayó la conexión,
      // reintenta al empezar cada episodio en vez de quedarse callado.
      const cfg = store.getDiscordSettings();
      if (cfg.enabled && !discord.status().connected) {
        try { await discord.enable(cfg.clientId); } catch {}
      }
    }
    discord.setActivity(activity || null);
    return discord.status();
  });

  // Tiempos de opening/ending (AniSkip). Nunca lanza: si no hay datos, devuelve null.
  // Antes se mira la tabla de forzados manuales (casos verificados).
  ipcMain.handle('aniskip:get', async (_e, { animeUrl, title, episode, episodeLength }) => {
    try {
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
      // El forzado manual solo sustituye el opening; el ending sigue viniendo de la base.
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
  });

  // OCR japonés en el proceso principal. Recibe un dataURL JPEG del fotograma
  // y devuelve líneas {text, confidence, bbox}. Nunca lanza: devuelve {error}.
  ipcMain.handle('ocr:recognize', async (event, { image }) => {
    try {
      if (typeof image !== 'string' || !image.startsWith('data:image/')) throw new Error('Imagen no válida');
      const b64 = image.split(',', 2)[1] || '';
      const buf = Buffer.from(b64, 'base64');
      if (!buf.length || buf.length > 6 * 1024 * 1024) throw new Error('Imagen no válida');
      const sendProgress = (status, progress) => {
        try {
          const wc = event.sender;
          if (wc && !wc.isDestroyed()) wc.send('ocr:progress', { status, progress });
        } catch {}
      };
      sendProgress('Iniciando OCR...', 0);
      const out = await ocr.recognize(buf, (m) => {
        if (m && m.status) sendProgress(m.status, Math.round((m.progress || 0) * 100));
      });
      sendProgress('Listo', 100);
      return out;
    } catch (e) {
      return { error: (e && e.message) || String(e) };
    }
  });

  ipcMain.handle('search:recent', async () => store.getRecentSearches());
  ipcMain.handle('search:add-recent', async (_e, { query }) => store.addRecentSearch(query));
  ipcMain.handle('search:clear-recent', async () => store.clearRecentSearches());

  ipcMain.handle('settings:get', async () => store.getSettings());
  ipcMain.handle('settings:get-sources', async () => store.getSources());
  ipcMain.handle('settings:set-active-source', async (_e, { sourceId }) => ({ activeSourceId: store.setActiveSourceId(sourceId) }));
  ipcMain.handle('settings:upsert-source', async (_e, source) => store.upsertSource(source));
  ipcMain.handle('settings:remove-source', async (_e, { sourceId }) => { store.removeSource(sourceId); return { ok: true }; });

  // Cada cuenta tiene su fichero: al cambiar de cuenta se cambia de fichero.
  ipcMain.handle('auth:switch-uid', async (_e, { uid } = {}) => store.setActiveFile(uid));

  // Vacía el fichero de la cuenta activa (para empezar de cero en este equipo).
  ipcMain.handle('data:reset', async () => store.resetActive());

  // La lista de fuentes es compartida (la escribe el admin en la nube).
  ipcMain.handle('settings:replace-sources', async (_e, { sources } = {}) => store.replaceSharedSources(sources || []));
  ipcMain.handle('data:get', async () => store.exportData());
  ipcMain.handle('data:replace', async (_e, raw) => {    if (!raw || typeof raw !== 'object' || typeof raw.history !== 'object') {
      throw new Error('Datos no válidos');
    }
    // La nube añade metadatos (email, displayName, updatedBy...): no son parte
    // del fichero local y se descartan aquí para no ensuciarlo.
    const { email, displayName, photoURL, providers, updatedBy, updatedAtBy, ...clean } = raw;
    store.importData(clean, { merge: false });
    return { ok: true };
  });

  // Login con Google sin servidor propio: se abre el navegador del sistema y
  // se recoge el código en localhost (loopback, puerto efímero). Devuelve los
  // tokens para que el renderer cree la credencial de Firebase.
  ipcMain.handle('auth:google', async (_e, { clientId, clientSecret } = {}) => {
    const cid = String(clientId || '').trim();
    if (!cid) throw new Error('Falta el ID de cliente de Google (ponlo en Ajustes → Cuenta)');
    const secret = String(clientSecret || '').trim();
    const stateToken = crypto.randomBytes(16).toString('hex');

    const server = http.createServer();
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    const port = server.address().port;
    const redirectUri = `http://127.0.0.1:${port}/callback`;

    const code = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => { try { server.close(); } catch {} reject(new Error('Tiempo de espera agotado (5 min). Cierra esta ventana e inténtalo de nuevo.')); }, 5 * 60 * 1000);
      server.on('request', (req, res) => {
        try {
          const u = new URL(req.url || '/', 'http://127.0.0.1');
          if (u.pathname !== '/callback') {
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('Ignorado');
            return;
          }
          const err = u.searchParams.get('error');
          const gotState = u.searchParams.get('state');
          const gotCode = u.searchParams.get('code');
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end('<html><body style="background:#0b0f17;color:#eef4ff;font-family:sans-serif;display:grid;place-items:center;height:90vh"><h2>Puedes cerrar esta ventana y volver a AnimeX ✓</h2></body></html>');
          if (err) {
            clearTimeout(timer);
            try { server.close(); } catch {}
            reject(new Error(err === 'access_denied' ? 'Login cancelado' : `Google devolvió un error: ${err}`));
            return;
          }
          if (!gotCode || gotState !== stateToken) return; // ignora peticiones ajenas (favicon, etc.)
          clearTimeout(timer);
          try { server.close(); } catch {}
          resolve(gotCode);
        } catch {
          try { res.writeHead(500); res.end('Error'); } catch {}
        }
      });

      const params = new URLSearchParams({
        client_id: cid,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'openid email profile',
        state: stateToken,
        prompt: 'select_account',
      });
      shell.openExternal(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`).catch(() => {
        clearTimeout(timer);
        try { server.close(); } catch {}
        reject(new Error('No se pudo abrir el navegador'));
      });
    });

    const body = new URLSearchParams({
      code,
      client_id: cid,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    });
    if (secret) body.set('client_secret', secret);
    const tokRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    const tok = await tokRes.json().catch(() => ({}));
    if (!tokRes.ok || !tok.id_token) {
      throw new Error(`Google rechazó el código (${tok.error || ('HTTP ' + tokRes.status)}). Revisa el ID de cliente.`);
    }
    return { idToken: tok.id_token, accessToken: tok.access_token || '' };
  });

  ipcMain.handle('open-external', async (_e, { url }) => {
    if (/^https?:/.test(url)) await shell.openExternal(url);
    return { ok: true };
  });
}

// Vigila el JSON de datos: cuando algo cambia localmente se avisa al renderer
// para que suba la copia a la nube (con debounce allí). No hace nada por sí solo.
let storeWatcher = null;
function setupStoreWatcher() {
  try { if (storeWatcher) storeWatcher.close(); } catch {}
  storeWatcher = null;
  try {
    const file = store.storePath();
    const dir = path.dirname(file);
    const base = path.basename(file);
    fs.mkdirSync(dir, { recursive: true });
    storeWatcher = fs.watch(dir, (eventType, filename) => {
      // Vale cualquier fichero de cuenta (ani-es-data.json o ani-es-data-<uid>.json).
      const name = String(filename || '');
      if (!/^ani-es-data(.*)?\.json$/.test(name)) return;
      try {
        if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('store:changed');
      } catch {}
    });
    storeWatcher.on('error', () => {});
  } catch (e) {
    console.warn('No se pudo vigilar el fichero de datos:', e && e.message);
  }
}

app.whenReady().then(() => {
  setupHeaders();
  registerIpc();
  createWindow();
  setupStoreWatcher();
  const discordSettings = store.getDiscordSettings();
  if (discordSettings.enabled) {
    discord.enable(discordSettings.clientId).catch(() => {});
  }
  updater.setupAppUpdater(mainWindow);
  // Aviso manual: comprueba nada más abrir (salvo que esté desactivado).
  setTimeout(() => {
    try {
      if (store.getAppUpdatesAuto()) updater.checkForUpdates().catch(() => {});
    } catch {}
  }, 5000);
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('will-quit', () => {
  try { discord.disable(); } catch {}
  try { if (storeWatcher) storeWatcher.close(); } catch {}
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
