/* Sala para ver juntos: manda quien actúa último (play/pausa/buscar/episodio).
 * Cada uno resuelve su propio stream (los enlaces caducan y hay redes con
 * bloqueos distintos); lo que viaja por la nube es solo el estado.
 */
(() => {
  const $ = (id) => document.getElementById(id);
  const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

  let roomCode = null;
  let room = null;
  let roomUnsub = null;
  let membersUnsub = null;
  let hostUnsub = null;
  let watchedHostId = null;
  let heartbeatTimer = null;
  let safetyTimer = null;
  let videoHooked = false;
  let followKey = null;
  let reloading = false;
  let lastReloadAttempt = 0;
  let applying = false;
  // Ventana en la que los play automáticos (al entrar o recargar) no cuentan
  // como acción: evita que el recién llegado le robe el mando al anfitrión
  // y tire a todos hacia atrás.
  let suppressClaimUntil = 0;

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

  function myName() {
    try {
      const c = ctx();
      if (c && c.user) return c.user.displayName || (c.user.email || '').split('@')[0] || 'Anónimo';
    } catch {}
    return 'Anónimo';
  }

  function myPhoto() {
    try {
      const c = ctx();
      return (c && c.user && c.user.photoURL) || '';
    } catch {
      return '';
    }
  }

  function player() {
    return (window.AnimeXPlayer) || null;
  }

  function isHost() {
    try {
      const c = ctx();
      return !!(room && c && room.hostUid === c.user.uid);
    } catch {
      return false;
    }
  }

  // ---------- UI ----------
  function openModal() {
    const m = $('partyModal');
    if (!m) return;
    paintModal();
    m.classList.remove('hidden');
  }

  function closeModal() {
    const m = $('partyModal');
    if (m) m.classList.add('hidden');
  }

  function roomKey(r) {
    r = r || room || {};
    return String(r.animeUrl || '') + '#' + Number(r.episode || 0);
  }

  function myKey() {
    try {
      const p = player();
      const a = p && p.anime ? p.anime() : null;
      const e = p && p.episode ? p.episode() : 0;
      if (!a || !a.url) return null;
      return String(a.url) + '#' + Number(e || 0);
    } catch {
      return null;
    }
  }

  // El anfitrión publica el episodio que está viendo; si cambia de anime o
  // de capítulo, la sala lo refleja y los demás saltan solos.
  async function pushEpisodeToRoom() {
    // Cualquiera puede cambiar de episodio: quien lo hace pasa a mandar.
    if (!roomCode || reloading) return;
    try {
      const p = player();
      const a = p && p.anime ? p.anime() : null;
      const e = p && p.episode ? p.episode() : 0;
      if (!a || !a.url || !e) return;
      if (room && room.animeUrl === a.url && Number(room.episode) === Number(e)) return;
      const c = ctx();
      if (!c) return;
      await c.db.collection('rooms').doc(roomCode).set({
        animeUrl: a.url, title: a.title || '', image: a.image || '',
        episode: Number(e), sourceId: a.sourceId || '',
        hostUid: c.user.uid, hostName: myName(), hostSeenAt: Date.now(),
      }, { merge: true });
    } catch {}
  }

  function onLocalEpisode() {
    pushEpisodeToRoom().catch(() => {});
  }

  // Carga el episodio de la sala con la propia red. Se carga silenciado
  // porque no hay clic del usuario y el navegador bloquearía el play con
  // sonido; al arrancar se devuelve el sonido. Con force=true también vale
  // para la entrada inicial (incluido el creador) y para reintentos.
  async function reloadFollower(force, label) {
    if (!roomCode || !room || reloading) return;
    if (!force && isHost()) return;
    const rk = roomKey();
    if (!force && rk && rk === followKey) return;
    if (!ctx()) return;
    reloading = true;
    lastReloadAttempt = Date.now();
    let prevMuted = false;
    try {
      const p0 = player();
      prevMuted = !!(p0 && p0.isMuted && p0.isMuted());
      try { if (p0 && p0.setMuted) p0.setMuted(true); } catch {}
      setSyncLabel(label || 'El anfitrión cambió de episodio…');
      if (window.AnimeXReview && window.AnimeXReview.open) {
        await window.AnimeXReview.open({
          url: room.animeUrl, title: room.title, image: room.image, sourceId: room.sourceId,
        }, Number(room.episode));
      }
      try {
        const v = p0 && p0.element ? p0.element() : null;
        if (v) { try { await v.play(); } catch {} }
      } catch {}
      setTimeout(() => {
        try {
          const p1 = player();
          if (p1 && p1.setMuted) p1.setMuted(prevMuted);
        } catch {}
      }, 1500);
      followKey = roomKey();
      suppressClaimUntil = Date.now() + 12000;
      paintModal();
    } catch {
      // Se reintentará con el siguiente aviso o el sondeo.
    } finally {
      reloading = false;
    }
  }

  function paintModal() {
    const inRoom = !!roomCode;
    const lobby = $('partyLobby');
    const roomBox = $('partyRoom');
    if (lobby) lobby.classList.toggle('hidden', inRoom);
    if (roomBox) roomBox.classList.toggle('hidden', !inRoom);
    const badge = $('partyBadge');
    if (badge) {
      badge.classList.toggle('hidden', !inRoom);
      if (inRoom) badge.textContent = `Sala ${roomCode}`;
    }
    if (inRoom) {
      if ($('partyCodeLabel')) $('partyCodeLabel').textContent = roomCode;
      if ($('partyEpisodeLabel')) {
        const r = room || {};
        $('partyEpisodeLabel').textContent = `${r.title || 'Episodio'} · Ep ${r.episode || '?'}`;
      }
    }
  }

  function setSyncLabel(msg) {
    const l = $('partySyncLabel');
    if (l) l.textContent = msg || '';
  }

  function renderMembers(members) {
    const box = $('partyMembers');
    if (!box) return;
    const c = ctx();
    const me = c ? c.user.uid : '';
    box.innerHTML = '';
    const sorted = [...members].sort((a, b) => {
      if (a.uid === (room || {}).hostUid) return -1;
      if (b.uid === (room || {}).hostUid) return 1;
      return String(a.name || '').localeCompare(String(b.name || ''));
    });
    for (const m of sorted) {
      const row = document.createElement('div');
      row.className = 'friend-row';
      const crown = m.uid === (room || {}).hostUid ? ' ★' : '';
      const you = m.uid === me ? ' (tú)' : '';
      row.innerHTML =
        `${m.photoURL ? `<img class="friend-photo" src="${esc(m.photoURL)}" alt="" />` : '<span class="friend-photo fallback">☺</span>'}` +
        `<div class="friend-main"><div class="friend-name">${esc(m.name || 'Anónimo')}${esc(crown)}${esc(you)}</div></div>`;
      box.appendChild(row);
    }
  }

  // ---------- Sala ----------
  function makeCode() {
    let s = '';
    for (let i = 0; i < 6; i++) s += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    return s;
  }

  async function createRoom() {
    const c = ctx();
    if (!c) { toast('Inicia sesión para crear una sala', true); return; }
    if (roomCode) { openModal(); return; }
    const p = player();
    const anime = p && p.anime ? p.anime() : null;
    const episode = p && p.episode ? p.episode() : 0;
    if (!anime || !anime.url || !episode) {
      toast('Primero reproduce el episodio que quieres ver juntos', true);
      return;
    }
    if (p.isEmbed && p.isEmbed()) {
      toast('Esta sala necesita el reproductor directo, no el embed', true);
      return;
    }
    const code = makeCode();
    try {
      const ref = c.db.collection('rooms').doc(code);
      const exists = await ref.get();
      if (exists && exists.exists) { toast('Reinténtalo (código duplicado)', true); return; }
      await ref.set({
        code,
        animeUrl: anime.url, title: anime.title || '', image: anime.image || '',
        episode: Number(episode), sourceId: anime.sourceId || '',
        hostUid: c.user.uid, hostName: myName(), hostSeenAt: Date.now(),
        state: 'watching',
        createdAt: firebase.firestore.FieldValue.serverTimestamp(),
      });
      await joinRoomByCode(code, true);
      toast(`Sala ${code} creada. Comparte el código`);
    } catch {
      toast('No se pudo crear la sala', true);
    }
  }

  async function joinRoom() {
    const input = $('partyCodeInput');
    const code = String((input && input.value) || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length < 4) { toast('Escribe el código de la sala', true); return; }
    if (input) input.value = '';
    await joinRoomByCode(code, false);
  }

  async function joinRoomByCode(code, asHost) {
    const c = ctx();
    if (!c) { toast('Inicia sesión para unirte', true); return; }
    if (roomCode && roomCode !== code) await leaveRoom(true);
    try {
      const ref = c.db.collection('rooms').doc(code);
      const snap = await ref.get();
      if (!snap || !snap.exists) { toast('No existe una sala con ese código', true); return; }
      const data = snap.data() || {};
      if (!data.animeUrl || !data.episode) { toast('Esa sala no tiene episodio', true); return; }
      // Si ya estás viendo ese mismo episodio, no se recarga nada: la sala
      // se engancha al vuelo (esto es lo que hace que crear sala sea instantáneo).
      // Cada uno resolvió su stream con su red; la sala solo sincroniza el estado.
      let alreadyHere = false;
      try {
        const p0 = player();
        const cur = p0 && p0.anime ? p0.anime() : null;
        const curEp = p0 && p0.episode ? p0.episode() : 0;
        const v0 = p0 && p0.element ? p0.element() : null;
        alreadyHere = !!(cur && cur.url === data.animeUrl
          && Number(curEp) === Number(data.episode)
          && v0 && (v0.currentSrc || v0.src || (v0.readyState || 0) > 0));
      } catch {}
      roomCode = code;
      room = { ...(data || {}), code };
      followKey = roomKey(room);
      suppressClaimUntil = Date.now() + 15000;
      await addSelfMember();
      subscribeRoom();
      subscribeMembers();
      startLoops();
      hookVideo();
      if (asHost) await heartbeat(true);
      paintModal();
      openModal();
      setSyncLabel(alreadyHere ? '' : 'Cargando episodio de la sala…');
      try {
        if (window.AnimeXNav && window.AnimeXNav.show) window.AnimeXNav.show('player');
      } catch {}
      // La carga del episodio va en segundo plano: la sala ya está visible y
      // sincronizando; el vídeo se engancha solo al terminar de cargar.
      if (!alreadyHere) {
        reloadFollower(true, 'Cargando episodio de la sala…').catch(() => {});
      }
    } catch {
      roomCode = null;
      room = null;
      toast('No se pudo entrar a la sala', true);
    }
  }

  async function addSelfMember() {
    const c = ctx();
    if (!c || !roomCode) return;
    try {
      const p = player();
      const snap = p && p.snapshot ? p.snapshot() : { t: 0, paused: true, speed: 1 };
      await c.db.collection('rooms').doc(roomCode).collection('members').doc(c.user.uid).set({
        uid: c.user.uid, name: myName(), photoURL: myPhoto(),
        position: Math.floor(snap.t || 0), paused: snap.paused !== false,
        speed: snap.speed || 1, updatedAt: Date.now(),
      });
    } catch {}
  }

  function subscribeRoom() {
    const c = ctx();
    if (!c || !roomCode) return;
    try { if (roomUnsub) roomUnsub(); } catch {}
    roomUnsub = null;
    try {
      roomUnsub = c.db.collection('rooms').doc(roomCode).onSnapshot((snap) => {
        if (!snap || !snap.exists) {
          toast('La sala se ha cerrado');
          leaveRoom(true);
          return;
        }
        room = { ...(snap.data() || {}), code: roomCode };
        if (isHost()) {
          if (room.hostUid !== watchedHostId) { try { if (hostUnsub) hostUnsub(); } catch {} hostUnsub = null; watchedHostId = room.hostUid; }
        } else {
          if (room.hostUid !== watchedHostId) watchHost(room.hostUid);
          const rk = roomKey();
          if (rk && rk !== followKey) reloadFollower().catch(() => {});
        }
        paintModal();
      }, () => {});
    } catch {}
  }

  function subscribeMembers() {
    const c = ctx();
    if (!c || !roomCode) return;
    try { if (membersUnsub) membersUnsub(); } catch {}
    membersUnsub = null;
    try {
      membersUnsub = c.db.collection('rooms').doc(roomCode).collection('members')
        .onSnapshot((snap) => {
          const now = Date.now();
          const list = (snap.docs || [])
            .map(d => d.data() || {})
            .filter(m => now - Number(m.updatedAt || 0) < 30000);
          renderMembers(list);
        }, () => {});
    } catch {}
  }

  // Manda quien actúa último: si tocas play/pausa/buscar, pasas a ser el
  // anfitrión y los demás te siguen. Los ajustes automáticos no cuentan.
  async function claimHost() {
    if (!roomCode || !room || reloading || applying) return;
    if (Date.now() < suppressClaimUntil) return;
    const c = ctx();
    if (!c) return;
    if (room.hostUid === c.user.uid) return;
    try {
      await c.db.collection('rooms').doc(roomCode).set({
        hostUid: c.user.uid, hostName: myName(), hostSeenAt: Date.now(),
      }, { merge: true });
    } catch {}
  }

  function hookVideo() {
    if (videoHooked) return;
    try {
      const p = player();
      const v = p && p.element ? p.element() : null;
      if (!v || v.__partyHooked) { videoHooked = !!v; return; }
      v.__partyHooked = true;
      const beat = () => { claimHost().catch(() => {}); heartbeat(false); };
      v.addEventListener('play', beat);
      v.addEventListener('pause', beat);
      v.addEventListener('seeked', beat);
      v.addEventListener('ratechange', beat);
      videoHooked = true;
    } catch {}
  }

  async function heartbeat(asHost) {
    const c = ctx();
    if (!c || !roomCode) return;
    try {
      // El anfitrión publica también el episodio por si cambió sin evento.
      if (isHost()) await pushEpisodeToRoom().catch(() => {});
      const p = player();
      if (!p || !p.snapshot) return;
      if (p.isEmbed && p.isEmbed()) return;
      const snap = p.snapshot();
      await c.db.collection('rooms').doc(roomCode).collection('members').doc(c.user.uid).set({
        uid: c.user.uid, name: myName(), photoURL: myPhoto(),
        position: Math.floor(snap.t || 0), paused: snap.paused !== false,
        speed: snap.speed || 1, updatedAt: Date.now(),
      }, { merge: true });
      if (asHost || isHost()) {
        await c.db.collection('rooms').doc(roomCode).set({ hostSeenAt: Date.now() }, { merge: true });
      }
    } catch {}
  }

  // Aplica el estado del anfitrión al vídeo local. Llega empujado por el
  // listener en cuanto el anfitrión pulsa, sin esperar al sondeo.
  // Primero se coloca la posición exacta y después el estado de pausa: así no
  // queda descolgado cuando pausas/renaudas.
  function applyHost(h) {
    if (applying) return;
    applying = true;
    try {
      const p = player();
      if (!p || !p.snapshot || !h) return;
      // Si mi vídeo va por otro episodio (carga en curso o pendiente), no se
      // toca nada: la recarga lo pone al día.
      try {
        const rk = roomKey();
        if (rk && followKey && rk !== followKey) return;
        const mk = myKey();
        if (mk && mk !== rk) {
          if (!reloading && Date.now() - lastReloadAttempt > 30000) reloadFollower(true);
          return;
        }
      } catch {}
      const hostAge = Date.now() - Number(h.updatedAt || 0);
      if (hostAge > 30000) return;
      const expected = Number(h.position || 0) + (h.paused ? 0 : (hostAge / 1000) * (Number(h.speed) || 1));
      const mine = p.snapshot();
      const drift = expected - Number(mine.t || 0);
      if (Math.abs(drift) > 2) {
        p.seek(Math.max(0, expected - 0.3));
      }
      if (!!h.paused !== !!mine.paused) {
        if (h.paused) p.pause();
        else p.play();
      }
      if (Math.abs(Number(h.speed || 1) - Number(mine.speed || 1)) > 0.01) p.setSpeed(Number(h.speed) || 1);
      if (Math.abs(drift) > 2) setSyncLabel(`Sincronizando con ${h.name || 'el anfitrión'}…`);
      else setSyncLabel(h.paused ? 'Pausado por el anfitrión.' : `Siguiendo a ${h.name || 'el anfitrión'}.`);
    } finally {
      // Se libera en el siguiente tick: los eventos del vídeo que provoca
      // este ajuste no deben tomarse como acciones del usuario.
      setTimeout(() => { applying = false; }, 300);
    }
  }

  // Sigue al anfitrión en tiempo real: cada cambio suyo nos llega al instante.
  function watchHost(hostId) {
    try { if (hostUnsub) hostUnsub(); } catch {}
    hostUnsub = null;
    watchedHostId = hostId || null;
    if (!hostId || isHost()) return;
    try {
      const c = ctx();
      if (!c || !roomCode) return;
      hostUnsub = c.db.collection('rooms').doc(roomCode).collection('members').doc(hostId)
        .onSnapshot((snap) => {
          if (!snap || !snap.exists) return;
          if (isHost()) return;
          applyHost(snap.data() || {});
        }, () => {});
    } catch {}
  }

  async function safetyLoop() {
    if (!roomCode || !room) return;
    if (isHost()) {
      setSyncLabel('Eres el anfitrión: los demás te siguen a ti.');
      return;
    }
    const c = ctx();
    if (!c) return;
    try {
      // Si el anfitrión lleva caído, el primero que lo note toma el relevo.
      const seenAgo = Date.now() - Number(room.hostSeenAt || 0);
      if (seenAgo > 45000) {
        try {
          await c.db.collection('rooms').doc(roomCode).set({
            hostUid: c.user.uid, hostName: myName(), hostSeenAt: Date.now(),
          }, { merge: true });
          try { if (hostUnsub) hostUnsub(); } catch {}
          hostUnsub = null;
          watchedHostId = c.user.uid;
          setSyncLabel('Eres el anfitrión ahora.');
        } catch {}
        return;
      }
      // Red de seguridad: corrige la deriva aunque se pierda algún aviso.
      const hostId = room.hostUid;
      if (!hostId) return;
      if (hostId !== watchedHostId) watchHost(hostId);
      // Si el episodio no coincide (cambio rápido, carga fallida o vídeo
      // todavía en otro capítulo), reintenta la carga como mucho una vez
      // cada 30 s para no entrar en bucle.
      try {
        const rk = roomKey();
        const needReload = (rk && followKey && rk !== followKey)
          || (() => { try { const mk = myKey(); return !!(mk && rk && mk !== rk); } catch { return false; } })();
        if (needReload && !reloading && Date.now() - lastReloadAttempt > 30000) {
          reloadFollower(true).catch(() => {});
          return;
        }
      } catch {}
      const hsnap = await c.db.collection('rooms').doc(roomCode).collection('members').doc(hostId).get();
      if (!hsnap || !hsnap.exists) return;
      applyHost(hsnap.data() || {});
    } catch {}
  }

  function startLoops() {
    stopLoops();
    heartbeatTimer = setInterval(() => heartbeat(false), 5000);
    safetyTimer = setInterval(safetyLoop, 5000);
    setTimeout(safetyLoop, 2500);
    setTimeout(() => {
      try { if (!isHost() && room && room.hostUid) watchHost(room.hostUid); } catch {}
    }, 1500);
  }

  function stopLoops() {
    clearInterval(heartbeatTimer);
    clearInterval(safetyTimer);
    heartbeatTimer = null;
    safetyTimer = null;
  }

  async function leaveRoom(silent) {
    const c = ctx();
    const code = roomCode;
    stopLoops();
    try { if (roomUnsub) roomUnsub(); } catch {}
    try { if (membersUnsub) membersUnsub(); } catch {}
    try { if (hostUnsub) hostUnsub(); } catch {}
    roomUnsub = null;
    membersUnsub = null;
    hostUnsub = null;
    watchedHostId = null;
    followKey = null;
    reloading = false;
    suppressClaimUntil = 0;
    roomCode = null;
    room = null;
    setSyncLabel('');
    if (!silent) closeModal();
    else {
      const m = $('partyModal');
      if (m) m.classList.add('hidden');
    }
    paintModal();
    if (c && code) {
      try {
        await c.db.collection('rooms').doc(code).collection('members').doc(c.user.uid).delete();
      } catch {}
    }
    if (!silent) toast('Has salido de la sala');
  }

  window.AnimeXParty = { open: openModal, create: createRoom, join: joinRoom, leave: leaveRoom };

  function wire() {
    const on = (id, fn) => { const b = $(id); if (b) b.addEventListener('click', fn); };
    on('partyBtn', openModal);
    on('partyQuickBtn', createRoom);
    on('partyBadge', openModal);
    on('partyCloseBtn', closeModal);
    on('partyCreateBtn', createRoom);
    on('partyJoinBtn', joinRoom);
    on('partyLeaveBtn', () => leaveRoom(false));
    const code = $('partyCodeInput');
    if (code) code.addEventListener('keydown', (e) => { if (e.key === 'Enter') joinRoom(); });
    // El reproductor avisa cada vez que cambia de episodio estando en sala.
    try { window.addEventListener('animex:episode', onLocalEpisode); } catch {}
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', wire, { once: true });
  } else {
    wire();
  }
})();
