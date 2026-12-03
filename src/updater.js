// Actualizaciones de la app vía GitHub Releases (electron-updater).
// Flujo manual con aviso: se comprueba al arrancar (si está activado) y a
// petición; la descarga e instalación las decide el usuario.
// En desarrollo (sin empaquetar) no hace nada.
const { app, dialog } = require('electron');

let autoUpdater = null;
let mainWin = null;
let lastStatus = { state: 'idle' };

function send(channel, payload) {
  try {
    if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send(channel, payload);
  } catch {}
}

function setupAppUpdater(win) {
  mainWin = win;
  if (!app.isPackaged) {
    lastStatus = { state: 'dev' };
    return { supported: false, reason: 'dev' };
  }
  try {
    ({ autoUpdater } = require('electron-updater'));
  } catch (e) {
    lastStatus = { state: 'error', message: 'Actualizador no disponible' };
    return { supported: false, reason: 'missing-dep' };
  }
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;

  autoUpdater.on('checking-for-update', () => {
    lastStatus = { state: 'checking' };
    send('app-update:status', lastStatus);
  });
  autoUpdater.on('update-available', (info) => {
    lastStatus = { state: 'available', version: info.version, info: { version: info.version } };
    send('app-update:status', lastStatus);
  });
  autoUpdater.on('update-not-available', () => {
    lastStatus = { state: 'none' };
    send('app-update:status', lastStatus);
  });
  autoUpdater.on('download-progress', (p) => {
    lastStatus = { state: 'downloading', percent: Math.round(p.percent || 0) };
    send('app-update:status', lastStatus);
  });
  autoUpdater.on('update-downloaded', (info) => {
    lastStatus = { state: 'downloaded', version: info.version };
    send('app-update:status', lastStatus);
  });
  autoUpdater.on('error', (err) => {
    lastStatus = { state: 'error', message: (err && err.message) || String(err) };
    send('app-update:status', lastStatus);
  });
  return { supported: true };
}

async function checkForUpdates() {
  if (!autoUpdater) return { ...lastStatus };
  try {
    const res = await autoUpdater.checkForUpdates();
    if (res && res.updateInfo && res.updateInfo.version) {
      // El evento 'update-available' ya habrá actualizado el estado.
      return { ...lastStatus };
    }
    return { ...lastStatus };
  } catch (e) {
    // Sin red o sin releases: no se molesta al usuario con diálogos.
    lastStatus = { state: 'error', message: (e && e.message) || String(e) };
    return { ...lastStatus };
  }
}

async function downloadUpdate() {
  if (!autoUpdater) throw new Error('Actualizador no disponible');
  await autoUpdater.downloadUpdate();
  return { ...lastStatus };
}

function quitAndInstall() {
  if (!autoUpdater) throw new Error('Actualizador no disponible');
  try { dialog.showMessageBoxSync({ type: 'info', message: 'AnimeX se va a cerrar para instalar la actualización.' }); } catch {}
  autoUpdater.quitAndInstall(false, true);
}

function getAppVersion() {
  try { return app.getVersion(); } catch { return '0.0.0'; }
}

module.exports = { setupAppUpdater, checkForUpdates, downloadUpdate, quitAndInstall, getAppVersion, getStatus: () => ({ ...lastStatus }) };
