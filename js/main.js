/* Arranque, bucle, cámara, efectos de la partida y marcador. */
(function (Q) {
  'use strict';
  const { art, fx, audio, ui, wire, label, clamp, lerp } = Q;
  const { TILT, C, INK } = art;
  const canvas = document.getElementById('game');
  const g = canvas.getContext('2d');
  const STEP = 1 / 60;

  const memory = new Map();
  const storage = (() => {
    try { localStorage.setItem('quine:test', '1'); localStorage.removeItem('quine:test'); return localStorage; }
    catch (e) { return { getItem: (k) => (memory.has(k) ? memory.get(k) : null), setItem: (k, v) => memory.set(k, v) }; }
  })();

  let save = Q.load(storage);
  let screen = 'menu';     // menu | count | play | choose | pause | over
  let match = null, arena = null;
  let view = { w: 1, h: 1, dpr: 1 };
  const cam = { x: 0, y: 0, z: 0.5 };
  const mouse = { x: 0, y: 0, left: false, right: false, space: false, click: false, keys: new Set() };
  let clock = 0, last = performance.now(), acc = 0;
  let shake = 0, slow = 0, flash = 0, flashColor = '255,46,136';
  let feed = [], banner = null, count = 0, overTimer = 0, tips = null, warnedOutside = 0, combo = 0, comboTime = 0;
  let online = false;      // la partida en pantalla la calcula el servidor
  let overlay = null;      // menú abierto en una partida en línea
  let shown = '';          // cartas de mejora a la vista
  let matchNo = 0, dashes = 0, sendClock = 0;
  const intent = { dx: 0, dy: 0, brace: false };

  const today = () => { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
  const seed = () => (Math.random() * 1e9) | 0;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    view = { w: window.innerWidth, h: window.innerHeight, dpr };
    canvas.width = Math.round(view.w * dpr); canvas.height = Math.round(view.h * dpr);
  }
  window.addEventListener('resize', resize);

  /* ---------- flujo ---------- */
  function stage(next, arenaSeed) {
    match = next;
    arena = art.paintArena(match.radius, arenaSeed);
    fx.clear(); feed = []; banner = null; slow = 0; shake = 0; flash = 0;
  }
  const newMatch = (opts) => stage(Q.createMatch(opts), opts.seed);
  function demo() {
    newMatch({ mode: 'clasico', seed: seed(), trophies: 600 });
    cam.x = 0; cam.y = 0;
  }
  function release() {
    mouse.left = mouse.right = mouse.space = mouse.click = false; mouse.keys.clear();
    intent.dx = intent.dy = 0; intent.brace = false;
  }
  /** Cuenta atrás y a jugar; sirve igual solo o en línea. */
  function begin(late) {
    ui.clear();
    overlay = null; shown = ''; acc = 0;
    cam.x = match.player.x; cam.y = match.player.y; cam.z = zoomFor() * 0.7;
    screen = late ? 'play' : 'count'; count = 3.2; overTimer = 0; combo = 0;
    release();
    mouse.x = view.w / 2; mouse.y = view.h / 2;
    tips = save.practised ? null : { i: 0, t: 0 };
    document.body.classList.add('playing');
    audio.playing = true; audio.step = 0;
    if (!late) audio.play('count');
  }
  function toMenu() {
    online = false; overlay = null; shown = ''; overTimer = 0;
    screen = 'menu'; audio.playing = !!audio.ctx; audio.intensity = 0;
    document.body.classList.remove('playing');
    demo();
  }
  const app = {
    get save() { return save; },
    today,
    persist() { Q.persist(storage, save); },
    applySettings() { audio.apply(save.settings); },
    // El perfil en línea no se borra: es tu lugar en el Top Mundial.
    reset() { const { name, profile } = save; save = Object.assign(Q.newSave(), { name, profile }); this.persist(); this.applySettings(); },
    play() {
      if (Q.online.state.code) return;
      audio.unlock(); audio.apply(save.settings);
      online = false;
      const player = Object.assign(Q.loadout(save), { name: wire.cleanName(save.name) });
      newMatch({ mode: save.mode, seed: seed(), trophies: save.trophies, player });
      begin();
    },
    toLobby() { toMenu(); if (Q.online.state.room) ui.lobby(); else ui.rooms(); },
    pick(id) {
      const p = match.player;
      if (online) {
        if (!p.pending || !p.pending.includes(id)) return;
        Q.online.pick(id);
        ui.clear();
      } else if (!Q.chooseUpgrade(match, id)) return;
      audio.play('pick');
      const u = Q.UPGRADES.find((x) => x.id === id);
      fx.text(p.x, p.y, u.name, C.verde, 36, 130);
      fx.ring(p.x, p.y, C.verde, 150, 0.6);
      if (online) return;
      if (match.pending) ui.choose(match.pending, match);
      else { ui.clear(); screen = 'play'; document.body.classList.add('playing'); }
    },
    pause() {
      if (screen !== 'play' && screen !== 'count') return;
      release();
      document.body.classList.remove('playing');
      // En línea no se puede parar el mundo: solo se abre un menú.
      if (online) { overlay = 'menu'; ui.matchMenu(); return; }
      app.resumeTo = screen; screen = 'pause';
      audio.playing = false; ui.pause();
    },
    resume() {
      ui.clear(); document.body.classList.add('playing');
      if (online) { overlay = null; shown = ''; return; }
      screen = app.resumeTo || 'play'; audio.playing = true;
    },
    quit() {
      Q.online.leave();
      toMenu(); ui.home();
    },
  };

  function endMatch() {
    screen = 'over';
    document.body.classList.remove('playing');
    const r = match.result;
    overlay = null; shown = ''; overTimer = 0;
    save.practised = true;
    const gain = Q.reward(save, r, today());
    app.persist();
    audio.intensity = 0;
    audio.play(r.win ? 'win' : 'lose');
    ui.results(r, gain);
  }

  /* ---------- en línea ---------- */
  /** El resultado que manda el servidor, con los campos que usa el juego. */
  function cleanResult(raw) {
    const r = { mode: Q.MODES[raw && raw.mode] ? raw.mode : 'clasico', win: !!(raw && raw.win), friendly: true };
    for (const k of ['place', 'total', 'kills', 'level', 'hits', 'parries', 'canicas', 'chapas', 'pickups', 'damage', 'time', 'bossDamage']) {
      r[k] = clamp(Number(raw && raw[k]) || 0, 0, 100000);
    }
    r.place = Math.max(1, r.place); r.total = Math.max(2, r.total);
    return r;
  }
  Q.online.on({
    change() {
      const room = Q.online.state.room;
      if (screen === 'menu') {
        if (room && ['home', 'rooms', 'gate', 'lobby'].includes(ui.current)) ui.lobby();
        else if (!room && ui.current === 'lobby') ui.rooms();
        else ui.refresh();
      } else if (online && screen !== 'over' && !match.over && room && !room.playing) app.toLobby();
    },
    chat(message) { ui.chatLine(message); },
    start(msg) {
      if (overTimer > 0 && match.result && screen !== 'over') endMatch();
      stage(wire.mirror(msg.start, msg.you), msg.start.seed);
      if (!match.player) return toMenu();
      online = true; matchNo = msg.m; dashes = 0; sendClock = 0;
      audio.unlock(); audio.apply(save.settings);
      begin(msg.late);
    },
    frame(data) { if (online && !match.over) wire.applyFrame(match, data); },
    delta(msg) {
      if (!online || screen === 'over') return;
      wire.applyChanges(match, msg.d);
      for (const e of wire.unpackEvents(match, msg.ev || [])) react(e);
    },
    over(msg) {
      if (!online || match.over || msg.m !== matchNo) return;
      match.over = true;
      match.result = Object.assign(cleanResult(msg.result), { world: { coins: Number(msg.coins) || 0, points: Number(msg.points) || 0 } });
      react({ type: 'over', win: match.result.win });
    },
    left(why) {
      if (overTimer > 0 && match.result) endMatch();
      toMenu(); ui.rooms(); ui.toast(why);
    },
    notice(text) { ui.toast(text); },
  });

  /* ---------- avisos de la partida ---------- */
  function announce(text, color, sub) { banner = { text, color, sub, t: 0 }; }

  // Volumen y efectos según la distancia a la cámara.
  const near = (x, y) => clamp(1.15 - Math.hypot(x - cam.x, y - cam.y) / 900, 0, 1);
  const jolt = (v) => { if (screen === 'play') shake = Math.max(shake, v); };

  function react(e) {
    const p = match.player;
    const quiet = screen === 'menu';
    const snd = (name, vol) => { if (!quiet) audio.play(name, vol); };
    if (e.type === 'bump') {
      const mine = e.top === p || e.other === p;
      const v = near(e.x, e.y) * (mine ? 1 : 0.45);
      snd('bump', v);
      fx.sparks(e.x, e.y, 3 + Math.min(10, e.force / 60), C.amarillo, 220 + e.force * 0.4);
      if (mine) jolt(2 + e.force / 130);
    } else if (e.type === 'clash') {
      const mine = e.top === p || e.other === p;
      snd('clash', near(e.x, e.y) * (mine ? 1 : 0.5));
      fx.pow(e.x, e.y, 34 + e.amount * 2.2, e.top === p ? C.amarillo : e.other === p ? C.fucsia : C.naranja);
      fx.burst(e.x, e.y, 14, art.skin(e.other.trompo).colors, 320, 'square', 8);
      if (e.top === p) {
        combo = clock - comboTime < 3.5 ? combo + 1 : 1; comboTime = clock;
        fx.text(e.x, e.y, combo > 1 ? `¡QUIÑE ×${combo}!` : '¡QUIÑE!', C.amarillo, 34 + Math.min(combo, 5) * 6);
        jolt(12); slow = Math.max(slow, 0.09);
      } else if (e.other === p) { jolt(14); flash = 0.35; flashColor = '255,46,136'; }
      if (!quiet && e.other !== p && Math.random() < 0.08) fx.bubble(e.other, Q.TAUNTS.hurt[(Math.random() * Q.TAUNTS.hurt.length) | 0]);
    } else if (e.type === 'damage') {
      if (e.amount >= 2.5 && (e.top === p || e.by === p)) fx.text(e.top.x + (Math.random() - 0.5) * 40, e.top.y, String(Math.round(e.amount)), e.top === p ? '#ff7aa8' : '#fff', 20 + Math.min(26, e.amount), 60);
    } else if (e.type === 'parry') {
      snd('parry', near(e.x, e.y));
      fx.pow(e.x, e.y, 80, C.celeste); fx.ring(e.x, e.y, '#fff', 190, 0.5, 18); fx.sparks(e.x, e.y, 26, C.celeste, 620);
      fx.text(e.x, e.y, '¡PARADA!', C.celeste, e.top === p || e.from === p ? 58 : 32, 110);
      if (e.top === p) { slow = 0.5; jolt(16); flash = 0.3; flashColor = '35,216,255'; }
      else if (e.from === p) jolt(16);
    } else if (e.type === 'dash') {
      snd('dash', near(e.top.x, e.top.y) * (e.top === p ? 1 : 0.35));
      fx.dust(e.top.x, e.top.y, 9);
    } else if (e.type === 'brace') {
      snd('brace', e.top === p ? 1 : 0); fx.ring(e.top.x, e.top.y, '#fff', e.top.r * 2.4, 0.3, 8);
    } else if (e.type === 'out') {
      const t = e.top, colors = art.skin(t.trompo).colors;
      snd('out', near(t.x, t.y));
      fx.burst(t.x, t.y, t.boss ? 140 : 40, colors, t.boss ? 700 : 430, 'square', t.boss ? 16 : 10);
      fx.ring(t.x, t.y, colors[0], t.boss ? 420 : 170, 0.7, 16); fx.pow(t.x, t.y, t.boss ? 220 : 76);
      const who = e.killer ? e.killer.name : e.cause === 'borde' ? 'La mesa' : e.cause === 'fuera' ? 'La tiza' : null;
      let line = who ? `${who} sacó a ${t.name}` : `${t.name} dejó de girar`;
      if (e.killer && e.killer === p) line = `Sacaste a ${t.name}`;
      else if (t === p) line = who ? `${who} te sacó` : 'Dejaste de girar';
      feed.unshift({ text: line, mine: e.killer === p || t === p, t: 0 });
      feed.length = Math.min(feed.length, 5);
      if (p && e.killer === p) {
        snd('kill'); jolt(20); slow = 0.45;
        const names = ['¡FUERA!', '¡DOBLETE!', '¡TRIPLETE!', '¡IMPARABLE!', '¡ABUSIVO!', '¡LEYENDA!'];
        announce(names[clamp(p.kills - 1, 0, names.length - 1)], C.amarillo, e.first ? `Primera sangre: ${t.name}` : `Sacaste a ${t.name}`);
        fx.burst(p.x, p.y, 40, [C.fucsia, C.amarillo, C.celeste, C.verde], 480, 'square', 9);
      }
      if (t === p) { jolt(26); flash = 0.7; flashColor = '255,46,136'; slow = 0.8; announce(e.cause === 'borde' ? '¡TE CAÍSTE!' : '¡QUIÑADO!', C.fucsia); }
      else if (!quiet) {
        if (e.killer && e.killer !== p && Math.random() < 0.55) fx.bubble(e.killer, Q.TAUNTS.kill[(Math.random() * Q.TAUNTS.kill.length) | 0]);
        if (p && p.alive && match.alive === 2) { announce('¡MANO A MANO!', C.celeste, 'Quedan dos'); audio.play('warn'); }
        else if (p && p.alive && match.alive === 5 && match.mode !== 'mostro') announce('QUEDAN 5', C.verde);
      }
    } else if (e.type === 'level') {
      if (e.top === p) { snd('level'); fx.ring(p.x, p.y, C.amarillo, 190, 0.6, 14); }
      else fx.ring(e.top.x, e.top.y, C.verde, e.top.r * 2.5, 0.35, 6);
    } else if (e.type === 'pickup') {
      if (e.top !== p) return;
      snd(e.kind);
      if (e.kind === 'chapa') fx.text(e.x, e.y, '+1', C.amarillo, 22, 40);
      if (e.kind === 'pila') { fx.text(p.x, p.y, '+GIRO', C.verde, 30); fx.ring(p.x, p.y, C.verde, 100); }
      if (e.prize) announce({ aji: '¡AJÍ!', escudo: '¡ESCUDO!', iman: '¡IMÁN!', chancla: '¡CHANCLA VA!' }[e.prize], C.verde, { aji: 'Más velocidad', escudo: 'Nada te hace daño un momento', iman: 'Todo viene hacia ti', chancla: 'Para tu rival más cercano' }[e.prize]);
    } else if (e.type === 'warn') {
      if (e.kind === 'chancla') { const mine = e.top === p; snd('warn', mine ? 1 : 0.35); if (mine) announce('¡LA CHANCLA!', C.naranja, 'Sal del círculo'); }
      else if (e.kind === 'canicon') { snd('warn', 0.8); announce('¡CANICÓN!', C.celeste, 'Quítate de la franja'); }
      else { snd('caja', 0.7); announce('¡LLUVIA DE CHAPAS!', C.amarillo); }
    } else if (e.type === 'slam') {
      snd('slam', Math.max(0.15, near(e.x, e.y)));
      fx.ring(e.x, e.y, C.amarillo, e.r * 1.5, 0.55, 22); fx.dust(e.x, e.y, 34); fx.pow(e.x, e.y, 110, C.naranja);
      fx.text(e.x, e.y, '¡PLAF!', C.amarillo, 64, 150);
      jolt(24 * near(e.x, e.y));
    } else if (e.type === 'spring') {
      snd('spring', near(e.x, e.y) * (e.top === p ? 1 : 0.4)); fx.ring(e.x, e.y, C.celeste, 110, 0.35);
    } else if (e.type === 'wall') {
      fx.dust(e.x, e.y, 6, 'rgba(255,150,100,'); if (e.top === p) { snd('bump'); jolt(8); }
    } else if (e.type === 'wave') {
      fx.ring(e.x, e.y, C.fucsia, e.r * 1.15, 0.4, 20);
    } else if (e.type === 'bolt') {
      fx.bolt(e.from, e.to); fx.sparks(e.to.x, e.to.y, 10, C.celeste, 300);
    } else if (e.type === 'closing') {
      if (!quiet) { announce('SE CIERRA LA TIZA', C.amarillo); audio.play('warn', 0.6); }
    } else if (e.type === 'over') {
      if (quiet) return;
      overTimer = e.win ? 2.6 : 1.7;
      if (e.win) {
        announce('¡CAMPEÓN!', C.amarillo, 'El último en pie');
        for (let i = 0; i < 6; i++) fx.burst(p.x + (Math.random() - 0.5) * 400, p.y + (Math.random() - 0.5) * 300, 40, [C.fucsia, C.amarillo, C.celeste, C.verde], 420, 'square', 11);
      }
    }
  }

  /* ---------- bucle de juego ---------- */
  /** Lo que pide la persona sentada aquí: hacia dónde ir, parar y quiñar. */
  function readInput() {
    const p = match.player;
    intent.dx = intent.dy = 0; intent.brace = false;
    const click = mouse.click;
    mouse.click = false;
    if (overlay || document.hidden) return false;
    const k = mouse.keys;
    const kx = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    const ky = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0);
    if (kx || ky) { intent.dx = kx; intent.dy = ky; }
    else {
      const sx = view.w / 2 + (p.x - cam.x) * cam.z, sy = view.h / 2 + (p.y - cam.y) * TILT * cam.z;
      const mx = (mouse.x - sx) / cam.z, my = (mouse.y - sy) / cam.z / TILT;
      const d = Math.hypot(mx, my);
      if (d > 12) { const m = Math.min(1, d / 150); intent.dx = (mx / d) * m; intent.dy = (my / d) * m; }
    }
    intent.brace = mouse.right || mouse.space;
    return click;
  }
  function drive() {
    const p = match.player;
    if (p.brain) return; // en las pruebas automáticas maneja un bot
    const dash = readInput();
    Object.assign(p.input, intent);
    if (dash) p.input.dash = true;
  }
  function tick(dt) {
    const alive = screen === 'play' && match.player && match.player.alive;
    if (alive) drive();
    if (screen === 'play' || screen === 'menu' || screen === 'over') {
      Q.step(match, dt);
      const events = match.events;
      match.events = [];
      for (const e of events) react(e);
    }
    if (screen === 'play' && !online && match.pending) {
      screen = 'choose';
      mouse.left = mouse.right = mouse.space = false;
      document.body.classList.remove('playing');
      ui.choose(match.pending, match);
    }
    if (screen === 'menu' && (match.over || match.alive <= 2 || match.t > 80)) demo();
  }

  /** En línea el navegador no calcula la partida: la dibuja y manda órdenes. */
  function follow(dt) {
    wire.advance(match, dt);
    if (screen !== 'play' || match.over) return;
    const dash = match.player.alive && readInput();
    if (match.player.brain) return;
    if (dash) dashes++;
    Object.assign(match.player.input, intent);
    sendClock += dt;
    if (dash || sendClock >= 1 / 30) {
      sendClock = 0;
      sendInput();
    }
  }
  function sendInput() {
    Q.online.input([matchNo, Math.round(intent.dx * 100) / 100, Math.round(intent.dy * 100) / 100, intent.brace ? 1 : 0, dashes]);
  }

  /** En línea las cartas de mejora aparecen sin detener la partida. */
  function liveCards() {
    if (!online || screen !== 'play' || overlay) return;
    const p = match.player;
    const key = p.alive && p.pending && !match.over ? `${p.pending.join()}|${Object.values(p.up).reduce((a, b) => a + b, 0)}` : '';
    if (key === shown) return;
    shown = key;
    if (key) ui.liveChoose(p.pending, match); else ui.clear();
  }

  const zoomFor = () => {
    const base = Math.min(view.w / 1200, view.h / 730);
    if (screen === 'menu') return Math.min(view.w, view.h / TILT) / 1900;
    if (match.mode === 'duelo') {
      // En el mano a mano la cámara se acerca o se aleja según la distancia entre los dos.
      const [a, b] = match.tops;
      return Math.min(base * 1.18, view.w / (Math.abs(a.x - b.x) + 520), view.h / (Math.abs(a.y - b.y) * TILT + 420));
    }
    return base * (match.mode === 'mostro' ? 0.88 : 1);
  };
  function moveCamera(dt) {
    let tx = 0, ty = 0;
    if (screen !== 'menu') {
      let focus = match.player;
      if (!focus.alive) focus = (focus.lastBy && focus.lastBy.alive && focus.lastBy) || match.tops.find((t) => t.alive) || focus;
      tx = focus.x + clamp(focus.vx * 0.18, -90, 90); ty = focus.y + clamp(focus.vy * 0.18, -70, 70);
      if (match.mode === 'duelo') { const [a, b] = match.tops; tx = (a.x + b.x) / 2; ty = (a.y + b.y) / 2; }
    }
    const k = 1 - Math.pow(0.004, dt);
    cam.x = lerp(cam.x, tx, k); cam.y = lerp(cam.y, ty, k);
    cam.z = lerp(cam.z, zoomFor(), 1 - Math.pow(0.03, dt));
  }

  /* ---------- dibujo ---------- */
  function drawBackdrop() {
    g.fillStyle = INK; g.fillRect(0, 0, view.w, view.h);
    g.save(); g.translate(view.w / 2 - cam.x * cam.z * 0.25, view.h / 2 - cam.y * cam.z * 0.2);
    const reach = Math.hypot(view.w, view.h);
    g.fillStyle = 'rgba(122,31,140,.28)';
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * 6.2832 + clock * 0.03;
      g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, reach, a, a + 0.17); g.fill();
    }
    g.restore();
  }

  function drawRing() {
    const r = match.ring;
    g.save(); g.scale(1, TILT);
    g.beginPath(); g.arc(0, 0, match.radius + 55, 0, 6.2832); g.arc(r.x, r.y, r.r, 0, 6.2832, true);
    g.fillStyle = `rgba(255,20,90,${0.2 + 0.05 * Math.sin(clock * 5)})`; g.fill('evenodd');
    g.beginPath(); g.arc(r.x, r.y, r.r, 0, 6.2832);
    g.strokeStyle = INK; g.lineWidth = 16; g.stroke();
    g.strokeStyle = C.amarillo; g.lineWidth = 8; g.setLineDash([44, 18]); g.lineDashOffset = -clock * 60; g.stroke();
    if (match.nextRing && !match.nextRing.moving) {
      const n = match.nextRing;
      g.beginPath(); g.arc(n.x, n.y, n.r, 0, 6.2832); g.strokeStyle = 'rgba(255,255,255,.65)'; g.lineWidth = 5; g.setLineDash([10, 22]); g.lineDashOffset = 0; g.stroke();
    }
    g.restore();
  }

  function groundMarks(t) {
    const y = t.y * TILT, k = clamp(t.spin / t.maxSpin, 0, 1);
    g.save(); g.translate(t.x, y);
    g.fillStyle = 'rgba(10,0,20,.42)'; g.beginPath(); g.ellipse(7, 4, t.r * 1.05, t.r * 0.5, 0, 0, 6.29); g.fill();
    if (t.human && t !== match.player && screen !== 'menu') {
      g.strokeStyle = C.celeste; g.lineWidth = 5;
      g.beginPath(); g.ellipse(0, 0, t.r * 1.55, t.r * 1.55 * TILT, 0, 0, 6.29); g.stroke();
    }
    if (t === match.player) {
      g.strokeStyle = C.amarillo; g.lineWidth = 5; g.setLineDash([16, 10]); g.lineDashOffset = -clock * 40;
      g.beginPath(); g.ellipse(0, 0, t.r * 1.55, t.r * 1.55 * TILT, 0, 0, 6.29); g.stroke(); g.setLineDash([]);
      const l = Math.hypot(t.input.dx, t.input.dy);
      if (l > 0.1 && screen === 'play') {
        const a = Math.atan2(t.input.dy * TILT, t.input.dx), d = t.r * 1.9 + 14;
        g.translate(Math.cos(a) * d, Math.sin(a) * d * 0.85); g.rotate(a);
        g.fillStyle = t.dashCharges ? C.amarillo : 'rgba(255,255,255,.4)'; g.strokeStyle = INK; g.lineWidth = 3;
        g.beginPath(); g.moveTo(16, 0); g.lineTo(-5, -12); g.lineTo(-1, 0); g.lineTo(-5, 12); g.closePath(); g.stroke(); g.fill();
        g.rotate(-a); g.translate(-Math.cos(a) * d, -Math.sin(a) * d * 0.85);
      }
    }
    // marcas de giro sobre la mesa
    g.strokeStyle = `rgba(255,255,255,${0.15 + 0.35 * k})`; g.lineWidth = 3;
    for (let i = 0; i < 3; i++) { const a = t.angle * 0.8 + i * 2.1; g.beginPath(); g.ellipse(0, 0, t.r * 1.2, t.r * 0.62, 0, a, a + 0.8); g.stroke(); }
    if (t.brace) {
      g.strokeStyle = C.celeste; g.lineWidth = 8; g.beginPath(); g.ellipse(0, 0, t.r * 1.9, t.r * 1.9 * TILT, 0, 0, 6.29); g.stroke();
      g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.ellipse(0, 0, t.r * 2.15, t.r * 2.15 * TILT, 0, 0, 6.29); g.stroke();
    }
    g.restore();
  }

  function drawTop(t) {
    const k = clamp(t.spin / t.maxSpin, 0, 1);
    const wob = Math.sin(t.angle * 0.35) * (0.05 + Math.pow(1 - k, 2) * 0.38);
    const mood = t.stun > 0.14 ? 'hurt' : t.brace ? 'brace' : t.dash > 0 ? 'angry' : k < 0.2 ? 'dizzy' : t.boss ? 'angry' : '';
    g.save(); g.translate(t.x, t.y * TILT);
    if (t.dash > 0) {
      const sp = Math.hypot(t.vx, t.vy) || 1;
      g.strokeStyle = art.skin(t.trompo).colors[1]; g.lineCap = 'round';
      for (const [off, w] of [[-0.8, 7], [0, 12], [0.8, 7]]) {
        const ox = (-t.vy / sp) * off * t.r, oy = (t.vx / sp) * off * t.r * TILT - t.r;
        g.globalAlpha = 0.75; g.lineWidth = w; g.beginPath(); g.moveTo(ox, oy); g.lineTo(ox - (t.vx / sp) * 95, oy - (t.vy / sp) * 95 * TILT); g.stroke();
      }
      g.globalAlpha = 1;
    }
    art.trompo(g, { r: t.r, trompo: t.trompo, cara: t.cara, angle: t.angle, lean: wob + clamp(t.vx / 2200, -0.28, 0.28), mood, lookX: t.vx / 200, lookY: t.vy / 200 });
    if (t.shield > 0) { g.strokeStyle = C.verde; g.lineWidth = 5; g.globalAlpha = 0.6 + 0.3 * Math.sin(clock * 14); g.beginPath(); g.ellipse(0, -t.r, t.r * 1.6, t.r * 1.55, 0, 0, 6.29); g.stroke(); g.globalAlpha = 1; }
    g.restore();
    const n = (t.up.orbita || 0) ? t.up.orbita + 1 : 0;
    for (let i = 0; i < n; i++) {
      const a = t.orbit + (i / n) * 6.283, x = t.x + Math.cos(a) * (t.r + 42), y = (t.y + Math.sin(a) * (t.r + 42)) * TILT - 18;
      g.fillStyle = C.celeste; g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 10, 0, 6.29); g.stroke(); g.fill();
    }
  }

  function nameTag(t) {
    if (!t.alive || screen === 'menu') return;
    const x = t.x, y = t.y * TILT - t.r * 2.55 - 14, w = t.boss ? 170 : 62, k = clamp(t.spin / t.maxSpin, 0, 1);
    const mine = t === match.player;
    label(g, `${t.name}  ${!mine && t.level > 1 ? t.level : ''}`.trim(), x, y - 14, t.boss ? 34 : mine || t.human ? 23 : 19, mine ? C.amarillo : t.boss ? C.fucsia : t.human ? C.celeste : '#fff');
    g.fillStyle = INK; g.fillRect(x - w / 2 - 3, y - 3, w + 6, 13);
    g.fillStyle = k > 0.5 ? C.verde : k > 0.25 ? C.amarillo : C.fucsia; g.fillRect(x - w / 2, y, w * k, 7);
  }

  function drawWorld() {
    const z = cam.z * view.dpr;
    const sx = save.settings.shake && shake > 0.3 ? (Math.random() - 0.5) * shake : 0;
    const sy = save.settings.shake && shake > 0.3 ? (Math.random() - 0.5) * shake : 0;
    g.setTransform(z, 0, 0, z, (view.w / 2 + sx) * view.dpr - cam.x * z, (view.h / 2 + sy) * view.dpr - cam.y * TILT * z);
    // grosor de la mesa
    g.fillStyle = '#0a0112'; g.beginPath(); g.ellipse(0, 70 * 1, match.radius + 108, (match.radius + 108) * TILT, 0, 0, 6.29); g.fill();
    g.fillStyle = '#7a1f5c'; g.beginPath(); g.ellipse(0, 34, match.radius + 108, (match.radius + 108) * TILT, 0, 0, 6.29); g.fill();
    g.drawImage(arena.canvas, -arena.size / 2, (-arena.size / 2) * TILT, arena.size, arena.size * TILT);
    drawRing();
    for (const h of match.hazards) art.hazardGround(g, h, clock);
    for (const f of match.fires) {
      g.save(); g.translate(f.x, f.y * TILT); const a = Math.min(1, f.life);
      g.globalAlpha = a * 0.85;
      for (const [s, color] of [[1, '#ff3300'], [0.65, C.naranja], [0.32, C.amarillo]]) {
        const lick = 1 + 0.25 * Math.sin(clock * 18 + f.x + s * 9);
        g.fillStyle = color; g.beginPath(); g.moveTo(-f.r * s, 0); g.quadraticCurveTo(-f.r * s * 0.7, -f.r * s, 0, -f.r * 1.7 * s * lick); g.quadraticCurveTo(f.r * s * 0.7, -f.r * s, f.r * s, 0); g.quadraticCurveTo(0, f.r * 0.6 * s, -f.r * s, 0); g.fill();
      }
      g.restore();
    }
    fx.draw(g, false);
    const halfW = view.w / 2 / cam.z + 140, halfH = view.h / 2 / cam.z + 260;
    const seen = (o) => Math.abs(o.x - cam.x) < halfW && Math.abs((o.y - cam.y) * TILT) < halfH;
    for (const t of match.tops) if (t.alive && seen(t)) groundMarks(t);
    const objects = [];
    for (const o of match.blocks) if (seen(o)) objects.push([o.y, () => art.block(g, o, clock)]);
    for (const p of match.pickups) if (seen(p)) objects.push([p.y, () => art.pickup(g, p, clock)]);
    for (const t of match.tops) if (t.alive && seen(t)) objects.push([t.y, () => drawTop(t)]);
    objects.sort((a, b) => a[0] - b[0]);
    for (const o of objects) o[1]();
    for (const t of match.tops) if (seen(t)) nameTag(t);
    for (const h of match.hazards) art.hazardAir(g, h, clock);
    fx.draw(g, true);
  }

  function meter(x, y, radius, value, color, text, sub, active) {
    g.save(); g.translate(x, y);
    g.fillStyle = active ? color : 'rgba(20,4,31,.85)'; g.beginPath(); g.arc(0, 0, radius, 0, 6.29); g.fill();
    g.lineWidth = 9; g.strokeStyle = INK; g.stroke();
    g.lineWidth = 6; g.strokeStyle = color; g.beginPath(); g.arc(0, 0, radius - 6, -1.571, -1.571 + 6.2832 * clamp(value, 0, 1)); g.stroke();
    if (active) { g.font = `${radius * 0.5}px Anton, Impact, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = INK; g.fillText(text, 0, -4); }
    else label(g, text, 0, -3, radius * 0.46, '#fff');
    g.font = '12px "Archivo Black", sans-serif'; g.textAlign = 'center'; g.fillStyle = active ? INK : '#cdb6ee'; g.fillText(sub, 0, radius * 0.45);
    g.restore();
  }

  const TIPS = [
    'Tu trompo sigue al ratón. Junta canicas para subir de nivel.',
    'Clic izquierdo: ¡quiñe! Embiste a otro para quitarle giro o sacarlo de la mesa.',
    'Clic derecho o Espacio: plántate justo cuando te embistan y harás una parada.',
    'Quédate dentro de la tiza amarilla. La barra de abajo es tu giro: es tu vida.',
  ];

  function drawHud(dt) {
    const k = clamp(Math.min(view.w / 1280, view.h / 720), 0.65, 1.5);
    g.setTransform(view.dpr * k, 0, 0, view.dpr * k, 0, 0);
    const W = view.w / k, H = view.h / k, p = match.player;

    if (match.mode === 'mostro') {
      const boss = match.tops.find((t) => t.boss), bw = Math.min(520, W * 0.45);
      label(g, 'EL MOSTRO', W / 2, 28, 30, C.fucsia);
      g.fillStyle = INK; g.fillRect(W / 2 - bw / 2 - 4, 44, bw + 8, 24); g.fillStyle = C.fucsia; g.fillRect(W / 2 - bw / 2, 48, bw * clamp(boss.spin / boss.maxSpin, 0, 1), 16);
    } else {
      label(g, `QUEDAN ${match.alive}`, W / 2, 36, 40, C.amarillo);
    }
    label(g, `Sacados ${p.kills}`, 24, 34, 32, '#fff', 'left');
    g.fillStyle = C.naranja; g.strokeStyle = INK; g.lineWidth = 4; art.star(g, 40, 80, 14, 16, 13, 0); g.stroke(); g.fill();
    label(g, String(match.tally.chapas), 64, 82, 30, C.amarillo, 'left');

    if (online && Q.online.state.ping !== null) label(g, `Ping ${Q.online.state.ping} ms`, 24, 118, 18, Q.online.state.ping > 200 ? C.fucsia : '#cdb6ee', 'left');
    if (online && !Q.online.connected) label(g, 'Reconectando…', W / 2, H * 0.5, 44, C.fucsia);
    if (online && !p.alive) label(g, 'Estás mirando. Esc para salir.', W / 2, H - 100, 26, C.celeste);

    // mapa
    const mr = 74, mx = W - mr - 20, my = mr + 20, sc = mr / (match.radius + 55);
    g.fillStyle = 'rgba(20,4,31,.82)'; g.beginPath(); g.arc(mx, my, mr + 5, 0, 6.29); g.fill(); g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke();
    g.strokeStyle = C.amarillo; g.beginPath(); g.arc(mx + match.ring.x * sc, my + match.ring.y * sc, match.ring.r * sc, 0, 6.29); g.stroke();
    for (const h of match.hazards) if (h.kind === 'chancla') { g.fillStyle = C.naranja; g.beginPath(); g.arc(mx + h.x * sc, my + h.y * sc, h.r * sc, 0, 6.29); g.fill(); }
    for (const t of match.tops) {
      if (!t.alive) continue;
      const me = t === p;
      g.fillStyle = me ? C.verde : t.boss ? C.fucsia : t.human ? C.celeste : '#fff';
      g.beginPath(); g.arc(mx + t.x * sc, my + t.y * sc, me || (t.human && !t.boss) ? 4.5 : t.boss ? 7 : 2.8, 0, 6.29); g.fill();
    }
    let fy = my + mr + 30;
    for (const f of feed) {
      f.t += dt;
      if (f.t > 5) continue;
      g.globalAlpha = Math.min(1, 5 - f.t);
      label(g, f.text, W - 18, fy, 18, f.mine ? C.amarillo : '#fff', 'right');
      fy += 26; g.globalAlpha = 1;
    }

    // giro, quiñe y parada
    const bw = Math.min(430, W * 0.36), bx = W / 2 - bw / 2, by = H - 52;
    const spin = clamp(p.spin / p.maxSpin, 0, 1);
    g.fillStyle = INK; g.beginPath(); g.roundRect(bx - 6, by - 6, bw + 12, 36, 18); g.fill(); g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke();
    if (spin > 0) { g.fillStyle = spin > 0.5 ? C.verde : spin > 0.25 ? C.amarillo : C.fucsia; g.beginPath(); g.roundRect(bx, by, Math.max(24, bw * spin), 24, 12); g.fill(); }
    label(g, `GIRO ${Math.ceil(Math.max(0, p.spin))}`, W / 2, by + 13, 21, '#fff');
    const need = Q.XP(p.level), xp = clamp(p.xp / need, 0, 1);
    g.fillStyle = INK; g.fillRect(bx, by - 22, bw, 10); g.fillStyle = C.celeste; g.fillRect(bx + 2, by - 20, (bw - 4) * xp, 6);
    label(g, `Nivel ${p.level}`, bx, by - 34, 17, C.celeste, 'left');
    const cd = Q.dashCooldown(match, p);
    meter(bx - 62, H - 56, 42, p.dashCharges ? 1 : 1 - p.dashTimer / cd, C.amarillo, 'QUIÑE', Q.maxCharges(p) > 1 ? `×${p.dashCharges}` : 'clic', p.dashCharges > 0);
    meter(bx + bw + 62, H - 56, 42, p.braceEnergy / 100, C.celeste, 'PARA', 'espacio', p.brace);
    // mejoras activas
    let ix = 22;
    for (const u of Q.UPGRADES) {
      const n = p.up[u.id];
      if (!n) continue;
      g.fillStyle = INK; g.beginPath(); g.arc(ix + 15, H - 30, 18, 0, 6.29); g.fill(); g.lineWidth = 2; g.strokeStyle = C.verde; g.stroke();
      g.font = '17px "Archivo Black", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(u.icon, ix + 15, H - 29);
      if (n > 1) label(g, String(n), ix + 29, H - 14, 15, C.amarillo);
      ix += 40;
      if (ix > bx - 160) break;
    }

    // flechas hacia el peligro y la zona segura
    if (p.alive && p.outside) {
      warnedOutside += dt;
      const a = Math.atan2((match.ring.y - p.y) * TILT, match.ring.x - p.x);
      g.save(); g.translate(W / 2 + Math.cos(a) * 150, H / 2 + Math.sin(a) * 130); g.rotate(a);
      g.fillStyle = C.amarillo; g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); g.moveTo(34, 0); g.lineTo(-10, -28); g.lineTo(0, 0); g.lineTo(-10, 28); g.closePath(); g.stroke(); g.fill(); g.restore();
      if (Math.sin(clock * 10) > -0.3) label(g, '¡VUELVE A LA TIZA!', W / 2, H - 125, 34, C.fucsia);
    }

    if (banner) {
      banner.t += dt;
      if (banner.t > 1.9) banner = null;
      else {
        const pop = banner.t < 0.18 ? 0.3 + (banner.t / 0.18) * 0.9 : Math.max(1, 1.2 - (banner.t - 0.18) * 1.5);
        g.save(); g.globalAlpha = Math.min(1, (1.9 - banner.t) * 3); g.translate(W / 2, H * 0.22); g.rotate(-0.04); g.scale(pop, pop);
        label(g, banner.text, 0, 0, 72, banner.color);
        if (banner.sub) label(g, banner.sub, 0, 54, 26, '#fff');
        g.restore();
      }
    }

    if (tips && screen === 'play') {
      tips.t += dt;
      if (tips.t > 5.5) { tips.t = 0; tips.i++; }
      if (tips.i >= TIPS.length) tips = null;
      else {
        g.font = '17px "Archivo Black", sans-serif';
        const text = TIPS[tips.i], tw = Math.min(W - 40, g.measureText(text).width + 40);
        g.fillStyle = '#fff'; g.strokeStyle = INK; g.lineWidth = 4; g.beginPath(); g.roundRect(W / 2 - tw / 2, H - 148, tw, 38, 19); g.fill(); g.stroke();
        g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, W / 2, H - 128, tw - 24);
      }
    }

    if (screen === 'count' || (screen === 'pause' && app.resumeTo === 'count')) {
      const n = Math.ceil(count - 0.2);
      const text = n > 0 ? String(n) : '¡DALE!';
      const f = (count - 0.2) % 1;
      g.save(); g.translate(W / 2, H * 0.4); const s = 1 + Math.max(0, f - 0.6) * 1.6; g.scale(s, s);
      label(g, text, 0, 0, 150, C.amarillo); g.restore();
      label(g, `${Q.MODES[match.mode].name}: ${match.tops.length} trompos`, W / 2, H * 0.4 + 115, 30, '#fff');
    }
    // puntero
    if (screen === 'play') {
      const x = mouse.x / k, y = mouse.y / k;
      g.strokeStyle = INK; g.lineWidth = 6; g.beginPath(); g.arc(x, y, 11, 0, 6.29); g.stroke();
      g.strokeStyle = p.dashCharges ? C.amarillo : '#fff'; g.lineWidth = 3; g.stroke();
      g.fillStyle = g.strokeStyle; g.beginPath(); g.arc(x, y, 3, 0, 6.29); g.fill();
    }
  }

  function render(dt) {
    g.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    drawBackdrop();
    drawWorld();
    g.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    if (flash > 0) { g.fillStyle = `rgba(${flashColor},${flash * 0.45})`; g.fillRect(0, 0, view.w, view.h); }
    if (match.player && screen !== 'menu' && screen !== 'over') drawHud(dt);
  }

  function update(real) {
    const frozen = screen === 'pause' || screen === 'choose';
    if (frozen) return;
    clock += real;
    // La cámara lenta solo existe jugando solo.
    const rate = slow > 0 && !online ? 0.32 : 1;
    slow = Math.max(0, slow - real);
    shake *= Math.pow(0.0015, real);
    flash = Math.max(0, flash - real * 1.5);
    if (screen === 'count') {
      const before = Math.ceil(count - 0.2);
      count -= real;
      const after = Math.ceil(count - 0.2);
      if (after !== before) audio.play(after > 0 ? 'count' : 'go');
      if (count <= 0) { screen = 'play'; mouse.click = false; }
    }
    if (online) follow(real);
    else {
      acc += real * rate;
      while (acc >= STEP) { tick(STEP); acc -= STEP; }
    }
    liveCards();
    if (match.player && screen === 'play') {
      const p = match.player, estela = Q.ESTELAS.find((e) => e.id === p.estela);
      if (p.alive && estela && estela.colors.length && Math.hypot(p.vx, p.vy) > 60 && Math.random() < 0.55 * rate) fx.trail(p.x, p.y, estela);
      audio.intensity = clamp(1 - (match.alive - 2) / Math.max(1, match.tops.length - 1), 0, 1);
    }
    if (screen !== 'menu') for (const t of match.tops) if (t.alive && t.boost > 0 && Math.random() < 0.3) fx.dust(t.x, t.y, 1, 'rgba(255,120,60,');
    fx.update(real * rate);
    moveCamera(real);
    if (overTimer > 0 && screen === 'play') { overTimer -= real; if (overTimer <= 0) endMatch(); }
  }

  function frame(now) {
    // Se pide el siguiente cuadro primero: un error suelto no debe congelar el juego.
    requestAnimationFrame(frame);
    const real = clamp((now - last) / 1000, 0, 0.1);
    last = now;
    update(real);
    audio.tick();
    render(screen === 'pause' || screen === 'choose' ? 0 : real);
    ui.animate(now / 1000);
  }

  /* ---------- entrada ---------- */
  window.addEventListener('pointermove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; });
  canvas.addEventListener('pointerdown', (e) => {
    mouse.x = e.clientX; mouse.y = e.clientY;
    if (e.button === 0) { mouse.left = true; if (screen === 'play') mouse.click = true; }
    if (e.button === 2) mouse.right = true;
  });
  window.addEventListener('pointerup', (e) => { if (e.button === 0) mouse.left = false; if (e.button === 2) mouse.right = false; });
  // Los navegadores no avisan un segundo botón con pointerdown: se vigila con mouse*.
  canvas.addEventListener('mousedown', (e) => { if (e.button === 2) mouse.right = true; if (e.button === 0 && !mouse.left) { mouse.left = true; if (screen === 'play') mouse.click = true; } });
  window.addEventListener('mouseup', (e) => { if (e.button === 0) mouse.left = false; if (e.button === 2) mouse.right = false; });
  // En las cajas de texto sí hace falta el menú, para pegar.
  const typing = (el) => !!el && (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT');
  window.addEventListener('contextmenu', (e) => { if (!typing(e.target)) e.preventDefault(); });

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (typing(e.target)) return;
    const inGame = screen === 'play' || screen === 'count';
    if (inGame && (e.code === 'Space' || e.code.startsWith('Arrow'))) e.preventDefault();
    if (e.code === 'Space' && inGame) mouse.space = true;
    mouse.keys.add(e.code);
    if (e.repeat) return;
    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (online && overlay === 'menu') app.resume();
      else if (inGame) app.pause();
      else if (screen === 'pause') app.resume();
      else if (screen === 'menu' && ui.current !== 'home' && !Q.online.state.code) ui.home();
    }
    if ((screen === 'choose' || (online && shown)) && match.pending && /^(Digit|Numpad)[123]$/.test(e.code)) {
      const id = match.pending[Number(e.code.slice(-1)) - 1];
      if (id) app.pick(id);
    }
    if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyJ') && screen === 'play') mouse.click = true;
    if (e.code === 'Enter' && (screen === 'over' || (screen === 'menu' && ui.current === 'home')) && !(document.activeElement && document.activeElement.tagName === 'BUTTON')) { e.preventDefault(); if (screen === 'over' && Q.online.state.code) app.toLobby(); else app.play(); }
    if (e.code === 'KeyM') { const on = !(save.settings.music || save.settings.sound); save.settings.music = save.settings.sound = on; app.applySettings(); app.persist(); ui.toast(on ? 'Sonido activado' : 'Sonido apagado'); }
    if (e.code === 'KeyF') {
      if (document.fullscreenElement) document.exitFullscreen();
      else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
    }
  });
  window.addEventListener('keyup', (e) => { mouse.keys.delete(e.code); if (e.code === 'Space') mouse.space = false; });
  function away() {
    if (!online) return app.pause();
    release();
    sendInput();
  }
  window.addEventListener('blur', away);
  document.addEventListener('visibilitychange', () => { if (document.hidden) away(); });
  // El navegador solo permite sonar tras el primer gesto.
  window.addEventListener('pointerdown', () => { const first = !audio.ctx; audio.settings = save.settings; audio.unlock(); if (first && screen === 'menu') audio.playing = true; }, { once: true });

  // Acceso para las pruebas automáticas.
  Q.debug = { get match() { return match; }, get screen() { return screen; }, get online() { return online; }, get cam() { return cam; }, get view() { return view; }, app };

  function boot() {
    resize();
    ui.init(app);
    demo();
    ui.home();
    // Al entrar, primero el nombre; con un enlace de invitación, de ahí directo a la sala.
    Q.online.init(app);
    if (save.name) Q.online.connect();
    ui.gate(new URLSearchParams(location.search).get('sala'));
    requestAnimationFrame(frame);
  }
  // Se espera a las letras para que la mesa se pinte con ellas.
  Promise.all([document.fonts.load('40px Anton'), document.fonts.load('20px "Archivo Black"')]).then(boot, boot);
})(window.Q);
