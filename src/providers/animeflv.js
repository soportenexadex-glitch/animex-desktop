// Proveedor AnimeFLV (clon WordPress, p. ej. animeflv.or.at).
// Búsqueda por catálogo paginado (/anime/page/N), ficha con episodios en JSON
// embebido y servidores en botones con URL en base64 (HLS directo incluido).
const cheerio = require('cheerio');
const { isValidHls, isHostDead, noteHost, isTimeoutErr } = require('../hlsvalidate');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

async function fetchText(url, options = {}) {
  const res = await fetch(url, {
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

function norm(s) {
  return String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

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

function createAnimeFlv(baseUrl) {
  const BASE_URL = String(baseUrl || 'https://animeflv.or.at').replace(/\/+$/, '');

  let catalogCache = null;
  let catalogTime = 0;
  const CATALOG_TTL = 1000 * 60 * 30;

  function parseCards(html) {
    const $ = cheerio.load(html);
    const out = [];
    const seen = new Set();
    $('a[href]').each((_, a) => {
      const href = $(a).attr('href') || '';
      const m = href.match(/\/anime\/([^/]+)\/$/);
      if (!m || seen.has(href)) return;
      seen.add(href);
      let title = $(a).text().trim().replace(/\s+/g, ' ');
      if (!title || /^(anime|directorio)$/i.test(title)) {
        const card = $(a).closest('article, div');
        title = (card.find('h2,h3,h4').first().text().trim() || title).replace(/\s+/g, ' ');
      }
      if (!title) return;
      const card = $(a).closest('article, div');
      let img = '';
      card.find('img').each((__, im) => {
        const src = $(im).attr('src') || $(im).attr('data-src') || '';
        if (/\/uploads\//.test(src) && !/logo|cropped/i.test(src) && !img) img = src;
      });
      out.push({ title, href, image: img });
    });
    return out;
  }

  async function getCatalog() {
    const now = Date.now();
    if (catalogCache && (now - catalogTime) < CATALOG_TTL) return catalogCache;
    const first = await fetchText(`${BASE_URL}/anime/`);
    const $ = cheerio.load(first);
    let lastPage = 1;
    $('a[href]').each((_, a) => {
      const m = ($(a).attr('href') || '').match(/\/anime\/page\/(\d+)\/?/);
      if (m) lastPage = Math.max(lastPage, parseInt(m[1], 10) || 1);
    });
    lastPage = Math.min(lastPage, 40);
    const pages = [first];
    if (lastPage > 1) {
      const rest = await Promise.all(
        Array.from({ length: lastPage - 1 }, (_, i) =>
          fetchText(`${BASE_URL}/anime/page/${i + 2}/`).catch(() => ''))
      );
      pages.push(...rest);
    }
    const all = [];
    const seen = new Set();
    for (const html of pages) {
      if (!html) continue;
      for (const c of parseCards(html)) {
        if (seen.has(c.href)) continue;
        seen.add(c.href);
        all.push(c);
      }
    }
    catalogCache = all;
    catalogTime = now;
    return all;
  }

  // La búsqueda nativa de WordPress: /?s=<texto> (luego se filtra por título).
  async function searchWp(query) {
    const html = await fetchText(`${BASE_URL}/?s=${encodeURIComponent(query)}`);
    const $ = cheerio.load(html);
    const out = [];
    const seen = new Set();
    $('a[href]').each((_, a) => {
      const href = $(a).attr('href') || '';
      if (!/\/anime\/[^/]+\/$/.test(href) || seen.has(href)) return;
      seen.add(href);
      let title = $(a).text().trim().replace(/\s+/g, ' ');
      if (!title || /^(anime|directorio)$/i.test(title)) {
        const card = $(a).closest('article, div');
        title = (card.find('h2,h3,h4').first().text().trim() || title).replace(/\s+/g, ' ');
      }
      if (!title || !wordsEvery(title, query)) return;
      const card = $(a).closest('article, div');
      let img = '';
      card.find('img').each((__, im) => {
        const src = $(im).attr('src') || $(im).attr('data-src') || '';
        if (/\/uploads\//.test(src) && !/logo|cropped/i.test(src) && !img) img = src;
      });
      out.push({ title, href, image: absUrl(img), type: '' });
    });
    return out;
  }

  async function search(query) {
    const q = String(query || '').trim();
    if (!q) return { results: [], page: 1, hasNext: false, query: '' };
    let out = [];
    try {
      out = await searchWp(q);
    } catch {}
    // El directorio reciente sirve de respaldo si la búsqueda viene vacía.
    if (!out.length) {
      try {
        const words = norm(q).split(/\s+/).filter(Boolean);
        for (const c of await getCatalog()) {
          if (words.every(w => norm(c.title).includes(w))) {
            out.push({ title: c.title, href: c.href, image: c.image, type: '' });
          }
        }
      } catch {}
    }
    return { results: out.slice(0, 60), page: 1, hasNext: false, query: q };
  }

  function absUrl(u) {
    if (!u) return '';
    if (/^https?:\/\//i.test(u)) return u;
    if (u.startsWith('//')) return 'https:' + u;
    if (u.startsWith('/')) return BASE_URL + u;
    return BASE_URL + '/' + u;
  }

  function normalizeAnimeUrl(urlOrSlug) {
    let url = String(urlOrSlug || '').trim();
    if (!url) return '';
    if (/^https?:\/\//i.test(url)) return url.replace(/\/+$/, '');
    const slug = url.replace(/^\/+|\/+$/g, '');
    if (/^\d+$/.test(slug)) return '';
    return `${BASE_URL}/anime/${slug}/`.replace(/\/+$/, '');
  }

  function parseEpisodes(html) {
    try {
      const m = html.match(/<script[^>]*class="animeflv-episodes-data"[^>]*>([\s\S]*?)<\/script>/i);
      if (!m) return [];
      const arr = JSON.parse(m[1]);
      return (Array.isArray(arr) ? arr : [])
        .filter(e => e && Number(e.number) > 0 && e.permalink)
        .map(e => ({ number: Number(e.number), permalink: e.permalink }));
    } catch {
      return [];
    }
  }

  async function getAnimeDetails(animeUrlOrTitle) {
    let url = String(animeUrlOrTitle || '').trim();
    if (!/^https?:\/\//i.test(url)) {
      // Buscar con WordPress y si no, con el catálogo reciente.
      let hit = null;
      try {
        const r = await search(url);
        hit = (r.results || [])[0] || null;
      } catch {}
      if (!hit) throw new Error('No se encontró el anime');
      url = hit.href;
    }
    url = normalizeAnimeUrl(url) || url.replace(/\/+$/, '');
    const html = await fetchText(url);
    const $ = cheerio.load(html);
    const title = ($('h1').first().text() || '').trim()
      || ($('meta[property="og:title"]').attr('content') || '').trim() || url;
    const synopsis = ($('meta[property="og:description"]').attr('content') || '').trim();
    let image = '';
    $('img').each((_, im) => {
      const src = $(im).attr('src') || $(im).attr('data-src') || '';
      if (/\/uploads\//.test(src) && !/logo|cropped/i.test(src) && !image) image = src;
    });
    const episodes = parseEpisodes(html);
    const episodeCount = episodes.reduce((mx, e) => Math.max(mx, e.number), 0);
    return { title, synopsis, image: absUrl(image), type: 'Anime', url, episodeCount };
  }

  function parseServers(html) {
    const $ = cheerio.load(html);
    const out = [];
    const seen = new Set();
    $('button.iframe_btn.server_btn').each((_, b) => {
      const b64 = $(b).attr('data-src') || '';
      let remote = '';
      try { remote = Buffer.from(b64, 'base64').toString('utf-8').trim(); } catch {}
      if (!/^https?:\/\//i.test(remote) || seen.has(remote)) return;
      seen.add(remote);
      const label = ($(b).parent().find('.tooltip-text').first().text()
        || $(b).text()).trim().replace(/\s+/g, ' ') || 'Servidor';
      const appType = ($(b).attr('app_type') || '').trim();
      out.push({ name: `${label}${appType ? ' ' + appType : ''}`.trim(), url: remote, embedUrl: remote });
    });
    return out;
  }

  function parseDownloadMega(html) {
    try {
      const $ = cheerio.load(html);
      let mega = '';
      let mp4up = '';
      $('tr').each((_, tr) => {
        const row = $(tr).text();
        const href = ($(tr).find('a').attr('href') || '').trim();
        if (/mega/i.test(row) && /mega\.nz\/file\//i.test(href) && !mega) mega = href;
        if (/mp4upload/i.test(row) && /mp4upload\.com\//i.test(href) && !mp4up) mp4up = href;
      });
      return { mega, mp4up };
    } catch {
      return { mega: '', mp4up: '' };
    }
  }

  // Episodios viejos que ya no salen en la ficha: se buscan en los sitemaps.
  let sitemapCache = null;
  let sitemapTime = 0;
  const SITEMAP_TTL = 1000 * 60 * 60;

  function slugify(s) {
    return norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }

  function wordsEvery(title, q) {
    const words = norm(q).split(/\s+/).filter(Boolean);
    return words.length > 0 && words.every(w => norm(title).includes(w));
  }

  async function findEpisodeInSitemap(animeSlug, episode) {
    const now = Date.now();
    if (!sitemapCache || (now - sitemapTime) > SITEMAP_TTL) {
      const urls = [];
      for (const f of ['post-sitemap.xml', 'post-sitemap2.xml']) {
        try {
          const xml = await fetchText(`${BASE_URL}/${f}`);
          for (const m of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) urls.push(m[1]);
          if (urls.length > 20000) break;
        } catch {}
      }
      sitemapCache = urls;
      sitemapTime = now;
    }
    const slug = slugify(animeSlug);
    const ep = Number(episode);
    const cands = (sitemapCache || []).filter(u => {
      const low = u.toLowerCase();
      return low.includes(slug) && new RegExp(`episodio-${ep}\\/?$`).test(low);
    });
    // Prefiere coincidencia exacta de slug (.../<slug>-episodio-N/).
    return cands.find(u => new RegExp(`/${slug}-episodio-${ep}\\/?$`).test(u.toLowerCase()))
      || cands[0] || null;
  }

  async function getEpisodeStream(animeUrl, episode, opts = {}) {
    const excluded = new Set((opts.exclude || []).filter(Boolean));
    const isOut = (u) => !u || excluded.has(u);
    const detail = await getAnimeDetails(animeUrl);
    const epUrl = detail.url;
    const html = await fetchText(epUrl);
    const episodes = parseEpisodes(html);
    let ep = episodes.find(e => e.number === Number(episode));
    let epPermalink = ep ? ep.permalink : null;
    if (!epPermalink) {
      // Fuera del último rango de la ficha: tirar del sitemap.
      const slug = (detail.url.match(/\/anime\/([^/]+)\/?$/) || [])[1] || '';
      if (slug) {
        try { epPermalink = await findEpisodeInSitemap(slug, episode); } catch {}
      }
      if (!epPermalink) throw new Error('Ese episodio aún no está subido en AnimeFLV');
    }
    const epHtml = await fetchText(epPermalink);
    const servers = parseServers(epHtml);
    // Mega de la tabla de descargas sirve como iframe (file -> embed).
    try {
      const dl = parseDownloadMega(epHtml);
      if (dl.mega && /^https?:\/\//i.test(dl.mega) && !servers.some(s => /mega/i.test(`${s.name} ${s.url}`))) {
        const embed = dl.mega.replace(/mega\.nz\/file\//i, 'mega.nz/embed/');
        if (/mega\.nz\/embed\//i.test(embed)) servers.push({ name: 'Mega', url: embed, embedUrl: embed });
      }
    } catch {}

    const validateStream = (stream) => stream.type === 'hls'
      ? isValidHls(stream.url, epPermalink)
      : validateMp4(stream.url, epPermalink);

    const tasks = [
      // HLS directo del reproductor del sitio (el más rápido y con seek).
      (async () => {
        for (const s of servers.filter(x => /m3u8|hls|zilla|player/i.test(`${x.name} ${x.url}`))) {
          if (isOut(s.embedUrl || s.url)) continue;
          try {
            if (await isValidHls(s.embedUrl || s.url)) {
              return { url: s.embedUrl || s.url, type: 'hls', source: s.name, serverUrl: s.embedUrl || s.url };
            }
          } catch {}
        }
        // Cualquier URL con pinta de playlist en la página del episodio.
        const m = epHtml.match(/['"](https?:\/\/[^'"]+\.m3u8[^'"]*)['"]/i);
        if (m && !isOut(m[1])) {
          try {
            if (await isValidHls(m[1])) return { url: m[1], type: 'hls', source: 'directo', serverUrl: epPermalink };
          } catch {}
        }
        return null;
      })(),
      // MP4Upload (embed o descarga directa).
      (async () => {
        for (const s of servers.filter(x => /mp4upload/i.test(`${x.name} ${x.url}`))) {
          if (isOut(s.embedUrl || s.url)) continue;
          try {
            const direct = await extractMp4Upload(s.url, epPermalink);
            if (direct && !isOut(direct.url) && await validateMp4(direct.url, epPermalink)) {
              direct.source = s.name || 'mp4upload';
              direct.serverUrl = direct.embedUrl || s.embedUrl;
              return direct;
            }
          } catch {}
        }
        const dl = parseDownloadMega(epHtml);
        if (dl.mp4up && !isOut(dl.mp4up)) {
          try {
            const direct = await extractMp4Upload(dl.mp4up, epPermalink);
            if (direct && !isOut(direct.url) && await validateMp4(direct.url, epPermalink)) {
              direct.source = 'MP4Upload';
              direct.serverUrl = direct.embedUrl || dl.mp4up;
              return direct;
            }
          } catch {}
        }
        return null;
      })(),
    ];
    const [hlsDirect, mp4Direct] = await Promise.all(tasks);
    const best = [hlsDirect, mp4Direct].find(Boolean);
    if (best) {
      return { ...best, episodeUrl: epPermalink, episode: Number(episode), servers };
    }

    // Sin directo válido: embeds para la ventana oculta; Mega (embed) al final.
    return { url: '', type: 'none', episodeUrl: epPermalink, episode: Number(episode), servers };
  }

  return { id: 'animeflv', name: 'AnimeFLV', search, getAnimeDetails, getEpisodeStream };
}

module.exports = { createAnimeFlv };
