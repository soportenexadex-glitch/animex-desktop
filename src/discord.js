const net = require('net');
const crypto = require('crypto');

// App oficial "Rich Presence AniCli". Va integrada:
// el usuario solo activa el interruptor, sin registrar nada.
const DEFAULT_CLIENT_ID = '1577593715021713450';

// Implementación mínima del protocolo IPC de Discord (sin dependencias).
// Emite a TODOS los clientes de Discord abiertos (puede haber varias cuentas
// a la vez, cada una con su propio pipe discord-ipc-N).

let clientId = '';
let lastError = '';
let activity = null;
// [{ socket, pipe, connected, user, buffer }]
let clients = [];

function pipeCandidates() {
  if (process.platform === 'win32') {
    return Array.from({ length: 10 }, (_, i) => `\\\\?\\pipe\\discord-ipc-${i}`);
  }
  const base = process.env.XDG_RUNTIME_DIR || process.env.TMPDIR || process.env.TMP || '/tmp';
  const clean = String(base).replace(/\/$/, '');
  return Array.from({ length: 10 }, (_, i) => `${clean}/discord-ipc-${i}`);
}

function encode(op, payload) {
  const json = Buffer.from(JSON.stringify(payload ?? {}), 'utf8');
  const buf = Buffer.alloc(8 + json.length);
  buf.writeInt32LE(op, 0);
  buf.writeInt32LE(json.length, 4);
  json.copy(buf, 8);
  return buf;
}

function removeClient(c) {
  clients = clients.filter((x) => x !== c);
  try { c.socket.removeAllListeners(); c.socket.destroy(); } catch {}
}

function teardownAll() {
  for (const c of [...clients]) removeClient(c);
}

function pruneDead() {
  for (const c of [...clients]) {
    if (!c.socket || c.socket.destroyed) removeClient(c);
  }
}

function sendOn(c, op, payload) {
  if (!c.socket || c.socket.destroyed) { removeClient(c); return false; }
  try {
    c.socket.write(encode(op, payload));
    return true;
  } catch {
    removeClient(c);
    return false;
  }
}

function extractUser(payload) {
  const u = (payload && payload.data && payload.data.user) || (payload && payload.user) || null;
  if (!u) return null;
  return { id: u.id, username: u.username, name: u.global_name || u.display_name || '' };
}

function handleFrame(c, op, payload) {
  if (op === 2) {
    lastError = (payload && payload.message) || 'Discord cerró la conexión';
    removeClient(c);
    return;
  }
  if (op === 3) {
    sendOn(c, 4, payload);
    return;
  }
  if (payload && payload.evt === 'READY') {
    c.connected = true;
    c.user = extractUser(payload);
    lastError = '';
    if (activity) sendActivityOn(c, activity);
  } else if (payload && payload.evt === 'ERROR') {
    lastError = (payload.data && payload.data.message) || payload.message || 'Error de Discord';
  }
}

function onClientData(c, chunk) {
  c.buffer = Buffer.concat([c.buffer, chunk]);
  while (c.buffer.length >= 8) {
    const op = c.buffer.readInt32LE(0);
    const len = c.buffer.readInt32LE(4);
    if (len < 0 || c.buffer.length < 8 + len) break;
    const json = c.buffer.slice(8, 8 + len).toString('utf8');
    c.buffer = c.buffer.slice(8 + len);
    let payload = null;
    try { payload = JSON.parse(json); } catch {}
    handleFrame(c, op, payload);
  }
}

function attachClient(socket, pipe) {
  const c = { socket, pipe, connected: false, user: null, buffer: Buffer.alloc(0) };
  clients.push(c);
  socket.on('data', (chunk) => onClientData(c, chunk));
  socket.on('error', (err) => {
    lastError = (err && err.message) || 'Error de socket';
    removeClient(c);
  });
  socket.on('close', () => removeClient(c));
  sendOn(c, 0, { v: 1, client_id: clientId });
  return c;
}

function connectOnce(pipe) {
  return new Promise((resolve, reject) => {
    const s = net.createConnection(pipe);
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try { s.destroy(); } catch {}
      reject(new Error('timeout'));
    }, 1200);
    const fail = (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { s.destroy(); } catch {}
      reject(err);
    };
    s.once('error', fail);
    s.once('connect', () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      s.removeListener('error', fail);
      resolve(s);
    });
  });
}

function waitForReady(ms = 3000) {
  return new Promise((resolve) => {
    const start = Date.now();
    const tick = setInterval(() => {
      if (clients.some((c) => c.connected) || Date.now() - start > ms) {
        clearInterval(tick);
        resolve();
      }
    }, 80);
  });
}

async function enable(id) {
  // Si no se pasa ID (o es inválido), se usa el oficial integrado.
  const wanted = /^\d{5,25}$/.test(String(id || '').trim())
    ? String(id).trim()
    : DEFAULT_CLIENT_ID;
  pruneDead();
  if (clientId === wanted && clients.some((c) => c.connected)) return status();

  teardownAll();
  clientId = wanted;
  lastError = '';

  // Conecta con todos los pipes en paralelo: puede haber varios clientes.
  const results = await Promise.allSettled(pipeCandidates().map((p) => connectOnce(p)));
  const sockets = [];
  const pipes = pipeCandidates();
  results.forEach((r, i) => { if (r.status === 'fulfilled') sockets.push([r.value, pipes[i]]); });
  for (const [s, pipe] of sockets) attachClient(s, pipe);

  await waitForReady();
  // Descarta los que aceptaron TCP pero nunca hicieron handshake.
  for (const c of [...clients]) {
    if (!c.connected) removeClient(c);
  }

  if (!clients.length) {
    lastError = lastError || 'No se encontró Discord abierto';
  } else if (activity) {
    sendActivity(activity);
  }
  return status();
}

function sendActivityOn(c, a) {
  const args = { pid: process.pid };
  if (a) args.activity = a;
  return sendOn(c, 1, { cmd: 'SET_ACTIVITY', args, nonce: crypto.randomUUID() });
}

function sendActivity(a) {
  pruneDead();
  let sent = false;
  for (const c of [...clients]) {
    if (sendActivityOn(c, a)) sent = true;
  }
  return sent;
}

function setActivity(a) {
  activity = a || null;
  if (!clients.length) return false;
  return sendActivity(activity);
}

function accountLabel(c) {
  if (c.user && (c.user.name || c.user.username)) {
    return c.user.name ? `${c.user.name} (@${c.user.username})` : `@${c.user.username}`;
  }
  return c.pipe;
}

function status() {
  const live = clients.filter((c) => c.connected);
  return {
    connected: live.length > 0,
    error: lastError,
    clientId,
    accounts: live.map(accountLabel),
  };
}

function disable() {
  teardownAll();
  clientId = '';
  activity = null;
  lastError = '';
  return status();
}

module.exports = { enable, disable, setActivity, status, DEFAULT_CLIENT_ID };
