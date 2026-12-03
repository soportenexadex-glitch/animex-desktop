const cheerio = require('cheerio');
const { isValidHls, isHostDead, noteHost, isTimeoutErr } = require('../hlsvalidate');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const EXCEPCIONES_URL = 'https://raw.githubusercontent.com/Zhuchii/ani-es/main/excepciones.json';

let excepcionesCache = null;
let excepcionesCacheTime = 0;
const EXCEPCIONES_TTL = 1000 * 60 * 30;

async function fetchText(url, options = {}) {
  const res = await fetch(url, {
    // Sin esto una fuente muerta deja la ficha en "Cargando..." para siempre.
    signal: AbortSignal.timeout(20000),
    ...options,
    headers: {
      'User-Agent': UA,
      'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
      ...(options.headers || {}),
    },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.text();
}

async function fetchPageWithCookies(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, 'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8' },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const html = await res.text();
  let setCookies = [];
  try {
    if (typeof res.headers.getSetCookie === 'function') setCookies = res.headers.getSetCookie();
    else if (res.headers.raw) setCookies = res.headers.raw()['set-cookie'] || [];
  } catch {}
  const cookie = setCookies.map(c => c.split(';')[0]).join('; ');
  return { html, cookie };
}

function maxEpisodeFromLinks($, animeUrl, BASE_URL) {
  let max = 0;
  const basePath = new URL(animeUrl).pathname.replace(/\/+$/, '');
  $('a[href]').each((_, el) => {
    const href = $(el).attr('href') || '';
    let path = href;
    if (/^https?:\/\//i.test(href)) {
      try { path = new URL(href).pathname; } catch { return; }
    }
    const m = path.match(new RegExp(`^${basePath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/(\\d+)\\+?$`));
    if (m) max = Math.max(max, parseInt(m[1], 10));
  });
  return max;
}

async function getExcepciones() {
  const now = Date.now();
  if (excepcionesCache && (now - excepcionesCacheTime) < EXCEPCIONES_TTL) return excepcionesCache;
  try {
    const txt = await fetchText(EXCEPCIONES_URL);
    excepcionesCache = JSON.parse(txt);
    excepcionesCacheTime = now;
  } catch {
    excepcionesCache = excepcionesCache || {};
  }
  return excepcionesCache;
}

function slugFromTitle(title) {
  let s = title.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  s = s.replace(/[^a-zA-Z0-9 \-]/g, '');
  s = s.trim().replace(/\s+/g, '-').toLowerCase();
  return s;
}

function normalizeAnimeUrl(urlOrSlug, BASE_URL) {
  let url = String(urlOrSlug || '').trim();
  if (!url.startsWith('http')) url = `${BASE_URL}/${url.replace(/^\/+/, '')}`;
  return url.replace(/\/+$/, '');
}

function looksLikeUrlOrSlug(s) {
  return /^https?:\/\//i.test(s) || s.includes('jkanime.net/') || /^[a-z0-9-]+\/?$/.test(s);
}

function createJKanime(baseUrl) {
  const BASE_URL = String(baseUrl || 'https://jkanime.net').replace(/\/+$/, '');

  async function resolveAnimeUrl(titleOrUrl, href) {
    let url;
    const candidate = href || titleOrUrl || '';
    if (/^https?:\/\//i.test(candidate)) url = normalizeAnimeUrl(candidate, BASE_URL);
    else if (candidate.includes('jkanime.net/')) url = normalizeAnimeUrl(candidate.startsWith('http') ? candidate : 'https://' + candidate.replace(/^\/+/, ''), BASE_URL);
    else if (href) {
      url = href.startsWith('http') ? href : `${BASE_URL}${href.startsWith('/') ? '' : '/'}${href}`;
      url = normalizeAnimeUrl(url, BASE_URL);
    } else if (looksLikeUrlOrSlug(titleOrUrl || '')) url = normalizeAnimeUrl(titleOrUrl, BASE_URL);
    else url = normalizeAnimeUrl(slugFromTitle(titleOrUrl || ''), BASE_URL);

    const excepciones = await getExcepciones();
    if (excepciones[url]) return normalizeAnimeUrl(excepciones[url], BASE_URL);
    const withSlash = url + '/';
    if (excepciones[withSlash]) return normalizeAnimeUrl(excepciones[withSlash], BASE_URL);
    for (const [k, v] of Object.entries(excepciones)) {
      if (normalizeAnimeUrl(k, BASE_URL) === url) return normalizeAnimeUrl(v, BASE_URL);
    }
    return url;
  }

  async function search(query, page = 1) {
    const q = query.trim().replace(/\s+/g, '_');
    const url = page <= 1
      ? `${BASE_URL}/buscar/${encodeURIComponent(q)}/`
      : `${BASE_URL}/buscar/${encodeURIComponent(q)}/${page}/`;
    const html = await fetchText(url);
    const $ = cheerio.load(html);
    const results = [];

    $('div.anime__item').each((_, el) => {
      const $el = $(el);
      const a = $el.find('.anime__item__text h5 a, h5 a').first();
      const title = a.text().replace(/&quot;/g, '"').trim();
      const href = a.attr('href') || $el.find('a[href*="/"]').first().attr('href') || '';
      const pic = $el.find('.anime__item__pic').first();
      let img = pic.attr('data-setbg') || pic.attr('data-src') || $el.find('img').attr('data-setbg') || $el.find('img').attr('data-src') || $el.find('img').attr('src') || '';
      if (!img) {
        const style = pic.attr('style') || '';
        const sm = style.match(/url\(["']?([^"')]+)["']?\)/i);
        if (sm) img = sm[1];
      }
      const type = $el.find('.anime__item__text ul li.anime, .anime__item__text ul li').last().text().trim()
        || $el.find('.anime__item__text ul li').first().text().trim();
      if (title) results.push({ title, href, image: absUrl(img, BASE_URL), type });
    });
    if (results.length === 0) {
      $('h5 a').each((_, el) => {
        const $a = $(el);
        const title = $a.text().replace(/&quot;/g, '"').trim();
        const href = $a.attr('href') || '';
        const card = $a.closest('.anime__item');
        const pic = card.find('.anime__item__pic').first();
        let img = pic.attr('data-setbg') || pic.attr('data-src') || '';
        if (!img) { const sm = (pic.attr('style') || '').match(/url\(["']?([^"')]+)["']?\)/i); if (sm) img = sm[1]; }
        if (title) results.push({ title, href, image: absUrl(img, BASE_URL), type: '' });
      });
    }
    if (results.length === 0) {
      $('div.title').each((_, el) => {
        const title = $(el).text().trim();
        const card = $(el).closest('.anime__item, .item, article');
        const pic = card.find('.anime__item__pic, [data-setbg]').first();
        let img = pic.attr('data-setbg') || pic.attr('data-src') || '';
        if (!img) { const sm = (pic.attr('style') || '').match(/url\(["']?([^"')]+)["']?\)/i); if (sm) img = sm[1]; }
        if (title) results.push({ title, href: '', image: absUrl(img, BASE_URL), type: '' });
      });
    }
    const seen = new Set();
    const deduped = results.filter(r => {
      const k = r.title + '|' + r.href;
      if (seen.has(k)) return false;
      seen.add(k); return true;
    });
    const hasNext = $('a').toArray().some(a => /siguiente|next|»|›/i.test($(a).text()));
    return { results: deduped, page, hasNext, query: query.trim() };
  }

  async function getAnimeDetails(animeUrlOrTitle, maybeHref) {
    const animeUrl = await resolveAnimeUrl(animeUrlOrTitle, maybeHref);
    const { html, cookie } = await fetchPageWithCookies(animeUrl);
    const $ = cheerio.load(html);
    const title = $('div.anime_info h3').first().text().trim()
      || $('div.anime__details__title h3').first().text().trim()
      || $('h1').first().text().trim()
      || animeUrlOrTitle;
    const synopsis = $('div.anime_info p.scroll').first().text().trim()
      || $('div.anime__details__content p').first().text().trim()
      || $('div.anime__details__text p').first().text().trim()
      || $('p.sinopsis').first().text().trim() || '';
    const image = absUrl(
      $('div.anime_info .mov img').first().attr('src')
      || $('div.anime__details__pic').attr('data-setbg')
      || $('div.anime__details__pic img').attr('src')
      || $('meta[property="og:image"]').attr('content') || '', BASE_URL);
    let type = '';
    const tipoLi = $('li[rel="tipo"]').first();
    if (tipoLi.length) {
      type = tipoLi.text().replace(/Tipo\s*:\s*/i, '').trim();
    } else {
      const found = $('li').filter((_, el) => /Tipo\s*:/i.test($(el).text())).first();
      if (found.length) type = found.text().replace(/.*Tipo\s*:\s*/i, '').trim();
    }
    let episodeCount = 0;
    try { episodeCount = await getEpisodeCount(animeUrl, html, BASE_URL, cookie); } catch { episodeCount = 0; }
    if (!episodeCount) episodeCount = parseEpisodeCountFromHtml(html) || maxEpisodeFromLinks($, animeUrl, BASE_URL);
    return { title, synopsis, image, type, url: animeUrl, episodeCount };
  }

  async function getEpisodeStream(animeUrl, episode, opts = {}) {
    const excluded = new Set((opts.exclude || []).filter(Boolean));
    const isOut = (u) => !u || excluded.has(u);
    const base = normalizeAnimeUrl(animeUrl, BASE_URL);
    const epUrl = `${base}/${episode}`;
    const html = await fetchText(epUrl);
    const $ = cheerio.load(html);
    const servers = parseServers(html);

    // 1) Reproductor propio (jkplayer): comportamiento de siempre, pero solo
    // se devuelve si el stream responde de verdad.
    let iframeSrc = null;
    $('iframe').each((_, el) => {
      const src = $(el).attr('src') || '';
      if (/\/jk\.php|jkplayer|um\d?\.php/.test(src)) iframeSrc = src;
    });
    if (!iframeSrc) {
      // jkanime recientes inyectan el iframe como string JS: video[0] = '<iframe ... src="...">'
      const m = html.match(/src="(https?:\/\/jkanime\.net\/jkplayer\/[^"]+)"/i)
        || html.match(/src="([^"]*\/jkplayer\/[^"]+)"/i)
        || html.match(/src="([^"]*\/jk\.php[^"]*)"/i)
        || html.match(/src="([^"]*um\d?\.php[^"]*)"/i);
      if (m) iframeSrc = m[1];
    }

    // 1-3) Candidatos directos en paralelo (el tiempo lo marca el más lento,
    // no la suma): jkplayer, vídeo en página, mp4upload y mediafire.
    const iframeUrl = iframeSrc
      ? (iframeSrc.startsWith('http') ? iframeSrc : `${BASE_URL}${iframeSrc.startsWith('/') ? '' : '/'}${iframeSrc}`)
      : null;
    const validateStream = (stream) => stream.type === 'hls'
      ? isValidHls(stream.url)
      : validateMp4(stream.url, epUrl);
    const tasks = [
      // jkplayer (reproductor propio).
      (async () => {
        if (!iframeUrl || isOut(iframeUrl)) return null;
        try {
          const stream = await extractFromJkPlayer(iframeUrl, epUrl, BASE_URL);
          if (!stream || !stream.url || isOut(stream.url)) return null;
          if (await validateStream(stream)) {
            stream.serverUrl = iframeUrl;
            return stream;
          }
        } catch {}
        return null;
      })(),
      // Vídeo incrustado directo en la página del episodio.
      (async () => {
        try {
          const direct = extractVideoFromHtml(html);
          if (!direct || !direct.url || isOut(direct.url)) return null;
          if (await validateStream(direct)) {
            direct.serverUrl = epUrl;
            return direct;
          }
        } catch {}
        return null;
      })(),
      // MP4 directo de mp4upload (sin anuncios, con seek real).
      (async () => {
        for (const s of servers.filter(s => /mp4upload/i.test(`${s.name} ${s.url}`))) {
          if (isOut(s.embedUrl || s.url)) continue;
          try {
            const direct = await extractMp4Upload(s.url, epUrl);
            if (direct && !isOut(direct.url) && await validateMp4(direct.url, epUrl)) {
              direct.source = s.name || 'mp4upload';
              direct.serverUrl = direct.embedUrl || s.embedUrl;
              return direct;
            }
          } catch {}
        }
        return null;
      })(),
      // Mediafire (descarga directa).
      (async () => {
        try {
          const mf = await extractMediafire(html, epUrl);
          if (mf && mf.url && !isOut(mf.url) && await validateMp4(mf.url, epUrl)) {
            // serverUrl estable (página del archivo): la URL de descarga rota
            // en cada resolución y si no el failover no la excluiría nunca.
            const mfEntry = servers.find(s => /mediafire/i.test(`${s.name} ${s.url}`));
            mf.serverUrl = (mfEntry && (mfEntry.embedUrl || mfEntry.url)) || epUrl;
            mf.source = (mfEntry && mfEntry.name) || 'mediafire';
            return mf;
          }
        } catch {}
        return null;
      })(),
    ];
    // Gana el primer servidor válido, sea cual sea: es el mismo capítulo.
    const best = await new Promise((resolve) => {
      let pending = tasks.length;
      if (!pending) resolve(null);
      tasks.forEach((t) => t.then((s) => {
        if (s) resolve(s);
        else if (--pending <= 0) resolve(null);
      }));
    });
    if (best) {
      return { ...best, episodeUrl: epUrl, episode: Number(episode), servers };
    }

    // 4) Sin directo válido: se devuelven los embeds para que el proceso
    // principal pruebe el HLS en ventana oculta; Mega queda como último
    // recurso en iframe porque no expone HLS.
    return { url: '', type: 'none', episodeUrl: epUrl, episode: Number(episode), servers };
  }

  return { id: 'jkanime', name: 'JKanime', search, getAnimeDetails, getEpisodeStream };
}

function absUrl(u, base) {
  if (!u) return '';
  if (/^https?:\/\//i.test(u)) return u;
  if (u.startsWith('//')) return 'https:' + u;
  if (u.startsWith('/')) return base.replace(/\/+$/, '') + u;
  return base.replace(/\/+$/, '') + '/' + u.replace(/^\.?\//, '');
}

// Servidores de la página del episodio: [{name, url, embedUrl}].
// El `remote` viene en base64 y apunta al embed de cada servidor.
function parseServers(html) {
  const out = [];
  try {
    const m = html.match(/var\s+servers\s*=\s*(\[.*?\]);/s);
    if (!m) return out;
    const arr = JSON.parse(m[1]);
    const seen = new Set();
    for (const s of arr) {
      let remote = '';
      try { remote = Buffer.from(s.remote || '', 'base64').toString('utf-8').trim(); } catch {}
      if (!/^https?:\/\//i.test(remote) || seen.has(remote)) continue;
      seen.add(remote);
      out.push({ name: s.server || 'Servidor', url: remote, embedUrl: remote });
    }
  } catch {}
  return out;
}

// MP4 válido sin descargar el vídeo: cabecera con Range + content-type de vídeo.
async function validateMp4(url, referer) {
  if (!url || isHostDead(url)) return false;
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, 'Referer': referer, 'Range': 'bytes=0-16383', 'Accept': '*/*' },
      signal: AbortSignal.timeout(9000),
    });
    try {
      const reader = res.body.getReader();
      await reader.read();
      await reader.cancel();
    } catch {}
    if (res.status !== 200 && res.status !== 206) return false;
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    return /video|octet-stream/i.test(ct);
  } catch (e) {
    noteHost(url, false, isTimeoutErr(e));
    return false;
  }
}

// MP4 directo de mp4upload a partir de su página de embed.
async function extractMp4Upload(serverUrl, referer) {
  const m = String(serverUrl).match(/mp4upload\.com\/(?:embed-)?([a-z0-9]+)(?:\.html)?/i);
  if (!m) return null;
  const id = m[1];
  for (const host of ['https://mp4upload.com', 'https://www.mp4upload.com']) {
    if (isHostDead(`${host}/`)) continue;
    try {
      const res = await fetch(`${host}/embed-${id}.html`, {
        headers: {
          'User-Agent': UA,
          'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
          'Referer': referer,
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        },
        signal: AbortSignal.timeout(10000),
      });
      noteHost(`${host}/`, true);
      if (!res.ok) continue;
      const html = await res.text();
      // Cuando el archivo ya no está disponible responde solo con "d".
      if (html.length < 200) continue;
      const src = html.match(/player\.src\(\s*\{[\s\S]*?src\s*:\s*["'](https?:\/\/[^"']+\.mp4[^"']*)["']/i)
        || html.match(/src\s*:\s*["'](https?:\/\/[^"']+\.mp4[^"']*)["']/i);
      if (src) {
        return { url: src[1], type: 'mp4', source: 'mp4upload', embedUrl: `${host}/embed-${id}.html` };
      }
    } catch (e) {
      noteHost(`${host}/`, false, isTimeoutErr(e));
    }
  }
  return null;
}

function parseEpisodeCountFromHtml(html) {
  const m = html.match(/#episodes-content"[\s\S]*?data-episodes="(\d+)"/) || html.match(/episodes"?:\s*(\d+)/i);
  return m ? parseInt(m[1], 10) : 0;
}

async function getEpisodeCount(animeUrl, pageHtml, BASE_URL, cookie) {
  const $ = cheerio.load(pageHtml);
  const token = $('meta[name="csrf-token"]').attr('content') || (pageHtml.match(/meta name="csrf-token" content="([^"]+)"/) || [])[1];
  const apiMatch = pageHtml.match(/url:\s*'(https:\/\/jkanime\.net\/ajax\/episodes\/\d+\/?)'/);
  if (!token || !apiMatch) return parseEpisodeCountFromHtml(pageHtml);
  const apiUrl = apiMatch[1];
  const body = new URLSearchParams({ _token: token });
  const headers = {
    'User-Agent': UA, 'X-Requested-With': 'XMLHttpRequest', 'X-CSRF-TOKEN': token,
    'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'Referer': animeUrl,
    'Accept': 'application/json, text/javascript, */*; q=0.01',
  };
  if (cookie) headers['Cookie'] = cookie;
  let res = await fetch(apiUrl, { method: 'POST', headers, body: body.toString() });
  if (!res.ok) {
    // retry without manually-set cookie (session may be handled differently)
    delete headers['Cookie'];
    res = await fetch(apiUrl, { method: 'POST', headers, body: body.toString() });
  }
  if (!res.ok) return parseEpisodeCountFromHtml(pageHtml);
  try {
    const json = await res.json();
    if (json && typeof json.total === 'number') return json.total;
    if (json && json.total) return parseInt(json.total, 10) || 0;
  } catch {}
  return parseEpisodeCountFromHtml(pageHtml);
}

function extractVideoFromHtml(html) {
  const m = html.match(/video:\s*\{[\s\S]*?url:\s*['"]([^'"]+)['"][\s\S]*?type:\s*['"]([^'"]+)['"]/);
  if (m) return { url: m[1], type: /hls|m3u8/i.test(m[2] + ' ' + m[1]) ? 'hls' : m[2], source: 'jkplayer' };
  const m2 = html.match(/url:\s*['"]([^'"]+\.(?:m3u8|mp4)[^'"]*)['"]/i);
  if (m2) return { url: m2[1], type: m2[1].includes('.m3u8') ? 'hls' : 'mp4', source: 'direct' };
  const m3 = html.match(/['"](https?:\/\/[^'"]+\.m3u8[^'"]*)['"]/i);
  if (m3) return { url: m3[1], type: 'hls', source: 'direct' };
  return null;
}

async function extractFromJkPlayer(iframeUrl, referer, BASE_URL) {
  const res = await fetch(iframeUrl, { headers: { 'User-Agent': UA, 'Referer': referer } });
  if (!res.ok) return null;
  const html = await res.text();
  const direct = extractVideoFromHtml(html);
  if (direct) return direct;
  const srcMatch = html.match(/src=["']([^"']*(?:um\d?\.php[^"']*|jk\.php[^"']*))["']/i);
  if (srcMatch) {
    const nested = srcMatch[1].startsWith('http') ? srcMatch[1] : `${BASE_URL}${srcMatch[1].startsWith('/') ? '' : '/'}${srcMatch[1]}`;
    if (nested !== iframeUrl) {
      const r2 = await fetch(nested, { headers: { 'User-Agent': UA, 'Referer': referer } });
      if (r2.ok) {
        const h2 = await r2.text();
        const nd = extractVideoFromHtml(h2);
        if (nd) return nd;
      }
    }
  }
  return null;
}

async function extractMediafire(pageHtml, referer) {
  const serversMatch = pageHtml.match(/var\s+servers\s*=\s*(\[.*?\]);/s);
  if (!serversMatch) return null;
  let servers;
  try { servers = JSON.parse(serversMatch[1]); } catch { return null; }
  const mf = servers.find(s => (s.server || '').toLowerCase() === 'mediafire');
  if (!mf || !mf.remote) return null;
  let remoteUrl;
  try { remoteUrl = Buffer.from(mf.remote, 'base64').toString('utf-8'); } catch { return null; }
  if (!remoteUrl.startsWith('http') || isHostDead(remoteUrl)) return null;
  try {
    const r = await fetch(remoteUrl, {
      headers: { 'User-Agent': UA, 'Referer': referer },
      signal: AbortSignal.timeout(10000),
    });
    noteHost(remoteUrl, true);
    if (!r.ok) return null;
    const mfHtml = await r.text();
    const dlMatch = mfHtml.match(/href="(https:\/\/download[^"]+)"/i) || mfHtml.match(/aria-label="Download file"\s+href="([^"]+)"/i) || mfHtml.match(/href="([^"]+)"[^>]*id="downloadButton"/i);
    if (dlMatch) return { url: dlMatch[1], type: 'mp4', source: 'mediafire' };
  } catch (e) {
    noteHost(remoteUrl, false, isTimeoutErr(e));
    return null;
  }
  return null;
}

module.exports = { createJKanime };
