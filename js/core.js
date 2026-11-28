/* Azar con semilla y matemáticas. Sin DOM. */
(function (Q) {
  'use strict';
  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rng(seed) {
    let a = (typeof seed === 'string' ? hash(seed) : seed) >>> 0;
    const f = () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    f.range = (x, y) => x + f() * (y - x);
    f.int = (x, y) => Math.floor(f.range(x, y + 1));
    f.pick = (l) => l[Math.floor(f() * l.length)];
    f.shuffle = (l) => {
      const c = l.slice();
      for (let i = c.length - 1; i > 0; i--) { const j = Math.floor(f() * (i + 1)); [c[i], c[j]] = [c[j], c[i]]; }
      return c;
    };
    return f;
  }
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  Object.assign(Q, { hash, rng, clamp, lerp, dist });
})(typeof window !== 'undefined' ? (window.Q = window.Q || {}) : module.exports);
