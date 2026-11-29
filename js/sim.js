/*
 * La partida: física, daño, mejoras, objetos y eventos. No dibuja ni suena;
 * deja avisos en `events`. Por eso se pueden simular miles de partidas en Node.
 */
(function (Q, U, D, B) {
  'use strict';
  const { rng, clamp } = U;
  const R = {
    radius: 27, speed: 265, spin: 175, decay: 0.5,
    dashSpeed: 760, dashTime: 0.27, dashCd: 2.1, dashCost: 1.2,
    braceDrain: 42, braceRegen: 22, outside: 11, hitGap: 0.22,
  };
  const XP = (level) => 3 + level * 3;

  function makeTop(s, id, opts) {
    const st = Object.assign({ giro: 1, fuerza: 1, peso: 1, velocidad: 1, recarga: 1, defensa: 1, suerte: 1 }, opts.stats);
    const t = {
      id, name: opts.name, human: !!opts.human, boss: !!opts.boss,
      tally: { kills: 0, chapas: 0, pickups: 0, canicas: 0, hits: 0, parries: 0, damage: 0 }, pending: null, pendingCount: 0, pendingTime: 0,
      trompo: opts.trompo || 'clasico', cara: opts.cara || 'normal', estela: opts.estela || 'nada',
      stats: st, x: 0, y: 0, vx: 0, vy: 0, up: {}, level: 1, xp: 0,
      maxSpin: R.spin * st.giro, spin: R.spin * st.giro, r: R.radius, grow: 0,
      dash: 0, dashId: 0, dashCharges: 1, dashTimer: 0, dashHit: false,
      brace: false, braceEnergy: 100, stun: 0, boost: 0, shield: 0,
      alive: true, kills: 0, lastBy: null, lastAt: -99, gap: new Map(), orbit: 0, angle: s.random() * 6,
      input: { dx: 0, dy: 0, dash: false, brace: false }, brain: null,
    };
    if (!t.human) t.brain = makeBrain(s, opts.style, opts.skill);
    return t;
  }

  function makeBrain(s, style, skill) {
    const styleName = style || s.random.pick(Object.keys(D.STYLES));
    return {
      styleName, style: D.STYLES[styleName], skill, next: s.random() * 0.3, dashWait: 1 + s.random() * 3,
      braceFor: 0, seen: -1, wander: s.random() * 6, target: null,
    };
  }

  /** Cuando un amigo se desconecta, un bot sigue girando su trompo. */
  function botTakeover(s, t) {
    if (!t.human) return;
    t.human = false;
    t.pending = null; t.pendingCount = 0;
    t.brain = makeBrain(s, 'vivo', 0.5);
  }

  /** Dificultad según los trofeos: los rivales mejoran contigo. */
  const skillFor = (trophies) => clamp(0.16 + trophies / 2600, 0.16, 0.85);

  function createMatch(opts) {
    const mode = opts.mode || 'clasico';
    const M = D.MODES[mode];
    const random = rng(opts.seed === undefined ? 1 : opts.seed);
    const trophies = opts.trophies || 0;
    const s = {
      mode, random, t: 0, over: false, result: null, results: {}, events: [], live: !!opts.live,
      radius: M.radius, ring: { x: 0, y: 0, r: M.radius }, phase: 0, phaseT: 0, nextRing: null,
      tops: [], pickups: [], blocks: [], hazards: [], fires: [], eventTimer: 14, nextId: 1, dashSeq: 0,
      alive: 0, player: null, focus: 0, firstBlood: false,
      // Atajos al jugador de esta pantalla.
      get pending() { return this.player ? this.player.pending : null; },
      get tally() { return this.player ? this.player.tally : null; },
    };
    const base = skillFor(trophies);
    const names = random.shuffle(D.BOT_NAMES);
    const humans = opts.humans || (opts.player ? [opts.player] : []);
    const list = humans.map((h) => makeTop(s, s.nextId++, Object.assign({ name: 'Tú' }, h, { human: true })));
    // El primero es quien tiene la partida en su pantalla.
    s.player = list[0] || null;
    if (mode === 'mostro') {
      const boss = makeTop(s, s.nextId++, {
        name: 'EL MOSTRO', boss: true, trompo: 'plomo', cara: 'parche', style: 'bravo', skill: clamp(base + 0.1, 0.4, 0.95),
        stats: { giro: 9.5, fuerza: 1.1, peso: 3.6, velocidad: 0.74, defensa: 1.1, recarga: 1.5 },
      });
      boss.r = 78;
      list.push(boss);
    }
    const fill = opts.bots !== false || mode === 'mostro';
    let n = 0;
    while (fill && list.length < M.players) {
      const skill = clamp(base + random.range(-0.16, 0.16), 0.08, 0.96);
      const rich = Math.min(D.TROMPOS.length, 3 + Math.floor(trophies / 180));
      const skin = D.TROMPOS[random.int(0, rich - 1)];
      list.push(makeTop(s, s.nextId++, {
        name: names[n++ % names.length], skill, trompo: skin.id, cara: random() < 0.5 ? 'normal' : random.pick(D.CARAS).id,
        stats: skin.id === 'oro' ? { giro: 1.05 } : skin.stats,
      }));
    }
    // Sin bots, la mesa se encoge para que los amigos se encuentren.
    if (!fill) s.radius = s.ring.r = clamp(M.radius * Math.sqrt(list.length / M.players), 560, M.radius);
    const size = s.radius;
    if (mode === 'mostro') {
      for (const t of list) if (!t.boss) { t.maxSpin *= 1.35; t.spin = t.maxSpin; t.stats.fuerza *= 1.25; }
    }
    if (mode === 'duelo') for (const t of list) { t.maxSpin *= 1.25; t.spin = t.maxSpin; }
    // Los trompos arrancan repartidos en círculo.
    const order = random.shuffle(list);
    order.forEach((t, i) => {
      const a = (i / order.length) * Math.PI * 2 + random() * 0.1;
      const d = t.boss ? 0 : size * (mode === 'duelo' ? 0.55 : 0.72);
      t.x = Math.cos(a) * d; t.y = Math.sin(a) * d;
    });
    s.tops = list;
    s.alive = list.length;

    const blocks = mode === 'duelo' ? 0 : mode === 'mostro' ? 5 : 11;
    for (let i = 0, guard = 0; i < blocks && guard < 300; guard++) {
      const a = random() * 6.283, d = random.range(0.12, 0.86) * size;
      const o = { x: Math.cos(a) * d, y: Math.sin(a) * d, r: 38, kind: i % 3 === 0 ? 'resorte' : 'ladrillo', pulse: 0 };
      if (list.some((t) => U.dist(t, o) < 160) || s.blocks.some((b) => U.dist(b, o) < 200)) continue;
      s.blocks.push(o); i++;
    }
    const scale = (size / 1150) ** 2;
    scatter(s, 'canica', Math.round(150 * scale) + 12);
    scatter(s, 'chapa', Math.round(36 * scale) + 3);
    scatter(s, 'pila', Math.round(8 * scale) + 1);
    scatter(s, 'caja', Math.round(6 * scale));
    return s;
  }

  function scatter(s, kind, count) {
    for (let i = 0; i < count; i++) {
      const a = s.random() * 6.283, d = Math.sqrt(s.random()) * s.ring.r * 0.94;
      addPickup(s, kind, s.ring.x + Math.cos(a) * d, s.ring.y + Math.sin(a) * d);
    }
  }
  function addPickup(s, kind, x, y, vx, vy) {
    if (s.pickups.length > 420) return;
    s.pickups.push({ id: s.nextId++, kind, x, y, vx: vx || 0, vy: vy || 0, age: 0 });
  }

  const up = (t, id) => t.up[id] || 0;
  const maxCharges = (t) => 1 + up(t, 'doble');
  const dashCooldown = (s, t) => R.dashCd * t.stats.recarga * Math.pow(0.82, up(t, 'cordel')) * (s.mode === 'caos' ? 0.65 : 1);
  const power = (t) => t.stats.fuerza * (1 + 0.18 * up(t, 'punta')) * (1 + t.grow * 0.4);
  const armor = (t) => t.stats.defensa * (1 / Math.pow(0.86, up(t, 'madera')));
  const mass = (t) => t.stats.peso * (t.r / R.radius) ** 2;
  const topSpeed = (t) => R.speed * t.stats.velocidad * (1 + 0.1 * up(t, 'turbo') + 0.04 * up(t, 'cera')) *
    (t.boost > 0 ? 1.45 : 1) * (0.72 + 0.28 * Math.min(1, t.spin / (t.maxSpin * 0.5)));
  const resize = (t) => { if (!t.boss) t.r = R.radius * (1 + t.grow + 0.1 * up(t, 'gordo')); };

  function applyUpgrade(s, t, id) {
    t.up[id] = up(t, id) + 1;
    if (id === 'gordo') { t.maxSpin += 16; t.spin = Math.min(t.maxSpin, t.spin + 22); resize(t); }
    if (id === 'doble') t.dashCharges = 2;
    t.spin = Math.min(t.maxSpin, t.spin + 7);
    s.events.push({ type: 'upgrade', top: t, id });
  }
  function offer(s, t) {
    const open = D.UPGRADES.filter((u) => up(t, u.id) < u.max);
    return s.random.shuffle(open).slice(0, 3).map((u) => u.id);
  }
  function gainXp(s, t, amount) {
    if (t.boss) return;
    t.xp += amount;
    while (t.xp >= XP(t.level)) {
      t.xp -= XP(t.level);
      t.level++;
      s.events.push({ type: 'level', top: t });
      if (t.human) t.pendingCount++;
      else {
        const o = offer(s, t);
        if (o.length) applyUpgrade(s, t, o[0]);
      }
    }
    if (t.human) deal(s, t);
  }
  /** Reparte las tres cartas de la siguiente subida de nivel. */
  function deal(s, t) {
    if (!t.pendingCount || t.pending) return;
    const o = offer(s, t);
    if (o.length) { t.pending = o; t.pendingTime = 0; } else t.pendingCount = 0;
  }
  function chooseUpgrade(s, id, t) {
    t = t || s.player;
    if (!t || !t.pending || !t.pending.includes(id)) return false;
    applyUpgrade(s, t, id);
    t.pendingCount--;
    t.pending = null;
    deal(s, t);
    return true;
  }

  /** El amigo volvió: recupera su trompo. */
  function humanReturn(s, t) {
    t.human = true; t.brain = null;
    t.input.dx = t.input.dy = 0; t.input.brace = t.input.dash = false;
  }

  /** Quita giro a un trompo y recuerda quién fue, para anotarle la baja. */
  function hurt(s, t, amount, by, quiet) {
    if (!t.alive || amount <= 0) return 0;
    if (t.shield > 0) return 0;
    const real = amount / armor(t);
    t.spin -= real;
    if (by && by !== t) {
      t.lastBy = by; t.lastAt = s.t;
      by.tally.damage += real;
      const steal = up(by, 'sangre');
      if (steal && by.alive) by.spin = Math.min(by.maxSpin, by.spin + real * 0.14 * steal);
    }
    if (!quiet) s.events.push({ type: 'damage', top: t, by, amount: real });
    return real;
  }

  function knock(t, nx, ny, force) {
    const f = force / Math.sqrt(mass(t));
    t.vx += nx * f; t.vy += ny * f;
    t.stun = Math.max(t.stun, clamp(f / 1400, 0.08, 0.45));
  }

  function eliminate(s, t, cause) {
    if (!t.alive) return;
    t.alive = false;
    t.spin = 0;
    t.pending = null; t.pendingCount = 0;
    s.alive--;
    const killer = t.lastBy && s.t - t.lastAt < 4.5 && t.lastBy !== t ? t.lastBy : null;
    t.place = s.alive + 1;
    if (killer) {
      killer.kills++;
      if (killer.alive) {
        killer.spin = Math.min(killer.maxSpin, killer.spin + 34);
        killer.grow = Math.min(0.5, killer.grow + 0.055);
        resize(killer);
        gainXp(s, killer, 5 + t.level);
      }
      killer.tally.kills++;
    }
    const drops = t.boss ? 40 : 6 + t.level * 2;
    for (let i = 0; i < drops; i++) {
      const a = s.random() * 6.283, v = s.random.range(90, 340);
      addPickup(s, i % 4 === 0 ? 'chapa' : 'canica', t.x, t.y, Math.cos(a) * v, Math.sin(a) * v);
    }
    if (s.random() < 0.45) addPickup(s, 'pila', t.x, t.y);
    s.events.push({ type: 'out', top: t, killer, cause, first: !s.firstBlood && !!killer });
    if (killer) s.firstBlood = true;
  }

  function startDash(s, t) {
    let { dx, dy } = t.input;
    if (!dx && !dy) {
      const v = Math.hypot(t.vx, t.vy);
      if (v < 1) return;
      dx = t.vx / v; dy = t.vy / v;
    }
    const l = Math.hypot(dx, dy);
    const speed = R.dashSpeed * (t.boss ? 0.8 : 1) * Math.sqrt(t.stats.velocidad);
    t.vx = (dx / l) * speed; t.vy = (dy / l) * speed;
    t.dash = R.dashTime; t.dashHit = false; t.dashId = ++s.dashSeq;
    t.dashCharges--;
    if (t.dashTimer <= 0) t.dashTimer = dashCooldown(s, t);
    t.spin -= R.dashCost;
    t.stun = 0;
    s.events.push({ type: 'dash', top: t });
  }

  function moveTop(s, t, dt) {
    if (t.dashCharges < maxCharges(t)) {
      t.dashTimer -= dt;
      if (t.dashTimer <= 0) {
        t.dashCharges++;
        t.dashTimer = t.dashCharges < maxCharges(t) ? dashCooldown(s, t) : 0;
      }
    }
    const wants = t.input.brace && t.dash <= 0 && (t.brace ? t.braceEnergy > 0 : t.braceEnergy > 18);
    if (wants && !t.brace) { t.vx *= 0.3; t.vy *= 0.3; s.events.push({ type: 'brace', top: t }); }
    t.brace = wants;
    t.braceEnergy = clamp(t.braceEnergy + (t.brace ? -R.braceDrain : R.braceRegen) * dt, 0, 100);
    if (t.input.dash && !t.brace && t.dash <= 0 && t.dashCharges > 0) startDash(s, t);
    t.input.dash = false;

    if (t.dash > 0) {
      t.dash -= dt;
      const fire = up(t, 'candela');
      if (fire && s.random() < dt * 28) s.fires.push({ x: t.x, y: t.y, r: 24 + fire * 5, life: 1.1 + fire * 0.35, owner: t, power: 5 + fire * 3 });
    } else {
      const len = Math.hypot(t.input.dx, t.input.dy);
      const k = t.brace ? 0 : Math.min(1, len);
      const v = topSpeed(t);
      const tx = len ? (t.input.dx / len) * v * k : 0, ty = len ? (t.input.dy / len) * v * k : 0;
      const grip = t.brace ? 9 : t.stun > 0 ? 1.1 : 3.8;
      const f = Math.min(1, grip * dt);
      t.vx += (tx - t.vx) * f; t.vy += (ty - t.vy) * f;
    }
    t.x += t.vx * dt; t.y += t.vy * dt;
    t.stun = Math.max(0, t.stun - dt);
    t.boost = Math.max(0, t.boost - dt);
    t.shield = Math.max(0, t.shield - dt);
    t.angle += dt * (6 + 22 * clamp(t.spin / t.maxSpin, 0, 1));
    t.orbit += dt * 3.4;

    if (s.mode === 'duelo') t.spin -= R.decay * 1.6 * dt;
    else if (!t.boss) t.spin -= R.decay * Math.pow(0.75, up(t, 'cera')) * dt * (1 + s.t / 240);
    if (t.brace) t.spin = Math.min(t.maxSpin, t.spin + 1.1 * dt);

    const away = Math.hypot(t.x - s.ring.x, t.y - s.ring.y);
    t.outside = away > s.ring.r;
    if (t.outside) t.spin -= R.outside * (1 + s.phase * 0.3) * (t.boss ? 3 : 1) * dt;
    // El borde de la mesa: de ahí no se vuelve.
    if (Math.hypot(t.x, t.y) > s.radius + 55) {
      if (t.boss) {
        hurt(s, t, 60, t.lastBy, false);
        const l = Math.hypot(t.x, t.y);
        t.x *= (s.radius - 40) / l; t.y *= (s.radius - 40) / l; t.vx *= -0.3; t.vy *= -0.3;
      } else if (s.mode === 'mostro') {
        // En esta mesa hay baranda: caerse duele, pero no saca.
        hurt(s, t, 14, t.lastBy, false);
        const l = Math.hypot(t.x, t.y);
        t.x *= (s.radius + 20) / l; t.y *= (s.radius + 20) / l; t.vx *= -0.5; t.vy *= -0.5;
      } else eliminate(s, t, 'borde');
    }
  }

  function strike(s, a, b, nx, ny, speedA) {
    // Contra El Mostro todos son del mismo equipo: entre aliados no hay daño.
    if (s.mode === 'mostro' && !a.boss && !b.boss) return;
    const dashing = a.dash > 0 && !a.dashHit;
    let dmg = (0.55 + Math.max(0, speedA) * 0.0052) * power(a) * (dashing ? 2.3 : 1);
    if (s.mode === 'duelo') dmg *= 0.75;
    if (b.brace && dashing) {
      // Parada: el que embiste se estrella contra un trompo plantado.
      a.dashHit = true; a.dash = 0;
      hurt(s, b, dmg * 0.15, a, true);
      hurt(s, a, 9 * power(b), b, false);
      knock(a, -nx, -ny, 620);
      b.dashCharges = maxCharges(b); b.dashTimer = 0;
      b.tally.parries++;
      s.events.push({ type: 'parry', top: b, from: a, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      return;
    }
    if (b.brace) dmg *= 0.45;
    const real = hurt(s, b, dmg, a, false);
    const thorns = up(b, 'espinas');
    if (thorns) hurt(s, a, 1.8 * thorns, b, true);
    if (dashing) {
      a.dashHit = true;
      knock(b, nx, ny, (b.brace ? 120 : 360) * power(a) * (a.boss ? 0.8 : 1));
      a.vx *= 0.35; a.vy *= 0.35; a.dash = Math.min(a.dash, 0.05);
      a.tally.hits++;
      s.events.push({ type: 'clash', top: a, other: b, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, amount: real });
      const wave = up(a, 'onda');
      if (wave) {
        const radius = 110 + wave * 35;
        s.events.push({ type: 'wave', x: a.x, y: a.y, r: radius });
        for (const o of s.tops) {
          if (o === a || !o.alive) continue;
          const dx = o.x - a.x, dy = o.y - a.y, d = Math.hypot(dx, dy) || 1;
          if (d < radius + o.r) { hurt(s, o, 2.5 * wave, a, true); knock(o, dx / d, dy / d, 200 + wave * 90); }
        }
      }
      const bolt = up(a, 'rayo');
      if (bolt) {
        let next = null, nd = 190 + bolt * 40;
        for (const o of s.tops) {
          if (o === a || o === b || !o.alive) continue;
          const d = U.dist(o, b);
          if (d < nd) { nd = d; next = o; }
        }
        if (next) { hurt(s, next, 3 + bolt * 3, a, false); s.events.push({ type: 'bolt', from: b, to: next }); }
      }
    }
  }

  function collide(s) {
    const tops = s.tops;
    for (let i = 0; i < tops.length; i++) {
      const a = tops[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < tops.length; j++) {
        const b = tops[j];
        if (!b.alive) continue;
        const dx = b.x - a.x, dy = b.y - a.y, min = a.r + b.r;
        if (dx > min || dx < -min || dy > min || dy < -min) continue;
        const d = Math.hypot(dx, dy) || 0.01;
        if (d >= min) continue;
        const nx = dx / d, ny = dy / d, ma = mass(a) * (a.brace ? 3 : 1), mb = mass(b) * (b.brace ? 3 : 1);
        const overlap = min - d;
        a.x -= nx * overlap * (mb / (ma + mb)); a.y -= ny * overlap * (mb / (ma + mb));
        b.x += nx * overlap * (ma / (ma + mb)); b.y += ny * overlap * (ma / (ma + mb));
        const va = a.vx * nx + a.vy * ny, vb = -(b.vx * nx + b.vy * ny);
        if ((a.gap.get(b.id) || -9) > s.t - R.hitGap) continue;
        a.gap.set(b.id, s.t);
        // Los dos giran: siempre rebotan con ganas.
        const closing = Math.max(0, va + vb);
        const impulse = closing * 0.75 + 150;
        a.vx -= nx * impulse * (mb / (ma + mb)) * 1.3; a.vy -= ny * impulse * (mb / (ma + mb)) * 1.3;
        b.vx += nx * impulse * (ma / (ma + mb)) * 1.3; b.vy += ny * impulse * (ma / (ma + mb)) * 1.3;
        a.stun = Math.max(a.stun, 0.1); b.stun = Math.max(b.stun, 0.1);
        s.events.push({ type: 'bump', x: a.x + nx * a.r, y: a.y + ny * a.r, force: closing, top: a, other: b });
        // Se calcula antes de que un golpe cambie el estado del otro.
        const aFirst = a.dash > 0 || (b.dash <= 0 && va >= vb);
        const first = aFirst ? a : b, second = aFirst ? b : a;
        const sign = aFirst ? 1 : -1;
        strike(s, first, second, nx * sign, ny * sign, aFirst ? va : vb);
        if (!(second.brace && first.dashHit)) strike(s, second, first, -nx * sign, -ny * sign, aFirst ? vb : va);
      }
      for (const o of s.blocks) {
        const dx = a.x - o.x, dy = a.y - o.y, min = a.r + o.r;
        const d = Math.hypot(dx, dy) || 0.01;
        if (d >= min) continue;
        const nx = dx / d, ny = dy / d;
        a.x = o.x + nx * min; a.y = o.y + ny * min;
        const into = a.vx * nx + a.vy * ny;
        if (o.kind === 'resorte') {
          a.vx = nx * 620; a.vy = ny * 620; a.stun = 0.3; a.dash = 0;
          o.pulse = 1;
          s.events.push({ type: 'spring', x: o.x, y: o.y, top: a });
        } else if (into < 0) {
          a.vx -= nx * into * 1.7; a.vy -= ny * into * 1.7;
          if (into < -420) { hurt(s, a, -into / 220, null, false); a.stun = 0.25; a.dash = 0; s.events.push({ type: 'wall', x: o.x + nx * o.r, y: o.y + ny * o.r, top: a }); }
        }
      }
    }
  }

  function guardians(s, t) {
    const n = up(t, 'orbita');
    if (!n) return;
    for (let i = 0; i < n + 1; i++) {
      const a = t.orbit + (i / (n + 1)) * 6.283;
      const x = t.x + Math.cos(a) * (t.r + 42), y = t.y + Math.sin(a) * (t.r + 42);
      for (const o of s.tops) {
        if (o === t || !o.alive) continue;
        if (Math.hypot(o.x - x, o.y - y) < o.r + 10 && (t.gap.get('g' + o.id) || -9) < s.t - 0.6) {
          t.gap.set('g' + o.id, s.t);
          hurt(s, o, 2.6, t, false);
          knock(o, Math.cos(a), Math.sin(a), 110);
        }
      }
    }
  }

  function collect(s, t, p) {
    if (p.kind === 'canica') { gainXp(s, t, 1); t.spin = Math.min(t.maxSpin, t.spin + 0.35); t.tally.canicas++; }
    else if (p.kind === 'chapa') { if (t.human) { t.tally.chapas++; t.tally.pickups++; } else gainXp(s, t, 1); }
    else if (p.kind === 'pila') t.spin = Math.min(t.maxSpin, t.spin + t.maxSpin * 0.28);
    let prize = null;
    if (p.kind === 'caja') {
      prize = s.random.pick(['aji', 'escudo', 'chancla', 'iman']);
      if (prize === 'aji') t.boost = 5;
      if (prize === 'escudo') t.shield = 4;
      if (prize === 'iman') for (const q of s.pickups) if (U.dist(q, t) < 520) { q.magnet = t; }
      if (prize === 'chancla') {
        let victim = null, d = 1e9;
        for (const o of s.tops) { if (o === t || !o.alive) continue; const k = U.dist(o, t); if (k < d) { d = k; victim = o; } }
        if (victim) chancla(s, victim, t, 0.9);
      }
    }
    s.events.push({ type: 'pickup', kind: p.kind, prize, top: t, x: p.x, y: p.y });
  }

  function movePickups(s, dt) {
    const keep = [];
    for (const p of s.pickups) {
      p.age += dt;
      if (p.vx || p.vy) {
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.vx *= Math.pow(0.04, dt); p.vy *= Math.pow(0.04, dt);
        if (Math.abs(p.vx) + Math.abs(p.vy) < 6) p.vx = p.vy = 0;
      }
      let taken = false;
      for (const t of s.tops) {
        if (!t.alive || t.boss || p.age < 0.35) continue;
        const reach = t.r + 14 + 58 * up(t, 'iman') + (t.human ? 14 : 0);
        const dx = t.x - p.x, dy = t.y - p.y;
        if (p.magnet !== t && (Math.abs(dx) > reach || Math.abs(dy) > reach)) continue;
        const d = Math.hypot(dx, dy) || 0.01;
        if (d < t.r + 6) { collect(s, t, p); taken = true; break; }
        if (d < reach || p.magnet === t) {
          const pull = Math.min(d, 620 * dt);
          p.x += (dx / d) * pull; p.y += (dy / d) * pull;
          break;
        }
      }
      if (!taken && Math.hypot(p.x, p.y) < s.radius + 40) keep.push(p);
    }
    s.pickups = keep;
  }

  function chancla(s, target, owner, fuse) {
    s.hazards.push({ kind: 'chancla', x: target.x + target.vx * 0.5, y: target.y + target.vy * 0.5, r: 135, t: 0, fuse: fuse || 1.5, owner });
    s.events.push({ type: 'warn', kind: 'chancla', top: target });
  }

  function randomEvent(s) {
    const alive = s.tops.filter((t) => t.alive);
    if (!alive.length) return;
    const roll = s.random();
    if (roll < 0.5) {
      const people = alive.filter((t) => t.human);
      const p = people.length && s.random() < 0.3 ? s.random.pick(people) : s.random.pick(alive);
      chancla(s, p, null);
      if (s.mode === 'caos') { chancla(s, s.random.pick(alive), null, 1.9); chancla(s, s.random.pick(alive), null, 2.3); }
    } else if (roll < 0.75 && s.mode !== 'duelo') {
      const a = s.random() * 6.283, d = s.random() * s.ring.r * 0.5;
      const x = s.ring.x + Math.cos(a) * d, y = s.ring.y + Math.sin(a) * d;
      for (let i = 0; i < 26; i++) {
        const b = s.random() * 6.283, v = s.random.range(40, 420);
        addPickup(s, i % 3 ? 'chapa' : 'canica', x, y, Math.cos(b) * v, Math.sin(b) * v);
      }
      addPickup(s, 'caja', x, y);
      s.events.push({ type: 'warn', kind: 'lluvia', x, y });
    } else {
      const a = s.random() * 6.283, dx = -Math.cos(a), dy = -Math.sin(a);
      const off = s.random.range(-0.4, 0.4) * s.ring.r;
      s.hazards.push({ kind: 'canicon', x: s.ring.x - dx * (s.radius + 300) - dy * off, y: s.ring.y - dy * (s.radius + 300) + dx * off, dx, dy, r: 66, t: 0, fuse: 1.4, hit: new Set() });
      s.events.push({ type: 'warn', kind: 'canicon' });
    }
  }

  function moveHazards(s, dt) {
    for (const h of s.hazards) {
      h.t += dt;
      if (h.kind === 'chancla') {
        if (!h.done && h.t >= h.fuse) {
          h.done = true;
          s.events.push({ type: 'slam', x: h.x, y: h.y, r: h.r });
          for (const o of s.tops) {
            if (!o.alive || o === h.owner) continue;
            const dx = o.x - h.x, dy = o.y - h.y, d = Math.hypot(dx, dy) || 1;
            if (d < h.r + o.r * 0.5) { hurt(s, o, o.boss ? 22 : h.owner && h.owner.boss ? 15 : 20, h.owner, false); knock(o, dx / d, dy / d, h.owner && h.owner.boss ? 460 : 660); }
          }
        }
        h.dead = h.t > h.fuse + 0.7;
      } else if (h.t > h.fuse) {
        h.x += h.dx * 780 * dt; h.y += h.dy * 780 * dt;
        for (const o of s.tops) {
          if (!o.alive || h.hit.has(o.id)) continue;
          const dx = o.x - h.x, dy = o.y - h.y, d = Math.hypot(dx, dy) || 1;
          if (d < h.r + o.r) { h.hit.add(o.id); hurt(s, o, 18, null, false); knock(o, dx / d + h.dx, dy / d + h.dy, 480); }
        }
        h.dead = h.t > h.fuse + (s.radius * 2 + 700) / 780;
      }
    }
    s.hazards = s.hazards.filter((h) => !h.dead);
    for (const f of s.fires) {
      f.life -= dt;
      for (const o of s.tops) {
        if (!o.alive || o === f.owner) continue;
        if (Math.abs(o.x - f.x) < o.r + f.r && Math.hypot(o.x - f.x, o.y - f.y) < o.r * 0.6 + f.r) {
          hurt(s, o, f.power * dt * (1 / (1 + 0.15 * s.fires.filter((g) => g.owner === f.owner).length)), f.owner, true);
        }
      }
    }
    s.fires = s.fires.filter((f) => f.life > 0);
  }

  // Fases de la tiza: [segundos de calma, segundos cerrándose, radio final como fracción]
  const RING = {
    clasico: [[22, 14, 0.7], [16, 14, 0.46], [14, 12, 0.27], [12, 12, 0.14], [10, 25, 0.02]],
    caos: [[16, 12, 0.66], [12, 12, 0.42], [12, 10, 0.25], [10, 10, 0.13], [8, 22, 0.02]],
    duelo: [[14, 22, 0.55], [6, 20, 0.1]],
    mostro: [[40, 20, 0.75], [30, 20, 0.55], [30, 40, 0.3]],
  };

  function moveRing(s, dt) {
    const plan = RING[s.mode][s.phase];
    if (!plan) return;
    const [calm, closing, frac] = plan;
    s.phaseT += dt;
    if (!s.nextRing) {
      const target = s.radius * frac;
      const slack = Math.max(0, s.ring.r - target) * 0.65;
      const a = s.random() * 6.283, d = s.random() * slack;
      s.nextRing = { x: s.mode === 'mostro' ? 0 : s.ring.x + Math.cos(a) * d, y: s.mode === 'mostro' ? 0 : s.ring.y + Math.sin(a) * d, r: target, from: Object.assign({}, s.ring) };
    }
    if (s.phaseT >= calm) {
      const k = Math.min(1, (s.phaseT - calm) / closing), n = s.nextRing, f = n.from;
      if (!n.moving) { n.moving = true; s.events.push({ type: 'closing' }); }
      s.ring.x = f.x + (n.x - f.x) * k; s.ring.y = f.y + (n.y - f.y) * k; s.ring.r = f.r + (n.r - f.r) * k;
      if (k >= 1) { s.phase++; s.phaseT = 0; s.nextRing = null; }
    }
  }

  function resultFor(s, p) {
    const boss = s.tops.find((t) => t.boss);
    const win = s.over && (s.mode === 'mostro' ? !boss.alive : p.alive);
    let place = p.alive ? (s.over ? 1 : s.alive) : p.place;
    if (s.mode === 'mostro') place = win ? 1 : 2;
    return Object.assign({}, p.tally, {
      mode: s.mode, place, total: s.mode === 'mostro' ? 2 : s.tops.length, win, level: p.level, time: s.t,
      kills: p.kills, bossDamage: boss ? 1 - Math.max(0, boss.spin) / boss.maxSpin : 0, friendly: s.live,
    });
  }

  function finish(s) {
    s.over = true;
    for (const p of s.tops) {
      if (!p.human) continue;
      p.pending = null;
      s.results[p.id] = resultFor(s, p);
    }
    if (!s.player) return;
    s.result = s.results[s.player.id];
    s.events.push({ type: 'over', win: s.result.win });
  }

  function step(s, dt) {
    // Jugando solo, la partida espera a que elijas. Entre amigos no se detiene.
    if (s.over || (!s.live && s.pending)) return;
    s.t += dt;
    if (s.live) {
      for (const t of s.tops) {
        if (!t.pending) continue;
        t.pendingTime += dt;
        if (t.pendingTime > 12) chooseUpgrade(s, s.random.pick(t.pending), t);
      }
    }
    s.focus = s.player ? clamp((s.t - 20) / 200, 0, 0.25) : 0;
    moveRing(s, dt);
    const M = D.MODES[s.mode];
    s.eventTimer -= dt;
    if (s.eventTimer <= 0) {
      randomEvent(s);
      s.eventTimer = s.random.range(13, 20) / M.events;
    }
    for (const t of s.tops) {
      if (!t.alive) continue;
      if (t.brain) B.think(s, t, dt);
      moveTop(s, t, dt);
    }
    // El Mostro llama chancletas cada cierto tiempo.
    if (s.mode === 'mostro') {
      s.bossTimer = (s.bossTimer === undefined ? 8 : s.bossTimer) - dt;
      const boss = s.tops.find((t) => t.boss);
      if (s.bossTimer <= 0 && boss.alive) {
        s.bossTimer = boss.spin < boss.maxSpin * 0.4 ? 5 : 8;
        const prey = s.tops.filter((t) => t.alive && !t.boss);
        for (const v of s.random.shuffle(prey).slice(0, 2)) chancla(s, v, boss, 1.4);
      }
    }
    collide(s);
    for (const t of s.tops) if (t.alive) guardians(s, t);
    movePickups(s, dt);
    moveHazards(s, dt);
    for (const o of s.blocks) o.pulse = Math.max(0, o.pulse - dt * 3);
    // Se van reponiendo canicas dentro de la tiza.
    if (s.random() < dt * 2.4 * (s.ring.r / 1150) && s.pickups.length < 230) scatter(s, s.random() < 0.8 ? 'canica' : s.random() < 0.6 ? 'chapa' : 'pila', 1);
    const fallen = s.tops.filter((t) => t.alive && t.spin <= 0).sort((a, b) => a.spin - b.spin);
    for (const t of fallen) if (s.alive > 1) eliminate(s, t, t.outside ? 'fuera' : 'giro'); else t.spin = 0.1;
    const people = s.tops.filter((t) => t.human);
    const gone = people.length > 0 && !people.some((t) => t.alive);
    if (s.mode === 'mostro') {
      const boss = s.tops.find((t) => t.boss);
      if (!boss.alive || (people.length ? gone : s.alive <= 1)) finish(s);
    } else if (s.alive <= 1 || gone) finish(s);
  }

  Object.assign(Q, { RULES: R, XP, createMatch, step, chooseUpgrade, applyUpgrade, botTakeover, humanReturn, resultFor, eliminate, hurt, skillFor, dashCooldown, maxCharges });
})(
  typeof window !== 'undefined' ? window.Q : module.exports,
  typeof window !== 'undefined' ? window.Q : require('./core.js'),
  typeof window !== 'undefined' ? window.Q : require('./data.js'),
  typeof window !== 'undefined' ? window.Q : require('./bots.js')
);
