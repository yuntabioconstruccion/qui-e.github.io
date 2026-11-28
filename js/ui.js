/* Pantallas en HTML: inicio, tienda, mejoras, misiones, premios y resultados. */
(function (Q) {
  'use strict';
  const D = Q;
  const root = document.getElementById('ui');
  let app = null;        // lo entrega main.js
  let tab = 'trompo';
  let previews = [];     // lienzos que se animan
  let current = '';

  /** Crea un elemento. Los textos entran siempre como texto, nunca como HTML. */
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'style') el.style.cssText = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat(Infinity)) if (kid !== null && kid !== undefined && kid !== false) el.append(kid);
    return el;
  }
  const coin = () => h('span', { class: 'coin', 'aria-hidden': 'true' });
  const price = (n) => [coin(), String(n)];

  let toastTimer;
  function toast(text) {
    const el = document.getElementById('toast');
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
  }

  function mount(name, node) {
    const old = root.firstElementChild;
    const scroll = old && current === name ? old.scrollTop : 0;
    current = name;
    root.replaceChildren(...(node ? [node] : []));
    if (node) node.scrollTop = scroll;
    previews = previews.filter((p) => p.canvas.isConnected);
  }
  const clickable = (fn) => () => { Q.audio.unlock(); Q.audio.play('click'); fn(); };

  function preview(width, height, draw) {
    const canvas = h('canvas', { width: width * 2, height: height * 2 });
    previews.push({ canvas, draw, width, height });
    return canvas;
  }
  function animate(time) {
    for (const p of previews) {
      if (!p.canvas.isConnected) continue;
      const g = p.canvas.getContext('2d');
      g.setTransform(2, 0, 0, 2, 0, 0);
      g.clearRect(0, 0, p.width, p.height);
      p.draw(g, time, p.width, p.height);
    }
  }
  const spinning = (look, r) => (g, time, w, ht) => {
    g.translate(w / 2, ht * 0.86);
    g.fillStyle = 'rgba(10,0,20,.45)'; g.beginPath(); g.ellipse(0, 0, r * 0.9, r * 0.28, 0, 0, 6.29); g.fill();
    Q.art.trompo(g, { r, trompo: look.trompo, cara: look.cara, angle: time * 14, lean: Math.sin(time * 2.3) * 0.09, lookX: Math.sin(time * 0.9), lookY: 0.2 });
  };

  function rankBlock(save) {
    const i = Q.rankIndex(save.trophies), r = D.RANKS[i], next = D.RANKS[i + 1];
    const pct = next ? ((save.trophies - r.at) / (next.at - r.at)) * 100 : 100;
    return h('div', { class: 'rank' },
      h('b', { style: `color:${r.color}` }, r.name),
      h('div', { class: 'bar' }, h('i', { style: `width:${pct}%` })),
      h('small', null, next ? `${save.trophies} trofeos. ${next.name} a los ${next.at}.` : `${save.trophies} trofeos. Estás en la cima.`));
  }

  /* ---------- inicio ---------- */
  function home() {
    const s = app.save, mode = D.MODES[s.mode];
    const claimable = s.missions.filter((m) => Q.missionInfo(m).done).length;
    const daily = Q.dailyState(s, app.today());
    const trompo = D.TROMPOS.find((t) => t.id === s.equip.trompo);
    const nav = (label, screen, extra, cls) => h('button', { class: `btn ${cls || ''}`, onclick: clickable(() => show(screen)) }, label, extra);
    mount('home', h('main', { class: 'screen home' },
      h('div', { class: 'topbar' }, rankBlock(s),
        h('div', { class: 'wallet' },
          s.streak > 1 ? h('div', { class: 'purse', title: 'Podios seguidos: ganas más chapas' }, `Racha ${s.streak}`) : null,
          h('div', { class: 'purse', title: 'Chapas' }, price(s.chapas)))),
      h('div', { class: 'stage' },
        h('div', null,
          h('h1', { class: 'logo poster' }, 'QUIÑE'), h('br'),
          h('p', { class: 'claim' }, 'El último que sigue girando, gana'),
          h('div', { class: 'modes' }, Object.entries(D.MODES).map(([id, m]) => {
            const open = Q.modeOpen(s, id);
            return h('button', { class: 'mode', 'aria-pressed': String(s.mode === id), disabled: !open, 'data-mode': id,
              onclick: clickable(() => { s.mode = id; app.persist(); home(); }) },
              m.name, open ? null : h('small', null, `${m.unlock} trofeos`));
          })),
          h('p', { class: 'modetext' }, mode.text),
          h('button', { class: 'btn big fucsia', id: 'play', onclick: clickable(() => app.play()) }, 'JUGAR')),
        h('div', { class: 'hero' },
          preview(340, 340, spinning(s.equip, 100)),
          h('h2', null, trompo.name), h('p', null, trompo.text),
          h('button', { class: 'btn celeste', onclick: clickable(() => { tab = 'trompo'; show('shop'); }) }, 'Cambiar trompo'))),
      h('nav', { class: 'nav' },
        nav('Tienda', 'shop'),
        nav('Mejoras', 'talents'),
        nav('Misiones', 'missions', claimable ? h('span', { class: 'badge' }, String(claimable)) : null),
        nav('Logros', 'achievements'),
        nav(daily.ready ? 'Premio de hoy' : 'Premios', 'daily', daily.ready ? h('span', { class: 'badge' }, '!') : null, daily.ready ? 'verde gift' : ''),
        nav('Cómo jugar', 'help'),
        nav('Ajustes', 'settings'))));
  }

  function panel(name, title, ...content) {
    mount(name, h('section', { class: 'screen veil' }, h('div', { class: 'panel' },
      h('header', null,
        h('button', { class: 'btn', id: 'back', onclick: clickable(home) }, 'Volver'),
        h('h1', { class: 'poster' }, title),
        h('div', { class: 'purse' }, price(app.save.chapas))),
      content)));
  }

  /* ---------- tienda ---------- */
  const STAT_NAMES = { giro: 'Giro', fuerza: 'Fuerza', peso: 'Peso', velocidad: 'Velocidad', defensa: 'Defensa', recarga: 'Recarga', suerte: 'Suerte' };
  function statBars(stats) {
    const keys = ['giro', 'fuerza', 'peso', 'velocidad', 'defensa', 'recarga'].concat(stats.suerte ? ['suerte'] : []);
    return h('div', { class: 'stats' }, keys.map((k) => {
      const raw = stats[k] || 1, v = k === 'recarga' ? 2 - raw : raw;
      return [h('span', null, STAT_NAMES[k]), h('i', null, h('b', { class: v > 1.001 ? 'good' : v < 0.999 ? 'bad' : '', style: `width:${Math.max(8, Math.min(100, 50 + (v - 1) * 140))}%` }))];
    }));
  }
  function shop() {
    const s = app.save;
    const lists = { trompo: D.TROMPOS, cara: D.CARAS, estela: D.ESTELAS };
    const card = (item) => {
      const owned = s.owned[tab].includes(item.id), on = s.equip[tab] === item.id;
      let art;
      if (tab === 'estela') {
        const dots = [];
        art = preview(180, 118, (g, time, w, ht) => {
          const x = w / 2 + Math.sin(time * 2.4) * 52;
          if (item.colors.length && Math.random() < 0.6) dots.push({ x, y: ht * 0.72, age: 0, c: item.colors[(Math.random() * item.colors.length) | 0], vx: Math.random() * 20 - 10 });
          g.font = '15px "Archivo Black", sans-serif';
          for (let i = dots.length - 1; i >= 0; i--) {
            const d = dots[i]; d.age += 0.016; d.y -= 0.5; d.x += d.vx * 0.016;
            if (d.age > 0.9) { dots.splice(i, 1); continue; }
            g.globalAlpha = 1 - d.age / 0.9; g.fillStyle = d.c;
            const glyph = { heart: '♥', note: '♪', star: '★', spark: '✦', flame: '●', square: '■' }[item.shape];
            g.fillText(glyph, d.x, d.y);
          }
          g.globalAlpha = 1;
          g.translate(x, ht * 0.9);
          Q.art.trompo(g, { r: 24, trompo: s.equip.trompo, cara: s.equip.cara, angle: time * 14, lean: Math.cos(time * 2.4) * 0.2 });
        });
      } else {
        const look = { trompo: tab === 'trompo' ? item.id : s.equip.trompo, cara: tab === 'cara' ? item.id : s.equip.cara };
        art = preview(180, 118, spinning(look, tab === 'cara' ? 36 : 40));
      }
      return h('article', { class: `item ${on ? 'on' : ''}` }, art, h('h3', null, item.name),
        tab === 'trompo' ? [h('p', null, item.text), statBars(item.stats)] : null,
        h('button', {
          class: `btn ${on ? 'verde' : owned ? 'celeste' : ''}`, disabled: on || (!owned && s.chapas < item.price), 'data-item': item.id,
          onclick: () => {
            Q.audio.unlock();
            if (owned) { Q.equip(s, tab, item.id); Q.audio.play('click'); }
            else if (Q.buy(s, tab, item.id)) {
              Q.audio.play('buy'); toast(`${item.name} ya es tuyo`);
              Q.checkAchievements(s).forEach((a) => toast(`Logro: ${a.name} (+${a.pay} chapas)`));
            }
            app.persist(); shop();
          },
        }, on ? 'En uso' : owned ? 'Usar' : price(item.price)));
    };
    previews = [];
    panel('shop', 'Tienda',
      h('div', { class: 'tabs' }, [['trompo', 'Trompos'], ['cara', 'Pintas'], ['estela', 'Estelas']].map(([id, label]) =>
        h('button', { class: 'mode', 'aria-pressed': String(tab === id), onclick: clickable(() => { tab = id; shop(); }) }, label))),
      h('div', { class: 'grid' }, lists[tab].map(card)));
  }

  /* ---------- mejoras permanentes ---------- */
  function talents() {
    const s = app.save;
    panel('talents', 'Mejoras', h('div', { class: 'rows' }, D.TALENTS.map((t) => {
      const level = s.talents[t.id], full = level >= t.max, cost = D.talentCost(level);
      return h('div', { class: `row ${full ? 'done' : ''}` },
        h('div', null, h('h3', null, t.name), h('p', null, `${t.text} por nivel`),
          h('div', { class: 'pips' }, Array.from({ length: t.max }, (_, i) => h('i', { class: i < level ? 'on' : '' })))),
        h('button', { class: 'btn', 'data-talent': t.id, disabled: full || s.chapas < cost,
          onclick: () => { Q.audio.unlock(); if (Q.upgradeTalent(s, t.id)) { Q.audio.play('buy'); app.persist(); talents(); } } },
          full ? 'Al máximo' : price(cost)));
    })));
  }

  function missions() {
    const s = app.save;
    panel('missions', 'Misiones', h('div', { class: 'rows' }, s.missions.map((m, i) => {
      const info = Q.missionInfo(m);
      return h('div', { class: `row ${info.done ? 'done' : ''}` },
        h('div', null, h('h3', null, info.text),
          h('div', { class: 'bar' }, h('i', { style: `width:${(info.progress / info.goal) * 100}%` })),
          h('p', null, `${info.progress} de ${info.goal}`)),
        h('button', { class: 'btn verde', disabled: !info.done, onclick: () => {
          const pay = Q.claimMission(s, i);
          if (pay) { Q.audio.unlock(); Q.audio.play('buy'); toast(`+${pay} chapas. Llegó una misión nueva.`); app.persist(); missions(); }
        } }, info.done ? 'Cobrar ' : null, price(info.pay)));
    })));
  }

  function achievements() {
    const s = app.save;
    panel('achievements', 'Logros', h('div', { class: 'rows' }, D.ACHIEVEMENTS.map((a) => {
      const done = s.achievements.includes(a.id), v = Math.min(a.n, Q.achievementValue(s, a));
      return h('div', { class: `row ${done ? 'done' : ''}` },
        h('div', null, h('h3', null, a.name), h('p', null, a.text),
          h('div', { class: 'bar' }, h('i', { style: `width:${done ? 100 : (v / a.n) * 100}%` }))),
        h('b', null, done ? 'Cumplido' : price(a.pay)));
    })), h('p', { style: 'margin-top:20px' }, `Partidas: ${s.stats.games}. Victorias: ${s.stats.wins}. Trompos sacados: ${s.stats.kills}. Paradas: ${s.stats.parries}.`));
  }

  function daily() {
    const s = app.save, d = Q.dailyState(s, app.today());
    const doneInCycle = d.ready ? d.index : ((s.daily.count - 1) % D.DAILY.length) + 1;
    panel('daily', 'Premios',
      h('div', { class: 'days' }, D.DAILY.map((n, i) => h('div', { class: `day ${i < doneInCycle ? 'got' : ''} ${d.ready && i === d.index ? 'now' : ''}` }, `Día ${i + 1}`, h('br'), price(n)))),
      h('p', { style: 'margin-bottom:18px' }, 'Un premio por cada día que entres. Si faltas, no pierdes tu avance.'),
      h('button', { class: 'btn big verde', id: 'claim', disabled: !d.ready, onclick: () => {
        const pay = Q.claimDaily(s, app.today());
        if (pay) { Q.audio.unlock(); Q.audio.play('buy'); toast(`+${pay} chapas`); app.persist(); daily(); }
      } }, d.ready ? 'Cobrar' : 'Vuelve mañana'));
  }

  function help() {
    const rows = [
      ['Guiar', 'Tu trompo va hacia el ratón. Mientras más lejos el cursor, más rápido.'],
      ['Quiñe (clic izquierdo)', 'Embestida. Es tu golpe fuerte y la forma de sacar rivales de la mesa. Tarda en recargar.'],
      ['Parada (clic derecho o Espacio)', 'Te plantas. Si te embisten justo entonces, el golpe se lo lleva el otro y recuperas tu quiñe.'],
      ['El giro es tu vida', 'Se gasta solo y con los golpes. Las pilas verdes lo recargan, igual que sacar a un rival.'],
      ['Sube de nivel', 'Junta canicas y elige una de tres mejoras. Se combinan entre sí.'],
      ['La tiza se cierra', 'Fuera del círculo amarillo pierdes giro. En el borde de la mesa, te caes.'],
      ['Cuidado arriba', 'Un círculo parpadeante anuncia un chancletazo. La franja amarilla, una canica gigante.'],
      ['Cajas', 'Traen ají (velocidad), escudo, imán o una chancleta para tu rival más cercano.'],
      ['Teclas', 'P o Esc pausa. 1, 2 y 3 eligen mejora. M silencia. F pantalla completa. Enter juega otra.'],
    ];
    panel('help', 'Cómo jugar', h('div', { class: 'howto' }, rows.map(([t, p]) => h('div', { class: 'row', style: 'grid-template-columns:1fr' }, h('div', null, h('h3', null, t), h('p', null, p))))));
  }

  function settings() {
    const s = app.save;
    const toggle = (key, label) => h('div', { class: 'row' }, h('h3', null, label),
      h('button', { class: `btn ${s.settings[key] ? 'verde' : ''}`, 'aria-pressed': String(s.settings[key]), onclick: () => { s.settings[key] = !s.settings[key]; app.applySettings(); app.persist(); settings(); } }, s.settings[key] ? 'Sí' : 'No'));
    let armed = false;
    panel('settings', 'Ajustes', h('div', { class: 'rows' },
      toggle('music', 'Cumbia'), toggle('sound', 'Efectos de sonido'), toggle('shake', 'Temblor de pantalla'),
      h('div', { class: 'row' }, h('div', null, h('h3', null, 'Borrar mi progreso'), h('p', null, 'Chapas, trompos, trofeos y logros vuelven a cero.')),
        h('button', { class: 'btn fucsia', onclick: (e) => {
          if (!armed) { armed = true; e.currentTarget.textContent = 'Confirmar borrado'; return; }
          app.reset(); toast('Progreso borrado'); home();
        } }, 'Borrar'))));
  }

  /* ---------- dentro de la partida ---------- */
  function choose(ids, match) {
    mount('choose', h('section', { class: 'screen choose', role: 'dialog', 'aria-label': 'Elige una mejora' },
      h('h1', { class: 'poster' }, `¡Nivel ${match.player.level}!`),
      h('div', { class: 'cards' }, ids.map((id, i) => {
        const u = D.UPGRADES.find((x) => x.id === id), have = match.player.up[id] || 0;
        return h('button', { class: 'card', 'data-upgrade': id, onclick: () => app.pick(id) },
          h('span', { class: 'ico', 'aria-hidden': 'true' }, u.icon), h('h3', null, u.name), h('p', null, u.text),
          u.max > 1 ? h('small', null, `Nivel ${have + 1} de ${u.max}`) : null, h('kbd', null, String(i + 1)));
      }))));
  }

  function pause() {
    mount('pause', h('section', { class: 'screen veil pause', role: 'dialog' },
      h('h1', { class: 'poster' }, 'Pausa'),
      h('button', { class: 'btn big', onclick: clickable(() => app.resume()) }, 'Seguir'),
      h('button', { class: 'btn celeste', onclick: clickable(() => app.play()) }, 'Empezar otra'),
      h('button', { class: 'btn fucsia', onclick: clickable(() => app.quit()) }, 'Abandonar')));
  }

  function results(result, gain) {
    const s = app.save;
    const title = result.mode === 'duelo' || result.mode === 'mostro' ? (result.win ? '¡GANASTE!' : '¡QUIÑADO!') : result.win ? '¡GANASTE!' : `PUESTO ${result.place}`;
    const sum = result.mode === 'duelo' ? `${result.hits} quiñes y ${result.parries} paradas`
      : result.mode === 'mostro' ? `Le quitaste ${Math.round(result.bossDamage * 100)}% del giro entre todos`
      : `De ${result.total} trompos. Sacaste ${result.kills}, llegaste al nivel ${result.level}.`;
    const lines = gain.lines.map(([label, v], i) => h('div', { class: 'line', style: `animation-delay:${0.15 + i * 0.12}s` }, h('span', null, label), h('b', null, `+${v}`)));
    const news = [];
    if (gain.rankUp) news.push(`Subiste a ${gain.rankUp.name}`);
    gain.newModes.forEach((m) => news.push(`Modo nuevo: ${D.MODES[m].name}`));
    gain.achievements.forEach((a) => news.push(`Logro: ${a.name} (+${a.pay} chapas)`));
    const affordable = D.TROMPOS.filter((t) => !s.owned.trompo.includes(t.id)).sort((a, b) => a.price - b.price)[0];
    if (affordable) news.push(s.chapas >= affordable.price ? `Ya te alcanza para ${affordable.name}` : `Te faltan ${affordable.price - s.chapas} chapas para ${affordable.name}`);
    mount('results', h('section', { class: 'screen results' }, h('div', { class: 'sheet' },
      h('h1', { class: 'poster' }, title),
      h('p', { class: 'sum' }, sum),
      h('div', { class: 'box' }, h('h2', null, 'Chapas'), lines, h('div', { class: 'line total' }, h('span', null, 'Total'), h('b', null, price(gain.total)))),
      h('div', { class: 'box' },
        h('h2', null, `Trofeos ${gain.delta > 0 ? '+' : ''}${gain.delta}`), rankBlock(s),
        h('h2', { style: 'margin-top:10px' }, 'Misiones'),
        s.missions.map((m) => { const i = Q.missionInfo(m); return h('div', { class: 'mini' }, `${i.text}: ${i.progress}/${i.goal}${i.done ? ' ¡cobrar!' : ''}`, h('div', { class: 'bar' }, h('i', { style: `width:${(i.progress / i.goal) * 100}%` }))); }),
        news.map((n) => h('p', { class: 'news' }, n))),
      h('div', { class: 'actions' },
        h('button', { class: 'btn big fucsia', id: 'again', onclick: clickable(() => app.play()) }, 'OTRA'),
        h('button', { class: 'btn', id: 'to-shop', onclick: clickable(() => { app.quit(); show('shop'); }) }, 'Tienda'),
        h('button', { class: 'btn celeste', id: 'to-home', onclick: clickable(() => app.quit()) }, 'Inicio')))));
  }

  const screens = { home, shop, talents, missions, achievements, daily, help, settings };
  function show(name) { previews = []; screens[name](); }

  Q.ui = { init(a) { app = a; }, show, home, choose, pause, results, clear() { previews = []; mount('', null); }, animate, toast, get current() { return current; } };
})(window.Q);
