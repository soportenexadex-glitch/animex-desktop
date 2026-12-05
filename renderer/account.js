/* Cuenta y nube (Firebase): registro por correo, login con Google y
 * sincronización de historial, favoritos, listas y ajustes en Firestore.
 * No depende de app.js: solo usa window.api, localStorage y recarga la app
 * cuando hay que aplicar datos de la nube.
 */
(() => {
  const $ = (id) => document.getElementById(id);

  const LS_CONFIG = 'animex.firebase.config';
  const LS_GOOGLE = 'animex.firebase.google';

  // Configuración incrustada del proyecto (para no tener que pegarla a mano).
  // Se puede sobrescribir desde Ajustes → Cuenta si algún día cambias de proyecto.
  const DEFAULT_FIREBASE_CONFIG = {
    apiKey: 'AIzaSyDvFmOQ-s5VPb_-DzwudhpIbWA5zYpQgRA',
    authDomain: 'animex-960c2.firebaseapp.com',
    projectId: 'animex-960c2',
    storageBucket: 'animex-960c2.firebasestorage.app',
    messagingSenderId: '1081702466324',
    appId: '1:1081702466324:web:f6449095dad0eab858f801',
  };
  // Los credenciales de Google viven en Firestore (config/auth, solo admin
  // escribe) para no publicar secretos en el repo. El formulario de abajo
  // es una anulación manual opcional que tiene prioridad si se rellena.
  const DEFAULT_GOOGLE_CFG = { clientId: '', clientSecret: '' };

  // Correos con permiso de ver reportes y marcarlos como arreglados.
  const ADMIN_EMAILS = ['joshuaazorperez@gmail.com', 'animex@gmail.com'];
  function isAdminEmail(email) {
    return !!email && ADMIN_EMAILS.some(a => String(a).toLowerCase() === String(email).toLowerCase());
  }

  const RULES_TEXT = `rules_version = '2';
service cloud.firestore {
  function isAdmin() {
    return request.auth != null && request.auth.token.email in ['joshuaazorperez@gmail.com', 'animex@gmail.com'];
  }
  match /databases/{database}/documents {
    match /users/{userId} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
    match /reports/{reportId} {
      allow create: if request.auth != null
        && request.resource.data.createdBy == request.auth.uid
        && request.resource.data.status == 'open';
      allow read: if isAdmin()
        || (request.auth != null && request.auth.uid == resource.data.createdBy);
      allow update: if isAdmin();
      allow delete: if false;
    }
    match /profiles/{userId} {
      allow read: if request.auth != null;
      allow write: if request.auth != null && request.auth.uid == userId;
    }
    match /emails/{key} {
      allow read: if request.auth != null;
      allow create, update: if request.auth != null
        && request.resource.data.uid == request.auth.uid;
    }
    match /friendcodes/{code} {
      allow read: if request.auth != null;
      allow create, update: if request.auth != null
        && request.resource.data.uid == request.auth.uid;
    }
    match /friends/{userId}/list/{friendId} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
    match /shares/{userId}/lists/{listId} {
      allow read: if request.auth != null
        && (request.auth.uid == userId || request.auth.uid == resource.data.fromUid
          || (resource.data.memberUids is list && request.auth.uid in resource.data.memberUids));
      allow create: if request.auth != null
        && request.resource.data.fromUid == request.auth.uid;
      allow update: if request.auth != null && (request.auth.uid == userId
        || (resource.data.memberUids is list && request.auth.uid in resource.data.memberUids));
      allow delete: if request.auth != null
        && (request.auth.uid == userId || request.auth.uid == resource.data.fromUid);
    }
    match /rooms/{code} {
      allow read: if request.auth != null;
      allow create: if request.auth != null
        && request.resource.data.hostUid == request.auth.uid;
      allow update: if request.auth != null
        && (request.auth.uid == resource.data.hostUid
          || request.time.toMillis() - resource.data.hostSeenAt > 45000);
      allow delete: if request.auth != null && request.auth.uid == resource.data.hostUid;
    }
    match /rooms/{code}/members/{uid} {
      allow read: if request.auth != null;
      allow write: if request.auth != null && request.auth.uid == uid;
    }
    match /config/sources {
      allow read: if request.auth != null;
      allow write: if isAdmin();
    }
    match /config/auth {
      // Lectura pública: se necesita ANTES de iniciar sesión (botón Google).
      allow read: if true;
      allow write: if isAdmin();
    }
  }
}`;

  let fbApp = null;
  let auth = null;
  let db = null;
  let currentUser = null;
  let lastWriteStamp = 0;
  let suppressUntil = 0;
  let pushTimer = null;
  let dirty = false;
  let pushing = false;
  let syncing = false;
  let booted = false;
  let hadUser = false;

  function toast(msg, isErr) {
    const t = $('toast');
    if (!t) return;
    t.textContent = msg;
    t.className = 'toast' + (isErr ? ' error' : '');
    t.classList.remove('hidden');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.add('hidden'), 3600);
  }

  function setStatus(msg, isErr) {
    for (const id of ['accountStatus', 'authStatus']) {
      const s = $(id);
      if (!s) continue;
      // La puerta de entrada tiene su propio texto por defecto; no lo pisamos con el de ajustes.
      if (id === 'authStatus' && document.body.classList.contains('authed')) continue;
      s.textContent = msg;
      s.style.color = isErr ? 'var(--danger)' : '';
    }
  }

  function setGateStatus(msg, isErr) {
    const s = $('authStatus');
    if (!s) return;
    s.textContent = msg;
    s.style.color = isErr ? 'var(--danger)' : '';
  }

  function fmtTime(ts) {
    if (!ts) return 'nunca';
    try {
      return new Date(ts).toLocaleString();
    } catch {
      return '—';
    }
  }

  function updateSyncLabel(extra) {
    const l = $('accountSyncLabel');
    if (!l) return;
    const base = 'Última sincronización: ' + fmtTime(Number(localStorage.getItem('animex.lastSync') || 0));
    l.textContent = extra ? `${base} · ${extra}` : base;
  }

  function getConfig() {
    try {
      const raw = localStorage.getItem(LS_CONFIG);
      if (raw) {
        const cfg = JSON.parse(raw);
        if (cfg && cfg.apiKey && cfg.projectId) return cfg;
      }
    } catch {}
    return { ...DEFAULT_FIREBASE_CONFIG };
  }

  function getGoogleCfg() {
    try {
      const raw = localStorage.getItem(LS_GOOGLE);
      if (raw) {
        const g = JSON.parse(raw);
        if (g && (g.clientId || g.clientSecret)) return g;
      }
    } catch {}
    return { ...DEFAULT_GOOGLE_CFG };
  }

  function ensureFirebase() {
    if (fbApp) return true;
    if (typeof firebase === 'undefined' || !firebase.apps) {
      setStatus('No se pudo cargar la librería de Firebase. Revisa tu conexión e inténtalo de nuevo.', true);
      return false;
    }
    const cfg = getConfig();
    if (!cfg) {
      setStatus('Falta la configuración de Firebase (despliega "Configurar Firebase"). Tus datos siguen guardados solo en este equipo.');
      return false;
    }
    try {
      fbApp = firebase.apps.length ? firebase.app() : firebase.initializeApp(cfg);
      auth = firebase.auth();
      db = firebase.firestore();
      db.enablePersistence({ synchronizeTabs: false }).catch(() => {});
      return true;
    } catch (e) {
      setStatus('No se pudo iniciar Firebase: ' + (e && e.message ? e.message : e), true);
      return false;
    }
  }

  function paintAuth() {
    const loggedIn = !!currentUser;
    try { document.body.classList.toggle('authed', loggedIn); } catch {}
    try {
      const chipImg = $('profileChipImg');
      const chipName = $('profileChipName');
      if (chipImg) {
        const url = (currentUser && (currentUser.photoURL || '')) || '';
        if (url) { chipImg.src = url; chipImg.style.display = ''; }
        else { chipImg.removeAttribute('src'); chipImg.style.display = 'none'; }
      }
      if (chipName) {
        const base = (currentUser && (currentUser.displayName || currentUser.email || '')) || '…';
        chipName.textContent = String(base).split('@')[0];
      }
    } catch {}
    const out = $('accountLoggedOut');
    const inn = $('accountLoggedIn');
    if (out) out.classList.toggle('hidden', loggedIn);
    if (inn) inn.classList.toggle('hidden', !loggedIn);
    const lbl = $('accountUserLabel');
    if (lbl && currentUser) {
      const prov = (currentUser.providerData || []).map(p => p.providerId).join(', ') || 'correo';
      lbl.textContent = `${currentUser.email || 'Usuario'} · ${prov}`;
    }
    if (loggedIn) {
      setStatus(`Sesión iniciada como ${currentUser.email || 'tu cuenta'}. Tus datos se sincronizan con la nube.`);
      setGateStatus('');
      try { const p = $('authPassword'); if (p) p.value = ''; } catch {}
      updateSyncLabel();
    } else {
      setGateStatus('Inicia sesión para entrar.');
    }
    try {
      const admin = loggedIn && isAdminEmail(currentUser.email);
      const blk = $('adminReportsBlock');
      if (blk) blk.classList.toggle('hidden', !admin);
      if (admin && window.AnimeXReports && window.AnimeXReports.refresh) window.AnimeXReports.refresh();
      const sb = $('sourcesBlock');
      if (sb) sb.classList.toggle('hidden', !admin);
      const ab = $('addSourceBlock');
      if (ab) ab.classList.toggle('hidden', !admin);
      if (!loggedIn) { try { if (sourcesUnsub) sourcesUnsub(); } catch {} sourcesUnsub = null; }
      else subscribeSources();
    } catch {}
  }

  async function cloudDoc() {
    const ref = db.collection('users').doc(currentUser.uid);
    const snap = await ref.get({ source: 'server' }).catch(() => ref.get());
    return { ref, snap };
  }

  function sanitize(blob) {
    return JSON.parse(JSON.stringify(blob));
  }

  function stripMeta(blob) {
    if (!blob || typeof blob !== 'object') return blob;
    const { email, displayName, photoURL, providers, updatedBy, updatedAtBy, ...rest } = blob;
    return rest;
  }

  async function pushBlob() {
    if (!currentUser || !db || pushing) return false;
    pushing = true;
    updateSyncLabel('subiendo…');
    try {
      const local = await window.api.dataGet();
      local.updatedAt = Date.now();
      suppressUntil = Date.now() + 3000;
      lastWriteStamp = local.updatedAt;
      await window.api.dataReplace(sanitize(stripMeta(local)));
      const clean = sanitize(stripMeta(local));
      await db.collection('users').doc(currentUser.uid).set({
        ...clean,
        email: currentUser.email || '',
        displayName: currentUser.displayName || '',
        photoURL: currentUser.photoURL || '',
        providers: (currentUser.providerData || []).map(p => p.providerId),
        updatedAt: local.updatedAt,
        updatedBy: currentUser.uid,
      });
      try { localStorage.setItem('animex.lastSync', String(local.updatedAt)); } catch {}
      dirty = false;
      updateSyncLabel();
      return true;
    } catch (e) {
      dirty = true;
      updateSyncLabel('pendiente (sin conexión?)');
      throw e;
    } finally {
      pushing = false;
    }
  }

  async function initialSync(manual) {
    if (!currentUser || !db || syncing) return;
    syncing = true;
    try {
      setStatus('Comparando datos locales con la nube…');
      const local = await window.api.dataGet();
      const { snap } = await cloudDoc();
      if (!snap.exists) {
        await pushBlob();
        toast('Cuenta lista: tus datos se han subido a la nube');
        paintAuth();
        return;
      }
      const cloud = snap.data() || {};
      const localTs = Number(local.updatedAt) || 0;
      const cloudTs = Number(cloud.updatedAt) || 0;
      if (cloudTs > localTs) {
        lastWriteStamp = cloudTs;
        suppressUntil = Date.now() + 3000;
        await window.api.dataReplace(sanitize(stripMeta(cloud)));
        try { localStorage.setItem('animex.lastSync', String(cloudTs)); } catch {}
        toast(manual ? 'Datos de la nube aplicados' : 'Novedades de la nube aplicadas. Recargando…');
        window.__animexReloading = true;
        setTimeout(() => window.location.reload(), manual ? 600 : 900);
        return;
      }
      if (localTs > cloudTs || manual) {
        await pushBlob();
        toast(manual ? 'Datos locales subidos a la nube' : 'Datos sincronizados');
      } else {
        try { localStorage.setItem('animex.lastSync', String(localTs)); } catch {}
        toast('Todo al día');
      }
      paintAuth();
    } catch (e) {
      setStatus('No se pudo sincronizar: ' + (e && e.message ? e.message : e), true);
    } finally {
      syncing = false;
    }
  }

  function creds(prefix) {
    const email = ($(prefix + 'Email') || {}).value ? $(prefix + 'Email').value.trim() : '';
    const pass = ($(prefix + 'Password') || {}).value || '';
    return { email, pass };
  }

  async function doLogin(prefix = 'account') {
    if (!ensureFirebase()) return;
    const { email, pass } = creds(prefix);
    if (!email || !pass) { toast('Escribe correo y contraseña', true); return; }
    try {
      setStatus('Entrando…');
      await auth.signInWithEmailAndPassword(email, pass);
      toast('Sesión iniciada');
      await initialSync(false);
    } catch (e) {
      const msg = friendlyAuthError(e);
      setStatus('No se pudo entrar: ' + msg, true);
      toast('No se pudo entrar: ' + msg, true);
    }
  }

  async function doRegister(prefix = 'account') {
    if (!ensureFirebase()) return;
    const { email, pass } = creds(prefix);
    if (!email || !pass) { toast('Escribe correo y contraseña', true); return; }
    if (pass.length < 6) { toast('La contraseña debe tener al menos 6 caracteres', true); return; }
    try {
      setStatus('Creando cuenta…');
      await auth.createUserWithEmailAndPassword(email, pass);
      toast('Cuenta creada. Subiendo tus datos…');
      await initialSync(false);
    } catch (e) {
      const msg = friendlyAuthError(e);
      setStatus('No se pudo crear la cuenta: ' + msg, true);
      toast('No se pudo crear la cuenta: ' + msg, true);
    }
  }

  async function runMobileDiag() {
    const out = $('authDiagOut');
    const directRow = $('authDirectRow');
    if (out) {
      out.classList.remove('hidden');
      out.textContent = 'Comprobando…';
    }
    if (directRow) directRow.classList.add('hidden');
    try {
      if (!window.api || !window.api.netDiag) {
        if (out) out.textContent = 'Diagnóstico no disponible en esta versión.';
        return;
      }
      const r = await window.api.netDiag();
      const line = (name, v) => {
        if (!v) return `${name}: sin datos`;
        if (v.ok) return `${name}: OK (${v.ms} ms${v.status ? ', HTTP ' + v.status : ''})`;
        return `${name}: FALLO (${v.ms || '?'} ms): ${v.error || '?'}`;
      };
      const lines = [
        `Internet (navegador): ${r.online === null ? '?' : (r.online ? 'sí' : 'NO')}`,
        line('Directa WebView', r.plain),
        line('Puente nativo', r.native),
        line('Servidor Google', r.firebase),
        `Modo: ${r.directFetch ? 'conexión directa' : 'puente nativo'}`,
      ];
      if (out) out.textContent = lines.join('\n');
      const nativeOk = !!(r.native && r.native.ok);
      const plainOk = !!(r.plain && r.plain.ok);
      if (!nativeOk && plainOk && directRow) directRow.classList.remove('hidden');
      if (nativeOk || plainOk) toast('Hay conexión: prueba a entrar de nuevo');
    } catch (e) {
      if (out) out.textContent = 'No se pudo diagnosticar: ' + ((e && e.message) || e);
    }
  }

  async function enableMobileDirect() {
    try {
      if (window.api && window.api.setDirectFetch) await window.api.setDirectFetch(true);
      toast('Conexión directa activada. Prueba a entrar.');
      const directRow = $('authDirectRow');
      if (directRow) directRow.classList.add('hidden');
    } catch (e) {
      toast('No se pudo cambiar: ' + ((e && e.message) || e), true);
    }
  }

  async function doReset(prefix = 'account') {
    if (!ensureFirebase()) return;
    const { email } = creds(prefix);
    if (!email) { toast('Escribe tu correo primero', true); return; }
    try {
      await auth.sendPasswordResetEmail(email);
      toast('Te hemos enviado un correo para restablecer la contraseña');
    } catch (e) {
      toast('No se pudo enviar el correo: ' + friendlyAuthError(e), true);
    }
  }

  async function getEffectiveGoogleCfg() {
    const local = getGoogleCfg();
    if (local.clientId) return local;
    // Funciona también sin sesión (puerta de entrada): la lectura de este
    // documento es pública, solo su escritura es de admin.
    if (!db) return local;
    try {
      const snap = await db.collection('config').doc('auth').get();
      const d = (snap && snap.exists && snap.data()) || {};
      if (d.googleClientId) return { clientId: d.googleClientId, clientSecret: d.googleClientSecret || '' };
    } catch {}
    return local;
  }

  async function doGoogle() {
    if (!ensureFirebase()) return;
    const g = await getEffectiveGoogleCfg();
    if (!g.clientId) {
      toast('Falta el ID de cliente de Google (despliega la configuración)', true);
      return;
    }
    const btn = $('accountGoogleBtn');
    const gateBtn = $('authGoogleBtn');
    if (btn) btn.disabled = true;
    if (gateBtn) gateBtn.disabled = true;
    try {
      setStatus('Abriendo Google en tu navegador…');
      const tokens = await window.api.googleSignIn({ clientId: g.clientId, clientSecret: g.clientSecret || '' });
      if (!tokens || tokens.canceled) {
        setStatus('Login con Google cancelado.');
        return;
      }
      const cred = firebase.auth.GoogleAuthProvider.credential(tokens.idToken, tokens.accessToken || null);
      await auth.signInWithCredential(cred);
      toast('Sesión iniciada con Google');
      await initialSync(false);
    } catch (e) {
      const msg = (e && e.message) || String(e);
      setStatus('No se pudo entrar con Google: ' + msg, true);
      toast('No se pudo entrar con Google: ' + msg, true);
    } finally {
      if (btn) btn.disabled = false;
      if (gateBtn) gateBtn.disabled = false;
    }
  }

  async function doLogout() {
    try {
      if (auth) await auth.signOut();
    } catch {}
    currentUser = null;
    dirty = false;
    clearTimeout(pushTimer);
    setStatus('Sesión cerrada. Tus datos siguen guardados en este equipo.');
    paintAuth();
  }

  async function doWipeAccount() {
    if (!currentUser || !db) { toast('Inicia sesión primero', true); return; }
    try {
      const ok = window.confirm(
        `Vas a borrar TODOS los datos de ${currentUser.email}:\n` +
        'historial, favoritos, listas y ajustes, en este equipo y en la nube.\n\n¿Seguro?'
      );
      if (!ok) return;
      const again = window.confirm('Última confirmación: ¿borrar todo y empezar de cero?');
      if (!again) return;
      setStatus('Borrando datos de la cuenta…');
      try {
        await db.collection('users').doc(currentUser.uid).delete();
      } catch {}
      try {
        await db.collection('profiles').doc(currentUser.uid).delete();
      } catch {}
      await window.api.dataReset();
      try { localStorage.removeItem('animex.lastSync'); } catch {}
      toast('Cuenta vacía. Recargando…');
      setTimeout(() => window.location.reload(), 900);
    } catch {
      toast('No se pudo borrar', true);
    }
  }

  function friendlyAuthError(e) {
    const code = (e && e.code) || '';
    const map = {
      'auth/invalid-email': 'ese correo no es válido',
      'auth/user-not-found': 'no existe cuenta con ese correo',
      'auth/wrong-password': 'contraseña incorrecta',
      'auth/invalid-credential': 'correo o contraseña incorrectos',
      'auth/email-already-in-use': 'ese correo ya está registrado (prueba Entrar)',
      'auth/weak-password': 'la contraseña debe tener al menos 6 caracteres',
      'auth/too-many-requests': 'demasiados intentos, espera unos minutos',
      'auth/network-request-failed': 'sin conexión a internet',
      'auth/operation-not-allowed': 'ese proveedor no está habilitado en Firebase',
    };
    if (map[code]) return map[code];
    return (e && e.message) || 'error desconocido';
  }

  function saveFirebaseConfig() {
    const raw = ($('firebaseConfigInput') || {}).value || '';
    let cfg;
    try {
      cfg = JSON.parse(raw);
    } catch {
      toast('El JSON de Firebase no es válido', true);
      return;
    }
    if (!cfg.apiKey || !cfg.projectId) {
      toast('Faltan apiKey o projectId en la configuración', true);
      return;
    }
    try {
      localStorage.setItem(LS_CONFIG, JSON.stringify(cfg));
      localStorage.setItem(LS_GOOGLE, JSON.stringify({
        clientId: (($('googleClientIdInput') || {}).value || '').trim(),
        clientSecret: (($('googleClientSecretInput') || {}).value || '').trim(),
      }));
    } catch {
      toast('No se pudo guardar la configuración', true);
      return;
    }
    toast('Configuración guardada. Recargando…');
    setTimeout(() => window.location.reload(), 700);
  }

  function fillConfigForm() {
    const eff = getConfig();
    try {
      if ($('firebaseConfigInput') && !$('firebaseConfigInput').value) {
        $('firebaseConfigInput').value = JSON.stringify(eff);
      }
    } catch {}
    try {
      const g = getGoogleCfg();
      if (g.clientId && $('googleClientIdInput') && !$('googleClientIdInput').value) $('googleClientIdInput').value = g.clientId;
      if (g.clientSecret && $('googleClientSecretInput') && !$('googleClientSecretInput').value) $('googleClientSecretInput').value = g.clientSecret;
    } catch {}
    const rt = $('firestoreRulesText');
    if (rt && !rt.value) rt.value = RULES_TEXT;
  }

  function copyRules() {
    const rt = $('firestoreRulesText');
    if (!rt) return;
    const done = () => toast('Reglas copiadas al portapapeles');
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(rt.value).then(done, () => { rt.select(); document.execCommand && document.execCommand('copy'); done(); });
      } else {
        rt.select();
        if (document.execCommand) document.execCommand('copy');
        done();
      }
    } catch {
      rt.select();
      toast('Cópialas manualmente (Ctrl+C)', true);
    }
  }

  function wire() {
    const on = (id, fn) => { const b = $(id); if (b) b.addEventListener('click', fn); };
    on('accountLoginBtn', () => doLogin('account'));
    on('accountRegisterBtn', () => doRegister('account'));
    on('accountGoogleBtn', doGoogle);
    on('accountResetBtn', () => doReset('account'));
    on('authLoginBtn', () => doLogin('auth'));
    on('authRegisterBtn', () => doRegister('auth'));
    on('authGoogleBtn', doGoogle);
    on('authResetBtn', () => doReset('auth'));
    on('authDiagBtn', runMobileDiag);
    on('authDirectBtn', enableMobileDirect);
    // Diagnóstico de red: solo tiene sentido en la app móvil.
    try {
      if (window.api && window.api.__mobile) {
        const row = $('authDiagRow');
        if (row) row.classList.remove('hidden');
      }
    } catch {}
    on('accountLogoutBtn', doLogout);
    on('accountSyncBtn', () => initialSync(true));
    on('wipeAccountBtn', doWipeAccount);
    on('firebaseSaveBtn', saveFirebaseConfig);
    on('firestoreRulesCopyBtn', copyRules);
    const pass = $('accountPassword');
    if (pass) pass.addEventListener('keydown', (e) => { if (e.key === 'Enter') doLogin('account'); });
    const email = $('accountEmail');
    if (email) email.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const p = $('accountPassword'); if (p) p.focus(); } });
    const authPass = $('authPassword');
    if (authPass) authPass.addEventListener('keydown', (e) => { if (e.key === 'Enter') doLogin('auth'); });
    const authEmail = $('authEmail');
    if (authEmail) authEmail.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const p = $('authPassword'); if (p) p.focus(); } });
    fillConfigForm();
    if ($('firestoreRulesText') && !$('firestoreRulesText').value) $('firestoreRulesText').value = RULES_TEXT;

    if (window.api && window.api.onStoreChanged) {
      window.api.onStoreChanged(() => {
        if (!currentUser) return;
        // Ignora los cambios que acabamos de provocar nosotros (push o pull):
        // sin esto cada subida programaría otra subida en bucle.
        if (Date.now() < suppressUntil) return;
        dirty = true;
        schedulePushInternal();
      });
    }
    setInterval(() => {
      if (currentUser && dirty && !pushing && !syncing) {
        schedulePushInternal();
      }
    }, 60000);
  }

  function schedulePushInternal() {
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => {
      if (!currentUser || pushing || syncing) return;
      pushBlob().catch(() => {});
    }, 8000);
  }

  function boot() {
    wire();
    paintAuth();
    if (!ensureFirebase()) return;
    try {
      auth.onAuthStateChanged(async (user) => {
        currentUser = user || null;
        paintAuth();
        if (user) {
          hadUser = true;
          // Primero el fichero de ESTA cuenta y después la nube: si no, la
          // cuenta nueva heredaría lo que haya en pantalla de la anterior.
          let switched = { changed: false };
          try { switched = await window.api.authSwitchUid(user.uid); } catch {}
          if (!booted) {
            booted = true;
            updateSyncLabel('comparando…');
            upsertProfile().catch(() => {});
            await initialSync(false);
            try { if (window.AnimeXSocial && window.AnimeXSocial.refreshAll) window.AnimeXSocial.refreshAll(); } catch {}
            if (switched && switched.changed && !window.__animexReloading) {
              setTimeout(() => window.location.reload(), 800);
              return;
            }
          } else {
            updateSyncLabel();
            upsertProfile().catch(() => {});
            try { if (window.AnimeXSocial && window.AnimeXSocial.refreshAll) window.AnimeXSocial.refreshAll(); } catch {}
            if (switched && switched.changed && !window.__animexReloading) {
              toast('Cuenta cambiada. Recargando…');
              setTimeout(() => window.location.reload(), 800);
              return;
            }
          }
        } else if (hadUser) {
          // Cierre real de sesión (no el arranque sin sesión): se vuelve al
          // fichero común (vacío) y se limpia la vista.
          hadUser = false;
          try { await window.api.authSwitchUid(null); } catch {}
          setTimeout(() => window.location.reload(), 400);
        } else {
          try { await window.api.authSwitchUid(null); } catch {}
        }
      });
    } catch (e) {
      setStatus('No se pudo activar la sesión: ' + (e && e.message ? e.message : e), true);
    }
  }

  // Ficha pública mínima (para amigos y listas compartidas) e índice por correo.
  // No bloquea el arranque: si falla, la nube de datos sigue funcionando.
  async function upsertProfile() {
    try {
      if (!currentUser || !db) return;
      const email = String(currentUser.email || '').trim();
      if (!email) return;
      const emailLower = email.toLowerCase();
      const ref = db.collection('profiles').doc(currentUser.uid);
      let snap = null;
      try { snap = await ref.get(); } catch { snap = null; }
      if (!snap || !snap.exists) {
        await ref.set({
          email,
          emailLower,
          displayName: currentUser.displayName || email.split('@')[0],
          photoURL: currentUser.photoURL || '',
          updatedAt: Date.now(),
        }, { merge: true });
      } else {
        await ref.set({ email, emailLower }, { merge: true });
      }
      const prof = (snap && snap.exists && snap.data()) || {};
      await db.collection('emails').doc(emailLower).set({
        uid: currentUser.uid,
        email,
        displayName: prof.displayName || currentUser.displayName || email.split('@')[0],
        photoURL: prof.photoURL || currentUser.photoURL || '',
      }, { merge: true });
    } catch {}
  }
  // Fuentes compartidas: un solo documento en la nube que solo escribe el
  // admin; todos los leen y lo aplican a su lista local al instante.
  let sourcesUnsub = null;

  function cleanSources(list) {
    const out = [];
    const seen = new Set();
    for (const s of (Array.isArray(list) ? list : [])) {
      const id = String((s && s.id) || '').trim();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      let baseUrl = String((s && s.baseUrl) || '').trim();
      if (baseUrl && !/^https?:\/\//i.test(baseUrl)) baseUrl = 'https://' + baseUrl;
      out.push({
        id,
        name: String((s && s.name) || id).trim(),
        baseUrl: baseUrl.replace(/\/+$/, ''),
        type: String((s && s.type) || 'generic'),
        enabled: (s && s.enabled) !== false,
      });
    }
    return out;
  }

  function slugId(name) {
    return String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `src-${Date.now()}`;
  }

  async function applySharedSources(list) {
    try {
      await window.api.replaceSources(cleanSources(list));
      if (window.AnimeXSettings && window.AnimeXSettings.reload) await window.AnimeXSettings.reload();
    } catch {}
  }

  function subscribeSources() {
    try { if (sourcesUnsub) sourcesUnsub(); } catch {}
    sourcesUnsub = null;
    if (!currentUser || !db) return;
    try {
      const ref = db.collection('config').doc('sources');
      sourcesUnsub = ref.onSnapshot(async (snap) => {
        if (snap && snap.exists) {
          const data = snap.data() || {};
          await applySharedSources(data.sources);
        } else if (window.AnimeXCloud && window.AnimeXCloud.isAdmin && window.AnimeXCloud.isAdmin()) {
          // Primera vez: se publica lo que tenga el admin en local.
          try {
            const local = await window.api.getSources();
            const customs = (local || []).filter(s => !s.builtin);
            await ref.set({
              sources: cleanSources(customs),
              updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
              updatedBy: currentUser.uid,
            });
          } catch {}
        }
      }, () => {});
    } catch {}
  }

  async function publishSources(list) {
    if (!currentUser || !db) throw new Error('Sin sesión');
    await db.collection('config').doc('sources').set({
      sources: cleanSources(list),
      updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
      updatedBy: currentUser.uid,
    });
    await applySharedSources(list);
  }

  window.AnimeXSources = {
    subscribe: subscribeSources,
    apply: applySharedSources,
    publish: publishSources,
    add: async ({ name, baseUrl, type }) => {
      const local = await window.api.getSources();
      const customs = (local || []).filter(s => !s.builtin);
      let id = slugId(name);
      if (customs.some(s => s.id === id)) id = `${id}-${Date.now().toString(36)}`;
      customs.push({ id, name, baseUrl, type: type || 'generic', enabled: true });
      await publishSources(customs);
    },
    remove: async (id) => {
      const local = await window.api.getSources();
      await publishSources((local || []).filter(s => !s.builtin && s.id !== id));
    },
    setEnabled: async (id, enabled) => {
      const local = await window.api.getSources();
      const next = (local || []).map(s => (
        { id: s.id, name: s.name, baseUrl: s.baseUrl, type: s.type, enabled: s.id === id ? !!enabled : s.enabled !== false }
      ));
      await publishSources(next);
    },
  };

  window.AnimeXCloud = {
    db: () => db,
    user: () => currentUser,
    isAdmin: () => !!(currentUser && isAdminEmail(currentUser.email)),
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
