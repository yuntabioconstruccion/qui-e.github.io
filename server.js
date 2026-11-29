/*
 * QUIÑE en línea: servidor autoritativo.
 *
 * El navegador solo manda hacia dónde quiere ir, si se planta, si quiñea y qué
 * mejora elige. Movimiento, golpes, bajas, objetos y la tiza se calculan aquí,
 * a 30 ticks por segundo. Las reglas son las mismas del juego: se leen de los
 * bloques <script data-shared> de public/index.html, así no existen dos copias.
 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const { Server } = require('socket.io');

const PORT = Number(process.env.PORT) || 3000;
const TICK_RATE = 30;          // veces por segundo que se calcula la partida
const SEND_EVERY = 2;          // se envía 1 de cada 2: cuida el ancho de banda
const ROOM_SIZE = 12;
const MAX_ROOMS = Number(process.env.MAX_SALAS) || 40;
const EMPTY_GRACE = Number(process.env.GRACIA_MS) || 30000;
const BOT_LEVEL = 600;         // habilidad de los bots en línea, en trofeos
const RANKING_FILE = process.env.ARCHIVO_RANKING || path.join(__dirname, 'ranking.json');

/* ---------- el juego ---------- */
const page = fs.readFileSync(path.join(__dirname, 'public', 'index.html'));
const pageGzip = zlib.gzipSync(page, { level: 9 });
const pageTag = `"${crypto.createHash('sha1').update(page).digest('hex')}"`;

function loadRules(html) {
  const blocks = [...html.matchAll(/<script data-shared>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  if (!blocks.length) throw new Error('public/index.html no tiene las reglas del juego (<script data-shared>).');
  const scope = {};
  new Function('window', blocks.join('\n;\n'))(scope);
  return scope.Q;
}
const Q = loadRules(page.toString('utf8'));

/* ---------- Top Mundial ---------- */
const SECRET = process.env.CLAVE_RANKING || crypto.randomBytes(32).toString('hex');
if (!process.env.CLAVE_RANKING) {
  console.warn('Aviso: falta la variable CLAVE_RANKING. Sin ella, los perfiles guardados en los navegadores no podrán recuperarse si este servidor reinicia.');
}
const FIELDS = ['victorias', 'kills', 'monedas', 'puntos', 'partidas'];
const MAX_PROFILES = 5000;
const ranking = new Map();

const count = (v) => (Number.isSafeInteger(v) && v >= 0 && v < 1e9 ? v : 0);
const blankRecord = (nombre) => ({ nombre, victorias: 0, kills: 0, monedas: 0, puntos: 0, partidas: 0 });
const compare = (a, b) => b.victorias - a.victorias || b.kills - a.kills || b.monedas - a.monedas;

try {
  for (const [key, r] of Object.entries(JSON.parse(fs.readFileSync(RANKING_FILE, 'utf8')))) {
    const record = blankRecord(Q.wire.cleanName(r.nombre));
    for (const f of FIELDS) record[f] = count(r[f]);
    ranking.set(key, record);
  }
} catch (e) {
  if (e.code !== 'ENOENT') {
    console.error(`No se pudo leer ${RANKING_FILE}: ${e.message}`);
    try { fs.copyFileSync(RANKING_FILE, `${RANKING_FILE}.dañado`); } catch (copyError) { console.error(copyError.message); }
  }
}

let saveTimer = null;
function writeRanking() {
  clearTimeout(saveTimer);
  saveTimer = null;
  try {
    fs.writeFileSync(`${RANKING_FILE}.tmp`, JSON.stringify(Object.fromEntries(ranking)));
    fs.renameSync(`${RANKING_FILE}.tmp`, RANKING_FILE);
  } catch (e) { console.error(`No se pudo guardar el ranking: ${e.message}`); }
}
const scheduleSave = () => { if (!saveTimer) saveTimer = setTimeout(writeRanking, 1500); };

const playerKey = (id) => crypto.createHash('sha256').update(`quine|${id}`).digest('hex').slice(0, 24);
const sign = (key, r) => crypto.createHmac('sha256', SECRET).update(JSON.stringify([key, ...FIELDS.map((f) => r[f])])).digest('hex');
function signedByUs(key, r, signature) {
  if (!r || typeof r !== 'object' || typeof signature !== 'string' || !/^[a-f0-9]{64}$/.test(signature)) return false;
  if (!FIELDS.every((f) => Number.isSafeInteger(r[f]) && r[f] >= 0)) return false;
  return crypto.timingSafeEqual(Buffer.from(sign(key, r), 'hex'), Buffer.from(signature, 'hex'));
}
function store(key, record) {
  ranking.set(key, record);
  if (ranking.size > MAX_PROFILES) {
    const worst = [...ranking.entries()].filter(([k]) => k !== key).sort((a, b) => compare(a[1], b[1])).pop();
    ranking.delete(worst[0]);
  }
  scheduleSave();
}
const profileReply = (key, nombre) => {
  const record = ranking.get(key) || blankRecord(nombre);
  return { perfil: record, firma: sign(key, record) };
};
/**
 * Cada navegador guarda su perfil firmado. Si el servidor perdió el archivo,
 * lo recupera de ahí; nadie puede inventarse números sin la clave.
 */
function syncProfile(key, nombre, claim, signature) {
  const current = ranking.get(key);
  if (signedByUs(key, claim, signature) && claim.partidas > (current ? current.partidas : 0)) {
    const record = blankRecord(nombre);
    for (const f of FIELDS) record[f] = claim[f];
    store(key, record);
  } else if (current && current.nombre !== nombre) {
    current.nombre = nombre;
    scheduleSave();
  }
  return profileReply(key, nombre);
}
/** Suma una partida. Las monedas salen de la misma tabla de premios del juego. */
function addMatch(key, nombre, result) {
  const coins = Q.reward(Q.newSave(), Object.assign({}, result, { friendly: true }), '').total;
  const points = result.kills * 10 + (result.win ? 100 : 0);
  const record = Object.assign(blankRecord(nombre), ranking.get(key), { nombre });
  record.partidas += 1;
  record.victorias += result.win ? 1 : 0;
  record.kills += result.kills;
  record.monedas += coins;
  record.puntos += points;
  store(key, record);
  return { coins, points };
}
function topTen(key) {
  const all = [...ranking.entries()].filter(([, r]) => r.partidas > 0).sort((a, b) => compare(a[1], b[1]));
  const line = ([k, r], i) => ({ puesto: i + 1, tu: k === key, nombre: r.nombre, victorias: r.victorias, kills: r.kills, monedas: r.monedas, puntos: r.puntos });
  const mine = all.findIndex(([k]) => k === key);
  return { lista: all.slice(0, 10).map(line), yo: mine >= 10 ? line(all[mine], mine) : null };
}

/* ---------- HTTP ---------- */
const server = http.createServer((req, res) => {
  const route = req.url.split('?')[0];
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
  if (route === '/salud') {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ ok: true, salas: rooms.size, jugadores: io.engine ? io.engine.clientsCount : 0 }));
  }
  if (route !== '/' && route !== '/index.html') { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); return res.end('No encontrado'); }
  const headers = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', etag: pageTag, vary: 'accept-encoding', 'x-content-type-options': 'nosniff' };
  if (req.headers['if-none-match'] === pageTag) { res.writeHead(304, headers); return res.end(); }
  const zipped = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
  if (zipped) headers['content-encoding'] = 'gzip';
  headers['content-length'] = zipped ? pageGzip.length : page.length;
  res.writeHead(200, headers);
  res.end(req.method === 'HEAD' ? undefined : zipped ? pageGzip : page);
});

const io = new Server(server, { maxHttpBufferSize: 4096, pingInterval: 10000, pingTimeout: 15000, perMessageDeflate: false });

/* ---------- salas ---------- */
const rooms = new Map();
const playChannel = (room) => `${room.code}:juego`;

function newCode() {
  for (let i = 0; i < 200; i++) {
    const code = `BR-${crypto.randomInt(1000, 10000)}`;
    if (!rooms.has(code)) return code;
  }
  return null;
}
function normalizeCode(raw) {
  const digits = /^\s*(?:BR)?[-\s]?(\d{4})\s*$/i.exec(String(raw || ''));
  return digits ? `BR-${digits[1]}` : null;
}

const publicRooms = () => [...rooms.values()]
  .filter((r) => r.public && !r.match && r.members.size > 0)
  .map((r) => ({ code: r.code, host: r.members.get(r.host).name, players: r.members.size, max: capacity(r), mode: r.mode }))
  .slice(0, 30);
let listTimer = null;
function announceRooms() {
  if (listTimer) return;
  listTimer = setTimeout(() => { listTimer = null; io.to('menu').emit('salas', publicRooms()); }, 150);
}

const capacity = (room) => (room.mode === 'duelo' ? 2 : room.mode === 'mostro' ? 8 : ROOM_SIZE);

function sendRoom(room) {
  const players = [...room.members.entries()].map(([id, m]) => ({ name: m.name, host: id === room.host }));
  let i = 0;
  for (const [id, m] of room.members) {
    m.socket.emit('sala', {
      code: room.code, public: room.public, mode: room.mode, bots: room.bots, playing: !!room.match,
      max: capacity(room), youHost: id === room.host, you: i++, players,
    });
  }
  announceRooms();
}
function say(room, name, text) {
  const message = { n: name, t: text };
  room.chat.push(message);
  if (room.chat.length > 30) room.chat.shift();
  io.to(room.code).emit('chat', message);
}

function enter(room, socket, look) {
  const taken = [...room.members.values()].map((m) => m.name.toLowerCase());
  let name = socket.data.name;
  for (let n = 2; taken.includes(name.toLowerCase()); n++) name = `${socket.data.name.slice(0, 11)} ${n}`;
  const member = { socket, key: socket.data.key, name, look: Q.wire.cleanLook(look), topId: null, input: null, dashes: 0 };
  room.members.set(socket.id, member);
  if (!room.members.has(room.host)) room.host = socket.id;
  room.emptySince = null;
  socket.data.room = room.code;
  socket.leave('menu');
  socket.join(room.code);
  socket.emit('historial', room.chat);
  say(room, '', `${name} entró a la sala`);
  sendRoom(room);
  resume(room, member);
}

/** Si alguien vuelve a mitad de partida, retoma su trompo. */
function resume(room, member) {
  if (!room.match) return;
  const seat = room.seats.get(member.key);
  if (!seat || seat.socketId) return;
  const top = room.match.tops.find((t) => t.id === seat.topId);
  seat.socketId = member.socket.id;
  member.topId = top.id;
  if (top.alive) { Q.humanReturn(room.match, top); seat.frozen = null; }
  member.socket.join(playChannel(room));
  member.socket.emit('inicio', { start: Q.wire.packStart(room.match, room.seed, ++room.seq), you: top.id, m: room.matchNo, late: room.countdown <= 0 });
}

function leave(socket, onPurpose) {
  const room = rooms.get(socket.data.room);
  socket.data.room = null;
  if (!room) return;
  const member = room.members.get(socket.id);
  if (!member) return;
  room.members.delete(socket.id);
  socket.leave(room.code);
  socket.leave(playChannel(room));
  if (room.match && member.topId !== null) {
    const seat = [...room.seats.values()].find((x) => x.socketId === socket.id);
    const top = room.match.tops.find((t) => t.id === member.topId);
    if (seat && top) {
      // Se anota lo que logró hasta aquí y un bot sigue girando su trompo.
      seat.frozen = seat.frozen || Q.resultFor(room.match, top);
      seat.socketId = null;
      Q.botTakeover(room.match, top);
    }
  }
  if (socket.connected) socket.join('menu');
  if (room.members.size === 0) {
    if (onPurpose) destroy(room);
    else room.emptySince = Date.now();
  } else {
    if (room.host === socket.id) room.host = room.members.keys().next().value;
    say(room, '', `${member.name} salió de la sala`);
    sendRoom(room);
  }
  announceRooms();
}

function destroy(room) {
  if (room.match) settle(room);
  rooms.delete(room.code);
  announceRooms();
}

function start(room) {
  const members = [...room.members.values()];
  if (members.length > capacity(room)) return `En este modo caben ${capacity(room)} personas.`;
  if (!room.bots && room.mode !== 'mostro' && members.length < 2) return 'Sin bots hacen falta al menos 2 personas.';
  const humans = members.map((m) => Object.assign(Q.loadout(m.look), { name: m.name }));
  room.seed = crypto.randomInt(1, 2 ** 31);
  room.match = Q.createMatch({ mode: room.mode, seed: room.seed, trophies: BOT_LEVEL, humans, bots: room.bots, live: true });
  room.matchNo += 1;
  room.countdown = 3.2;
  room.seq = 0;
  room.ticks = 0;
  room.events = [];
  room.seats = new Map();
  members.forEach((m, i) => {
    m.topId = room.match.tops[i].id;
    m.input = null;
    m.dashes = 0;
    // Dos pestañas del mismo navegador comparten perfil: solo la primera puntúa.
    const key = room.seats.has(m.key) ? `${m.key}#${i}` : m.key;
    room.seats.set(key, { key: m.key, name: m.name, topId: m.topId, socketId: m.socket.id, frozen: null });
    m.socket.join(playChannel(room));
  });
  const base = Q.wire.packStart(room.match, room.seed, 0);
  room.track = Q.wire.tracker();
  Q.wire.changes(room.match, room.track);
  for (const m of members) m.socket.emit('inicio', { start: base, you: m.topId, m: room.matchNo, late: false });
  sendRoom(room);
  return null;
}

/** Reparte los premios de la partida y devuelve la sala a la espera. */
function settle(room) {
  const match = room.match;
  const scored = new Set();
  for (const seat of room.seats.values()) {
    const top = match.tops.find((t) => t.id === seat.topId);
    const result = seat.frozen || Q.resultFor(match, top);
    // Un mismo perfil puntúa una sola vez por partida.
    const gain = scored.has(seat.key) ? { coins: 0, points: 0 } : addMatch(seat.key, seat.name, result);
    scored.add(seat.key);
    const member = room.members.get(seat.socketId);
    if (member && match.over) member.socket.emit('fin', Object.assign({ result, m: room.matchNo }, gain, profileReply(seat.key, seat.name)));
  }
  for (const m of room.members.values()) { m.topId = null; m.socket.leave(playChannel(room)); }
  room.match = null;
  room.seats = new Map();
}

function flush(room) {
  const channel = io.to(playChannel(room));
  // Las posiciones pueden perderse sin problema; lo demás llega siempre.
  channel.volatile.emit('f', Buffer.from(Q.wire.packFrame(room.match, ++room.seq)));
  const d = Q.wire.changes(room.match, room.track);
  if (d || room.events.length) io.to(playChannel(room)).emit('d', { d, ev: room.events });
  room.events = [];
}

function tickRoom(room) {
  const match = room.match;
  if (!match || room.members.size === 0) return;
  if (room.countdown > 0) { room.countdown -= 1 / TICK_RATE; return; }
  for (const m of room.members.values()) {
    if (m.topId === null || !m.input || m.input.m !== room.matchNo) continue;
    const top = match.tops.find((t) => t.id === m.topId);
    if (!top || !top.alive || !top.human) continue;
    top.input.dx = m.input.dx;
    top.input.dy = m.input.dy;
    top.input.brace = m.input.brace;
    if (m.input.dashes > m.dashes) { m.dashes = m.input.dashes; top.input.dash = true; }
  }
  // Dos pasos de 1/60 por tick: la física es idéntica a la del juego en solitario.
  for (let i = 0; i < 60 / TICK_RATE; i++) {
    Q.step(match, 1 / 60);
    room.events.push(...Q.wire.packEvents(match.events));
    match.events = [];
  }
  room.ticks += 1;
  if (room.ticks % SEND_EVERY === 0 || match.over) flush(room);
  if (match.over) { settle(room); sendRoom(room); }
}

let nextTick = performance.now();
function loop() {
  const now = performance.now();
  for (let i = 0; nextTick <= now && i < 4; i++) {
    for (const room of rooms.values()) {
      try { tickRoom(room); } catch (e) {
        console.error(`Sala ${room.code}: ${e.stack}`);
        io.to(room.code).emit('abortada', 'La partida tuvo un error y se canceló.');
        for (const m of room.members.values()) { m.topId = null; m.socket.leave(playChannel(room)); }
        room.match = null;
        sendRoom(room);
      }
    }
    nextTick += 1000 / TICK_RATE;
  }
  // Si el servidor se atrasó mucho, no intenta recuperar todo de golpe.
  if (nextTick < now - 250) nextTick = now;
  setTimeout(loop, Math.max(1, nextTick - performance.now()));
}

// Limpieza de salas vacías.
setInterval(() => {
  for (const room of rooms.values()) {
    if (room.members.size === 0 && Date.now() - room.emptySince >= EMPTY_GRACE) destroy(room);
  }
}, Math.min(5000, EMPTY_GRACE));

/* ---------- conexiones ---------- */
io.on('connection', (socket) => {
  socket.data.room = null;
  socket.data.key = null;
  socket.join('menu');
  let budget = 120, last = Date.now(), lastChat = 0;

  /** Cada mensaje pasa por aquí: límite de frecuencia y errores contenidos. */
  const on = (event, handler, needsName = true) => socket.on(event, (...args) => {
    const now = Date.now();
    budget = Math.min(120, budget + ((now - last) / 1000) * 60);
    last = now;
    const reply = typeof args[args.length - 1] === 'function' ? args.pop() : () => {};
    if (budget < 1) return reply({ error: 'Vas demasiado rápido. Espera un momento.' });
    budget -= 1;
    if (needsName && !socket.data.key) return reply({ error: 'Primero escribe tu nombre.' });
    try { handler(args[0], reply); } catch (e) { console.error(`${event}: ${e.stack}`); reply({ error: 'Algo salió mal en el servidor.' }); }
  });
  const myRoom = () => rooms.get(socket.data.room);
  const myMember = () => { const r = myRoom(); return r && r.members.get(socket.id); };

  on('hola', (msg, reply) => {
    if (!msg || typeof msg.id !== 'string' || !/^[a-f0-9]{32}$/.test(msg.id)) return reply({ error: 'Perfil no válido.' });
    socket.data.key = playerKey(msg.id);
    socket.data.name = Q.wire.cleanName(msg.name);
    reply(Object.assign({ ok: true, salas: publicRooms() }, syncProfile(socket.data.key, socket.data.name, msg.perfil, msg.firma)));
  }, false);

  on('crear', (msg, reply) => {
    if (rooms.size >= MAX_ROOMS) return reply({ error: 'El servidor está lleno. Prueba en unos minutos.' });
    leave(socket, true);
    const code = newCode();
    if (!code) return reply({ error: 'No quedan códigos libres.' });
    const room = {
      code, public: !!(msg && msg.public), mode: 'clasico', bots: true, host: socket.id, members: new Map(), chat: [],
      match: null, matchNo: 0, seats: new Map(), emptySince: null,
    };
    rooms.set(code, room);
    reply({ ok: true, code });
    enter(room, socket, msg && msg.look);
  });

  on('unir', (msg, reply) => {
    const code = normalizeCode(msg && msg.code);
    if (!code) return reply({ error: 'El código tiene la forma BR-1234.' });
    const room = rooms.get(code);
    if (!room) return reply({ error: `La sala ${code} no existe o ya se cerró.` });
    if (room.members.has(socket.id)) return reply({ ok: true, code });
    const returning = room.match && room.seats.has(socket.data.key) && !room.seats.get(socket.data.key).socketId;
    if (!returning && room.members.size >= capacity(room)) return reply({ error: 'La sala está llena.' });
    leave(socket, true);
    reply({ ok: true, code });
    enter(room, socket, msg.look);
  });

  on('salir', (msg, reply) => { leave(socket, true); socket.emit('salas', publicRooms()); reply({ ok: true }); });

  on('ajustes', (msg, reply) => {
    const room = myRoom();
    if (!room || room.host !== socket.id || room.match || !msg) return reply({ error: 'Solo el anfitrión puede cambiar la sala.' });
    if (Object.prototype.hasOwnProperty.call(Q.MODES, msg.mode)) {
      const wanted = capacity({ mode: msg.mode });
      if (room.members.size > wanted) return reply({ error: `En ese modo caben ${wanted} personas.` });
      room.mode = msg.mode;
    }
    if (typeof msg.bots === 'boolean') room.bots = msg.bots;
    if (typeof msg.public === 'boolean') room.public = msg.public;
    sendRoom(room);
    reply({ ok: true });
  });

  on('iniciar', (msg, reply) => {
    const room = myRoom();
    if (!room || room.host !== socket.id) return reply({ error: 'Solo el anfitrión puede empezar.' });
    if (room.match) return reply({ error: 'Ya hay una partida en marcha.' });
    const problem = start(room);
    reply(problem ? { error: problem } : { ok: true });
  });

  on('chat', (text, reply) => {
    const room = myRoom(), member = myMember();
    const clean = Q.wire.cleanText(text, 140);
    if (!room || !member || !clean) return reply({ error: 'Escribe un mensaje dentro de una sala.' });
    if (Date.now() - lastChat < 600) return reply({ error: 'Espera un momento antes de escribir otra vez.' });
    lastChat = Date.now();
    say(room, member.name, clean);
    reply({ ok: true });
  });

  // Los controles llegan unas 30 veces por segundo y no gastan el cupo.
  let inputs = 0, inputWindow = Date.now();
  socket.on('in', (raw) => {
    const now = Date.now();
    if (now - inputWindow > 1000) { inputWindow = now; inputs = 0; }
    if (++inputs > 90) return;
    const member = myMember();
    if (member) member.input = Q.wire.cleanInput(raw);
  });

  on('pick', (id, reply) => {
    const room = myRoom(), member = myMember();
    const top = room && room.match && member && room.match.tops.find((t) => t.id === member.topId);
    const ok = !!(top && top.alive && top.human && typeof id === 'string' && Q.chooseUpgrade(room.match, id, top));
    reply({ ok });
  });

  on('top', (msg, reply) => reply(topTen(socket.data.key)), false);
  on('latido', (msg, reply) => reply({ ok: true }), false);

  socket.on('disconnect', () => leave(socket, false));
});

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => { writeRanking(); process.exit(0); });
}

server.listen(PORT, () => console.log(`QUIÑE en línea escuchando en el puerto ${PORT}`));
loop();
