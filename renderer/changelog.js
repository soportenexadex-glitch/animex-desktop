/* Novedades de cada versión: se muestran una sola vez tras instalar o
 * actualizar (Ajustes → Aplicación → "Ver novedades" las reabre).
 */
(() => {
  const $ = (id) => document.getElementById(id);

  // De más nueva a más antigua.
  const ENTRIES = [
    {
      version: '0.4.6',
      title: 'Acciones rápidas, filtros múltiples y relacionados',
      items: [
        'Menú en cada carátula: ver, añadir a Ver más tarde y marcar episodios como vistos, más sinopsis al pasar el ratón.',
        'Filtro de género múltiple y paginación con números y salto directo a página.',
        'Botones atrás/adelante del ratón y barra de pantalla completa que ya no deja hueco.',
        'Carátulas al compartir, ficha con "De la misma saga", "Mismo género" y "Recomendados".',
        'El selector del episodio lista todos sus servidores y tu elección manda.',
      ],
    },
    {
      version: '0.4.5',
      title: 'Temas de apariencia',
      items: [
        '4 temas en Ajustes → Apariencia (Habitación, Clásico, Sakura y Océano) con los dos fondos de la app.',
      ],
    },
    {
      version: '0.4.4',
      title: 'Pantalla completa más limpia',
      items: [
        'Los controles se ocultan solos a los 5 segundos y la velocidad también está en pantalla completa.',
      ],
    },
  ];

  function cmp(a, b) {
    const pa = String(a || '').split('.').map(n => Number(n) || 0);
    const pb = String(b || '').split('.').map(n => Number(n) || 0);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
      const d = (pa[i] || 0) - (pb[i] || 0);
      if (d) return d > 0 ? 1 : -1;
    }
    return 0;
  }

  function pendingEntries(seen) {
    if (!seen) return ENTRIES.slice();
    return ENTRIES.filter(e => cmp(e.version, seen) > 0);
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  let currentVersion = '';

  function render(list) {
    const body = $('changelogBody');
    if (!body) return;
    body.innerHTML = list.map(e =>
      `<div class="changelog-ver"><div class="changelog-title">v${esc(e.version)} · ${esc(e.title)}</div>` +
      `<ul class="changelog-items">${e.items.map(i => `<li>${esc(i)}</li>`).join('')}</ul></div>`
    ).join('');
  }

  function open(list) {
    render(list);
    const m = $('changelogModal');
    if (m) m.classList.remove('hidden');
  }

  function close() {
    const m = $('changelogModal');
    if (m) m.classList.add('hidden');
  }

  async function markSeen(version) {
    try { await window.api.setChangelogSeen(version || currentVersion); } catch {}
  }

  async function checkAndShow() {
    try {
      const [v, s] = await Promise.all([
        window.api.getAppVersion().catch(() => null),
        window.api.getSettings().catch(() => null),
      ]);
      const version = typeof v === 'string' ? v : (v && (v.version || v.value)) || '';
      if (!version) return;
      currentVersion = version;
      const seen = (s && s.changelogSeen) || '';
      if (seen && cmp(version, seen) <= 0) return;
      const list = pendingEntries(seen);
      if (!list.length) { await markSeen(version); return; }
      open(list);
    } catch {}
  }

  function showAll() {
    render(ENTRIES.slice());
    const m = $('changelogModal');
    if (m) m.classList.remove('hidden');
    const b = $('changelogAcceptBtn');
    if (b) b.textContent = 'Cerrar';
  }

  function wire() {
    const acc = $('changelogAcceptBtn');
    if (acc) acc.addEventListener('click', async () => {
      close();
      await markSeen(currentVersion);
      acc.textContent = 'Aceptar';
    });
    const view = $('changelogViewBtn');
    if (view) view.addEventListener('click', showAll);
    const m = $('changelogModal');
    if (m) m.addEventListener('click', (e) => { if (e.target === m) close(); });
  }

  window.AnimeXChangelog = { check: checkAndShow, show: showAll };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { wire(); checkAndShow(); }, { once: true });
  } else {
    wire();
    checkAndShow();
  }
})();
