// Construye mobile-www/ para Capacitor sin tocar lo de Electron:
// - empaqueta providers + store + shim con esbuild,
// - copia renderer, assets y las UMD de Firebase,
// - deja hls.js en local (con respaldo a CDN si falla la descarga).
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'mobile-www');
const VENDOR = path.join(OUT, 'vendor');

function rm(p) {
  try { fs.rmSync(p, { recursive: true, force: true }); } catch {}
}
function ensure(p) { fs.mkdirSync(p, { recursive: true }); }
function copyFile(src, dst) {
  ensure(path.dirname(dst));
  fs.copyFileSync(src, dst);
}
function copyDir(src, dst, filter) {
  ensure(dst);
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    if (e.name.startsWith('_')) continue;
    const s = path.join(src, e.name);
    const d = path.join(dst, e.name);
    if (e.isDirectory()) copyDir(s, d, filter);
    else if (!filter || filter(s)) copyFile(s, d);
  }
}

async function main() {
  const esbuild = require('esbuild');
  rm(OUT);
  ensure(VENDOR);

  // 1) Bundle JS (providers + store + shim). Sin minificar para depurar fácil.
  await esbuild.build({
    entryPoints: [path.join(ROOT, 'src', 'mobile', 'entry.js')],
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: ['chrome100'],
    outfile: path.join(VENDOR, 'providers.bundle.js'),
    define: { 'process.env.NODE_ENV': '"production"' },
    logLevel: 'warning',
  });

  // 2) Renderer tal cual (excepto _*.js de pruebas).
  copyDir(path.join(ROOT, 'renderer'), OUT, (f) => !/_(cdp|probe|fix|shot|t)\d*\.js$/.test(f) && !/_cdp.*\.js$/.test(f));
  copyDir(path.join(ROOT, 'assets'), path.join(OUT, 'assets'));

  // 3) Firebase compat UMD en local.
  for (const f of ['firebase-app-compat.js', 'firebase-auth-compat.js', 'firebase-firestore-compat.js']) {
    copyFile(path.join(ROOT, 'node_modules', 'firebase', f), path.join(VENDOR, f));
  }

  // 4) hls.js en local (respaldo a CDN si no se puede descargar).
  let hlsLocal = false;
  try {
    const r = await fetch('https://cdn.jsdelivr.net/npm/hls.js@1.5.18/dist/hls.min.js');
    if (r.ok) {
      fs.writeFileSync(path.join(VENDOR, 'hls.min.js'), Buffer.from(await r.arrayBuffer()));
      hlsLocal = true;
      console.log('hls.js -> vendor local');
    }
  } catch (e) {
    console.log('hls.js se queda por CDN:', String((e && e.message) || e).slice(0, 80));
  }

  // 5) index.html móvil: rutas a vendor + arranque del puente nativo.
  // El bundle ya instala window.api solo (solo actúa bajo Capacitor).
  const idxPath = path.join(OUT, 'index.html');
  let html = fs.readFileSync(idxPath, 'utf8');
  html = html.split('../node_modules/firebase/firebase-app-compat.js').join('./vendor/firebase-app-compat.js');
  html = html.split('../node_modules/firebase/firebase-auth-compat.js').join('./vendor/firebase-auth-compat.js');
  html = html.split('../node_modules/firebase/firebase-firestore-compat.js').join('./vendor/firebase-firestore-compat.js');
  if (hlsLocal) {
    html = html.split('https://cdn.jsdelivr.net/npm/hls.js@1.5.18/dist/hls.min.js').join('./vendor/hls.min.js');
  }
  html = html.replace(
    '<script src="./app.js"></script>',
    '  <script src="./vendor/providers.bundle.js"></script>\n  <script src="./app.js"></script>'
  );
  fs.writeFileSync(idxPath, html);

  console.log('mobile-www listo en', OUT);
}

main().catch((e) => { console.error('FALLO build-mobile:', (e && e.message) || e); process.exit(1); });
