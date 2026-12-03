// Tiempos de opening/ending vía AniSkip (base de datos colaborativa):
// https://api.aniskip.com — necesita el ID de AniList del anime,
// que resolvemos con la API pública de AniList por título.

const skipCache = new Map(); // `${anilistId}:${ep}` -> { at, data }
const SKIP_TTL = 1000 * 60 * 60 * 6;

async function fetchJson(url, { method = 'GET', body, timeoutMs = 12000 } = {}) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method,
      signal: ctl.signal,
      headers: {
        'User-Agent': 'ani-es-desktop/1.0 (aniskip)',
        'Accept': 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  } finally {
    clearTimeout(timer);
  }
}

function norm(s) {
  return String(s || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function cleanTitle(title) {
  let t = String(title || '').replace(/\.{3,}\s*$/, '').trim();
  t = t.replace(/\s*[\(\[]?(audio latino|latino|castellano|sub español|sub[ -]?esp)[\)\]]?\s*$/i, '').trim();
  return t || String(title || '');
}

function tokenScore(a, b) {
  const A = new Set(norm(a).split(' ').filter(Boolean));
  const B = new Set(norm(b).split(' ').filter(Boolean));
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const tok of A) if (B.has(tok)) inter += 1;
  return inter / Math.max(A.size, B.size);
}

async function findAnilistId(title) {
  const search = cleanTitle(title);
  if (!search) return null;
  const query = `
    query ($search: String) {
      Page(perPage: 6) {
        media(search: $search, type: ANIME) {
          id
          title { romaji english native }
          synonyms
          episodes
        }
      }
    }`;
  const json = await fetchJson('https://graphql.anilist.co', {
    method: 'POST',
    body: { query, variables: { search } },
  });
  const list = json?.data?.Page?.media || [];
  if (!list.length) return null;

  const q = norm(search);
  let best = null;
  let bestScore = 0;
  for (const m of list) {
    const names = [
      m.title?.romaji, m.title?.english, m.title?.native,
      ...(m.synonyms || []),
    ].filter(Boolean);
    let s = 0;
    for (const n of names) {
      const nn = norm(n);
      if (!nn) continue;
      // Bonus si uno contiene al otro (títulos recortados como "My Instant Death...").
      const contains = nn.includes(q) || q.includes(nn) ? 0.35 : 0;
      s = Math.max(s, tokenScore(q, nn) + contains);
    }
    if (s > bestScore) {
      bestScore = s;
      best = { id: m.id, score: s, episodes: m.episodes || 0 };
    }
  }
  if (!best || bestScore < 0.3) return null;
  return best;
}

// Forzados manuales por episodio (casos verificados donde el archivo difiere
// del dato canónico). Clave: "<url normalizada>|<episodio>". Solo se aplican
// a esa URL exacta; el resto sigue viniendo de AniSkip sin tocarse.
const MANUAL_SKIPS = {
  'https://jkanime.net/one-piece|1': { op: { start: 0, end: 110 }, ed: null },
  'https://vww.monoschinos2.net/anime/one-piece|1': { op: { start: 0, end: 110 }, ed: null },
  'https://vww.monoschinos2.net/anime/one-piece|530': { op: { start: 96, end: 165 }, ed: null },
};

function normAnimeUrl(u) {
  return String(u || '').trim().toLowerCase().replace(/\/+$/, '');
}

function getManualSkip(animeUrl, episode) {
  const key = `${normAnimeUrl(animeUrl)}|${Number(episode) || 0}`;
  const entry = MANUAL_SKIPS[key];
  if (!entry) return null;
  const clean = (iv) => {
    if (!iv) return null;
    const start = Math.max(0, Number(iv.start) || 0);
    const end = Math.max(0, Number(iv.end) || 0);
    return end > start ? { start, end } : null;
  };
  const op = clean(entry.op);
  const ed = clean(entry.ed);
  if (!op && !ed) return null;
  return { op, ed, episodeLength: 0 };
}

async function getSkipTimes(anilistId, episode, episodeLength) {
  const id = Number(anilistId) || 0;
  const ep = Number(episode) || 0;
  if (!id || !ep) return null;
  const key = `${id}:${ep}`;
  const cached = skipCache.get(key);
  if (cached && Date.now() - cached.at < SKIP_TTL) return cached.data;

  // La API v2 exige episodeLength (duración del episodio en segundos).
  const len = Math.round(Number(episodeLength)) || 0;
  const params = new URLSearchParams();
  params.append('types', 'op');
  params.append('types', 'ed');
  if (len > 0) params.append('episodeLength', String(len));
  const json = await fetchJson(
    `https://api.aniskip.com/v2/skip-times/${id}/${ep}?${params.toString()}`
  );
  let data = null;
  if (json && json.found && Array.isArray(json.results)) {
    const pick = (type) => {
      const r = json.results.find((x) => x.skipType === type && x.interval);
      if (!r) return null;
      return {
        start: Math.max(0, Number(r.interval.startTime) || 0),
        end: Math.max(0, Number(r.interval.endTime) || 0),
      };
    };
    const op = pick('op');
    const ed = pick('ed');
    if ((op && op.end > op.start) || (ed && ed.end > ed.start)) {
      data = {
        op: op && op.end > op.start ? op : null,
        ed: ed && ed.end > ed.start ? ed : null,
        episodeLength: Number(json.results[0]?.episodeLength) || 0,
      };
    }
  }
  skipCache.set(key, { at: Date.now(), data });
  return data;
}

module.exports = { findAnilistId, getSkipTimes, getManualSkip };
