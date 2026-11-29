/* Progreso entre partidas: guardado, tienda, talentos, premios, misiones y logros. */
(function (Q, U, D) {
  'use strict';
  const { clamp, rng } = U;
  const KEY = 'quine:v1';

  function newSave() {
    const s = {
      chapas: 100, trophies: 0, streak: 0, firstWin: '', name: '',
      profile: { id: '', sig: '', record: { nombre: '', victorias: 0, kills: 0, monedas: 0, puntos: 0, partidas: 0 } },
      owned: { trompo: ['clasico'], cara: ['normal'], estela: ['nada'] },
      equip: { trompo: 'clasico', cara: 'normal', estela: 'nada' },
      talents: { giro: 0, fuerza: 0, velocidad: 0, suerte: 0 },
      missions: [], missionCount: {}, missionSeq: 0,
      achievements: [], daily: { last: '', count: 0 }, mode: 'clasico', practised: false,
      stats: { games: 0, wins: 0, kills: 0, parries: 0, hits: 0, canicas: 0, bestKills: 0, bestLevel: 1, bestStreak: 0, bossWins: 0, bestTrophies: 0, seconds: 0 },
      settings: { music: true, sound: true, shake: true },
    };
    fillMissions(s);
    return s;
  }

  /** Lee un guardado y descarta lo que no tenga el formato esperado. */
  function load(storage) {
    const fresh = newSave();
    try {
      const raw = JSON.parse(storage.getItem(KEY));
      if (!raw || typeof raw !== 'object') return fresh;
      const merge = (base, got) => {
        for (const k of Object.keys(base)) {
          if (got[k] === undefined || got[k] === null) continue;
          if (Array.isArray(base[k])) { if (Array.isArray(got[k])) base[k] = got[k]; }
          else if (typeof base[k] === 'object') { if (typeof got[k] === 'object') base[k] = k === 'missionCount' ? got[k] : merge(base[k], got[k]); }
          else if (typeof got[k] === typeof base[k]) base[k] = got[k];
        }
        return base;
      };
      const s = merge(fresh, raw);
      s.missions = s.missions.filter((m) => D.MISSIONS.some((t) => t.id === m.id));
      for (const [cat, list] of [['trompo', D.TROMPOS], ['cara', D.CARAS], ['estela', D.ESTELAS]]) {
        if (!list.some((i) => i.id === s.equip[cat])) s.equip[cat] = list[0].id;
      }
      if (!D.MODES[s.mode]) s.mode = 'clasico';
      fillMissions(s);
      return s;
    } catch (e) { return fresh; }
  }
  function persist(storage, s) {
    try { storage.setItem(KEY, JSON.stringify(s)); return true; } catch (e) { return false; }
  }

  function fillMissions(s) {
    const r = rng(1000 + s.missionSeq);
    while (s.missions.length < 3) {
      const open = D.MISSIONS.filter((t) => !s.missions.some((m) => m.id === t.id));
      const t = s.missionSeq < 3 ? D.MISSIONS[[7, 0, 5][s.missionSeq]] : r.pick(open);
      const tier = Math.min(2, s.missionCount[t.id] || 0);
      s.missions.push({ id: t.id, tier, progress: 0 });
      s.missionSeq++;
    }
  }
  function missionInfo(m) {
    const t = D.MISSIONS.find((x) => x.id === m.id);
    const goal = t.n[m.tier];
    let text = t.text.replace('{n}', goal);
    if (goal === 1) text = text.replace('partidas', 'partida').replace('trompos', 'trompo').replace('veces', 'vez');
    return { text, goal, pay: t.pay[m.tier], progress: Math.min(goal, m.progress), done: m.progress >= goal, stat: t.stat, best: t.best };
  }
  function claimMission(s, i) {
    const m = s.missions[i];
    if (!m) return 0;
    const info = missionInfo(m);
    if (!info.done) return 0;
    s.chapas += info.pay;
    s.missionCount[m.id] = (s.missionCount[m.id] || 0) + 1;
    s.missions.splice(i, 1);
    fillMissions(s);
    return info.pay;
  }

  const rankIndex = (trophies) => D.RANKS.reduce((best, r, i) => (trophies >= r.at ? i : best), 0);
  const modeOpen = (s, mode) => s.stats.bestTrophies >= D.MODES[mode].unlock;

  const CATALOG = { trompo: D.TROMPOS, cara: D.CARAS, estela: D.ESTELAS };
  function buy(s, cat, id) {
    const item = CATALOG[cat].find((i) => i.id === id);
    if (!item || s.owned[cat].includes(id) || s.chapas < item.price) return false;
    s.chapas -= item.price;
    s.owned[cat].push(id);
    s.equip[cat] = id;
    return true;
  }
  function equip(s, cat, id) {
    if (!s.owned[cat].includes(id)) return false;
    s.equip[cat] = id;
    return true;
  }
  function upgradeTalent(s, id) {
    const t = D.TALENTS.find((x) => x.id === id);
    const level = s.talents[id];
    if (!t || level >= t.max || s.chapas < D.talentCost(level)) return false;
    s.chapas -= D.talentCost(level);
    s.talents[id]++;
    return true;
  }

  function loadout(s) {
    const t = D.TROMPOS.find((x) => x.id === s.equip.trompo);
    const st = Object.assign({ giro: 1, fuerza: 1, peso: 1, velocidad: 1, recarga: 1, defensa: 1, suerte: 1 }, t.stats);
    st.giro *= 1 + 0.04 * s.talents.giro;
    st.fuerza *= 1 + 0.03 * s.talents.fuerza;
    st.velocidad *= 1 + 0.02 * s.talents.velocidad;
    st.suerte *= 1 + 0.08 * s.talents.suerte;
    return { trompo: s.equip.trompo, cara: s.equip.cara, estela: s.equip.estela, stats: st };
  }

  function dailyState(s, today) {
    return { ready: s.daily.last !== today, index: s.daily.count % D.DAILY.length, amount: D.DAILY[s.daily.count % D.DAILY.length] };
  }
  function claimDaily(s, today) {
    const d = dailyState(s, today);
    if (!d.ready) return 0;
    s.daily.last = today;
    s.daily.count++;
    s.chapas += d.amount;
    return d.amount;
  }

  function trophyChange(r) {
    if (r.mode === 'duelo') return r.win ? 12 : -6;
    if (r.mode === 'mostro') return r.win ? 36 : -5;
    const f = (r.place - 1) / (r.total - 1);
    const base = r.place === 1 ? 34 : r.place === 2 ? 24 : r.place === 3 ? 18 : f < 0.3 ? 11 : f < 0.5 ? 4 : f < 0.75 ? -4 : -9;
    return r.mode === 'caos' && base > 0 ? Math.round(base * 1.2) : base;
  }

  /** Aplica el resultado de una partida y devuelve el detalle de lo ganado. */
  function reward(s, r, today) {
    const M = D.MODES[r.mode];
    const podium = r.mode === 'duelo' || r.mode === 'mostro' ? r.win : r.place <= 3;
    // En línea se ganan chapas, pero no cambian los trofeos ni la racha.
    if (!r.friendly) s.streak = podium ? s.streak + 1 : 0;

    let placement;
    if (r.mode === 'duelo') placement = r.win ? 40 : 10;
    else if (r.mode === 'mostro') placement = r.win ? 120 : Math.round(60 * r.bossDamage) + 8;
    else placement = r.place === 1 ? 80 : r.place === 2 ? 55 : r.place === 3 ? 40 : r.place <= 5 ? 28 : r.place <= 8 ? 18 : 8;

    const lines = [];
    const add = (label, v) => { v = Math.round(v); if (v > 0) lines.push([label, v]); return Math.max(0, v); };
    let total = add(r.win ? 'Victoria' : 'Puesto', placement * M.mult);
    total += add('Trompos sacados', r.kills * 8 * M.mult);
    total += add('Chapas recogidas', r.chapas);
    const luck = loadout(s).stats.suerte - 1;
    total += add('Buena estrella', total * luck);
    if (!r.friendly) total += add(`Racha de ${s.streak}`, total * Math.min(5, Math.max(0, s.streak - 1)) * 0.1);
    if (!r.friendly && r.win && s.firstWin !== today) { s.firstWin = today; total += add('Primera victoria del día', 100); }

    const before = s.trophies, rankBefore = rankIndex(before);
    let delta = r.friendly ? 0 : trophyChange(r);
    if (delta < 0 && before < 150) delta = 0;
    s.trophies = Math.max(0, before + delta);

    const st = s.stats;
    st.games++; st.wins += r.win ? 1 : 0; st.kills += r.kills; st.parries += r.parries; st.hits += r.hits;
    st.canicas += r.canicas; st.seconds += Math.round(r.time);
    st.bestKills = Math.max(st.bestKills, r.kills);
    st.bestLevel = Math.max(st.bestLevel, r.level);
    st.bestStreak = Math.max(st.bestStreak, s.streak);
    st.bossWins += r.mode === 'mostro' && r.win ? 1 : 0;
    const unlockedBefore = Object.keys(D.MODES).filter((m) => modeOpen(s, m));
    st.bestTrophies = Math.max(st.bestTrophies, s.trophies);
    const newModes = Object.keys(D.MODES).filter((m) => modeOpen(s, m) && !unlockedBefore.includes(m));

    let rankUp = null;
    const rankNow = rankIndex(s.trophies);
    if (rankNow > rankBefore && st.bestTrophies === s.trophies) {
      rankUp = D.RANKS[rankNow];
      total += add(`Nuevo rango: ${rankUp.name}`, 100 * rankNow);
    }
    s.chapas += total;

    const gained = {
      kills: r.kills, wins: r.win ? 1 : 0, top5: (r.mode === 'clasico' || r.mode === 'caos') && r.place <= 5 ? 1 : 0,
      parries: r.parries, hits: r.hits, canicas: r.canicas, level: r.level, games: 1, pickups: r.pickups,
    };
    for (const m of s.missions) {
      const info = missionInfo(m);
      m.progress = info.best ? Math.max(m.progress, gained[info.stat]) : m.progress + gained[info.stat];
    }
    const achievements = checkAchievements(s);
    return { total, lines, delta, rankUp, newModes, achievements, streak: s.streak };
  }

  function achievementValue(s, a) {
    return a.stat === 'trompos' ? s.owned.trompo.length : s.stats[a.stat];
  }
  function checkAchievements(s) {
    const got = [];
    for (const a of D.ACHIEVEMENTS) {
      if (s.achievements.includes(a.id) || achievementValue(s, a) < a.n) continue;
      s.achievements.push(a.id);
      s.chapas += a.pay;
      got.push(a);
    }
    return got;
  }

  Object.assign(Q, { SAVE_KEY: KEY, newSave, load, persist, missionInfo, claimMission, rankIndex, modeOpen, buy, equip, upgradeTalent, loadout, dailyState, claimDaily, reward, checkAchievements, achievementValue, trophyChange });
})(
  typeof window !== 'undefined' ? window.Q : module.exports,
  typeof window !== 'undefined' ? window.Q : require('./core.js'),
  typeof window !== 'undefined' ? window.Q : require('./data.js')
);
