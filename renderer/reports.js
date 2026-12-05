/* Reportes de episodios caídos: cualquier usuario con sesión puede reportar;
 * solo el admin ve la lista y los marca como arreglados.
 * Usa window.AnimeXCloud (cuenta) y window.AnimeXReview (reproductor).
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

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function fmtDate(ts) {
    try {
      const d = ts && typeof ts.toDate === 'function' ? ts.toDate() : null;
      return d ? d.toLocaleString() : '—';
    } catch {
      return '—';
    }
  }

  function fmtMin(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  function ctx() {
    try {
      const c = window.AnimeXCloud;
      if (!c || typeof c.db !== 'function') return null;
      const db = c.db();
      const user = c.user ? c.user() : null;
      if (!db || !user) return null;
      return { db, user };
    } catch {
      return null;
    }
  }

  async function report(info) {
    const c = ctx();
    if (!c) {
      toast('Inicia sesión para reportar', true);
      return;
    }
    const animeUrl = String(info.animeUrl || '');
    const episode = Number(info.episode) || 0;
    if (!animeUrl || !episode) {
      toast('No se pudo identificar el episodio', true);
      return;
    }
    // Minuto en el que estaba al reportar (reproductor); null si no aplica.
    const pos = Number(info.position);
    const hasPos = Number.isFinite(pos) && pos > 0;
    try {
      const dup = await c.db.collection('reports')
        .where('createdBy', '==', c.user.uid)
        .where('status', '==', 'open')
        .get();
      const same = (dup.docs || []).find(d => {
        const x = d.data() || {};
        return x.animeUrl === animeUrl && Number(x.episode) === episode;
      });
      if (same) {
        toast('Ya reportaste este episodio, el admin lo revisará');
        return;
      }
    } catch {}
    const label = `${info.title || 'Este anime'} · Episodio ${episode}` +
      (hasPos ? ` · min ${fmtMin(pos)}` : '');
    try {
      if (!window.confirm(`¿Reportar como caído?\n${label}`)) return;
    } catch {
      return;
    }
    try {
      await c.db.collection('reports').add({
        animeUrl,
        title: String(info.title || ''),
        image: String(info.image || ''),
        episode,
        positionSec: hasPos ? Math.floor(pos) : null,
        sourceId: String(info.sourceId || ''),
        server: String(info.server || ''),
        streamUrl: String(info.streamUrl || '').slice(0, 300),
        reason: 'down',
        status: 'open',
        createdBy: c.user.uid,
        createdByEmail: c.user.email || '',
        createdAt: firebase.firestore.FieldValue.serverTimestamp(),
      });
      toast('Reporte enviado, gracias por avisar');
    } catch (e) {
      toast('No se pudo enviar el reporte', true);
    }
  }

  async function markFixed(id) {
    const c = ctx();
    if (!c) return;
    try {
      await c.db.collection('reports').doc(id).update({
        status: 'fixed',
        fixedAt: firebase.firestore.FieldValue.serverTimestamp(),
        fixedBy: c.user.email || c.user.uid,
      });
      toast('Marcado como arreglado');
      await refresh();
    } catch {
      toast('No se pudo actualizar el reporte', true);
    }
  }

  async function review(rep) {
    try {
      if (window.AnimeXReview && window.AnimeXReview.open) {
        await window.AnimeXReview.open(
          { url: rep.animeUrl, title: rep.title, image: rep.image, sourceId: rep.sourceId },
          Number(rep.episode)
        );
      }
    } catch (e) {
      toast('No se pudo abrir el episodio', true);
    }
  }

  function card(rep, id) {
    const div = document.createElement('div');
    div.className = 'report-card';
    div.innerHTML =
      `<div class="report-main">` +
      `<div class="report-title">${esc(rep.title || 'Sin título')} · Ep ${esc(rep.episode)}${rep.positionSec ? ' · min ' + esc(fmtMin(rep.positionSec)) : ''}</div>` +
      `<div class="muted small">Fuente: ${esc(rep.sourceId || '—')}${rep.server ? ' · ' + esc(rep.server) : ''}</div>` +
      `<div class="muted small">Reportado por ${esc(rep.createdByEmail || '—')} · ${esc(fmtDate(rep.createdAt))}</div>` +
      `</div>` +
      `<div class="report-actions"></div>`;
    const box = div.querySelector('.report-actions');
    const openBtn = document.createElement('button');
    openBtn.className = 'btn btn-ghost';
    openBtn.textContent = 'Revisar';
    openBtn.addEventListener('click', () => review(rep));
    const fixBtn = document.createElement('button');
    fixBtn.className = 'btn btn-primary';
    fixBtn.textContent = 'Arreglado';
    fixBtn.addEventListener('click', () => markFixed(id));
    box.appendChild(openBtn);
    box.appendChild(fixBtn);
    return div;
  }

  async function refresh() {
    const list = $('reportsList');
    const info = $('reportsInfo');
    if (!list) return;
    let c = null;
    try {
      c = window.AnimeXCloud;
      if (!c || !c.isAdmin || !c.isAdmin()) return;
    } catch {
      return;
    }
    if (info) info.textContent = 'Cargando…';
    list.innerHTML = '';
    try {
      const db = c.db();
      const openSnap = await db.collection('reports').where('status', '==', 'open').get();
      const open = (openSnap.docs || []).map(d => ({ id: d.id, ...(d.data() || {}) }));
      open.sort((a, b) => {
        const ta = a.createdAt && a.createdAt.toMillis ? a.createdAt.toMillis() : 0;
        const tb = b.createdAt && b.createdAt.toMillis ? b.createdAt.toMillis() : 0;
        return tb - ta;
      });
      if (info) info.textContent = open.length ? `${open.length} pendiente(s)` : 'Sin reportes pendientes';
      if (!open.length) {
        list.innerHTML = '<div class="muted">No hay reportes pendientes.</div>';
      } else {
        for (const r of open) list.appendChild(card(r, r.id));
      }
      const fixedSnap = await db.collection('reports').where('status', '==', 'fixed').get();
      const fixed = (fixedSnap.docs || []).map(d => d.data() || {});
      fixed.sort((a, b) => {
        const ta = a.fixedAt && a.fixedAt.toMillis ? a.fixedAt.toMillis() : 0;
        const tb = b.fixedAt && b.fixedAt.toMillis ? b.fixedAt.toMillis() : 0;
        return tb - ta;
      });
      if (fixed.length) {
        const h = document.createElement('div');
        h.className = 'muted small';
        h.style.marginTop = '12px';
        h.textContent = `Arreglados recientemente: ${fixed.slice(0, 10).map(f => `${f.title || ''} Ep${f.episode}`).join(' · ')}`;
        list.appendChild(h);
      }
    } catch {
      if (info) info.textContent = '';
      list.innerHTML = '<div class="muted">No se pudieron cargar los reportes. Revisa las reglas de Firestore.</div>';
    }
  }

  window.AnimeXReports = { report, refresh };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      const b = $('reportsRefreshBtn');
      if (b) b.addEventListener('click', refresh);
    }, { once: true });
  } else {
    const b = $('reportsRefreshBtn');
    if (b) b.addEventListener('click', refresh);
  }
})();
