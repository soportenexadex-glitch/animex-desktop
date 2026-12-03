// Validación compartida de streams HLS: comprueba que la playlist es válida,
// sigue variantes (con detección de bucles), exige segmentos reales con
// duración y descarta señuelos cortos ("pásate a premium", anuncios...).
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

function headers(extra = {}) {
  return { 'User-Agent': UA, Referer: 'https://vww.monoschinos2.net/', ...extra };
}

function withReferer(referer) {
  return referer ? { Referer: referer } : {};
}

async function fetchTextBody(url, ms = 6000, maxBytes = 262144, referer) {
  const res = await fetch(url, { headers: headers(withReferer(referer)), signal: AbortSignal.timeout(ms) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const reader = res.body.getReader();
  const chunks = [];
  let len = 0;
  try {
    while (len < maxBytes) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      chunks.push(value);
      len += value.length;
    }
  } finally {
    try { await reader.cancel(); } catch {}
  }
  return Buffer.concat(chunks).toString('utf8');
}

function resolveUrl(base, ref) {
  try { return new URL(ref, base).toString(); }
  catch { return null; }
}

function normKey(u) {
  try {
    const x = new URL(u);
    x.hash = '';
    x.search = '';
    return x.toString().replace(/\/+$/, '').toLowerCase();
  } catch {
    return String(u || '');
  }
}

async function probeBytes(url, ms = 6000, referer) {
  const res = await fetch(url, {
    headers: headers({ Range: 'bytes=0-16383', Accept: '*/*', ...withReferer(referer) }),
    signal: AbortSignal.timeout(ms),
  });
  try {
    const reader = res.body.getReader();
    await reader.read();
    await reader.cancel();
  } catch {}
  return res.status === 200 || res.status === 206;
}

async function isValidHls(url, referer) {
  try {
    let text = await fetchTextBody(url, 6000, 262144, referer);
    if (!/#EXTM3U/.test(text.slice(0, 300))) return false;
    let base = url;
    const seen = new Set([normKey(url)]);
    // Seguir variantes (máx. 2 niveles) con detección de bucles: algunos hosts
    // responden a la variante con el mismo master una y otra vez.
    for (let depth = 0; depth < 2; depth++) {
      if (!/EXT-X-STREAM-INF/i.test(text)) break;
      const lines = text.split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));
      const variant = lines.find(l => /\.m3u8(\?|$)/i.test(l)) || lines[0];
      if (!variant) return false;
      const vurl = resolveUrl(base, variant);
      if (!vurl || seen.has(normKey(vurl))) return false;
      seen.add(normKey(vurl));
      base = vurl;
      text = await fetchTextBody(base, 6000, 262144, referer);
      if (!/#EXTM3U/.test(text.slice(0, 300))) return false;
    }
    if (/EXT-X-STREAM-INF/i.test(text)) return false;
    // La playlist final debe declarar segmentos con duración; si no, no hay nada reproducible.
    const durations = [];
    for (const raw of text.split('\n')) {
      const m = raw.trim().match(/^#EXTINF:\s*([\d.]+)/i);
      if (m) durations.push(parseFloat(m[1]));
    }
    if (!durations.length) return false;
    const total = durations.reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0);
    // VOD completo de menos de 90 s: señuelo ("pásate a premium", anuncio...), no el capítulo.
    if (/EXT-X-ENDLIST/i.test(text) && total > 0 && total < 90) return false;
    const targets = [];
    const mapMatch = text.match(/#EXT-X-MAP:[^\n]*URI="([^"]+)"/i);
    if (mapMatch) targets.push(mapMatch[1]);
    for (const rawLine of text.split('\n')) {
      if (targets.length >= 4) break;
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      targets.push(line);
    }
    for (const t of targets) {
      const segUrl = resolveUrl(base, t);
      if (!segUrl) continue;
      try {
        if (await probeBytes(segUrl, 6000, referer)) return true;
      } catch {}
    }
    return false;
  } catch {
    return false;
  }
}

module.exports = { fetchTextBody, resolveUrl, probeBytes, isValidHls };
