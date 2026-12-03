const cheerio = require('cheerio');
const { isValidHls, probeBytes, isHostDead, noteHost, isTimeoutErr } = require('../hlsvalidate');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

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

function absUrl(u, base) {
  if (!u) return '';
  if (/^https?:\/\//i.test(u)) return u;
  if (u.startsWith('//')) return 'https:' + u;
  if (u.startsWith('/')) return base.replace(/\/+$/, '') + u;
  return base.replace(/\/+$/, '') + '/' + u.replace(/^\.?\//, '');
}

function normBase(baseUrl) { return String(baseUrl || 'https://vww.monoschinos2.net').replace(/\/+$/, ''); }

function createMonosChinos(baseUrl) {
  const BASE_URL = normBase(baseUrl);

  async function search(query = '', page = 1, filters = {}) {
    // MonosChinos usa /animes?buscar=... y acepta genero/tipo/anio/estado/orden.
    const q = String(query || '').trim();
    const u = new URL(`${BASE_URL}/animes`);
    if (q) u.searchParams.set('buscar', q);
    const filterMap = { genre: 'genero', type: 'tipo', year: 'anio', status: 'estado', order: 'orden', letter: 'letra' };
    for (const [key, param] of Object.entries(filterMap)) {
      const value = filters[key];
      if (!value || value === 'todos' || value === 'all') continue;
      u.searchParams.set(param, value);
    }
    if (page > 1) u.searchParams.set('pag', String(page));
    const html = await fetchText(u.toString());
    const $ = cheerio.load(html);
    const results = [];
    const seen = new Set();

    // Common patterns: a[href*="/anime/"] with h3 title
    $('a[href*="/anime/"]').each((_, el) => {
      const href = $(el).attr('href') || '';
      if (!/\/anime\//.test(href)) return;
      const $el = $(el);
      const title = $el.find('h3').first().text().trim()
        || $el.find('.animetitles, .title, h2').first().text().trim()
        || $el.attr('title')?.replace(/^Ver Anime\s+/i, '').replace(/\s+Online.*$/i, '').trim()
        || '';
      if (!title) return;
      const fullHref = absUrl(href, BASE_URL);
      const key = fullHref;
      if (seen.has(key)) return;
      seen.add(key);
      const img = $el.find('img').attr('data-src') || $el.find('img').attr('src') || '';
      const type = $el.find('.type, .badge, span.type').first().text().trim();
      results.push({ title, href: fullHref, image: absUrl(img, BASE_URL), type });
    });

    // Fallback: cards
    if (results.length === 0) {
      $('.col-md-4.col-lg-2.col-6, .anime-card, .animes-list .item').each((_, el) => {
        const a = $(el).find('a[href*="/anime/"]').first();
        const href = a.attr('href') || '';
        const title = $(el).find('h3, .title').first().text().trim();
        if (!title || !href) return;
        const fullHref = absUrl(href, BASE_URL);
        if (seen.has(fullHref)) return;
        seen.add(fullHref);
        results.push({
          title,
          href: fullHref,
          image: absUrl($(el).find('img').attr('data-src') || $(el).find('img').attr('src') || '', BASE_URL),
          type: $(el).find('.type').first().text().trim(),
        });
      });
    }

    const hasNext = $('a[rel="next"], .pagination a:contains("Siguiente"), .pagination a:contains("›"), .pagination a:contains("»")').length > 0
      || $('a[href*="pag="], a[href*="page="]').length > 0;
    return { results, page, hasNext, query: q };
  }

  async function getAnimeDetails(animeUrlOrTitle, maybeHref) {
    let animeUrl = maybeHref || animeUrlOrTitle || '';
    if (!/^https?:\/\//i.test(animeUrl)) animeUrl = absUrl(animeUrl, BASE_URL);
    animeUrl = animeUrl.replace(/\/+$/, '');
    const html = await fetchText(animeUrl);
    const $ = cheerio.load(html);

    const title = $('h1').first().text().trim()
      || $('meta[property="og:title"]').attr('content')?.replace(/\s*Ver Online.*$/i, '').trim()
      || animeUrlOrTitle;
    const synopsis = $('.mb-3 > p').first().text().trim()
      || $('p.text-muted, .sinopsis, .description, .anime__details__text p').first().text().trim()
      || $('meta[name="description"]').attr('content') || '';
    const image = absUrl($('meta[property="og:image"]').attr('content') || $('.anime-single img, .cover img, img.thumb').first().attr('src') || $('img').first().attr('src') || '', BASE_URL);
    let type = '';
    const tipoDt = $('dt').filter((_, el) => /^Tipo\s*:/i.test($(el).text())).first();
    if (tipoDt.length) type = tipoDt.next('dd').text().trim();
    if (!type) {
      $('li, span').each((_, el) => {
        const t = $(el).text().trim();
        if (/^Tipo\s*:\s*\S{1,30}$/i.test(t)) type = t.replace(/^Tipo\s*:\s*/i, '').trim();
      });
    }

    // Episodios: MonosChinos solo enlaza el primero en el HTML; el total real
    // está en <div id="dt" class="caplist" data-e="1180" data-i="285" data-u="slug">
    let episodeCount = 0;
    const dt = $('#dt').first();
    if (dt.length) {
      const total = parseInt(dt.attr('data-e'), 10);
      if (total > 0) episodeCount = total;
    }

    // Fallback: enlaces /ver/ presentes en la página
    const epNums = new Set();
    $('a[href*="/ver/"]').each((_, el) => {
      const href = $(el).attr('href') || '';
      const m = href.match(/episodio-(\d+)/i);
      if (m) epNums.add(parseInt(m[1], 10));
      const txt = $(el).text().trim();
      const m2 = txt.match(/^(\d+)$/);
      if (m2) epNums.add(parseInt(m2[1], 10));
    });
    if (!episodeCount && epNums.size > 0) episodeCount = Math.max(...Array.from(epNums));

    // Último fallback: scripts
    if (!episodeCount) {
      const m = html.match(/episodios?\s*[:=]\s*(\d+)/i) || html.match(/"episodes?"\s*:\s*(\d+)/i);
      if (m) episodeCount = parseInt(m[1], 10);
    }

    return {
      title, synopsis, image, type, url: animeUrl, episodeCount,
      animeId: dt.attr('data-i') || '',
      slug: dt.attr('data-u') || '',
    };
  }

  async function getEpisodeStream(animeUrl, episode, opts = {}) {
    const excluded = Array.isArray(opts?.exclude) ? opts.exclude.filter(Boolean) : [];
    const base = animeUrl.replace(/\/+$/, '');
    // MonosChinos episode URL pattern: /ver/{slug}-episodio-{n}
    let slug = base.split('/').filter(Boolean).pop() || '';
    // if base is /anime/slug, convert to /ver/slug-episodio-n
    let epUrl;
    if (base.includes('/anime/')) {
      slug = base.split('/anime/').pop().replace(/\/+$/, '');
      epUrl = `${BASE_URL}/ver/${slug}-episodio-${episode}`;
    } else if (base.includes('/ver/')) {
      epUrl = base.replace(/episodio-\d+.*$/i, `episodio-${episode}`);
    } else {
      epUrl = `${BASE_URL}/ver/${slug}-episodio-${episode}`;
    }

    const html = await fetchText(epUrl);
    const $ = cheerio.load(html);

    // 1) Servidores reales: la web los carga por AJAX desde /ajax_pagination.
    //    <ul class="opt" data-encrypt="<hex de {animeId}-{episodio}>">
    const enc = $('.opt[data-encrypt]').first().attr('data-encrypt')
      || (html.match(/data-encrypt="([0-9a-fA-F]+)"/) || [])[1]
      || '';
    let servers = [];
    if (enc) {
      try { servers = await fetchPlayerServers(enc, epUrl, BASE_URL); } catch {}
    }

    const candidates = sortServers(servers);

    // 2) MP4 directo de mp4upload: sin anuncios, con seek y progreso real.
    // Se omiten las URLs que ya fallaron (failover automático del reproductor).
    for (const s of candidates.filter(s => /mp4upload/i.test(s.url))) {
      const direct = await extractMp4Upload(s.url, epUrl);
      if (direct && !excluded.includes(direct.url)) {
        return { ...direct, source: s.name || 'mp4upload', episodeUrl: epUrl, episode: Number(episode), servers };
      }
    }

    // 2b) Stream directo de uqload (HLS o MP4): se desempaqueta el embed
    // (sin descargar el vídeo) y se valida con una petición mínima.
    for (const s of candidates.filter(s => /uqload/i.test(s.url))) {
      try {
        const direct = await extractUqload(s.url, epUrl);
        if (direct && !excluded.includes(direct.url)) {
          return { ...direct, source: s.name || 'uqload', episodeUrl: epUrl, episode: Number(episode), servers };
        }
      } catch {}
    }

    // 3) Fallback: iframe del primer servidor disponible (el renderer lo carga
    //    con sandbox para bloquear redirecciones y ventanas emergentes).
    const embed = candidates.find(s => s.embedUrl);
    if (embed) {
      // Si no hay streamwish/lulustream, el resto de hosts suelen estar caídos
      // o pedir captcha; marcamos el resultado para que main.js pruebe JKanime.
      const weak = !servers.some(s => /streamwish|lulustream/i.test(s.url));
      return { url: embed.embedUrl, type: 'iframe', source: embed.name || 'embed', episodeUrl: epUrl, episode: Number(episode), servers, weak };
    }

    // 4) Último recurso: sources incrustadas en el HTML del episodio
    const scripts = $('script').map((_, s) => $(s).html() || '').get().join('\n');
    const fallback = extractFromScripts(scripts);
    if (fallback) {
      return { ...fallback, episodeUrl: epUrl, episode: Number(episode), servers };
    }

    // 5) Sin servidores utilizables: no lanzar; devolver 'none' para que
    // main.js intente el respaldo de JKanime antes de rendirse.
    return { url: '', type: 'none', episodeUrl: epUrl, episode: Number(episode), servers: [] };
  }

  return { id: 'monoschinos', name: 'MonosChinos', search, getAnimeDetails, getEpisodeStream };
}

async function fetchPlayerServers(enc, referer, baseUrl) {
  const res = await fetch(`${baseUrl}/ajax_pagination`, {
    method: 'POST',
    headers: {
      'User-Agent': UA,
      'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
      'X-Requested-With': 'XMLHttpRequest',
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'Referer': referer,
      'Origin': baseUrl,
    },
    body: new URLSearchParams({ acc: 'opt', i: enc }).toString(),
  });
  if (!res.ok) return [];
  const html = await res.text();
  const $ = cheerio.load(html);
  const servers = [];
  const seen = new Set();
  $('button[data-player]').each((_, el) => {
    const b64 = $(el).attr('data-player') || '';
    let url = '';
    try { url = Buffer.from(b64, 'base64').toString('utf-8').trim(); } catch {}
    if (!/^https?:\/\//i.test(url) || seen.has(url)) return;
    seen.add(url);
    servers.push({ name: $(el).text().trim(), url, embedUrl: toEmbedUrl(url) });
  });
  return servers;
}

function sortServers(servers) {
  // streamwish es el embedding que mejor funciona hoy en Electron (sin captcha).
  // filemoon queda al final porque a veces exige captcha y bloquea el embed.
  const preferred = ['streamwish', 'lulustream', 'voe', 'mixdrop', 'mp4upload', 'filemoon', 'vidhide', 'uqload', 'dood', 'rpmshare'];
  const score = (s) => {
    const hay = `${s.name || ''} ${s.url || ''}`.toLowerCase();
    const i = preferred.findIndex(p => hay.includes(p));
    return i === -1 ? 999 : i;
  };
  return [...servers].sort((a, b) => score(a) - score(b));
}

async function extractMp4Upload(serverUrl, referer) {
  const m = String(serverUrl).match(/mp4upload\.com\/(?:embed-)?([a-z0-9]+)(?:\.html)?/i);
  if (!m) return null;
  const id = m[1];
  for (const host of ['https://mp4upload.com', 'https://www.mp4upload.com']) {
    try {
      const res = await fetch(`${host}/embed-${id}.html`, {
        headers: {
          'User-Agent': UA,
          'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
          'Referer': referer,
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        },
      });
      if (!res.ok) continue;
      const html = await res.text();
      // Cuando el archivo ya no está disponible responde solo con "d".
      if (html.length < 200) continue;
      const src = html.match(/player\.src\(\s*\{[\s\S]*?src\s*:\s*["'](https?:\/\/[^"']+\.mp4[^"']*)["']/i)
        || html.match(/src\s*:\s*["'](https?:\/\/[^"']+\.mp4[^"']*)["']/i);
      if (src) {
        return { url: src[1], type: 'mp4', source: 'mp4upload', embedUrl: `${host}/embed-${id}.html` };
      }
    } catch {}
  }
  return null;
}

// uqload ofusca la URL del vídeo con el packer clásico (eval + diccionario).
// Se desempaqueta en memoria y se valida con 1 byte (sin descargar el vídeo).
function depackEvalBlocks(html) {
  const out = [];
  const re = /eval\(function\(p,a,c,k,e,d\)\{([\s\S]*?)\}\('((?:\\'|[^'])*?)',(\d+),(\d+),'((?:\\'|[^'])*?)'\.split\('\|'\)\)\)/g;
  let m;
  while ((m = re.exec(html)) && out.length < 6) {
    try {
      const body = m[1];
      // Solo ejecuta el boilerplate conocido del packer, nada más.
      if (!/^while\s*\(\s*c--\s*\)\s*if\s*\(\s*k\[c\]\s*\)\s*p\s*=\s*p\.replace\s*\(\s*new\s+RegExp/.test(body.trim())) continue;
      const unesc = (s) => s.replace(/\\(.)/g, '$1');
      const payload = unesc(m[2]);
      const radix = parseInt(m[3], 10);
      const count = parseInt(m[4], 10);
      const dict = unesc(m[5]).split('|');
      const decoder = new Function('p', 'a', 'c', 'k', 'e', 'd', body);
      const src = decoder(payload, radix, count, dict);
      if (typeof src === 'string' && src.length) out.push(src);
    } catch {}
  }
  return out;
}

function collectUqloadCandidates(decodedList) {
  const seen = new Set();
  const scored = [];
  for (const src of decodedList) {
    for (const m of src.matchAll(/https?:\/\/[^\s"'\\]+/g)) {
      let u = m[0].replace(/[),;]+$/, '');
      if (seen.has(u)) continue;
      seen.add(u);
      const low = u.toLowerCase();
      if (/\.(js|css|png|jpe?g|gif|webp|ico|woff2?|svg|html|vtt|srt)(\?|$)/.test(low)) continue;
      if (/googlesyndication|doubleclick|popads|adsterra|jquery|bootstrap|jwplayer\.com|cloudflare|googleapis|gstatic/.test(low)) continue;
      let score = 0;
      if (low.includes('uqload')) score += 3;
      if (/\.(mp4|m3u8)(\?|$)/.test(low)) score += 3;
      if (/[?&][tse]=[^&]{2,}/.test(low)) score += 1;
      if (score <= 0) continue;
      scored.push([score, u]);
    }
  }
  return scored.sort((a, b) => b[0] - a[0]).slice(0, 6).map(x => x[1]);
}

async function validateUqloadCandidate(fileUrl, referer) {
  if (!fileUrl || isHostDead(fileUrl)) return null;
  try {
    // Las playlists HLS se validan a fondo (variantes, bucles, segmentos
    // reales, duración mínima): hay embeds que sirven señuelos con pinta válida.
    if (/\.m3u8(\?|$)/i.test(fileUrl)) {
      return (await isValidHls(fileUrl)) ? 'hls' : null;
    }
    const res = await fetch(fileUrl, {
      headers: { 'User-Agent': UA, 'Referer': referer, 'Accept': '*/*', 'Range': 'bytes=0-16383' },
      signal: AbortSignal.timeout(9000),
    });
    try {
      const reader = res.body.getReader();
      await reader.read();
      await reader.cancel();
    } catch {}
    if (res.status !== 200 && res.status !== 206) return null;
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    const cr = res.headers.get('content-range') || '';
    return (/video|octet-stream/i.test(ct) || /bytes/i.test(cr)) ? 'mp4' : null;
  } catch (e) {
    noteHost(fileUrl, false, isTimeoutErr(e));
    return null;
  }
}

async function extractUqload(serverUrl, referer) {
  let embed = String(serverUrl || '').trim();
  if (!embed) return null;
  if (!/^https?:\/\//i.test(embed)) embed = 'https://' + embed.replace(/^\/+/, '');
  let html;
  try {
    const res = await fetch(embed, {
      headers: {
        'User-Agent': UA,
        'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
        'Referer': referer,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return null;
    html = await res.text();
  } catch {
    return null;
  }
  if (!html || html.length < 500) return null;
  const decoded = depackEvalBlocks(html);
  if (!decoded.length) return null;
  for (const cand of collectUqloadCandidates(decoded)) {
    try {
      const kind = await validateUqloadCandidate(cand, embed);
      if (kind) {
        return { url: cand, type: kind, source: 'uqload', embedUrl: embed };
      }
    } catch {}
  }
  return null;
}

function extractFromScripts(text) {
  if (!text) return null;
  // Common patterns: sources: [{file:'...'}], file: "...m3u8", src: "..."
  const patterns = [
    /file\s*:\s*["']([^"']+\.(?:m3u8|mp4)[^"']*)["']/i,
    /src\s*:\s*["']([^"']+\.(?:m3u8|mp4)[^"']*)["']/i,
    /source\s*:\s*["']([^"']+\.(?:m3u8|mp4)[^"']*)["']/i,
    /["'](https?:\/\/[^"']+\.(?:m3u8|mp4)[^"']*)["']/i,
  ];
  for (const p of patterns) {
    const m = text.match(p);
    if (m) {
      const url = m[1];
      return { url, type: /\.m3u8(\?|$)/i.test(url) ? 'hls' : 'mp4', source: 'monoschinos' };
    }
  }
  // base64 encoded url
  const b64 = text.match(/atob\(["']([A-Za-z0-9+/=]+)["']\)/);
  if (b64) {
    try {
      const dec = Buffer.from(b64[1], 'base64').toString('utf-8');
      if (/^https?:\/\//.test(dec)) return { url: dec, type: /\.m3u8(\?|$)/i.test(dec) ? 'hls' : 'mp4', source: 'monoschinos' };
    } catch {}
  }
  return null;
}

function extractVideoFromHtml(html) {
  const m = html.match(/file\s*:\s*["']([^"']+\.(?:m3u8|mp4)[^"']*)["']/i);
  if (m) return { url: m[1], type: /\.m3u8(\?|$)/i.test(m[1]) ? 'hls' : 'mp4', source: 'embed' };
  return null;
}

function toEmbedUrl(url) {
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase();
    const path = u.pathname;
    if (host.includes('mp4upload')) {
      const m = path.match(/\/([^\/]+?)(?:\.html)?$/);
      if (m) { const id = m[1].replace(/^embed-/, ''); return `${u.protocol}//${u.host}/embed-${id}.html`; }
    }
    if (host.includes('mixdrop')) {
      return url.replace('/f/', '/e/');
    }
    if (host.includes('voe.sx') || host.includes('voe.')) {
      if (path.includes('/e/')) return url;
      const id = path.replace(/^\/+/, '');
      if (id) return `${u.protocol}//${u.host}/e/${id}`;
    }
    if (host.includes('dood')) {
      return url.replace('/d/', '/e/');
    }
    if (host.includes('filemoon')) {
      return url.replace('/d/', '/e/');
    }
    if (host.includes('streamtape')) {
      return url.replace('/v/', '/e/');
    }
    if (host.includes('uqload')) {
      return url.replace('/embed-', '/embed-');
    }
    // For unknown hosts, return as-is (many are embeddable)
    if (/^https?:\/\//i.test(url)) return url;
  } catch {}
  return null;
}

module.exports = { createMonosChinos };
