/* Sonido y una cumbia generada en el momento con Web Audio. */
(function (Q) {
  'use strict';
  const NOTE = (n) => 220 * Math.pow(2, n / 12); // semitonos desde La3
  // Frases de dos compases en La menor (null = silencio), una nota por corchea.
  const PHRASES = [
    [12, null, 15, 12, 19, null, 17, 15, 14, null, 11, 14, 12, null, null, null],
    [19, 19, null, 17, 15, null, 17, 19, 20, null, 19, 17, 19, null, 14, null],
    [24, null, 22, 19, null, 17, 19, null, 15, 17, 15, 12, 11, null, 12, null],
    [null, 12, 14, 15, 17, null, 15, 14, 16, null, 20, 16, 19, null, null, null],
  ];
  const CHORDS = [0, 0, -5, 0, -2, -4, -5, 0]; // bajo por compás

  const audio = {
    ctx: null, sfx: null, mus: null, noise: null, next: 0, step: 0, intensity: 0, playing: false,
    settings: { music: true, sound: true },

    unlock() {
      if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = (this.ctx = new AC());
      const comp = ctx.createDynamicsCompressor(); comp.connect(ctx.destination);
      this.sfx = ctx.createGain(); this.sfx.connect(comp);
      this.mus = ctx.createGain(); this.mus.connect(comp);
      const echo = ctx.createDelay(); echo.delayTime.value = 0.3;
      const back = ctx.createGain(); back.gain.value = 0.28;
      echo.connect(back).connect(echo); echo.connect(this.mus); this.echo = echo;
      const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.noise = buf;
      this.apply(this.settings);
    },
    apply(s) {
      this.settings = s;
      if (!this.ctx) return;
      this.sfx.gain.value = s.sound ? 0.75 : 0;
      this.mus.gain.value = s.music ? 0.42 : 0;
    },
    tone(type, f0, f1, dur, vol, when, bus) {
      if (!this.ctx) return;
      const t = when || this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(bus || this.sfx); o.start(t); o.stop(t + dur + 0.02);
      return g;
    },
    hiss(freq, q, dur, vol, when, bus, sweep) {
      if (!this.ctx) return;
      const t = when || this.ctx.currentTime, src = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
      src.buffer = this.noise; f.type = 'bandpass'; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
      if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t + dur);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f).connect(g).connect(bus || this.sfx); src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02);
    },
    // vol permite atenuar lo que pasa lejos del jugador
    play(name, vol) {
      if (!this.ctx || !this.settings.sound) return;
      const v = vol === undefined ? 1 : vol, t = this.ctx.currentTime;
      if (v < 0.04) return;
      const seq = (notes, type, gap, len, amp) => notes.forEach((n, i) => this.tone(type, NOTE(n), NOTE(n), len, amp * v, t + i * gap));
      switch (name) {
        case 'bump': this.tone('triangle', 420 + Math.random() * 120, 180, 0.07, 0.18 * v); this.hiss(2600, 2, 0.04, 0.12 * v); break;
        case 'clash': this.tone('square', 260, 70, 0.14, 0.22 * v); this.hiss(1500, 0.8, 0.16, 0.4 * v); this.tone('triangle', 900, 300, 0.08, 0.2 * v); break;
        case 'dash': this.hiss(500, 1.2, 0.22, 0.3 * v, t, null, 3200); break;
        case 'brace': this.tone('sine', 150, 90, 0.12, 0.25 * v); break;
        case 'parry': [1320, 1760, 2637].forEach((f, i) => this.tone('sine', f, f * 0.99, 0.5, 0.2 * v, t + i * 0.025)); this.hiss(5000, 3, 0.1, 0.3 * v); break;
        case 'out': this.tone('sawtooth', 500, 60, 0.4, 0.22 * v); this.hiss(700, 0.7, 0.3, 0.3 * v); break;
        case 'kill': seq([12, 19, 24], 'square', 0.07, 0.16, 0.16); break;
        case 'slam': this.tone('sine', 160, 34, 0.5, 0.7 * v); this.hiss(1100, 0.5, 0.18, 0.7 * v); break;
        case 'warn': seq([19, 13, 19], 'square', 0.11, 0.09, 0.11); break;
        case 'spring': this.tone('sine', 200, 900, 0.2, 0.28 * v); break;
        case 'chapa': seq([24, 31], 'square', 0.05, 0.08, 0.08); break;
        case 'canica': this.tone('sine', 1100 + Math.random() * 500, 1500, 0.06, 0.09 * v); break;
        case 'pila': seq([7, 12, 16, 19], 'triangle', 0.05, 0.14, 0.18); break;
        case 'caja': seq([12, 16, 19, 24, 28], 'square', 0.045, 0.1, 0.1); break;
        case 'level': seq([12, 15, 19, 24], 'square', 0.08, 0.25, 0.13); break;
        case 'pick': seq([19, 24], 'triangle', 0.06, 0.18, 0.2); break;
        case 'win': seq([12, 12, 12, 16, 19, 16, 19, 24], 'square', 0.13, 0.28, 0.16); break;
        case 'lose': seq([12, 11, 10, 3], 'triangle', 0.22, 0.35, 0.22); break;
        case 'buy': seq([19, 24, 28, 31], 'square', 0.06, 0.13, 0.12); break;
        case 'no': seq([3, 1], 'square', 0.09, 0.1, 0.12); break;
        case 'click': this.tone('square', 700, 500, 0.04, 0.07 * v); break;
        case 'count': this.tone('square', 660, 660, 0.12, 0.15 * v); break;
        case 'go': this.tone('square', 990, 990, 0.35, 0.18 * v); break;
      }
    },
    // Programa la música unos instantes por delante.
    tick() {
      if (!this.ctx || !this.settings.music || !this.playing) return;
      const now = this.ctx.currentTime;
      if (this.next < now) this.next = now + 0.05;
      const eighth = 30 / (96 + this.intensity * 18);
      while (this.next < now + 0.18) {
        const s = this.step, t = this.next, bar = Math.floor(s / 8), beat = s % 8, root = CHORDS[bar % 8];
        if (beat === 0 || beat === 4) this.tone('triangle', NOTE(root - 12), NOTE(root - 12), 0.26, 0.55, t, this.mus);
        if (beat === 3 || beat === 7) this.tone('triangle', NOTE(root - 5), NOTE(root - 5), 0.14, 0.4, t, this.mus);
        // güiro: un raspado largo y dos cortos
        this.hiss(5200, 4, beat % 2 ? 0.035 : 0.1, beat % 2 ? 0.16 : 0.22, t, this.mus);
        if (beat % 2 === 0) this.hiss(5600, 5, 0.03, 0.12, t + eighth * 0.5, this.mus);
        if (beat === 2 || beat === 6) { this.tone('square', 800, 780, 0.06, 0.09, t, this.mus); this.hiss(1900, 1.5, 0.07, 0.25, t, this.mus); }
        if (beat === 0 || (this.intensity > 0.5 && beat === 4)) this.tone('sine', 130, 45, 0.18, 0.55, t, this.mus);
        const section = Math.floor(s / 64) % 3;
        const phrase = PHRASES[(Math.floor(s / 16) + section) % PHRASES.length];
        const n = phrase[s % 16];
        if (n !== null && (section !== 0 || this.intensity > 0.3 || s % 32 < 16)) {
          const g = this.tone('square', NOTE(n) * 0.985, NOTE(n), eighth * 1.5, 0.085, t, this.mus);
          g.connect(this.echo);
        }
        if (this.intensity > 0.7 && beat > 5) this.tone('sine', 240 - beat * 12, 120, 0.1, 0.3, t + eighth * 0.5, this.mus);
        this.step++;
        this.next += eighth;
      }
    },
  };
  Q.audio = audio;
})(window.Q);
