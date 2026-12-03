/* Actualizaciones de la app (GitHub Releases): aviso manual.
 * Muestra el estado en Ajustes → Aplicación y deja descargar e instalar
 * cuando el usuario quiere. En desarrollo indica que no aplica.
 */
(() => {
  const $ = (id) => document.getElementById(id);

  function toast(msg, isErr) {
    const t = $('toast');
    if (!t) return;
    t.textContent = msg;
    t.className = 'toast' + (isErr ? ' error' : '');
    t.classList.remove('hidden');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.add('hidden'), 3600);
  }

  function paint(st) {
    const ver = $('appVersionLabel');
    const status = $('appUpdateStatus');
    const checkBtn = $('appCheckBtn');
    const dlBtn = $('appDownloadBtn');
    const instBtn = $('appInstallBtn');
    const prog = $('appUpdateProgress');
    const badge = $('updateBadge');
    if (!status) return;
    const state = (st && st.state) || 'idle';
    if (dlBtn) dlBtn.classList.add('hidden');
    if (instBtn) instBtn.classList.add('hidden');
    if (prog) { prog.classList.add('hidden'); prog.textContent = ''; }
    if (checkBtn) checkBtn.disabled = state === 'checking' || state === 'downloading';
    if (badge) {
      badge.classList.add('hidden');
      badge.innerHTML = '';
      badge.onclick = null;
    }
    const showBadge = (html, fn) => {
      if (!badge) return;
      badge.innerHTML = html;
      badge.classList.remove('hidden');
      badge.onclick = fn || null;
    };
    switch (state) {
      case 'dev':
        status.textContent = 'Estás ejecutando la app sin instalar (modo desarrollo): aquí no hay actualizaciones.';
        break;
      case 'checking':
        status.textContent = 'Buscando actualizaciones…';
        break;
      case 'available':
        status.textContent = `Hay una versión nueva (${(st && st.version) || ''}). Descárgala cuando quieras.`;
        if (dlBtn) dlBtn.classList.remove('hidden');
        showBadge(`<span class="update-dot"></span> Actualización (${(st && st.version) || ''})`, () => {
          window.api.downloadAppUpdate().catch((e) => {
            toast('No se pudo descargar: ' + ((e && e.message) || e), true);
          });
        });
        toast(`Nueva versión disponible (${(st && st.version) || ''}). Mírala en Ajustes → Aplicación.`);
        break;
      case 'downloading':
        status.textContent = `Descargando actualización… ${(st && st.percent) || 0}%`;
        if (prog) { prog.classList.remove('hidden'); prog.textContent = `${(st && st.percent) || 0}%`; }
        showBadge(`Descargando… ${(st && st.percent) || 0}%`);
        break;
      case 'downloaded':
        status.textContent = `Versión ${(st && st.version) || ''} descargada. Se instalará al reiniciar.`;
        if (instBtn) instBtn.classList.remove('hidden');
        showBadge(`<span class="update-dot"></span> Reiniciar para actualizar`, () => {
          window.api.installAppUpdate().catch(() => {});
        });
        toast('Actualización descargada. Reinicia para instalarla.');
        break;
      case 'none':
        status.textContent = 'Tienes la última versión.';
        break;
      case 'error':
        status.textContent = 'No se pudo comprobar: ' + ((st && st.message) || 'sin conexión').slice(0, 120);
        break;
      default:
        status.textContent = '';
    }
    if (ver && !ver.dataset.done) {
      window.api.getAppVersion().then((v) => {
        ver.textContent = `Versión instalada: ${v}`;
        ver.dataset.done = '1';
      }).catch(() => {});
    }
  }

  async function refresh() {
    try {
      const st = await window.api.getUpdateStatus();
      paint(st);
    } catch {}
  }

  function wire() {
    const on = (id, fn) => { const b = $(id); if (b) b.addEventListener('click', fn); };
    on('appCheckBtn', async () => {
      paint({ state: 'checking' });
      try {
        const st = await window.api.checkAppUpdate();
        paint(st);
      } catch (e) {
        paint({ state: 'error', message: (e && e.message) || 'error' });
      }
    });
    on('appDownloadBtn', async () => {
      try {
        await window.api.downloadAppUpdate();
      } catch (e) {
        toast('No se pudo descargar: ' + ((e && e.message) || e), true);
        refresh();
      }
    });
    on('appInstallBtn', async () => {
      try { await window.api.installAppUpdate(); } catch {}
    });
    const auto = $('appAutoCheck');
    if (auto) {
      window.api.getAppUpdatesAuto().then((r) => { auto.checked = !r || r.value !== false; }).catch(() => {});
      auto.addEventListener('change', () => {
        window.api.setAppUpdatesAuto(auto.checked).catch(() => {});
      });
    }
    if (window.api && window.api.onAppUpdate) window.api.onAppUpdate((st) => paint(st));
    refresh();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', wire, { once: true });
  } else {
    wire();
  }
})();
