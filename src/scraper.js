const cheerio = require('cheerio');

const BASE_URL = 'https://jkanime.net';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const EXCEPCIONES_URL = 'https://raw.githubusercontent.com/Zhuchii/ani-es/main/excepciones.json';

let excepcionesCache = null;
let excepcionesCacheTime = 0;
const EXCEPCIONES_TTL = 1000 * 60 * 30; // 30 min

async function fetchText(url, options = {}) {
  const res = await fetch(url, {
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
  // Mirrors ani-es: keep alnum, space, dash; spaces->dash; lowercase
  let s = title.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  s = s.replace(/[^a-zA-Z0-9 \-]/g, '');
  s = s.trim().replace(/\s+/g, '-').toLowerCase();
  return s;
}

function normalizeAnimeUrl(urlOrSlug) {
  let url = urlOrSlug.trim();
  if (!url.startsWith('http')) {
    url = `${BASE_URL}/${url.replace(/^\/+/, '')}`;
  }
  return url.replace(/\/+$/, '');
}

function looksLikeUrlOrSlug(s) {
  return /^https?:\/\//i.test(s) || s.includes('jkanime.net/') || /^[a-z0-9-]+\/?$/.test(s);
}

async function resolveAnimeUrl(titleOrUrl, href) {
  let url;
  const candidate = href || titleOrUrl || '';
  if (/^https?:\/\//i.test(candidate)) {
    url = normalizeAnimeUrl(candidate);
  } else if (candidate.includes('jkanime.net/')) {
    url = normalizeAnimeUrl(candidate.startsWith('http') ? candidate : 'https://' + candidate.replace(/^\/+/, ''));
  } else if (href) {
    url = href.startsWith('http') ? href : `${BASE_URL}${href.startsWith('/') ? '' : '/'}${href}`;
    url = normalizeAnimeUrl(url);
  } else if (looksLikeUrlOrSlug(titleOrUrl || '')) {
    url = normalizeAnimeUrl(titleOrUrl);
  } else {
    url = normalizeAnimeUrl(slugFromTitle(titleOrUrl || ''));
  }

  const excepciones = await getExcepciones();
  if (excepciones[url]) return normalizeAnimeUrl(excepciones[url]);
  const withSlash = url + '/';
  if (excepciones[withSlash]) return normalizeAnimeUrl(excepciones[withSlash]);
  // also try mapping back if key is without protocol difference
  for (const [k, v] of Object.entries(excepciones)) {
    if (normalizeAnimeUrl(k) === url) return normalizeAnimeUrl(v);
  }
  return url;
}

async function searchAnime(query, page = 1) {
  const q = query.trim().replace(/\s+/g, '_');
  const url = page <= 1
    ? `${BASE_URL}/buscar/${encodeURIComponent(q)}/`
    : `${BASE_URL}/buscar/${encodeURIComponent(q)}/${page}/`;

  const html = await fetchText(url);
  const $ = cheerio.load(html);

  const results = [];
  // Primary structure: div.anime__item or similar with title anchor
  $('div.anime__item').each((_, el) => {
    const a = $(el).find('h5 a, div.title a, a').first();
    const title = a.text().replace(/&quot;/g, '"').trim();
    const href = a.attr('href') || '';
    const img = $(el).find('img').attr('data-setbg') || $(el).find('img').attr('src') || '';
    const type = $(el).find('div.anime__item__text ul li').first().text().trim();
    if (title) results.push({ title, href, image: img, type });
  });

  // Fallback: match ani-es grep pattern
  if (results.length === 0) {
    $('h5 a').each((_, el) => {
      const title = $(el).text().replace(/&quot;/g, '"').trim();
      const href = $(el).attr('href') || '';
      if (title) results.push({ title, href, image: '', type: '' });
    });
  }
  if (results.length === 0) {
    $('div.title').each((_, el) => {
      const title = $(el).text().trim();
      if (title) results.push({ title, href: '', image: '', type: '' });
    });
  }

  // Deduplicate by title+href
  const seen = new Set();
  const deduped = results.filter(r => {
    const k = r.title + '|' + r.href;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });

  // Heuristic: if page has a "Siguiente" or we got many results, there may be next
  const hasNext = $('a').toArray().some(a => /siguiente|next|»|›/i.test($(a).text()));
  return { results: deduped, page, hasNext, query: query.trim() };
}

async function getAnimeDetails(animeUrlOrTitle, maybeHref) {
  const animeUrl = await resolveAnimeUrl(animeUrlOrTitle, maybeHref);
  const html = await fetchText(animeUrl);
  const $ = cheerio.load(html);

  const title = $('div.anime__details__title h3').first().text().trim()
    || $('h1').first().text().trim()
    || animeUrlOrTitle;
  const synopsis = $('div.anime__details__text p').first().text().trim()
    || $('p.sinopsis').first().text().trim()
    || '';
  const image = $('div.anime__details__pic').attr('data-setbg')
    || $('div.anime__details__pic img').attr('src')
    || $('meta[property="og:image"]').attr('content')
    || '';
  let type = '';
  $('div.anime__details__widget li, ul li').each((_, el) => {
    const t = $(el).text();
    if (/Tipo\s*:/.test(t)) type = t.replace(/.*Tipo\s*:\s*/i, '').trim();
  });

  // Episode count: replicate ani-es AJAX flow
  let episodeCount = 0;
  try {
    episodeCount = await getEpisodeCount(animeUrl, html);
  } catch (e) {
    // fallback: try parsing from page scripts
    episodeCount = parseEpisodeCountFromHtml(html);
  }

  return {
    title,
    synopsis,
    image,
    type,
    url: animeUrl,
    episodeCount,
  };
}

function parseEpisodeCountFromHtml(html) {
  // Look for common patterns
  const m = html.match(/#episodes-content"[\s\S]*?data-episodes="(\d+)"/) ||
            html.match(/episodes"?:\s*(\d+)/i);
  return m ? parseInt(m[1], 10) : 0;
}

async function getEpisodeCount(animeUrl, pageHtml) {
  const $ = cheerio.load(pageHtml);
  // Get CSRF token
  const token = $('meta[name="csrf-token"]').attr('content')
    || (pageHtml.match(/meta name="csrf-token" content="([^"]+)"/) || [])[1];
  // Get API URL base (like ani-es grep)
  const apiMatch = pageHtml.match(/url:\s*'(https:\/\/jkanime\.net\/ajax\/episodes\/\d+\/?)'/);
  if (!token || !apiMatch) {
    return parseEpisodeCountFromHtml(pageHtml);
  }
  const apiUrl = apiMatch[1];
  const body = new URLSearchParams({ _token: token });
  const res = await fetch(apiUrl, {
    method: 'POST',
    headers: {
      'User-Agent': UA,
      'X-Requested-With': 'XMLHttpRequest',
      'X-CSRF-TOKEN': token,
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'Referer': animeUrl,
    },
    body: body.toString(),
  });
  if (!res.ok) return parseEpisodeCountFromHtml(pageHtml);
  const json = await res.json();
  if (json && typeof json.total === 'number') return json.total;
  if (json && json.total) return parseInt(json.total, 10) || 0;
  return parseEpisodeCountFromHtml(pageHtml);
}

async function getEpisodeStream(animeUrl, episode) {
  const base = normalizeAnimeUrl(animeUrl);
  const epUrl = `${base}/${episode}`;
  const html = await fetchText(epUrl);
  const $ = cheerio.load(html);

  // Strategy 1: jkplayer - look for iframe src /jk.php?u=... or um2.php or scripts
  // ani-es: grep -oP '<iframe[^>]+src="/jk.php\K[^"]*' "$archivor"
  // then looks in jkplayer/um* for "video: { url: '...', type: '...' }"
  // In browser-fetched HTML we can look for the iframe and also inline scripts.

  // Find iframe pointing to jk.php or jkplayer
  let iframeSrc = null;
  $('iframe').each((_, el) => {
    const src = $(el).attr('src') || '';
    if (/\/jk\.php|jkplayer|um\d?\.php/.test(src)) iframeSrc = src;
  });

  // Also check scripts for jkplayer references
  let stream = null;

  if (iframeSrc) {
    const iframeUrl = iframeSrc.startsWith('http') ? iframeSrc : `${BASE_URL}${iframeSrc.startsWith('/') ? '' : '/'}${iframeSrc}`;
    try {
      stream = await extractFromJkPlayer(iframeUrl, epUrl);
    } catch (e) {
      // continue to other strategies
    }
  }

  // Strategy 2: look for inline scripts containing video url on episode page
  if (!stream) {
    stream = extractVideoFromHtml(html);
  }

  // Strategy 3: Mediafire fallback like ani-es
  if (!stream) {
    stream = await extractMediafire(html, epUrl);
  }

  if (!stream) {
    throw new Error('No se pudo resolver el stream del episodio. La estructura del sitio puede haber cambiado.');
  }

  return {
    ...stream,
    episodeUrl: epUrl,
    episode: Number(episode),
  };
}

function extractVideoFromHtml(html) {
  // Look for video: { url: '...', type: '...' }
  const m = html.match(/video:\s*\{[\s\S]*?url:\s*'([^']+)'[\s\S]*?type:\s*'([^']+)'/);
  if (m) return { url: m[1], type: m[2], source: 'jkplayer' };
  const m2 = html.match(/url:\s*'([^']+\.(?:m3u8|mp4)[^']*)'/i);
  if (m2) return { url: m2[1], type: m2[1].includes('.m3u8') ? 'hls' : 'mp4', source: 'direct' };
  return null;
}

async function extractFromJkPlayer(iframeUrl, referer) {
  const html = await fetchText(iframeUrl, { headers: { Referer: referer } });
  const direct = extractVideoFromHtml(html);
  if (direct) return direct;

  // Sometimes the player page contains another redirect / source
  const srcMatch = html.match(/src=["']([^"']*(?:um\d?\.php[^"']*|jk\.php[^"']*))["']/i);
  if (srcMatch) {
    const nested = srcMatch[1].startsWith('http') ? srcMatch[1] : `${BASE_URL}${srcMatch[1].startsWith('/') ? '' : '/'}${srcMatch[1]}`;
    if (nested !== iframeUrl) {
      const nestedHtml = await fetchText(nested, { headers: { Referer: referer } });
      const nestedDirect = extractVideoFromHtml(nestedHtml);
      if (nestedDirect) return nestedDirect;
    }
  }
  return null;
}

async function extractMediafire(pageHtml, referer) {
  // ani-es: parse var servers = [...]; find Mediafire, base64 decode remote, fetch, find download link
  const serversMatch = pageHtml.match(/var\s+servers\s*=\s*(\[.*?\]);/s);
  if (!serversMatch) return null;
  let servers;
  try {
    servers = JSON.parse(serversMatch[1]);
  } catch {
    return null;
  }
  const mf = servers.find(s => (s.server || '').toLowerCase() === 'mediafire');
  if (!mf || !mf.remote) return null;
  let remoteUrl;
  try {
    remoteUrl = Buffer.from(mf.remote, 'base64').toString('utf-8');
  } catch {
    return null;
  }
  if (!remoteUrl.startsWith('http')) return null;

  try {
    const mfHtml = await fetchText(remoteUrl, { headers: { Referer: referer } });
    const dlMatch = mfHtml.match(/href="(https:\/\/download[^"]+)"/i)
      || mfHtml.match(/aria-label="Download file"\s+href="([^"]+)"/i)
      || mfHtml.match(/href="([^"]+)"[^>]*id="downloadButton"/i);
    if (dlMatch) {
      return { url: dlMatch[1], type: 'mp4', source: 'mediafire' };
    }
  } catch {
    // ignore
  }
  return null;
}

module.exports = {
  searchAnime,
  getAnimeDetails,
  getEpisodeStream,
  resolveAnimeUrl,
  BASE_URL,
};
