/* Dibujo: trompos con cara, la mesa pintada, objetos y peligros. */
(function (Q) {
  'use strict';
  const { clamp, rng } = Q;
  const TILT = 0.74;
  const INK = '#14041f';
  const C = { fucsia: '#ff2e88', amarillo: '#ffe600', verde: '#7dff3a', celeste: '#23d8ff', naranja: '#ff7a00' };
  const skin = (id) => Q.TROMPOS.find((t) => t.id === id) || Q.TROMPOS[0];

  function star(g, x, y, points, r1, r2, rot) {
    g.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const a = (i / (points * 2)) * 6.2832 + (rot || 0), r = i % 2 ? r2 : r1;
      g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    g.closePath();
  }

  function bodyPath(g, r) {
    g.beginPath();
    g.moveTo(-0.13 * r, -0.34 * r);
    g.bezierCurveTo(-0.45 * r, -0.55 * r, -1.08 * r, -0.95 * r, -1.02 * r, -1.38 * r);
    g.bezierCurveTo(-0.98 * r, -1.75 * r, -0.55 * r, -1.9 * r, 0, -1.9 * r);
    g.bezierCurveTo(0.55 * r, -1.9 * r, 0.98 * r, -1.75 * r, 1.02 * r, -1.38 * r);
    g.bezierCurveTo(1.08 * r, -0.95 * r, 0.45 * r, -0.55 * r, 0.13 * r, -0.34 * r);
    g.closePath();
  }

  /** Dibuja un trompo con la punta apoyada en (0,0). */
  function trompo(g, o) {
    const r = o.r, k = skin(o.trompo).colors, line = Math.max(2.5, r * 0.11);
    g.save();
    g.rotate(o.lean || 0);
    g.lineJoin = g.lineCap = 'round';
    // punta de metal
    g.beginPath(); g.moveTo(0, 0); g.lineTo(-0.15 * r, -0.4 * r); g.lineTo(0.15 * r, -0.4 * r); g.closePath();
    g.fillStyle = '#e8eef7'; g.strokeStyle = INK; g.lineWidth = line; g.stroke(); g.fill();
    // cabeza
    g.beginPath(); g.moveTo(-0.17 * r, -1.82 * r); g.lineTo(-0.2 * r, -2.2 * r);
    g.quadraticCurveTo(0, -2.38 * r, 0.2 * r, -2.2 * r); g.lineTo(0.17 * r, -1.82 * r); g.closePath();
    g.fillStyle = k[3]; g.stroke(); g.fill();

    bodyPath(g, r);
    g.lineWidth = line * 2; g.stroke();
    g.fillStyle = k[0]; g.fill();
    g.save();
    bodyPath(g, r);
    g.clip();
    const band = (y, h, color) => {
      g.strokeStyle = color; g.lineWidth = h * r; g.beginPath();
      g.moveTo(-1.2 * r, y * r); g.quadraticCurveTo(0, (y + 0.3) * r, 1.2 * r, y * r); g.stroke();
    };
    band(-1.68, 0.2, k[1]);
    band(-0.95, 0.26, k[2]);
    band(-0.66, 0.1, k[3]);
    // las franjas que cruzan delatan el giro
    for (let i = 0; i < 4; i++) {
      const a = o.angle * 0.55 + i * 1.5708, c = Math.cos(a);
      if (c <= 0.05) continue;
      const x = Math.sin(a) * r;
      g.strokeStyle = i % 2 ? k[1] : k[2];
      g.globalAlpha = 0.9;
      g.lineWidth = r * 0.17 * c;
      g.beginPath(); g.moveTo(x * 0.55, -1.9 * r); g.quadraticCurveTo(x * 1.25, -1.2 * r, x * 0.12, -0.34 * r); g.stroke();
      g.globalAlpha = 1;
    }
    const shade = g.createLinearGradient(-r, 0, r, 0);
    shade.addColorStop(0, 'rgba(255,255,255,.34)'); shade.addColorStop(0.35, 'rgba(255,255,255,0)'); shade.addColorStop(1, 'rgba(10,0,25,.5)');
    g.fillStyle = shade; g.fillRect(-1.2 * r, -2 * r, 2.4 * r, 1.8 * r);
    g.restore();
    face(g, o, r, line);
    g.restore();
  }

  function face(g, o, r, line) {
    const y = -1.3 * r, lx = clamp(o.lookX || 0, -1, 1) * 0.07 * r, ly = clamp(o.lookY || 0, -1, 1) * 0.06 * r;
    g.strokeStyle = INK;
    for (const side of [-1, 1]) {
      const x = side * 0.33 * r;
      if (o.mood === 'hurt') {
        g.lineWidth = line;
        g.beginPath(); g.moveTo(x + side * 0.16 * r, y - 0.14 * r); g.lineTo(x - side * 0.1 * r, y); g.lineTo(x + side * 0.16 * r, y + 0.14 * r); g.stroke();
        continue;
      }
      if (o.mood === 'brace') {
        g.lineWidth = line; g.beginPath(); g.moveTo(x - 0.18 * r, y); g.lineTo(x + 0.18 * r, y); g.stroke();
        continue;
      }
      g.beginPath(); g.arc(x, y, 0.24 * r, 0, 6.29); g.fillStyle = '#fff'; g.lineWidth = line * 0.8; g.stroke(); g.fill();
      g.fillStyle = INK; g.beginPath();
      if (o.mood === 'dizzy') {
        g.lineWidth = line * 0.6;
        for (let i = 0; i < 18; i++) { const a = i * 0.7 + o.angle * side, d = i * 0.011 * r; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * d, y + Math.sin(a) * d); }
        g.stroke();
      } else { g.arc(x + lx, y + ly, 0.11 * r, 0, 6.29); g.fill(); }
      if (o.mood === 'angry') {
        g.lineWidth = line * 1.1; g.beginPath(); g.moveTo(x + side * 0.26 * r, y - 0.4 * r); g.lineTo(x - side * 0.2 * r, y - 0.19 * r); g.stroke();
      }
    }
    g.lineWidth = line * 0.8;
    const cara = o.cara;
    if (cara === 'lentes') {
      g.fillStyle = INK;
      for (const side of [-1, 1]) { g.beginPath(); g.roundRect(side * 0.34 * r - 0.28 * r, y - 0.17 * r, 0.56 * r, 0.34 * r, 0.09 * r); g.fill(); }
      g.fillRect(-0.1 * r, y - 0.1 * r, 0.2 * r, 0.07 * r);
      g.strokeStyle = C.celeste; g.beginPath(); g.moveTo(-0.5 * r, y - 0.04 * r); g.lineTo(-0.38 * r, y - 0.1 * r); g.stroke();
    } else if (cara === 'bigote') {
      g.fillStyle = INK; g.beginPath(); g.moveTo(0, y + 0.26 * r);
      g.bezierCurveTo(-0.3 * r, y + 0.16 * r, -0.4 * r, y + 0.55 * r, -0.75 * r, y + 0.28 * r);
      g.bezierCurveTo(-0.55 * r, y + 0.75 * r, -0.15 * r, y + 0.62 * r, 0, y + 0.42 * r);
      g.bezierCurveTo(0.15 * r, y + 0.62 * r, 0.55 * r, y + 0.75 * r, 0.75 * r, y + 0.28 * r);
      g.bezierCurveTo(0.4 * r, y + 0.55 * r, 0.3 * r, y + 0.16 * r, 0, y + 0.26 * r); g.fill();
    } else if (cara === 'parche') {
      g.fillStyle = INK; g.beginPath(); g.arc(0.33 * r, y, 0.27 * r, 0, 6.29); g.fill();
      g.strokeStyle = INK; g.beginPath(); g.moveTo(-0.9 * r, y - 0.38 * r); g.lineTo(0.95 * r, y + 0.12 * r); g.stroke();
    } else if (cara === 'chullo') {
      g.fillStyle = C.fucsia; g.strokeStyle = INK; g.beginPath(); g.moveTo(-0.85 * r, -1.66 * r); g.quadraticCurveTo(0, -2.75 * r, 0.85 * r, -1.66 * r); g.quadraticCurveTo(0, -1.9 * r, -0.85 * r, -1.66 * r); g.stroke(); g.fill();
      for (const side of [-1, 1]) { g.beginPath(); g.moveTo(side * 0.85 * r, -1.66 * r); g.quadraticCurveTo(side * 1.2 * r, -1.4 * r, side * 1.0 * r, -0.95 * r); g.lineWidth = line * 1.6; g.strokeStyle = C.fucsia; g.stroke(); g.fillStyle = C.amarillo; g.beginPath(); g.arc(side * r, -0.92 * r, 0.12 * r, 0, 6.29); g.fill(); }
      g.strokeStyle = C.amarillo; g.lineWidth = line; g.beginPath(); g.moveTo(-0.6 * r, -1.95 * r); g.lineTo(-0.3 * r, -2.06 * r); g.lineTo(0, -1.96 * r); g.lineTo(0.3 * r, -2.06 * r); g.lineTo(0.6 * r, -1.95 * r); g.stroke();
      g.fillStyle = C.celeste; g.beginPath(); g.arc(0, -2.24 * r, 0.15 * r, 0, 6.29); g.fill();
    } else if (cara === 'corona') {
      g.fillStyle = C.amarillo; g.strokeStyle = INK; g.beginPath(); g.moveTo(-0.62 * r, -1.75 * r); g.lineTo(-0.75 * r, -2.5 * r); g.lineTo(-0.3 * r, -2.12 * r); g.lineTo(0, -2.65 * r); g.lineTo(0.3 * r, -2.12 * r); g.lineTo(0.75 * r, -2.5 * r); g.lineTo(0.62 * r, -1.75 * r); g.closePath(); g.stroke(); g.fill();
      g.fillStyle = C.fucsia; g.beginPath(); g.arc(0, -1.97 * r, 0.1 * r, 0, 6.29); g.fill();
    }
  }

  /** La mesa se pinta una sola vez por partida. */
  function paintArena(radius, seed) {
    const pad = 150, size = (radius + pad) * 2, scale = Math.min(0.85, 2300 / size);
    const c = document.createElement('canvas');
    c.width = c.height = Math.ceil(size * scale);
    const g = c.getContext('2d'), r = rng(seed);
    g.scale(scale, scale); g.translate(size / 2, size / 2);
    const edge = radius + 55;
    // canto de la mesa a franjas
    for (let i = 0; i < 56; i++) {
      g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, edge + 52, (i / 56) * 6.2832, ((i + 1) / 56) * 6.2832 + 0.01);
      g.fillStyle = [C.fucsia, C.amarillo, C.celeste, C.amarillo][i % 4]; g.fill();
    }
    g.lineWidth = 10; g.strokeStyle = INK; g.beginPath(); g.arc(0, 0, edge + 52, 0, 6.29); g.stroke();
    g.fillStyle = '#34185a'; g.beginPath(); g.arc(0, 0, edge, 0, 6.29); g.fill(); g.lineWidth = 14; g.stroke();
    g.save(); g.beginPath(); g.arc(0, 0, edge - 6, 0, 6.29); g.clip();
    // gajos y anillos pintados
    for (let i = 0; i < 24; i += 2) { g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, edge, (i / 24) * 6.2832, ((i + 1) / 24) * 6.2832); g.fillStyle = 'rgba(110,50,170,.2)'; g.fill(); }
    [[0.82, C.fucsia], [0.58, C.celeste], [0.33, C.verde]].forEach(([f, color]) => {
      g.strokeStyle = color; g.globalAlpha = 0.28; g.lineWidth = 26; g.beginPath(); g.arc(0, 0, radius * f, 0, 6.29); g.stroke();
      g.lineWidth = 5; g.globalAlpha = 0.5; g.beginPath(); g.arc(0, 0, radius * f - 26, 0, 6.29); g.stroke();
    });
    g.globalAlpha = 0.5; g.fillStyle = C.amarillo; star(g, 0, 0, 16, radius * 0.19, radius * 0.1, 0.1); g.fill();
    g.globalAlpha = 1; g.fillStyle = '#34185a'; g.beginPath(); g.arc(0, 0, radius * 0.085, 0, 6.29); g.fill();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `${radius * 0.17}px Anton, Impact, sans-serif`;
    g.globalAlpha = 0.2; g.fillStyle = '#fff';
    ['QUIÑE', 'BARRIO', 'SIN LLORAR', 'DALE'].forEach((w, i) => { g.save(); g.rotate((i * Math.PI) / 2 + 0.4); g.fillText(w, 0, -radius * 0.69); g.restore(); });
    // rayuelas, dibujos de tiza y grano
    g.globalAlpha = 0.3; g.strokeStyle = '#fff'; g.lineWidth = 5; g.font = `42px Anton, Impact, sans-serif`;
    for (let k = 0; k < 3; k++) {
      g.save(); const a = r() * 6.29; g.translate(Math.cos(a) * radius * 0.45, Math.sin(a) * radius * 0.45); g.rotate(r() * 6.29);
      for (let i = 0; i < 6; i++) { const x = i === 3 || i === 4 ? (i === 3 ? -36 : 36) : 0, yy = -(i > 3 ? i - 1 : i) * 72; g.strokeRect(x - 36, yy - 36, 72, 72); g.fillText(String(i + 1), x, yy); }
      g.restore();
    }
    for (let i = 0; i < 70; i++) {
      const x = r.range(-radius, radius), y = r.range(-radius, radius);
      g.strokeStyle = r.pick([C.fucsia, C.verde, C.celeste, C.naranja, '#ffffff']);
      g.globalAlpha = r.range(0.18, 0.45); g.lineWidth = r.range(3, 6);
      const kind = r.int(0, 3);
      if (kind === 0) { star(g, x, y, 5, 24, 10, r() * 6); g.stroke(); }
      else if (kind === 1) { g.beginPath(); for (let j = 0; j < 7; j++) g.lineTo(x + j * 14, y + (j % 2) * 18); g.stroke(); }
      else if (kind === 2) { g.beginPath(); for (let j = 0; j < 40; j++) g.lineTo(x + Math.cos(j * 0.45) * j * 0.9, y + Math.sin(j * 0.45) * j * 0.9); g.stroke(); }
      else { g.beginPath(); g.moveTo(x - 14, y - 14); g.lineTo(x + 14, y + 14); g.moveTo(x + 14, y - 14); g.lineTo(x - 14, y + 14); g.stroke(); }
    }
    for (let i = 0; i < 5000; i++) {
      g.globalAlpha = r.range(0.05, 0.22); g.fillStyle = r() > 0.5 ? '#fff' : INK;
      g.fillRect(r.range(-edge, edge), r.range(-edge, edge), r.range(2, 6), r.range(2, 6));
    }
    g.restore();
    return { canvas: c, size };
  }

  function block(g, o, time) {
    g.save(); g.translate(o.x, o.y * TILT); g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = 5;
    g.fillStyle = 'rgba(10,0,20,.35)'; g.beginPath(); g.ellipse(9, 8, o.r * 1.15, o.r * 0.8, 0, 0, 6.29); g.fill();
    if (o.kind === 'resorte') {
      const s = 1 + o.pulse * 0.35;
      g.scale(s, s);
      [[0, C.fucsia, 1], [-12, C.amarillo, 0.86], [-24, C.celeste, 0.7]].forEach(([y, color, f]) => { g.fillStyle = color; g.beginPath(); g.ellipse(0, y, o.r * f, o.r * f * TILT, 0, 0, 6.29); g.fill(); g.stroke(); });
      g.fillStyle = '#fff'; star(g, 0, -24, 6, o.r * 0.36, o.r * 0.15, time * 2); g.fill();
    } else {
      const w = o.r * 0.86, h = o.r * 0.62, tall = 34;
      g.fillStyle = '#8e2f1c'; g.beginPath(); g.roundRect(-w, -h, w * 2, h * 2, 10); g.fill(); g.stroke();
      g.fillStyle = '#e4572e'; g.beginPath(); g.roundRect(-w, -h - tall, w * 2, h * 2, 10); g.fill(); g.stroke();
      g.fillStyle = INK; for (const x of [-0.5, 0, 0.5]) { g.beginPath(); g.ellipse(x * w, -tall, 6, 11, 0, 0, 6.29); g.fill(); }
    }
    g.restore();
  }

  function pickup(g, p, time) {
    const bob = Math.sin(time * 5 + p.id) * 4;
    g.save(); g.translate(p.x, p.y * TILT);
    g.fillStyle = 'rgba(10,0,20,.35)'; g.beginPath(); g.ellipse(2, 3, 10, 5, 0, 0, 6.29); g.fill();
    g.strokeStyle = INK; g.lineWidth = 3;
    if (p.kind === 'canica') {
      g.fillStyle = [C.celeste, C.verde, C.fucsia][p.id % 3]; g.beginPath(); g.arc(0, -7 + bob * 0.3, 9, 0, 6.29); g.stroke(); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(-3, -10 + bob * 0.3, 3, 0, 6.29); g.fill();
    } else if (p.kind === 'chapa') {
      g.translate(0, -12 + bob); g.scale(Math.max(0.25, Math.abs(Math.cos(time * 3 + p.id))), 1);
      g.fillStyle = C.amarillo; star(g, 0, 0, 14, 15, 12, 0); g.stroke(); g.fill();
      g.fillStyle = C.naranja; g.beginPath(); g.arc(0, 0, 6.5, 0, 6.29); g.fill();
    } else if (p.kind === 'pila') {
      g.translate(0, -18 + bob); g.rotate(0.3);
      g.fillStyle = C.verde; g.beginPath(); g.roundRect(-10, -15, 20, 32, 4); g.stroke(); g.fill(); g.fillRect(-4, -20, 8, 5); g.strokeRect(-4, -20, 8, 5);
      g.fillStyle = INK; g.fillRect(-2, -8, 4, 16); g.fillRect(-7, -2, 14, 4);
    } else {
      g.translate(0, -24 + bob); g.rotate(Math.sin(time * 3 + p.id) * 0.15);
      g.fillStyle = C.fucsia; g.beginPath(); g.roundRect(-20, -20, 40, 40, 6); g.stroke(); g.fill();
      g.fillStyle = C.amarillo; g.fillRect(-4, -20, 8, 40); g.fillRect(-20, -4, 40, 8);
      g.fillStyle = '#fff'; g.font = '28px Anton, Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 5; g.strokeText('?', 0, 1); g.fillText('?', 0, 1);
    }
    g.restore();
  }

  function sandal(g) {
    g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = 8;
    g.fillStyle = '#1767e8'; g.beginPath(); g.moveTo(-55, -130); g.bezierCurveTo(-100, -90, -50, -20, -68, 55); g.bezierCurveTo(-75, 140, 75, 140, 68, 55); g.bezierCurveTo(52, -20, 95, -110, 25, -140); g.bezierCurveTo(0, -150, -35, -148, -55, -130); g.fill(); g.stroke();
    g.strokeStyle = INK; g.lineWidth = 26; g.beginPath(); g.moveTo(-60, -20); g.quadraticCurveTo(-20, -35, 0, -88); g.quadraticCurveTo(20, -35, 58, -20); g.stroke();
    g.strokeStyle = C.amarillo; g.lineWidth = 14; g.stroke();
    g.fillStyle = C.amarillo; g.beginPath(); g.arc(0, -88, 13, 0, 6.29); g.fill();
  }

  function hazardGround(g, h, time) {
    g.save();
    if (h.kind === 'chancla' && h.t < h.fuse) {
      const k = h.t / h.fuse;
      g.translate(h.x, h.y * TILT); g.scale(1, TILT);
      g.fillStyle = `rgba(20,0,10,${0.2 + 0.4 * k})`; g.beginPath(); g.arc(0, 0, h.r * (0.35 + 0.65 * k), 0, 6.29); g.fill();
      g.strokeStyle = Math.sin(time * 24) > 0 ? C.amarillo : C.fucsia; g.lineWidth = 9; g.setLineDash([24, 16]); g.lineDashOffset = -time * 80;
      g.beginPath(); g.arc(0, 0, h.r, 0, 6.29); g.stroke();
    } else if (h.kind === 'canicon' && h.t < h.fuse) {
      g.scale(1, TILT);
      g.strokeStyle = `rgba(255,230,0,${0.25 + 0.2 * Math.sin(time * 22)})`; g.lineWidth = h.r * 2; g.setLineDash([60, 40]);
      g.beginPath(); g.moveTo(h.x, h.y); g.lineTo(h.x + h.dx * 3200, h.y + h.dy * 3200); g.stroke();
    }
    g.restore();
  }

  function hazardAir(g, h, time) {
    if (h.kind === 'chancla') {
      const fall = clamp((h.fuse - h.t) / 0.35, 0, 1);
      if (h.t < h.fuse - 0.35) return;
      g.save(); g.translate(h.x, h.y * TILT - 700 * fall * fall);
      g.globalAlpha = h.t > h.fuse + 0.35 ? Math.max(0, 1 - (h.t - h.fuse - 0.35) / 0.35) : 1;
      g.rotate(-0.5 + fall); g.scale(1.2, h.t >= h.fuse ? 0.85 : 1.2);
      sandal(g); g.restore();
    } else if (h.t >= h.fuse) {
      g.save(); g.translate(h.x, h.y * TILT);
      g.fillStyle = 'rgba(10,0,20,.4)'; g.beginPath(); g.ellipse(14, 10, h.r, h.r * 0.5, 0, 0, 6.29); g.fill();
      g.translate(0, -h.r * 0.8);
      const grad = g.createRadialGradient(-20, -24, 6, 0, 0, h.r);
      grad.addColorStop(0, '#e9fdff'); grad.addColorStop(0.45, C.celeste); grad.addColorStop(1, '#14307a');
      g.fillStyle = grad; g.strokeStyle = INK; g.lineWidth = 7; g.beginPath(); g.arc(0, 0, h.r, 0, 6.29); g.fill(); g.stroke();
      g.rotate(time * 11); g.strokeStyle = C.fucsia; g.lineWidth = 12; g.beginPath(); g.arc(0, 0, h.r * 0.55, 0, 2.4); g.stroke();
      g.strokeStyle = C.amarillo; g.beginPath(); g.arc(0, 0, h.r * 0.55, 3.14, 5.2); g.stroke();
      g.restore();
    }
  }

  Object.assign(Q, { art: { TILT, INK, C, star, trompo, paintArena, block, pickup, hazardGround, hazardAir, sandal, skin } });
})(window.Q);
