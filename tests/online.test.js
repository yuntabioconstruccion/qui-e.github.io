'use strict';
// Prueba de punta a punta: el servidor real y dos jugadores conectados por Socket.io.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { io } = require('socket.io-client');
const wire = require('../js/wire.js').wire;

const PORT = 3000 + Math.floor(Math.random() * 20000);
const URL = `http://127.0.0.1:${PORT}`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'quine-'));
const rankingFile = path.join(dir, 'ranking.json');

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(check, what, ms = 10000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { const v = await check(); if (v) return v; await pause(40); }
  throw new Error(`No ocurrió a tiempo: ${what}`);
}
function player(id) {
  const socket = io(URL, { forceNew: true });
  const p = { socket, id: id.repeat(32), room: null, chat: [], rooms: [], match: null, frames: 0, fin: null, m: 0 };
  p.ask = (event, data) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`sin respuesta a ${event}`)), 5000);
    socket.emit(event, data, (reply) => { clearTimeout(timer); resolve(reply); });
  });
  socket.on('salas', (list) => { p.rooms = list; });
  socket.on('sala', (room) => { p.room = room; });
  socket.on('chat', (m) => p.chat.push(m));
  socket.on('inicio', (msg) => { p.m = msg.m; p.match = wire.mirror(msg.start, msg.you); });
  socket.on('f', (data) => { if (p.match && wire.applyFrame(p.match, data)) p.frames++; });
  socket.on('d', (msg) => { if (p.match) wire.applyChanges(p.match, msg.d); });
  socket.on('fin', (msg) => { p.fin = msg; });
  p.hello = async (name) => {
    await until(() => socket.connected, 'conectar');
    return p.ask('hola', { id: p.id, name, perfil: null, firma: '' });
  };
  return p;
}

test('dos jugadores: sala, chat, partida, ranking y limpieza', { timeout: 90000 }, async (t) => {
  const server = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: Object.assign({}, process.env, { PORT: String(PORT), CLAVE_RANKING: 'prueba', ARCHIVO_RANKING: rankingFile, GRACIA_MS: '600' }),
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const players = [];
  t.after(async () => {
    players.forEach((p) => p.socket.close());
    const closed = new Promise((resolve) => server.once('exit', resolve));
    server.kill();
    await closed;
    fs.rmSync(dir, { recursive: true, force: true });
  });
  await until(async () => { try { return (await fetch(`${URL}/salud`)).ok; } catch (e) { return false; } }, 'arrancar el servidor');

  const page = await (await fetch(URL)).text();
  assert.ok(page.includes('<script data-shared>'));
  assert.strictEqual((await fetch(`${URL}/socket.io/socket.io.js`)).status, 200, 'Socket.io entrega su cliente');

  const ana = player('a'), beto = player('b');
  players.push(ana, beto);
  assert.ok((await ana.hello('Ana')).ok);
  assert.ok((await beto.hello('Beto')).ok);

  const made = await ana.ask('crear', { public: false, look: {} });
  assert.match(made.code, /^BR-\d{4}$/);
  assert.ok((await beto.ask('unir', { code: made.code.toLowerCase(), look: {} })).ok);
  await until(() => ana.room && ana.room.players.length === 2, 'ver a los dos en la sala');
  assert.deepStrictEqual(ana.room.players.map((p) => [p.name, p.host]), [['Ana', true], ['Beto', false]]);
  assert.strictEqual(beto.rooms.some((r) => r.code === made.code), false, 'una sala privada no se anuncia');

  await beto.ask('chat', 'hola');
  await until(() => ana.chat.some((m) => m.n === 'Beto' && m.t === 'hola'), 'recibir el chat');

  assert.ok((await beto.ask('iniciar')).error, 'solo el anfitrión empieza');
  assert.ok((await ana.ask('ajustes', { mode: 'duelo', bots: false })).ok);
  assert.ok((await ana.ask('iniciar')).ok);
  await until(() => ana.match && beto.match, 'recibir el inicio');
  assert.strictEqual(ana.match.tops.length, 2);
  assert.notStrictEqual(ana.match.player.id, beto.match.player.id);

  // Beto se va derecho hacia el borde; el servidor tiene que moverlo y eliminarlo.
  // "to" es la última posición que mandó el servidor.
  const start = beto.match.player.to.x;
  const away = start > 0 ? 1 : -1;
  const drive = setInterval(() => beto.socket.volatile.emit('in', [beto.m, away, 0, 0, 0]), 33);
  t.after(() => clearInterval(drive));
  await until(() => Math.abs(beto.match.player.to.x - start) > 60, 'moverse según los controles', 12000);

  // Se corta la conexión y vuelve: recupera su trompo.
  const seat = beto.match.player.id;
  beto.socket.disconnect();
  await pause(200);
  beto.match = null;
  beto.socket.connect();
  await beto.hello('Beto');
  assert.ok((await beto.ask('unir', { code: made.code, look: {} })).ok);
  await until(() => beto.match, 'volver a la partida');
  assert.strictEqual(beto.match.player.id, seat);

  await until(() => ana.fin && beto.fin, 'terminar la partida', 40000);
  clearInterval(drive);
  assert.ok(ana.frames > 10);
  assert.strictEqual(ana.fin.result.win, true);
  assert.strictEqual(beto.fin.result.win, false);

  const top = await ana.ask('top');
  assert.strictEqual(top.lista[0].nombre, 'Ana');
  assert.strictEqual(top.lista[0].victorias, 1);
  await until(() => fs.existsSync(rankingFile), 'guardar ranking.json');

  await ana.ask('salir');
  beto.socket.disconnect();
  await until(async () => (await (await fetch(`${URL}/salud`)).json()).salas === 0, 'limpiar la sala vacía');
});
