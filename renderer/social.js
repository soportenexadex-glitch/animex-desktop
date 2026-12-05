/* Zona social: perfil editable, amigos por correo y listas compartidas de animes.
 * Usa window.AnimeXCloud (cuenta), window.AnimeXNav (navegación) y window.api.
 */
(() => {
  const $ = (id) => document.getElementById(id);

  // Animes pre-rellenados al compartir una lista existente (ver T3).
  let pendingShareAnimes = [];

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

  function paintChip(displayName, photoURL, email) {
    try {
      const img = $('profileChipImg');
      const name = $('profileChipName');
      if (img) {
        if (photoURL) { img.src = photoURL; img.style.display = ''; }
        else { img.removeAttribute('src'); img.style.display = 'none'; }
      }
      if (name) name.textContent = String(displayName || (email || '').split('@')[0] || '');
    } catch {}
  }

  // Pinta el chip con lo último guardado, sin esperar a la nube (evita que
  // se quede en "…" al arrancar o si la primera carga falla).
  function paintCachedChip() {
    try {
      const raw = localStorage.getItem('animex.profile');
      if (!raw) return;
      const p = JSON.parse(raw);
      if (p && (p.displayName || p.photoURL)) paintChip(p.displayName, p.photoURL, '');
    } catch {}
  }

  // ---------- Perfil ----------
  async function loadProfile() {
    const c = ctx();
    if (!c) { paintCachedChip(); return; }
    try {
      const snap = await c.db.collection('profiles').doc(c.user.uid).get();
      const p = (snap && snap.exists && snap.data()) || {};
      const name = p.displayName || c.user.displayName || (c.user.email || '').split('@')[0];
      const photo = p.photoURL || c.user.photoURL || '';
      if ($('profileNameInput') && document.activeElement !== $('profileNameInput')) $('profileNameInput').value = name || '';
      if ($('profilePhotoInput') && document.activeElement !== $('profilePhotoInput')) $('profilePhotoInput').value = photo || '';
      if ($('profileEmailLabel')) $('profileEmailLabel').textContent = c.user.email || '';
      const prev = $('profilePhotoPreview');
      if (prev) {
        if (photo) { prev.src = photo; prev.style.display = ''; }
        else { prev.removeAttribute('src'); prev.style.display = 'none'; }
      }
      paintChip(name, photo, c.user.email);
      try { localStorage.setItem('animex.profile', JSON.stringify({ displayName: name, photoURL: photo })); } catch {}
    } catch {}
  }

  async function saveProfile() {
    const c = ctx();
    if (!c) { toast('Inicia sesión para guardar', true); return; }
    const displayName = ($('profileNameInput') || {}).value ? $('profileNameInput').value.trim().slice(0, 40) : '';
    const photoURL = ($('profilePhotoInput') || {}).value ? $('profilePhotoInput').value.trim().slice(0, 500) : '';
    if (!displayName) { toast('Escribe un nombre de usuario', true); return; }
    if (photoURL && !/^https?:\/\/.+/i.test(photoURL)) { toast('La foto debe ser una URL http(s)', true); return; }
    try {
      await c.db.collection('profiles').doc(c.user.uid).set({
        displayName, photoURL, email: c.user.email || '',
        emailLower: (c.user.email || '').toLowerCase(), updatedAt: Date.now(),
      }, { merge: true });
      try {
        await c.db.collection('emails').doc((c.user.email || '').toLowerCase()).set(
          { displayName, photoURL }, { merge: true });
      } catch {}
      try {
        await c.db.collection('users').doc(c.user.uid).set(
          { displayName, photoURL }, { merge: true });
      } catch {}
      const prev = $('profilePhotoPreview');
      if (prev) {
        if (photoURL) { prev.src = photoURL; prev.style.display = ''; }
        else { prev.removeAttribute('src'); prev.style.display = 'none'; }
      }
      paintChip(displayName, photoURL, c.user.email);
      toast('Perfil guardado');
    } catch {
      toast('No se pudo guardar el perfil', true);
    }
  }

  // ---------- Amigos ----------
  async function getFriends() {
    const c = ctx();
    if (!c) return [];
    try {
      const snap = await c.db.collection('friends').doc(c.user.uid).collection('list').get();
      const arr = (snap.docs || []).map(d => ({ uid: d.id, ...(d.data() || {}) }));
      arr.sort((a, b) => String(a.displayName || a.email || '').localeCompare(String(b.displayName || b.email || '')));
      return arr;
    } catch {
      return [];
    }
  }

  async function loadFriends() {
    const box = $('friendsList');
    if (!box) return [];
    const friends = await getFriends();
    box.innerHTML = '';
    if (!friends.length) {
      box.innerHTML = '<div class="muted">Aún no tienes amigos. Añade el primero con su correo.</div>';
      return friends;
    }
    for (const f of friends) {
      const row = document.createElement('div');
      row.className = 'friend-row';
      row.innerHTML =
        `${f.photoURL ? `<img class="friend-photo" src="${esc(f.photoURL)}" alt="" />` : '<span class="friend-photo fallback">☺</span>'}` +
        `<div class="friend-main"><div class="friend-name">${esc(f.displayName || f.email || 'Amigo')}</div>` +
        `<div class="muted small">${esc(f.email || '')}</div></div>`;
      const del = document.createElement('button');
      del.className = 'btn btn-ghost';
      del.textContent = 'Quitar';
      del.addEventListener('click', () => removeFriend(f.uid));
      row.appendChild(del);
      box.appendChild(row);
    }
    return friends;
  }

  // Código de amigo estable: 8 letras/números derivados del uid (sin 0/O/1/I/L
  // para no confundirlos). Igual en todos los equipos, sin sorteos ni choques.
  const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  function friendCodeFor(uid) {
    let h1 = 0x811c9dc5;
    let h2 = 0x811c9dc5;
    const s = String(uid || '');
    for (let i = 0; i < s.length; i++) {
      const ch = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 16777619);
      h2 = Math.imul(h2 ^ (ch + 31), 16777619);
    }
    let s0 = h1 >>> 0;
    let s1 = h2 >>> 0;
    let out = '';
    for (let i = 0; i < 8; i++) {
      s0 = (Math.imul(s0, 1664525) + 1013904223) >>> 0;
      s1 = (Math.imul(s1, 1664525) + 1013904223) >>> 0;
      out += CODE_ALPHABET[(s0 + s1 + i) % CODE_ALPHABET.length];
    }
    return out;
  }

  async function ensureFriendCode() {
    const c = ctx();
    if (!c) return '';
    const code = friendCodeFor(c.user.uid);
    const lbl = $('myFriendCode');
    if (lbl) lbl.textContent = code;
    try {
      await c.db.collection('profiles').doc(c.user.uid).set({ friendCode: code }, { merge: true });
    } catch {}
    try {
      await c.db.collection('friendcodes').doc(code).set({ uid: c.user.uid }, { merge: true });
    } catch {}
    return code;
  }

  function copyFriendCode() {
    const code = ($('myFriendCode') || {}).textContent || '';
    if (!code || code === '…') { toast('Tu código aún se está generando…', true); return; }
    const done = () => toast('Código copiado');
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(code).then(done, () => toast('No se pudo copiar', true));
      } else { toast('No se pudo copiar', true); }
    } catch {
      toast('No se pudo copiar', true);
    }
  }

  async function addFriend() {
    const c = ctx();
    if (!c) { toast('Inicia sesión primero', true); return; }
    const input = $('friendEmailInput');
    const raw = input && input.value ? input.value.trim() : '';
    if (!raw) { toast('Escribe un correo o un código', true); return; }
    try {
      let data = null;
      let label = raw;
      if (raw.includes('@')) {
        // Por correo.
        const key = raw.toLowerCase();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(key)) { toast('Escribe un correo válido', true); return; }
        if (key === (c.user.email || '').toLowerCase()) { toast('Ese eres tú', true); return; }
        const hit = await c.db.collection('emails').doc(key).get();
        if (!hit || !hit.exists) { toast('Ese correo aún no tiene cuenta en AnimeX', true); return; }
        data = hit.data() || {};
      } else {
        // Por código de amigo.
        const code = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (code.length < 4) { toast('Ese código no vale, revisa que esté bien copiado', true); return; }
        const hit = await c.db.collection('friendcodes').doc(code).get();
        if (!hit || !hit.exists) { toast('No existe nadie con ese código', true); return; }
        const fid0 = (hit.data() || {}).uid;
        if (!fid0) { toast('No se pudo identificar a ese usuario', true); return; }
        if (fid0 === c.user.uid) { toast('Ese eres tú', true); return; }
        const prof = await c.db.collection('profiles').doc(fid0).get().catch(() => null);
        const p = (prof && prof.exists && prof.data()) || {};
        data = { uid: fid0, email: p.email || '', displayName: p.displayName || 'Amigo', photoURL: p.photoURL || '' };
        label = data.displayName;
      }
      const fid = data.uid;
      if (!fid) { toast('No se pudo identificar a ese usuario', true); return; }
      const already = await c.db.collection('friends').doc(c.user.uid).collection('list').doc(fid).get();
      if (already && already.exists) { toast('Ya lo tienes como amigo'); return; }
      await c.db.collection('friends').doc(c.user.uid).collection('list').doc(fid).set({
        uid: fid, email: data.email || raw,
        displayName: data.displayName || raw.split('@')[0],
        photoURL: data.photoURL || '', addedAt: Date.now(),
      });
      if (input) input.value = '';
      toast('Amigo añadido');
      await loadFriends();
    } catch {
      toast('No se pudo añadir al amigo', true);
    }
  }

  async function removeFriend(fid) {
    const c = ctx();
    if (!c || !fid) return;
    try {
      if (!window.confirm('¿Quitar a este amigo?')) return;
    } catch { return; }
    try {
      await c.db.collection('friends').doc(c.user.uid).collection('list').doc(fid).delete();
      toast('Amigo eliminado');
      await loadFriends();
    } catch {
      toast('No se pudo quitar al amigo', true);
    }
  }

  // ---------- Listas compartidas (en vivo para las sincronizadas) ----------
  let sharesUnsub = null;
  async function loadShares() {
    const inbox = $('sharedInbox');
    const mine = $('sharedMine');
    if (!inbox || !mine) return;
    const c = ctx();
    try { if (sharesUnsub) sharesUnsub(); } catch {}
    sharesUnsub = null;
    if (!c) {
      inbox.innerHTML = '<div class="muted">Inicia sesión para ver los compartidos.</div>';
      mine.innerHTML = '';
      return;
    }
    inbox.innerHTML = '<div class="muted">Cargando…</div>';
    mine.innerHTML = '';
    try {
      const q = c.db.collection('shares').doc(c.user.uid).collection('lists');
      sharesUnsub = q.onSnapshot((snap) => {
        try { renderShareSnap(snap, inbox, mine, c); } catch {}
      }, () => {
        inbox.innerHTML = '<div class="muted">No se pudieron cargar. Revisa las reglas de Firestore.</div>';
      });
    } catch {
      inbox.innerHTML = '<div class="muted">No se pudieron cargar. Revisa las reglas de Firestore.</div>';
    }
  }

  function renderShareSnap(snap, inbox, mine, c) {
    const all = (snap.docs || []).map(d => ({ id: d.id, ...(d.data() || {}) }));
    const received = all.filter(x => x.fromUid && x.fromUid !== c.user.uid);
    const own = all.filter(x => !x.fromUid || x.fromUid === c.user.uid);
    const ts = (x) => (x.updatedAt && x.updatedAt.toMillis ? x.updatedAt.toMillis() : (x.createdAt && x.createdAt.toMillis ? x.createdAt.toMillis() : 0));
    received.sort((a, b) => ts(b) - ts(a));
    own.sort((a, b) => ts(b) - ts(a));
    renderShareGroup(inbox, received, false);
    renderShareGroup(mine, own, true);
    try {
      const badge = $('sharedBadge');
      if (badge) {
        const seen = Number(localStorage.getItem('animex.sharedSeen') || 0);
        badge.classList.toggle('hidden', !(received.length && received.length > seen));
        if (received.length > seen) badge.textContent = String(received.length - seen > 9 ? '9+' : received.length);
      }
      if (document.querySelector('#view-shared.active')) {
        try { localStorage.setItem('animex.sharedSeen', String(received.length)); } catch {}
        const b2 = $('sharedBadge');
        if (b2) b2.classList.add('hidden');
      }
    } catch {}
  }

  function renderShareGroup(box, lists, isMine) {
    box.innerHTML = '';
    if (!lists.length) {
      box.innerHTML = `<div class="muted">${isMine ? 'Aún no has compartido ninguna lista.' : 'Nadie te ha compartido listas todavía.'}</div>`;
      return;
    }
    for (const l of lists) box.appendChild(shareCard(l, isMine));
  }

  function isLiveList(l) {
    return Array.isArray(l.memberUids) && l.memberUids.length > 0;
  }

  // Reparte un cambio a la copia de cada miembro (sync en vivo, T4-T5).
  async function fanOutAnimes(listDoc, animes, mode) {
    const c = ctx();
    if (!c || !listDoc) return;
    const uids = new Set([c.user.uid, ...(listDoc.memberUids || [])]);
    if (listDoc.fromUid) uids.add(listDoc.fromUid);
    try {
      const batch = c.db.batch();
      for (const uid of uids) {
        const ref = c.db.collection('shares').doc(uid).collection('lists').doc(listDoc.id);
        if (mode === 'add') {
          batch.set(ref, {
            animes: firebase.firestore.FieldValue.arrayUnion(...animes),
            updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
          }, { merge: true });
        } else {
          batch.set(ref, {
            animes,
            updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
          }, { merge: true });
        }
      }
      await batch.commit();
    } catch {
      toast('No se pudo sincronizar con los demás', true);
    }
  }

  function shareCard(l, isMine) {
    const div = document.createElement('div');
    div.className = 'report-card';
    const live = isLiveList(l);
    const animes = Array.isArray(l.animes) ? l.animes : [];
    const memberNames = (l.members || []).map(m => m.email || m.uid).filter(Boolean);
    let myEmail = '';
    try { const u = window.AnimeXCloud && window.AnimeXCloud.user ? window.AnimeXCloud.user() : null; myEmail = (u && u.email) || ''; } catch {}
    div.innerHTML =
      `<div class="report-main">` +
      `<div class="report-title">${esc(l.title || 'Lista sin nombre')} · ${animes.length} anime(s)${live ? ' · <span class="pill accent">En vivo</span>' : ''}</div>` +
      `<div class="muted small">${isMine
        ? 'Compartida con ' + esc((l.sharedWithEmails || []).join(', ') || memberNames.filter(e => e !== myEmail).join(', ') || '—')
        : 'De ' + esc(l.fromName || l.fromEmail || '—') + ' · ' + esc(fmtDate(l.createdAt))}` +
      (live ? `<br>Miembros: ${esc(memberNames.join(', ') || '—')}` : '') +
      `</div>` +
      `</div><div class="report-actions"></div>`;
    const grid = document.createElement('div');
    grid.className = 'grid-cards share-animes hidden';
    const paintGrid = () => {
      grid.innerHTML = '';
      for (const a of (Array.isArray(l.animes) ? l.animes : [])) {
        const card = document.createElement('div');
        card.className = 'anime-card';
        card.innerHTML =
          (a.image ? `<img class="anime-card-poster" src="${esc(a.image)}" alt="" loading="lazy" />` : '<div class="anime-card-ph">◎</div>') +
          `<div class="anime-card-body"><div class="anime-card-title">${esc(a.title || 'Sin título')}</div></div>`;
        card.addEventListener('click', () => {
          try {
            if (window.AnimeXNav && window.AnimeXNav.openAnime) {
              window.AnimeXNav.openAnime({ url: a.url, title: a.title, image: a.image, sourceId: a.sourceId });
            }
          } catch {}
        });
        if (live) {
          const rm = document.createElement('button');
          rm.className = 'card-fav';
          rm.textContent = '✕';
          rm.title = 'Quitar de la lista (para todos)';
          rm.addEventListener('click', async (ev) => {
            ev.stopPropagation();
            try {
              const snap = await ctx().db.collection('shares').doc(ctx().user.uid).collection('lists').doc(l.id).get();
              const cur = ((snap.exists && snap.data()) || {}).animes || [];
              await fanOutAnimes({ ...l, id: l.id }, cur.filter(x => x.url !== a.url), 'set');
              toast('Quitado de la lista');
            } catch {
              toast('No se pudo quitar', true);
            }
          });
          card.appendChild(rm);
        }
        grid.appendChild(card);
      }
    };
    paintGrid();
    const box = div.querySelector('.report-actions');
    const viewBtn = document.createElement('button');
    viewBtn.className = 'btn btn-ghost';
    viewBtn.textContent = 'Ver';
    viewBtn.addEventListener('click', () => grid.classList.toggle('hidden'));
    box.appendChild(viewBtn);
    if (live) {
      const addBtn = document.createElement('button');
      addBtn.className = 'btn btn-ghost';
      addBtn.textContent = '＋ Añadir anime';
      addBtn.title = 'Busca y añade (se sincroniza con todos)';
      addBtn.addEventListener('click', () => {
        const row = div.parentElement.querySelector('.share-add-row');
        if (row) row.classList.toggle('hidden');
      });
      box.appendChild(addBtn);
    }
    if (!isMine) {
      const favBtn = document.createElement('button');
      favBtn.className = 'btn btn-ghost';
      favBtn.textContent = 'A favoritos';
      favBtn.title = 'Añade todos los animes a tus favoritos';
      favBtn.addEventListener('click', () => saveAllToFavorites(l));
      box.appendChild(favBtn);
    }
    const delBtn = document.createElement('button');
    delBtn.className = 'btn btn-ghost';
    delBtn.textContent = 'Eliminar';
    delBtn.title = 'Elimina tu copia (los demás conservan la suya)';
    delBtn.addEventListener('click', () => deleteShare(l.id));
    box.appendChild(delBtn);
    const wrap = document.createElement('div');
    wrap.appendChild(div);
    if (live) {
      const row = document.createElement('div');
      row.className = 'settings-actions share-add-row hidden';
      row.style.marginTop = '0';
      const inp = document.createElement('input');
      inp.className = 'search-input';
      inp.type = 'text';
      inp.placeholder = 'Buscar anime para añadir…';
      const go = document.createElement('button');
      go.className = 'btn btn-ghost';
      go.textContent = 'Buscar';
      const res = document.createElement('div');
      res.className = 'pick-list';
      res.style.flexBasis = '100%';
      const run = async () => {
        const q = inp.value.trim();
        if (!q) return;
        res.innerHTML = '<div class="muted">Buscando…</div>';
        try {
          const s = await window.api.getSettings().catch(() => null);
          const r = await window.api.search(q, 1, (s && s.activeSourceId) || undefined, {});
          res.innerHTML = '';
          for (const it of (r.results || []).filter(x => x.url || x.href).slice(0, 12)) {
            const lab = document.createElement('label');
            lab.className = 'pick-item';
            lab.innerHTML = `${it.image ? `<img class="pick-thumb" src="${esc(it.image)}" alt="" loading="lazy" />` : '<div class="pick-thumb"></div>'}<span>${esc(it.title || 'Sin título')}</span><button class="btn btn-ghost tiny" type="button">＋</button>`;
            lab.querySelector('button').addEventListener('click', async () => {
              const anime = {
                url: it.url || it.href, title: it.title || '',
                image: it.image || '', sourceId: it.sourceId || '',
              };
              await fanOutAnimes(l, [anime], 'add');
              toast('Añadido y sincronizado');
            });
            res.appendChild(lab);
          }
          if (!res.children.length) res.innerHTML = '<div class="muted">Sin resultados.</div>';
        } catch {
          res.innerHTML = '<div class="muted">No se pudo buscar.</div>';
        }
      };
      go.addEventListener('click', run);
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') run(); });
      row.appendChild(inp);
      row.appendChild(go);
      row.appendChild(res);
      wrap.appendChild(row);
    }
    wrap.appendChild(grid);
    return wrap;
  }

  async function saveAllToFavorites(l) {
    const animes = Array.isArray(l.animes) ? l.animes : [];
    if (!animes.length) return;
    let added = 0;
    for (const a of animes) {
      try {
        const is = await window.api.isFavorite(a.url);
        if (!is || !is.favorite) {
          await window.api.toggleFavorite({ animeUrl: a.url, title: a.title, image: a.image, sourceId: a.sourceId });
          added += 1;
        }
      } catch {}
    }
    toast(added ? `${added} anime(s) a favoritos` : 'Ya los tenías en favoritos');
  }

  async function deleteShare(id) {
    const c = ctx();
    if (!c || !id) return;
    try {
      if (!window.confirm('¿Eliminar esta copia de la lista?')) return;
    } catch { return; }
    try {
      await c.db.collection('shares').doc(c.user.uid).collection('lists').doc(id).delete();
      toast('Lista eliminada');
      await loadShares();
    } catch {
      toast('No se pudo eliminar', true);
    }
  }

  function animePickLab(a, checked) {
    const lab = document.createElement('label');
    lab.className = 'pick-item';
    lab.innerHTML = `${a.image ? `<img class="pick-thumb" src="${esc(a.image)}" alt="" loading="lazy" />` : '<div class="pick-thumb"></div>'}<input type="checkbox" value="${esc(a.url || '')}"${checked ? ' checked' : ''} /> <span>${esc(a.title || 'Sin título')}</span>`;
    lab.dataset.title = a.title || '';
    lab.dataset.image = a.image || '';
    lab.dataset.source = a.sourceId || '';
    lab.dataset.origin = 'search';
    return lab;
  }

  function renderPendingPicks() {
    const sp = $('sharedSearchPick');
    if (!sp) return;
    // Limpia solo los pre-rellenados anteriores, conserva búsquedas.
    sp.querySelectorAll('[data-origin="prefill"]').forEach(n => n.remove());
    for (const a of pendingShareAnimes) {
      const lab = animePickLab(a, true);
      lab.dataset.origin = 'prefill';
      sp.prepend(lab);
    }
  }

  // T3: compartir una lista existente: pre-rellena y abre el panel.
  function prefillAndOpen(animes, listName) {
    pendingShareAnimes = (animes || []).map(a => ({
      url: a.url || '', title: a.title || '',
      image: a.image || '', sourceId: a.sourceId || '',
    })).filter(a => a.url);
    const ni = $('sharedNameInput');
    if (ni && listName && !ni.value) ni.value = String(listName).slice(0, 60);
    if (window.AnimeXNav && window.AnimeXNav.show) window.AnimeXNav.show('shared');
    openCreatePanel(true).then(() => renderPendingPicks()).catch(() => {});
  }

  // T1: buscar cualquier anime y añadirlo a la lista que se está creando.
  async function doSharedSearch() {
    const inp = $('sharedSearchInput');
    const box = $('sharedSearchPick');
    if (!inp || !box) return;
    const q = inp.value.trim();
    if (!q) { toast('Escribe algo para buscar', true); return; }
    box.innerHTML = '<div class="muted">Buscando…</div>';
    try {
      const s = await window.api.getSettings().catch(() => null);
      const sourceId = (s && s.activeSourceId) || undefined;
      const r = await window.api.search(q, 1, sourceId, {});
      const list = (r.results || []).filter(x => x.url || x.href);
      box.innerHTML = '';
      // Conserva los pre-rellenados (T3) arriba del todo.
      renderPendingPicks();
      if (!list.length) {
        const d = document.createElement('div');
        d.className = 'muted';
        d.textContent = 'Sin resultados.';
        box.appendChild(d);
        return;
      }
      for (const it of list.slice(0, 30)) {
        box.appendChild(animePickLab({
          url: it.url || it.href, title: it.title || '',
          image: it.image || '', sourceId: it.sourceId || sourceId || '',
        }, false));
      }
    } catch {
      box.innerHTML = '<div class="muted">No se pudo buscar.</div>';
    }
  }

  function collectPickedAnimes() {
    const out = [];
    const seen = new Set();
    for (const sel of ['#sharedAnimePick', '#sharedSearchPick']) {
      const checks = Array.from(document.querySelectorAll(`${sel} input[type="checkbox"]:checked`));
      for (const ch of checks) {
        const url = ch.value;
        if (!url || seen.has(url)) continue;
        seen.add(url);
        const lab = ch.closest('label');
        out.push({
          url,
          title: (lab && lab.dataset.title) || '',
          image: (lab && lab.dataset.image) || '',
          sourceId: (lab && lab.dataset.source) || '',
        });
      }
    }
    return out;
  }

  // T2: crear lista privada (sin compartir).
  async function createPrivateList() {
    const title = ($('sharedNameInput') || {}).value ? $('sharedNameInput').value.trim().slice(0, 60) : '';
    if (!title) { toast('Ponle un nombre a la lista', true); return; }
    const animes = collectPickedAnimes();
    if (!animes.length) { toast('Elige al menos un anime', true); return; }
    try {
      const created = await window.api.createList(title);
      for (const a of animes) {
        try {
          await window.api.toggleListItem({
            listId: created.id, animeUrl: a.url, title: a.title,
            image: a.image, sourceId: a.sourceId,
          });
        } catch {}
      }
      if ($('sharedNameInput')) $('sharedNameInput').value = '';
      toast(`Lista "${created.name}" creada con ${animes.length} anime(s)`);
      await openCreatePanel(false);
    } catch (e) {
      toast('No se pudo crear la lista', true);
    }
  }
  async function openCreatePanel(open) {
    const p = $('sharedCreatePanel');
    if (!p) return;
    p.classList.toggle('hidden', !open);
    if (!open) {
      pendingShareAnimes = [];
      return;
    }
    // Limpia pre-rellenados de una vez anterior; los resultados de búsqueda
    // del usuario se conservan.
    try {
      const sp = $('sharedSearchPick');
      if (sp) sp.querySelectorAll('[data-origin="prefill"]').forEach(n => n.remove());
    } catch {}
    const ap = $('sharedAnimePick');
    const fp = $('sharedFriendPick');
    if (ap) {
      ap.innerHTML = '<div class="muted">Cargando favoritos…</div>';
      try {
        const favs = await window.api.getFavorites();
        ap.innerHTML = '';
        if (!favs.length) ap.innerHTML = '<div class="muted">No tienes favoritos. Marca animes con ★ primero.</div>';
        for (const f of favs.slice(0, 100)) {
          const lab = document.createElement('label');
          lab.className = 'pick-item';
          lab.innerHTML = `${f.image ? `<img class="pick-thumb" src="${esc(f.image)}" alt="" loading="lazy" />` : '<div class="pick-thumb"></div>'}<input type="checkbox" value="${esc(f.url)}" /> <span>${esc(f.title || 'Sin título')}</span>`;
          lab.dataset.title = f.title || '';
          lab.dataset.image = f.image || '';
          lab.dataset.source = f.sourceId || '';
          ap.appendChild(lab);
        }
      } catch {
        ap.innerHTML = '<div class="muted">No se pudieron cargar tus favoritos.</div>';
      }
    }
    if (fp) {
      fp.innerHTML = '<div class="muted">Cargando amigos…</div>';
      const friends = await getFriends();
      fp.innerHTML = '';
      if (!friends.length) fp.innerHTML = '<div class="muted">Añade amigos desde tu perfil primero.</div>';
      for (const f of friends) {
        const lab = document.createElement('label');
        lab.className = 'pick-item';
        lab.innerHTML = `<input type="checkbox" value="${esc(f.uid)}" data-email="${esc(f.email || '')}" /> <span>${esc(f.displayName || f.email || '')}</span>`;
        fp.appendChild(lab);
      }
    }
  }

  async function createSharedList() {
    const c = ctx();
    if (!c) { toast('Inicia sesión primero', true); return; }
    const title = ($('sharedNameInput') || {}).value ? $('sharedNameInput').value.trim().slice(0, 60) : '';
    if (!title) { toast('Ponle un nombre a la lista', true); return; }
    const animes = collectPickedAnimes();
    if (!animes.length) { toast('Elige al menos un anime', true); return; }
    const friendChecks = Array.from(document.querySelectorAll('#sharedFriendPick input[type="checkbox"]:checked'));
    if (!friendChecks.length) { toast('Elige al menos un amigo', true); return; }
    const myName = ($('profileNameInput') || {}).value
      ? $('profileNameInput').value.trim()
      : ((c.user.displayName || (c.user.email || '').split('@')[0]) || '');
    const memberUids = [c.user.uid, ...friendChecks.map(ch => ch.value)];
    const id = `sl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const payload = {
      title, animes,
      fromUid: c.user.uid, fromEmail: c.user.email || '', fromName: myName,
      sharedWith: friendChecks.map(ch => ch.value),
      sharedWithEmails: friendChecks.map(ch => ch.dataset.email || ''),
      memberUids,
      members: [{ uid: c.user.uid, email: c.user.email || '' },
        ...friendChecks.map(ch => ({ uid: ch.value, email: ch.dataset.email || '' }))],
      live: true,
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
      updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
    };
    try {
      const batch = c.db.batch();
      batch.set(c.db.collection('shares').doc(c.user.uid).collection('lists').doc(id), payload);
      for (const ch of friendChecks) {
        batch.set(c.db.collection('shares').doc(ch.value).collection('lists').doc(id), payload);
      }
      await batch.commit();
      if ($('sharedNameInput')) $('sharedNameInput').value = '';
      toast('Lista compartida');
      await openCreatePanel(false);
      await loadShares();
    } catch {
      toast('No se pudo compartir la lista', true);
    }
  }

  function onView(name) {
    if (name === 'profile') {
      loadProfile();
      ensureFriendCode().catch(() => {});
      loadFriends();
    } else if (name === 'shared') {
      loadShares();
    }
  }

  function refreshAll() {
    loadProfile().catch(() => {});
    loadShares().catch(() => {});
  }

  window.AnimeXSocial = { onView, refreshAll, refresh: loadShares, prefillAndOpen, collectPickedAnimes };

  // El chip se pinta al arrancar con lo último conocido (sin esperar a la nube).
  paintCachedChip();

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      const on = (id, fn) => { const b = $(id); if (b) b.addEventListener('click', fn); };
      on('profileSaveBtn', saveProfile);
      on('friendAddBtn', addFriend);
      on('friendCodeCopyBtn', copyFriendCode);
      on('sharedNewBtn', () => openCreatePanel(true));
      on('sharedCancelBtn', () => openCreatePanel(false));
      on('sharedCreateBtn', createPrivateList);
      on('sharedShareBtn', createSharedList);
      on('sharedSearchBtn', doSharedSearch);
      const se = $('sharedSearchInput');
      if (se) se.addEventListener('keydown', (e) => { if (e.key === 'Enter') doSharedSearch(); });
      const fe = $('friendEmailInput');
      if (fe) fe.addEventListener('keydown', (e) => { if (e.key === 'Enter') addFriend(); });
    }, { once: true });
  } else {
    const on = (id, fn) => { const b = $(id); if (b) b.addEventListener('click', fn); };
    on('profileSaveBtn', saveProfile);
    on('friendAddBtn', addFriend);
    on('friendCodeCopyBtn', copyFriendCode);
    on('sharedNewBtn', () => openCreatePanel(true));
    on('sharedCancelBtn', () => openCreatePanel(false));
    on('sharedCreateBtn', createPrivateList);
    on('sharedShareBtn', createSharedList);
    on('sharedSearchBtn', doSharedSearch);
    const se = $('sharedSearchInput');
    if (se) se.addEventListener('keydown', (e) => { if (e.key === 'Enter') doSharedSearch(); });
    const fe = $('friendEmailInput');
    if (fe) fe.addEventListener('keydown', (e) => { if (e.key === 'Enter') addFriend(); });
  }
})();
