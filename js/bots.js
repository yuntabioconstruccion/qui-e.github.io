/*
 * Inteligencia de los rivales. Cada bot tiene un estilo y una habilidad (0..1)
 * que decide cuán rápido reacciona, cuán bien apunta y si sabe parar un quiñe.
 */
(function (Q, U) {
  'use strict';
  const { clamp } = U;

  function think(s, t, dt) {
    const b = t.brain;
    b.next -= dt;
    b.dashWait -= dt;
    const input = t.input;
    input.dash = false;
    if (b.braceFor > 0) {
      b.braceFor -= dt;
      input.brace = true;
      return;
    }
    input.brace = false;

    // Reflejo: alguien viene embalado hacia mí.
    for (const o of s.tops) {
      if (o === t || !o.alive || o.dash <= 0) continue;
      const dx = t.x - o.x, dy = t.y - o.y, d = Math.hypot(dx, dy);
      if (d > 190 || (o.vx * dx + o.vy * dy) / (d || 1) < 300 || b.seen === o.dashId) continue;
      b.seen = o.dashId;
      if (s.random() < b.skill * b.style.defensa * 0.75 && t.braceEnergy > 25) {
        b.braceFor = 0.28 + s.random() * 0.2;
        input.brace = true;
        return;
      }
    }

    if (b.next > 0) return;
    b.next = 0.32 - 0.22 * b.skill + s.random() * 0.08;

    let mx = 0, my = 0;
    const toward = (x, y, w) => {
      const dx = x - t.x, dy = y - t.y, d = Math.hypot(dx, dy) || 1;
      mx += (dx / d) * w; my += (dy / d) * w;
    };

    // 1. No salirse de la tiza.
    const fromCenter = Math.hypot(t.x - s.ring.x, t.y - s.ring.y);
    const margin = 60 + 90 * b.skill;
    const outside = fromCenter > s.ring.r - margin;
    // Cerca del borde de la mesa hay que salir ya.
    if (Math.hypot(t.x, t.y) > s.radius - 90) toward(0, 0, 2.5);
    if (outside) toward(s.ring.x, s.ring.y, 2.4);

    // 2. Esquivar lo que se anuncia en el suelo.
    for (const h of s.hazards) {
      if (h.kind === 'chancla' && h.t < h.fuse && Math.hypot(t.x - h.x, t.y - h.y) < h.r + 40 && s.random() < 0.35 + b.skill * 0.6) {
        toward(2 * t.x - h.x, 2 * t.y - h.y, 3);
      }
      if (h.kind === 'canicon' && s.random() < b.skill) {
        const nx = -h.dy, ny = h.dx, side = (t.x - h.x) * nx + (t.y - h.y) * ny;
        if (Math.abs(side) < h.r + 70) toward(t.x + nx * Math.sign(side || 1) * 100, t.y + ny * Math.sign(side || 1) * 100, 2);
      }
    }

    // 3. Elegir rival.
    let target = null, best = -1e9, threat = null, near = 1e9;
    const view = 330 + 300 * b.skill;
    const duel = s.alive <= 3;
    for (const o of s.tops) {
      if (o === t || !o.alive) continue;
      if (s.mode === 'mostro' && !t.boss && !o.boss) continue;
      const d = Math.hypot(o.x - t.x, o.y - t.y);
      if (d < near) { near = d; threat = o; }
      if (d > view && !duel && !t.boss) continue;
      let score = -d / 140 + ((t.spin - o.spin) / 40) * (b.styleName === 'carronero' ? 2 : 1) - (o.r - t.r) / 18;
      if (o.isPlayer) score += s.focus;
      if (o === b.target) score += 0.6;
      if (score > best) { best = score; target = o; }
    }
    b.target = target;

    const scared = !t.boss && t.spin < b.style.miedo && !duel && s.mode !== 'duelo';
    if (scared && threat && near < 260) toward(2 * t.x - threat.x, 2 * t.y - threat.y, 1.6);

    // 4. Botín.
    let loot = null, lootScore = 0;
    for (const p of s.pickups) {
      const d = Math.hypot(p.x - t.x, p.y - t.y);
      if (d > 520 || Math.hypot(p.x - s.ring.x, p.y - s.ring.y) > s.ring.r - 40) continue;
      let value = p.kind === 'pila' ? (t.spin < t.maxSpin * 0.6 ? 7 : 1) : p.kind === 'caja' ? 4 : p.kind === 'canica' ? 1.4 : 1;
      value /= 60 + d;
      if (value > lootScore) { lootScore = value; loot = p; }
    }

    const hunger = target ? b.style.agresivo * (duel ? 3 : 1) * (t.boss ? 4 : 1) * (s.t < 12 && !duel && !t.boss ? 0.35 : 1) : 0;
    const greed = loot ? b.style.botin * clamp(lootScore * 140, 0, 1.6) : 0;

    if (target && !scared && hunger >= greed * 0.9) {
      const d = Math.hypot(target.x - t.x, target.y - t.y);
      const lead = 0.18 * b.skill;
      let ax = target.x + target.vx * lead, ay = target.y + target.vy * lead;
      // Los hábiles se colocan del lado del centro para empujar hacia afuera.
      if (b.skill > 0.5 && d > 170) {
        const ox = target.x - s.ring.x, oy = target.y - s.ring.y, ol = Math.hypot(ox, oy) || 1;
        ax -= (ox / ol) * 90; ay -= (oy / ol) * 90;
      }
      toward(ax, ay, 1.2 * hunger);
      const reach = 175 + t.r + target.r;
      if (d < reach && t.dashCharges > 0 && b.dashWait <= 0 && !(target.brace && s.random() < b.skill)) {
        if (s.random() < 0.25 + 0.6 * b.skill) {
          const err = (1 - b.skill) * 0.55;
          const a = Math.atan2(target.y + target.vy * lead - t.y, target.x + target.vx * lead - t.x) + s.random.range(-err, err);
          const ex = t.x + Math.cos(a) * 230, ey = t.y + Math.sin(a) * 230;
          // No lanzarse fuera de la ronda.
          if (Math.hypot(ex - s.ring.x, ey - s.ring.y) < s.ring.r + 30 || s.random() > b.skill) {
            input.dx = Math.cos(a); input.dy = Math.sin(a);
            input.dash = true;
            b.dashWait = 1.5 - b.skill + s.random() * 1.2;
            return;
          }
        }
        b.dashWait = 0.35;
      }
    } else if (loot) {
      toward(loot.x, loot.y, 1.3);
    } else {
      toward(s.ring.x + Math.cos(b.wander) * s.ring.r * 0.5, s.ring.y + Math.sin(b.wander) * s.ring.r * 0.5, 0.7);
      b.wander += s.random.range(-0.5, 0.5);
    }

    // 5. Rodear ladrillos.
    for (const o of s.blocks) {
      const dx = t.x - o.x, dy = t.y - o.y, d = Math.hypot(dx, dy);
      if (d < o.r + t.r + 45 && o.kind === 'ladrillo') { mx += (dx / d) * 0.9; my += (dy / d) * 0.9; }
    }

    const l = Math.hypot(mx, my);
    if (l > 0.01) { input.dx = mx / l; input.dy = my / l; } else { input.dx = 0; input.dy = 0; }
  }

  Q.think = think;
})(
  typeof window !== 'undefined' ? window.Q : module.exports,
  typeof window !== 'undefined' ? window.Q : require('./core.js')
);
