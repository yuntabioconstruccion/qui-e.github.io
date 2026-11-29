'use strict';
const test = require('node:test');
const assert = require('node:assert');
const sim = require('../js/sim.js');
const data = require('../js/data.js');
const meta = require('../js/meta.js');

const DT = 1 / 60;
const quiet = (mode) => {
  const s = sim.createMatch({ mode: mode || 'clasico', seed: 5, player: { stats: {} } });
  s.blocks = []; s.pickups = []; s.eventTimer = 1e9;
  for (const t of s.tops) { t.brain = t.human ? null : t.brain; }
  return s;
};
/** Deja solo al jugador y a un rival quietos, frente a frente. */
function faceOff() {
  const s = quiet('duelo');
  const [a, b] = [s.player, s.tops.find((t) => !t.human)];
  b.brain = null;
  Object.assign(a, { x: -70, y: 0, vx: 0, vy: 0 });
  Object.assign(b, { x: 70, y: 0, vx: 0, vy: 0 });
  return { s, a, b };
}
const run = (s, seconds) => { for (let i = 0; i < seconds / DT && !s.over; i++) sim.step(s, DT); };

test('cada modo arranca con su número de trompos y siempre termina', () => {
  for (const [mode, info] of Object.entries(data.MODES)) {
    const s = sim.createMatch({ mode, seed: 11 });
    assert.strictEqual(s.tops.length, info.players, mode);
    for (let i = 0; i < 60 * 400 && !s.over; i++) { sim.step(s, DT); s.events.length = 0; }
    assert.ok(s.over, `${mode} no terminó`);
  }
});

test('la misma semilla repite la misma partida', () => {
  const play = () => {
    const s = sim.createMatch({ mode: 'clasico', seed: 77 });
    for (let i = 0; i < 1200; i++) sim.step(s, DT);
    return s.tops.map((t) => [Math.round(t.x), Math.round(t.y), Math.round(t.spin)]);
  };
  assert.deepStrictEqual(play(), play());
});

test('el quiñe quita giro y empuja', () => {
  const { s, a, b } = faceOff();
  a.input = { dx: 1, dy: 0, dash: true, brace: false };
  const before = b.spin;
  run(s, 0.4);
  assert.ok(b.spin < before - 3);
  assert.ok(b.x > 100);
});

test('la parada devuelve el golpe y recarga el quiñe', () => {
  const { s, a, b } = faceOff();
  b.input = { dx: 0, dy: 0, dash: false, brace: true };
  a.input = { dx: 1, dy: 0, dash: true, brace: false };
  const [sa, sb] = [a.spin, b.spin];
  run(s, 0.4);
  assert.ok(s.events.some((e) => e.type === 'parry'));
  assert.ok(sa - a.spin > sb - b.spin);
  assert.strictEqual(b.dashCharges, 1);
});

test('caer de la mesa elimina y anota al que empujó', () => {
  const { s, a, b } = faceOff();
  b.x = s.radius + 80; b.lastBy = a; b.lastAt = s.t;
  sim.step(s, DT);
  assert.ok(!b.alive);
  assert.strictEqual(a.kills, 1);
  assert.ok(s.over && s.result.win);
});

test('al subir de nivel la partida espera a que elijas', () => {
  const s = quiet();
  const p = s.player;
  s.pickups = [{ id: 999, kind: 'canica', x: p.x, y: p.y, vx: 0, vy: 0, age: 1 }];
  p.xp = sim.XP(1) - 1;
  sim.step(s, DT);
  assert.strictEqual(s.pending.length, 3);
  const t = s.t;
  sim.step(s, DT);
  assert.strictEqual(s.t, t);
  assert.ok(sim.chooseUpgrade(s, s.pending[0]));
  assert.strictEqual(s.pending, null);
});

test('la tienda cobra y no deja comprar sin chapas', () => {
  const save = meta.newSave();
  assert.ok(!meta.buy(save, 'trompo', 'oro'));
  save.chapas = 200;
  assert.ok(meta.buy(save, 'trompo', 'sandia'));
  assert.strictEqual(save.chapas, 50);
  assert.strictEqual(save.equip.trompo, 'sandia');
  assert.ok(!meta.buy(save, 'trompo', 'sandia'));
  assert.ok(meta.loadout(save).stats.giro > 1);
});

test('ganar da chapas, trofeos, logros y avance de misiones', () => {
  const save = meta.newSave();
  const gain = meta.reward(save, { mode: 'clasico', place: 1, total: 16, win: true, kills: 6, level: 6, hits: 20, parries: 3, canicas: 50, chapas: 9, pickups: 9, time: 90, bossDamage: 0 }, '2026-11-28');
  assert.ok(gain.total > 200);
  assert.strictEqual(save.trophies, 34);
  assert.ok(gain.achievements.some((a) => a.id === 'rey'));
  const kills = save.missions.find((m) => m.id === 'kills');
  assert.ok(meta.missionInfo(kills).done);
  const index = save.missions.indexOf(kills);
  assert.ok(meta.claimMission(save, index) > 0);
  assert.strictEqual(save.missions.length, 3);
});

test('el premio diario se cobra una vez por día', () => {
  const save = meta.newSave();
  assert.strictEqual(meta.claimDaily(save, '2026-11-28'), data.DAILY[0]);
  assert.strictEqual(meta.claimDaily(save, '2026-11-28'), 0);
  assert.strictEqual(meta.claimDaily(save, '2026-12-05'), data.DAILY[1]);
});

test('un guardado dañado no rompe el juego', () => {
  for (const bad of ['no es json', '{"chapas":"mil","equip":{"trompo":"falso"},"missions":[{"id":"x"}]}', 'null']) {
    const save = meta.load({ getItem: () => bad });
    assert.strictEqual(typeof save.chapas, 'number');
    assert.strictEqual(save.equip.trompo, 'clasico');
    assert.strictEqual(save.missions.length, 3);
  }
});

test('la página publicada está al día con el código fuente', () => {
  const fs = require('fs');
  const path = require('path');
  const build = require('../tools/build.js');
  const published = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
  assert.ok(published === build(), 'ejecuta "npm run build"');
});

test('la foto de la partida cabe con cualquier número de trompos', () => {
  const wire = require('../js/wire.js').wire;
  for (const mode of Object.keys(data.MODES)) {
    const s = sim.createMatch({ mode, seed: 3, bots: false, live: true, humans: [{ name: 'a', stats: {} }, { name: 'b', stats: {} }] });
    const copy = wire.mirror(wire.packStart(s, 3, 0), 2);
    assert.strictEqual(copy.player.id, 2, mode);
    assert.strictEqual(copy.pickups.length, s.pickups.length, mode);
  }
});
