/* Partículas y rótulos. */
(function (Q) {
  'use strict';
  const { C, INK, TILT, star } = Q.art;
  const parts = [];
  const MAX = 1500;
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (l) => l[(Math.random() * l.length) | 0];
  const add = (p) => { if (parts.length < MAX) { p.age = p.age || 0; parts.push(p); } };

  const fx = {
    parts,
    clear() { parts.length = 0; },
    // x, y en el mundo; z es la altura sobre la mesa.
    burst(x, y, n, colors, force, shape, size) {
      for (let i = 0; i < n; i++) {
        const a = rand(0, 6.283), v = rand(0.2, 1) * force;
        add({ k: 'bit', x, y, z: rand(10, 45), vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: rand(40, 380), g: 900,
          color: pick(colors), shape: shape || 'square', size: rand(0.6, 1.4) * (size || 7), rot: rand(0, 6), spin: rand(-14, 14), life: rand(0.45, 1.05) });
      }
    },
    sparks(x, y, n, color, force) {
      for (let i = 0; i < n; i++) {
        const a = rand(0, 6.283), v = rand(0.35, 1) * force;
        add({ k: 'streak', x, y, z: 30, vx: Math.cos(a) * v, vy: Math.sin(a) * v, color, size: rand(3, 6), life: rand(0.18, 0.42) });
      }
    },
    ring(x, y, color, radius, life, width) { add({ k: 'ring', x, y, color, size: radius, life: life || 0.45, width: width || 12 }); },
    pow(x, y, size, color) { add({ k: 'pow', x, y, size, color: color || C.amarillo, life: 0.22, rot: rand(0, 6) }); },
    trail(x, y, estela) {
      add({ k: 'bit', x: x + rand(-12, 12), y: y + rand(-8, 8), z: rand(4, 24), vx: rand(-30, 30), vy: rand(-30, 30), vz: rand(10, 70), g: estela.shape === 'flame' || estela.shape === 'note' ? -60 : 160,
        color: pick(estela.colors), shape: estela.shape, size: rand(5, 10), rot: rand(0, 6), spin: estela.shape === 'note' || estela.shape === 'heart' ? 0 : rand(-6, 6), life: rand(0.35, 0.7) });
    },
    dust(x, y, n, color) {
      for (let i = 0; i < n; i++) add({ k: 'dust', x: x + rand(-15, 15), y: y + rand(-10, 10), vx: rand(-70, 70), vy: rand(-50, 50), color: color || 'rgba(235,215,255,', size: rand(7, 17), life: rand(0.3, 0.7) });
    },
    bolt(a, b) {
      const pts = [];
      for (let i = 0; i <= 7; i++) { const k = i / 7, j = i % 7 ? 26 : 0; pts.push([a.x + (b.x - a.x) * k + rand(-j, j), (a.y + (b.y - a.y) * k) * TILT - 40 + rand(-j, j)]); }
      add({ k: 'bolt', pts, life: 0.25 });
    },
    text(x, y, str, color, size, z) { add({ k: 'text', x, y, z: z === undefined ? 80 : z, str, color, size: size || 34, life: 0.95, rot: rand(-0.14, 0.14) }); },
    bubble(top, str) { add({ k: 'bubble', top, str, life: 1.4 }); },

    update(dt) {
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.age += dt;
        if (p.age >= p.life) { parts[i] = parts[parts.length - 1]; parts.pop(); continue; }
        if (p.k === 'bit') {
          p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vz -= p.g * dt; p.rot += p.spin * dt;
          if (p.z < 0) { p.z = 0; p.vz *= -0.4; p.vx *= 0.6; p.vy *= 0.6; }
        } else if (p.k === 'streak') { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= Math.pow(0.02, dt); p.vy *= Math.pow(0.02, dt); }
        else if (p.k === 'dust') { p.x += p.vx * dt; p.y += p.vy * dt; p.size += 34 * dt; }
        else if (p.k === 'text') p.z += 55 * dt;
      }
    },

    draw(g, high) {
      for (const p of parts) {
        const u = p.age / p.life, fade = 1 - u;
        const low = p.k === 'dust' || p.k === 'ring';
        if (low === high) continue;
        g.save();
        if (p.k === 'dust') { g.fillStyle = p.color + (0.28 * fade).toFixed(3) + ')'; g.beginPath(); g.ellipse(p.x, p.y * TILT, p.size, p.size * 0.7, 0, 0, 6.29); g.fill(); }
        else if (p.k === 'ring') { const r = p.size * (1 - fade * fade * fade); g.globalAlpha = fade; g.strokeStyle = p.color; g.lineWidth = p.width * fade + 2; g.beginPath(); g.ellipse(p.x, p.y * TILT, r, r * TILT, 0, 0, 6.29); g.stroke(); }
        else if (p.k === 'bit') {
          g.globalAlpha = Math.min(1, fade * 2.5); g.translate(p.x, p.y * TILT - p.z); g.rotate(p.rot); g.fillStyle = p.color; const s = p.size;
          if (p.shape === 'square') g.fillRect(-s / 2, -s / 3, s, s * 0.7);
          else if (p.shape === 'spark' || p.shape === 'star') { star(g, 0, 0, p.shape === 'star' ? 5 : 4, s, s * 0.35, 0); g.fill(); }
          else if (p.shape === 'heart') { g.beginPath(); g.moveTo(0, s * 0.8); g.bezierCurveTo(-s * 1.5, -s * 0.2, -s * 0.5, -s * 1.2, 0, -s * 0.35); g.bezierCurveTo(s * 0.5, -s * 1.2, s * 1.5, -s * 0.2, 0, s * 0.8); g.fill(); }
          else if (p.shape === 'note') { g.beginPath(); g.ellipse(-s * 0.3, s * 0.5, s * 0.45, s * 0.32, -0.4, 0, 6.29); g.fill(); g.fillRect(0, -s, s * 0.18, s * 1.5); g.fillRect(0, -s, s * 0.65, s * 0.28); }
          else { g.globalCompositeOperation = 'lighter'; g.beginPath(); g.arc(0, 0, s * fade + 1, 0, 6.29); g.fill(); }
        } else if (p.k === 'streak') {
          g.globalAlpha = fade; g.strokeStyle = p.color; g.lineWidth = p.size * fade + 1; g.lineCap = 'round';
          g.beginPath(); g.moveTo(p.x, p.y * TILT - p.z); g.lineTo(p.x - p.vx * 0.055, (p.y - p.vy * 0.055) * TILT - p.z); g.stroke();
        } else if (p.k === 'pow') {
          g.translate(p.x, p.y * TILT - 36); const s = p.size * (0.5 + u);
          g.globalAlpha = Math.min(1, fade * 1.6); g.fillStyle = p.color; g.strokeStyle = INK; g.lineWidth = 5; star(g, 0, 0, 9, s, s * 0.48, p.rot); g.fill(); g.stroke();
          g.fillStyle = '#fff'; star(g, 0, 0, 9, s * 0.5, s * 0.22, p.rot + 0.3); g.fill();
        } else if (p.k === 'bolt') {
          g.globalAlpha = fade; g.lineJoin = 'round';
          for (const [w, color] of [[16, C.celeste], [6, '#fff']]) { g.strokeStyle = color; g.lineWidth = w; g.beginPath(); p.pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.stroke(); }
        } else if (p.k === 'text') {
          g.translate(p.x, p.y * TILT - p.z); g.rotate(p.rot);
          const pop = p.age < 0.14 ? 0.4 + (p.age / 0.14) * 0.85 : Math.max(1, 1.25 - (p.age - 0.14) * 2);
          g.scale(pop, pop); g.globalAlpha = Math.min(1, fade * 2.2);
          label(g, p.str, 0, 0, p.size, p.color);
        } else if (p.k === 'bubble' && p.top.alive) {
          g.translate(p.top.x, p.top.y * TILT - p.top.r * 2.5 - 52); g.globalAlpha = Math.min(1, fade * 3);
          g.font = '20px "Archivo Black", Arial, sans-serif'; const w = g.measureText(p.str).width + 24;
          g.fillStyle = '#fff'; g.strokeStyle = INK; g.lineWidth = 4; g.beginPath(); g.roundRect(-w / 2, -20, w, 36, 12); g.stroke(); g.fill();
          g.beginPath(); g.moveTo(-7, 15); g.lineTo(0, 29); g.lineTo(8, 15); g.fill();
          g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(p.str, 0, -1);
        }
        g.restore();
      }
    },
  };

  /** Rótulo chicha: relleno vivo, borde de tinta y sombra desplazada. */
  function label(g, str, x, y, size, color, align) {
    g.font = `${size}px Anton, Impact, "Arial Narrow", sans-serif`;
    g.textAlign = align || 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.strokeStyle = INK; g.lineWidth = size * 0.22;
    g.strokeText(str, x + size * 0.07, y + size * 0.09); g.fillStyle = INK; g.fillText(str, x + size * 0.07, y + size * 0.09);
    g.strokeText(str, x, y); g.fillStyle = color; g.fillText(str, x, y);
  }

  Q.fx = fx;
  Q.label = label;
})(window.Q);
