// OCR de japonés en el proceso principal (Node).
// Usa tesseract.js v4 con la receta probada: createWorker({logger}) +
// loadLanguage('jpn') + initialize('jpn'). Sin langPath ni OEM personalizados.
const fs = require('fs');
const path = require('path');
const { app } = require('electron');
const { createWorker } = require('tesseract-v4');

let worker = null;
let busy = false;

function cacheDir() {
  try {
    const d = path.join(app.getPath('userData'), 'tessdata');
    fs.mkdirSync(d, { recursive: true });
    return d;
  } catch {
    return undefined;
  }
}

function withTimeout(promise, ms, message) {
  let timer;
  const fail = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms);
  });
  return Promise.race([promise, fail]).finally(() => clearTimeout(timer));
}

async function ensureWorker(onLog) {
  if (worker) return worker;
  const opts = { logger: onLog };
  const dir = cacheDir();
  if (dir) opts.cachePath = dir;
  worker = await createWorker(opts);
  await worker.loadLanguage('jpn');
  await worker.initialize('jpn');
  return worker;
}

async function recognize(imageBuffer, onLog) {
  if (busy) throw new Error('OCR ocupado, intenta de nuevo en unos segundos');
  if (!imageBuffer || !imageBuffer.length) throw new Error('Imagen vacía');
  if (imageBuffer.length > 6 * 1024 * 1024) throw new Error('Imagen demasiado grande');
  busy = true;
  try {
    const w = await withTimeout(ensureWorker(onLog), 180000, 'No se pudo iniciar el motor OCR');
    const { data } = await withTimeout(w.recognize(imageBuffer), 120000, 'OCR agotado (imagen demasiado compleja?)');
    const lines = (data.lines || [])
      .map((l) => ({
        text: (l.text || '').trim(),
        confidence: Math.round(l.confidence || 0),
        bbox: l.bbox ? { x0: l.bbox.x0, y0: l.bbox.y0, x1: l.bbox.x1, y1: l.bbox.y1 } : null,
      }))
      .filter((l) => l.text.length > 1 && l.confidence > 40);
    return { lines: lines.slice(0, 12) };
  } catch (e) {
    try { if (worker) await worker.terminate(); } catch {}
    worker = null;
    throw e;
  } finally {
    busy = false;
  }
}

module.exports = { recognize };
