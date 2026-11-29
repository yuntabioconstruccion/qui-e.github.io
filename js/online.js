/*
 * La conexión con el servidor: perfil, salas, chat y mensajes de la partida.
 * Si el juego se abre sin servidor, todo esto queda apagado y se juega solo.
 */
(function (Q) {
  'use strict';
  const state = { connected: false, ready: false, rooms: [], room: null, code: '', chat: [], ping: null };
  let socket = null;
  let app = null;      // lo entrega main.js: guardado del jugador
  let hooks = { change() {}, chat() {}, start() {}, frame() {}, delta() {}, over() {}, left() {}, notice() {} };
  let waiting = [];

  const available = () => typeof window.io === 'function';

  function newId() {
    return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
  }
  /** El perfil vive en este navegador; el servidor lo firma para poder fiarse de él. */
  function profile() {
    const p = app.save.profile;
    if (!/^[a-f0-9]{32}$/.test(p.id)) { p.id = newId(); app.persist(); }
    return p;
  }
  function keepProfile(msg) {
    if (!msg || !msg.perfil) return;
    const p = profile();
    // Otra pestaña puede haber avanzado más: no se retrocede.
    if (msg.perfil.partidas < p.record.partidas) return;
    Object.assign(p.record, msg.perfil);
    p.sig = msg.firma;
    app.persist();
  }

  /** Envía un pedido y espera la respuesta, sin quedarse colgado. */
  function request(event, data) {
    return new Promise((resolve) => {
      if (!socket || !socket.connected) return resolve({ error: 'Sin conexión con el servidor.' });
      const timer = setTimeout(() => resolve({ error: 'El servidor no responde. Prueba otra vez.' }), 10000);
      socket.emit(event, data, (reply) => { clearTimeout(timer); resolve(reply || {}); });
    });
  }

  const look = () => Object.assign({ talents: app.save.talents }, app.save.equip);

  async function hello() {
    const p = profile();
    const reply = await request('hola', { id: p.id, name: Q.wire.cleanName(app.save.name), perfil: p.record, firma: p.sig });
    if (!reply.ok) return false;
    keepProfile(reply);
    state.rooms = reply.salas || [];
    state.ready = true;
    waiting.splice(0).forEach((done) => done(true));
    hooks.change();
    return true;
  }

  function connect() {
    if (socket || !available()) return;
    socket = window.io();
    socket.on('connect', async () => {
      state.connected = true;
      if (!(await hello()) || !state.code) return;
      // Estábamos en una sala: volver a entrar.
      const reply = await request('unir', { code: state.code, look: look() });
      if (reply.error) { forget(); hooks.left(reply.error); }
    });
    socket.on('disconnect', () => {
      state.connected = state.ready = false;
      state.ping = null;
      hooks.change();
    });
    socket.on('salas', (list) => { state.rooms = list; hooks.change(); });
    socket.on('sala', (room) => {
      if (!state.code || room.code !== state.code) return;
      state.room = room;
      hooks.change();
    });
    socket.on('historial', (list) => { state.chat = list.slice(); });
    socket.on('chat', (m) => { state.chat.push(m); if (state.chat.length > 50) state.chat.shift(); hooks.chat(m); });
    socket.on('inicio', (msg) => { if (state.code) hooks.start(msg); });
    socket.on('f', (data) => hooks.frame(data));
    socket.on('d', (msg) => hooks.delta(msg));
    socket.on('fin', (msg) => { keepProfile(msg); hooks.over(msg); });
    socket.on('abortada', (why) => hooks.notice(why));
    setInterval(async () => {
      if (!socket.connected || !state.code) return;
      const at = performance.now();
      const reply = await request('latido');
      if (reply.ok) state.ping = Math.round(performance.now() - at);
    }, 3000);
  }

  /** Espera a estar conectado. Un servidor gratuito dormido tarda en despertar. */
  function ready() {
    connect();
    if (state.ready) return hello();
    if (!socket) return Promise.resolve(false);
    return new Promise((resolve) => {
      waiting.push(resolve);
      setTimeout(() => resolve(state.ready), 70000);
    });
  }

  function forget() {
    state.room = null; state.code = ''; state.chat = [];
    if (location.search) history.replaceState(null, '', location.pathname);
  }

  async function enter(event, data) {
    if (!(await ready())) return 'No hay conexión con el servidor. Prueba otra vez en un minuto.';
    // Se apunta el código antes de que lleguen los avisos de la sala.
    state.code = data.code || 'pendiente';
    const listen = (room) => { if (state.code === 'pendiente') { state.code = room.code; state.room = room; } };
    socket.on('sala', listen);
    const reply = await request(event, data);
    socket.off('sala', listen);
    if (reply.error) { forget(); hooks.change(); return reply.error; }
    state.code = reply.code;
    history.replaceState(null, '', `${location.pathname}?sala=${reply.code}`);
    hooks.change();
    return '';
  }
  const create = (isPublic) => enter('crear', { public: isPublic, look: look() });
  function join(code) {
    const m = /(?:BR)?[-\s]?(\d{4})\s*$/i.exec(String(code || '').trim());
    if (!m) return Promise.resolve('El código tiene la forma BR-1234.');
    return enter('unir', { code: `BR-${m[1]}`, look: look() });
  }
  function leave() {
    if (!state.code) return;
    forget();
    request('salir');
  }

  Q.online = {
    state, available, connect, create, join, leave,
    init(a) { app = a; },
    on(h) { hooks = Object.assign(hooks, h); },
    get connected() { return state.connected; },
    rename() { if (state.ready) hello(); },
    settings: (change) => request('ajustes', change),
    start: () => request('iniciar'),
    chat: (text) => request('chat', text),
    pick: (id) => request('pick', id),
    async top() { if (!(await ready())) return { error: 'No hay conexión con el servidor.' }; return request('top'); },
    // Los controles viejos no sirven: si no se pueden mandar ya, se descartan.
    input(data) { if (socket && socket.connected) socket.volatile.emit('in', data); },
    link: () => `${location.origin}${location.pathname}?sala=${state.code}`,
  };
})(window.Q);
