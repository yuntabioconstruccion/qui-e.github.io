/*
 * Lo que viaja por la red. El servidor empaqueta la partida en pocos bytes y
 * cada jugador la reconstruye para dibujarla. Todo lo que llega se revisa.
 */
(function (Q, U, D) {
  'use strict';
  const { clamp } = U;
  const r1 = (v) => Math.round(v * 10) / 10;
  const num = (v, a, b, d) => (typeof v === 'number' && isFinite(v) ? clamp(v, a, b) : d || 0);
  const KINDS = ['canica', 'chapa', 'pila', 'caja'];

  /* ---------- lo que manda un jugador ---------- */
  function cleanText(raw, max) {
    return String(typeof raw === 'string' ? raw : '').replace(/[\u0000-\u001f\u007f​-‏‪-‮<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
  }
  const cleanName = (raw, fallback) => cleanText(raw, 14) || fallback || 'Jugador';
  /** Quita lo inventado: solo pasan trompos, pintas y niveles que existen. */
  function cleanLook(raw) {
    const h = raw && typeof raw === 'object' ? raw : {};
    const known = (list, id) => (list.some((i) => i.id === id) ? id : list[0].id);
    const talents = {};
    for (const t of D.TALENTS) talents[t.id] = Math.round(num(h.talents && h.talents[t.id], 0, t.max));
    return {
      equip: { trompo: known(D.TROMPOS, h.trompo), cara: known(D.CARAS, h.cara), estela: known(D.ESTELAS, h.estela) },
      talents,
    };
  }
  /** Orden: [partida, x, y, parada, quiñes pedidos] */
  function cleanInput(raw) {
    const a = Array.isArray(raw) ? raw : [];
    let dx = num(a[1], -1, 1), dy = num(a[2], -1, 1);
    const l = Math.hypot(dx, dy);
    if (l > 1.5) { dx /= l; dy /= l; }
    return { m: Math.floor(num(a[0], 0, 1e9)), dx, dy, brace: a[3] === 1, dashes: Math.floor(num(a[4], 0, 1e9)) };
  }

  /* ---------- fotos de la partida, en binario ---------- */
  function packFrame(s, seq) {
    const tops = s.tops, hz = s.hazards.slice(0, 40), fr = s.fires.slice(-40);
    const bytes = new Uint8Array(32 + tops.length * 29 + hz.length * 11 + fr.length * 6);
    const v = new DataView(bytes.buffer);
    let o = 0;
    const u8 = (x) => { v.setUint8(o, clamp(Math.round(x) || 0, 0, 255)); o += 1; };
    const i8 = (x) => { v.setInt8(o, clamp(Math.round(x) || 0, -127, 127)); o += 1; };
    const u16 = (x) => { v.setUint16(o, clamp(Math.round(x) || 0, 0, 65535)); o += 2; };
    const i16 = (x) => { v.setInt16(o, clamp(Math.round(x) || 0, -32767, 32767)); o += 2; };
    v.setUint32(o, seq); o += 4;
    u16(s.t * 10); u8(s.alive); u8(s.phase);
    i16(s.ring.x); i16(s.ring.y); u16(s.ring.r);
    const n = s.nextRing;
    u8(n ? (n.moving ? 2 : 1) : 0); i16(n ? n.x : 0); i16(n ? n.y : 0); u16(n ? n.r : 0);
    u8(tops.length);
    for (const t of tops) {
      u8(t.id); i16(t.x); i16(t.y); i16(t.vx); i16(t.vy); u16(Math.max(0, t.spin) * 10); u16(t.maxSpin * 10); u8(t.r);
      u8((t.alive ? 1 : 0) | (t.brace ? 2 : 0) | (t.outside ? 4 : 0) | (t.human ? 8 : 0));
      u8(Math.max(0, t.dash) * 200); u8(t.stun * 200); u8(t.shield * 40); u8(t.boost * 40);
      u8(t.level); u8(t.xp); u8(t.kills); u8(t.dashCharges); u8(Math.max(0, t.dashTimer) * 40); u8(t.braceEnergy);
      i8(t.input.dx * 100); i8(t.input.dy * 100); u16(t.tally.chapas);
    }
    u8(hz.length);
    for (const h of hz) { u8(h.kind === 'chancla' ? 0 : 1); i16(h.x); i16(h.y); u8(h.r); u16(h.t * 100); u8(h.fuse * 100); i8((h.dx || 0) * 127); i8((h.dy || 0) * 127); }
    u8(fr.length);
    for (const f of fr) { i16(f.x); i16(f.y); u8(f.r); u8(f.life * 50); }
    return bytes.slice(0, o);
  }

  /** Aplica una foto. Las que llegan tarde se descartan. */
  function applyFrame(m, data) {
    const bytes = data instanceof ArrayBuffer ? new Uint8Array(data) : data;
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let o = 0;
    const u8 = () => v.getUint8(o++);
    const i8 = () => v.getInt8(o++);
    const u16 = () => { const x = v.getUint16(o); o += 2; return x; };
    const i16 = () => { const x = v.getInt16(o); o += 2; return x; };
    const seq = v.getUint32(o); o += 4;
    if (!(seq > m.seq)) return false;
    m.seq = seq; m.t = u16() / 10; m.alive = u8(); m.phase = u8();
    m.ring.x = i16(); m.ring.y = i16(); m.ring.r = u16();
    const has = u8(), nx = i16(), ny = i16(), nr = u16();
    m.nextRing = has ? { x: nx, y: ny, r: nr, moving: has === 2 } : null;
    for (let n = u8(); n > 0; n--) {
      const id = u8(), x = i16(), y = i16();
      const a = {
        vx: i16(), vy: i16(), spin: u16() / 10, maxSpin: u16() / 10, r: u8(),
      };
      const flags = u8();
      Object.assign(a, { dash: u8() / 200, stun: u8() / 200, shield: u8() / 40, boost: u8() / 40, level: u8(), xp: u8(), kills: u8(), dashCharges: u8(), dashTimer: u8() / 40, braceEnergy: u8() });
      const dx = i8() / 100, dy = i8() / 100, chapas = u16();
      const t = m.tops.find((q) => q.id === id);
      if (!t) continue;
      const first = !t.to;
      t.to = { x, y, age: 0 };
      if (first) { t.x = x; t.y = y; }
      Object.assign(t, a);
      t.alive = !!(flags & 1); t.brace = !!(flags & 2); t.outside = !!(flags & 4); t.human = !!(flags & 8);
      t.input.dx = dx; t.input.dy = dy; t.tally.chapas = chapas;
    }
    const hz = [];
    for (let n = u8(); n > 0; n--) {
      const kind = u8() ? 'canicon' : 'chancla';
      hz.push({ kind, x: i16(), y: i16(), r: u8(), t: u16() / 100, fuse: u8() / 100, dx: i8() / 127, dy: i8() / 127 });
    }
    m.hazards = hz;
    const fr = [];
    for (let n = u8(); n > 0; n--) fr.push({ x: i16(), y: i16(), r: u8(), life: u8() / 50 });
    m.fires = fr;
    return true;
  }

  /* ---------- lo que cambia poco: objetos del suelo y mejoras ---------- */
  function tracker() { return { items: new Map(), ups: new Map() }; }
  /** Solo lo que apareció, se movió o desapareció desde la última vez. */
  function changes(s, track) {
    const a = [], mv = [], rm = [], u = [], seen = new Set();
    for (const p of s.pickups) {
      const x = Math.round(p.x), y = Math.round(p.y), old = track.items.get(p.id);
      seen.add(p.id);
      if (!old) { a.push([p.id, KINDS.indexOf(p.kind), x, y]); track.items.set(p.id, [x, y]); }
      else if (Math.abs(old[0] - x) > 3 || Math.abs(old[1] - y) > 3) { mv.push([p.id, x, y]); old[0] = x; old[1] = y; }
    }
    for (const id of track.items.keys()) if (!seen.has(id)) { rm.push(id); track.items.delete(id); }
    for (const t of s.tops) {
      const key = JSON.stringify([t.up, t.pending]);
      if (track.ups.get(t.id) !== key) { track.ups.set(t.id, key); u.push([t.id, Object.assign({}, t.up), t.pending]); }
    }
    return a.length || mv.length || rm.length || u.length ? { a, m: mv, r: rm, u } : null;
  }
  function applyChanges(m, d) {
    if (!d) return;
    if (d.r && d.r.length) { const gone = new Set(d.r); m.pickups = m.pickups.filter((p) => !gone.has(p.id)); }
    for (const [id, kind, x, y] of d.a || []) m.pickups.push({ id, kind: KINDS[kind] || 'canica', x, y });
    if (d.m && d.m.length) {
      const byId = new Map(m.pickups.map((p) => [p.id, p]));
      for (const [id, x, y] of d.m) { const p = byId.get(id); if (p) { p.x = x; p.y = y; } }
    }
    for (const [id, up, pending] of d.u || []) {
      const t = m.tops.find((q) => q.id === id);
      if (t) { t.up = up; t.pending = pending; }
    }
  }

  /** Todo lo necesario para empezar a dibujar (también al reconectar). */
  function packStart(s, seed, seq) {
    return {
      mode: s.mode, seed, radius: s.radius,
      blocks: s.blocks.map((o) => [r1(o.x), r1(o.y), o.r, o.kind]),
      tops: s.tops.map((t) => ({ id: t.id, name: t.name, boss: t.boss, trompo: t.trompo, cara: t.cara, estela: t.estela, stats: t.stats })),
      frame: packFrame(s, seq),
      all: changes(s, tracker()),
    };
  }

  /** Arma en el navegador una copia de la partida con la misma forma que la original. */
  function mirror(start, you) {
    const m = {
      mode: start.mode, radius: start.radius, t: 0, over: false, result: null, events: [], live: true, seq: -1,
      ring: { x: 0, y: 0, r: start.radius }, nextRing: null, phase: 0, alive: start.tops.length,
      tops: [], pickups: [], hazards: [], fires: [], player: null,
      blocks: start.blocks.map(([x, y, r, kind]) => ({ x, y, r, kind, pulse: 0 })),
      get pending() { return this.player ? this.player.pending : null; },
      get tally() { return this.player ? this.player.tally : null; },
    };
    m.tops = start.tops.map((o) => Object.assign({}, o, {
      x: 0, y: 0, vx: 0, vy: 0, spin: 1, maxSpin: 1, r: 27, alive: true, human: false, brace: false, outside: false,
      dash: 0, stun: 0, shield: 0, boost: 0, level: 1, xp: 0, kills: 0, dashCharges: 1, dashTimer: 0, braceEnergy: 100,
      input: { dx: 0, dy: 0 }, up: {}, tally: { chapas: 0 }, pending: null, angle: o.id, orbit: 0, to: null, lastBy: null,
    }));
    m.player = m.tops.find((t) => t.id === you) || null;
    applyFrame(m, start.frame);
    applyChanges(m, start.all);
    return m;
  }

  /** Entre foto y foto, todo sigue moviéndose. */
  function advance(m, dt) {
    for (const t of m.tops) {
      if (!t.alive || !t.to) continue;
      t.to.age += dt;
      const ahead = Math.min(t.to.age, 0.15);
      const x = t.to.x + t.vx * ahead, y = t.to.y + t.vy * ahead;
      const k = Math.hypot(x - t.x, y - t.y) > 260 ? 1 : Math.min(1, dt * 18);
      t.x += (x - t.x) * k; t.y += (y - t.y) * k;
      t.angle += dt * (6 + 22 * clamp(t.spin / t.maxSpin, 0, 1));
      t.orbit += dt * 3.4;
    }
    for (const h of m.hazards) {
      h.t += dt;
      if (h.kind === 'canicon' && h.t > h.fuse) { h.x += h.dx * 780 * dt; h.y += h.dy * 780 * dt; }
    }
    for (const f of m.fires) f.life -= dt;
    m.fires = m.fires.filter((f) => f.life > 0);
    for (const o of m.blocks) o.pulse = Math.max(0, o.pulse - dt * 3);
  }

  /* ---------- avisos ---------- */
  const REFS = ['top', 'other', 'by', 'from', 'to', 'killer'];
  function packEvents(events) {
    const out = [];
    for (const e of events) {
      // El final se avisa aparte, con el resultado de cada uno.
      if (e.type === 'over') continue;
      // De los números de daño solo interesan los de las personas.
      if (e.type === 'damage' && (e.amount < 2.5 || !((e.top && e.top.human) || (e.by && e.by.human)))) continue;
      const o = {};
      for (const k of Object.keys(e)) {
        const v = e[k];
        if (REFS.includes(k)) o[k] = v ? { ref: v.id } : null;
        else o[k] = typeof v === 'number' ? Math.round(v) : v;
      }
      out.push(o);
    }
    return out;
  }
  function unpackEvents(m, list) {
    const out = [];
    for (const raw of list) {
      const e = Object.assign({}, raw);
      let whole = true;
      for (const k of REFS) {
        if (!e[k]) continue;
        e[k] = m.tops.find((t) => t.id === e[k].ref) || null;
        if (!e[k]) whole = false;
      }
      if (!whole) continue;
      if (e.type === 'spring') {
        const o = m.blocks.find((b) => Math.hypot(b.x - e.x, b.y - e.y) < 5);
        if (o) o.pulse = 1;
      }
      out.push(e);
    }
    return out;
  }

  Q.wire = { cleanText, cleanName, cleanLook, cleanInput, packStart, packFrame, applyFrame, tracker, changes, applyChanges, mirror, advance, packEvents, unpackEvents };
})(
  typeof window !== 'undefined' ? window.Q : module.exports,
  typeof window !== 'undefined' ? window.Q : require('./core.js'),
  typeof window !== 'undefined' ? window.Q : require('./data.js')
);
