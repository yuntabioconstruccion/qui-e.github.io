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
          h('button', { class: 'purse who', id: 'rename', title: 'Cambiar nombre', onclick: clickable(() => gate()) }, h('b', null, nickname()), h('small', null, 'cambiar')),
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
          h('div', { class: 'go' },
            h('button', { class: 'btn big fucsia', id: 'play', onclick: clickable(() => app.play()) }, 'JUGAR'),
            h('button', { class: 'btn verde', id: 'online', onclick: clickable(() => rooms()) }, 'Jugar en línea'))),
        h('div', { class: 'hero' },
          preview(340, 340, spinning(s.equip, 100)),
          h('h2', null, trompo.name), h('p', null, trompo.text),
          h('button', { class: 'btn celeste', onclick: clickable(() => { tab = 'trompo'; show('shop'); }) }, 'Cambiar trompo'),
          Q.online.available() ? h('div', { class: 'openrooms' }, h('h3', null, 'Salas públicas'), h('div', { id: 'roomlist' }, roomRows(3))) : null)),
      h('nav', { class: 'nav' },
        nav('Top Mundial', 'top', null, 'celeste'),
        nav('Tienda', 'shop'),
        nav('Mejoras', 'talents'),
        nav('Misiones', 'missions', claimable ? h('span', { class: 'badge' }, String(claimable)) : null),
        nav('Logros', 'achievements'),
        nav(daily.ready ? 'Premio de hoy' : 'Premios', 'daily', daily.ready ? h('span', { class: 'badge' }, '!') : null, daily.ready ? 'verde gift' : ''),
        nav('Cómo jugar', 'help'),
        nav('Ajustes', 'settings'))));
  }

  function panel(name, title, ...content) { framed(name, title, 'Volver', home, content); }
  function framed(name, title, backText, back, content) {
    mount(name, h('section', { class: 'screen veil' }, h('div', { class: 'panel' },
      h('header', null,
        h('button', { class: 'btn', id: 'back', onclick: clickable(back) }, backText),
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
      ['En línea', 'Crea una sala pública o privada y comparte su enlace. Hasta 12 personas. Cada partida suma al Top Mundial.'],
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

  /* ---------- en línea ---------- */
  let problem = '';        // qué falló en el último intento
  let chatDraft = '';

  const nickname = () => Q.wire.cleanName(app.save.name);
  const setName = (value) => { app.save.name = value; app.persist(); };
  const nameInput = (id, onChange) => h('input', { id, maxlength: 14, value: app.save.name, placeholder: 'Tu nombre', autocomplete: 'nickname',
    oninput: (e) => setName(e.target.value), onchange: onChange });
  const NO_SERVER = 'Para jugar en línea, abre el juego desde su dirección web (la de tu servidor). Este archivo suelto solo permite jugar contra bots.';

  async function attempt(action) {
    problem = '';
    toast('Conectando…');
    problem = await action;
    if (!problem) return;
    if (current === 'gate') rooms(); else refresh(true);
  }

  /** La lista de salas abiertas; se actualiza sola. */
  function roomRows(limit) {
    const st = Q.online.state;
    if (!st.ready) return h('p', { class: 'fine' }, 'Conectando con el servidor… si estaba dormido, tarda cerca de un minuto.');
    if (!st.rooms.length) return h('p', { class: 'fine' }, 'No hay salas esperando. Crea la primera.');
    const rows = st.rooms.slice(0, limit).map((r) => h('div', { class: 'roomrow' },
      h('div', null, h('b', null, r.host), h('small', null, `${D.MODES[r.mode].name}, ${r.players} de ${r.max}`)),
      h('button', { class: 'btn verde small', 'data-join': r.code, disabled: r.players >= r.max,
        onclick: clickable(() => { if (!app.save.name.trim()) return gate(r.code); attempt(Q.online.join(r.code)); }) }, 'Unirse')));
    if (st.rooms.length > limit) rows.push(h('button', { class: 'btn small', onclick: clickable(() => rooms()) }, `Ver las ${st.rooms.length} salas`));
    return rows;
  }

  /** Antes de todo, el nombre. */
  function gate(code) {
    const enter = (e) => {
      e.preventDefault();
      Q.audio.unlock();
      setName(nickname());
      Q.online.connect();
      Q.online.rename();
      if (code) { rooms(); attempt(Q.online.join(code)); } else home();
    };
    mount('gate', h('section', { class: 'screen veil gate' },
      h('form', { onsubmit: enter },
        h('h1', { class: 'logo poster' }, 'QUIÑE'),
        h('p', { class: 'claim' }, code ? `Te invitaron a la sala ${String(code).toUpperCase().slice(0, 9)}` : '¿Cómo te llamas?'),
        nameInput('nick'),
        h('button', { class: 'btn big fucsia', id: 'enter', type: 'submit' }, code ? 'Entrar a la sala' : 'Entrar'),
        code ? h('button', { class: 'btn', type: 'button', onclick: clickable(() => { history.replaceState(null, '', location.pathname); home(); }) }, 'Ahora no') : null)));
    const input = document.getElementById('nick');
    input.focus(); input.select();
  }

  function profileLine() {
    const r = app.save.profile.record;
    return h('p', { class: 'fine', id: 'myprofile' }, `Tu perfil en línea. Victorias: ${r.victorias}, kills: ${r.kills}, monedas: ${r.monedas}, puntos: ${r.puntos}.`);
  }

  /** Crear una sala o entrar en una. */
  function rooms() {
    if (Q.online.state.room) return lobby();
    if (!Q.online.available()) return panel('rooms', 'En línea', h('p', null, NO_SERVER));
    Q.online.connect();
    let code = '';
    const create = (isPublic) => clickable(() => { setName(nickname()); attempt(Q.online.create(isPublic)); });
    panel('rooms', 'En línea',
      h('label', { class: 'field' }, h('span', null, 'Tu nombre'), nameInput('nick', () => Q.online.rename())),
      problem ? h('p', { class: 'problem', role: 'alert' }, problem) : null,
      h('div', { class: 'duo' },
        h('div', { class: 'box' }, h('h2', null, 'Crear sala'),
          h('p', null, 'Pública: aparece en la lista. Privada: solo entra quien tenga el código o el enlace.'),
          h('div', { class: 'pair' },
            h('button', { class: 'btn', id: 'create-public', onclick: create(true) }, 'Crear pública'),
            h('button', { class: 'btn fucsia', id: 'create-private', onclick: create(false) }, 'Crear privada')),
          h('h2', null, 'Entrar con código'),
          h('form', { class: 'pair', onsubmit: (e) => { e.preventDefault(); setName(nickname()); attempt(Q.online.join(code)); } },
            h('input', { id: 'code', maxlength: 9, placeholder: 'BR-1234', autocomplete: 'off', oninput: (e) => { code = e.target.value; } }),
            h('button', { class: 'btn verde', id: 'join', type: 'submit' }, 'Entrar'))),
        h('div', { class: 'box' }, h('h2', null, 'Salas públicas'), h('div', { id: 'roomlist' }, roomRows(30)))),
      profileLine());
  }

  /** Redibuja solo lo que cambia con las noticias del servidor. */
  function refresh(withProblem) {
    if (withProblem && current === 'rooms') return rooms();
    if (withProblem && current === 'lobby') return lobby();
    const list = document.getElementById('roomlist');
    if (list) list.replaceChildren(...[roomRows(current === 'home' ? 3 : 30)].flat());
    const mine = document.getElementById('myprofile');
    if (mine) mine.replaceWith(profileLine());
  }

  const exitRoom = () => { Q.online.leave(); problem = ''; chatDraft = ''; home(); };

  async function copy(text) {
    try { await navigator.clipboard.writeText(text); }
    catch (e) {
      const field = document.getElementById('link');
      field.select();
      if (!document.execCommand('copy')) return toast('Selecciona el enlace y cópialo con Ctrl+C');
    }
    toast('Enlace copiado. Pégalo en tu chat.');
  }

  const chatNode = (m) => h('p', { class: m.n ? '' : 'system' }, m.n ? [h('b', null, `${m.n}: `), m.t] : m.t);
  function chatLine(message) {
    const log = document.getElementById('chatlog');
    if (!log) return;
    log.append(chatNode(message));
    while (log.childElementCount > 50) log.firstElementChild.remove();
    log.scrollTop = log.scrollHeight;
  }

  /** La sala: quién está, qué se juega y el chat. */
  function lobby() {
    const room = Q.online.state.room;
    if (!room) return rooms();
    const host = room.youHost;
    const change = (data) => clickable(async () => { const r = await Q.online.settings(data); if (r.error) toast(r.error); });

    if (current !== 'lobby' || !document.getElementById('chatlog')) {
      const send = async (e) => {
        e.preventDefault();
        const text = chatDraft.trim();
        if (!text) return;
        const reply = await Q.online.chat(text);
        if (reply.error) return toast(reply.error);
        chatDraft = '';
        const field = document.getElementById('message');
        if (field) field.value = '';
      };
      framed('lobby', 'Sala', 'Salir de la sala', exitRoom, [
        h('div', { id: 'roomhead', class: 'roomhead' }),
        h('div', { class: 'duo' },
          h('div', { class: 'box', id: 'roombox' }),
          h('div', { class: 'box' }, h('h2', null, 'Chat'),
            h('div', { id: 'chatlog', class: 'chatlog', role: 'log' }, Q.online.state.chat.map(chatNode)),
            h('form', { class: 'chatform', onsubmit: send },
              h('input', { id: 'message', maxlength: 140, placeholder: 'Escribe y pulsa Enter', autocomplete: 'off', value: chatDraft, oninput: (e) => { chatDraft = e.target.value; } }),
              h('button', { class: 'btn celeste', type: 'submit' }, 'Enviar'))))]);
      const log = document.getElementById('chatlog');
      log.scrollTop = log.scrollHeight;
    }

    const link = h('input', { id: 'link', class: 'link', readonly: true, value: Q.online.link(), onclick: (e) => e.target.select() });
    document.getElementById('roomhead').replaceChildren(
      h('b', { class: 'code poster', id: 'roomcode' }, room.code),
      h('span', { class: 'tag' }, room.public ? 'Sala pública' : 'Sala privada'),
      link,
      h('button', { class: 'btn verde', id: 'copy', onclick: clickable(() => copy(Q.online.link())) }, 'Copiar enlace de invitación'));

    const modes = Object.entries(D.MODES).map(([id, m]) => h('button', {
      class: 'mode', 'data-room-mode': id, 'aria-pressed': String(room.mode === id), disabled: !host || room.playing, onclick: change({ mode: id }),
    }, m.name));
    const botsChoice = room.mode === 'mostro' ? null : host && !room.playing
      ? h('button', { class: `btn small ${room.bots ? 'verde' : ''}`, id: 'bots', 'aria-pressed': String(room.bots), onclick: change({ bots: !room.bots }) }, room.bots ? 'Rellenar con bots: sí' : 'Rellenar con bots: no')
      : h('p', null, room.bots ? 'Con bots' : 'Sin bots');
    const visibility = host && !room.playing ? h('button', { class: 'btn small', id: 'visibility', onclick: change({ public: !room.public }) }, room.public ? 'Hacer privada' : 'Hacer pública') : null;
    document.getElementById('roombox').replaceChildren(...[
      h('h2', null, `Jugadores: ${room.players.length} de ${room.max}`),
      h('ul', { class: 'people' }, room.players.map((p, i) => h('li', { class: i === room.you ? 'me' : '' },
        p.host ? h('span', { class: 'crown', title: 'Anfitrión', 'aria-label': 'Anfitrión' }, '👑') : null, h('b', null, p.name), i === room.you ? h('small', null, 'tú') : null))),
      h('div', { class: 'modes' }, modes),
      h('p', null, D.MODES[room.mode].text),
      h('div', { class: 'pair' }, botsChoice, visibility),
      room.playing
        ? h('p', { class: 'news' }, 'Hay una partida en marcha. Entras en la siguiente.')
        : host ? h('button', { class: 'btn big fucsia', id: 'start', onclick: clickable(async () => { const r = await Q.online.start(); if (r.error) toast(r.error); }) }, 'Iniciar Partida')
          : h('p', { class: 'news' }, 'Esperando a que el anfitrión inicie la partida.')].filter(Boolean));
  }

  /* ---------- Top Mundial ---------- */
  function top() {
    const body = h('div', null, h('p', null, 'Cargando…'));
    panel('top', 'Top Mundial', body, profileLine());
    if (!Q.online.available()) return body.replaceChildren(h('p', null, NO_SERVER));
    Q.online.connect();
    Q.online.top().then((reply) => {
      if (!body.isConnected) return;
      if (reply.error || !reply.lista) return body.replaceChildren(h('p', { class: 'problem' }, reply.error || 'No se pudo cargar.'));
      if (!reply.lista.length) return body.replaceChildren(h('p', null, 'Todavía no hay partidas en línea. El primer puesto está libre.'));
      const row = (r) => h('tr', { class: r.tu ? 'me' : '' }, [r.puesto, r.nombre, r.victorias, r.kills, r.monedas, r.puntos].map((v) => h('td', null, String(v))));
      body.replaceChildren(h('div', { class: 'tablewrap' }, h('table', { class: 'ranking' },
        h('thead', null, h('tr', null, ['Puesto', 'Nombre', 'Victorias', 'Kills', 'Monedas', 'Puntos'].map((t) => h('th', null, t)))),
        h('tbody', null, reply.lista.map(row), reply.yo ? row(reply.yo) : null))),
      h('p', { class: 'fine' }, 'Ordenado por victorias, luego kills y luego monedas. Cuentan las partidas en línea.'));
      refresh();
    });
  }

  /* ---------- dentro de la partida ---------- */
  function liveChoose(ids, match) {
    mount('live', h('section', { class: 'live', 'aria-label': 'Elige una mejora' },
      h('div', { class: 'cards' }, ids.map((id, i) => {
        const u = D.UPGRADES.find((x) => x.id === id);
        if (!u) return null;
        return h('button', { class: 'card', 'data-upgrade': id, onclick: () => app.pick(id) },
          h('h3', null, u.name), h('p', null, u.text), h('kbd', null, String(i + 1)));
      }))));
  }

  function matchMenu() {
    mount('pause', h('section', { class: 'screen veil pause', role: 'dialog' },
      h('h1', { class: 'poster' }, 'Menú'),
      h('p', null, 'La partida sigue: los demás no se detienen.'),
      h('button', { class: 'btn big', id: 'resume', onclick: clickable(() => app.resume()) }, 'Seguir'),
      h('button', { class: 'btn fucsia', id: 'leave', onclick: clickable(() => app.quit()) }, 'Salir de la sala')));
  }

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
        h('h2', null, result.world ? 'Top Mundial' : `Trofeos ${gain.delta > 0 ? '+' : ''}${gain.delta}`),
        result.world ? [h('p', { class: 'news' }, `+${result.world.coins} monedas y +${result.world.points} puntos`), profileLine()] : rankBlock(s),
        h('h2', { style: 'margin-top:10px' }, 'Misiones'),
        s.missions.map((m) => { const i = Q.missionInfo(m); return h('div', { class: 'mini' }, `${i.text}: ${i.progress}/${i.goal}${i.done ? ' ¡cobrar!' : ''}`, h('div', { class: 'bar' }, h('i', { style: `width:${(i.progress / i.goal) * 100}%` }))); }),
        news.map((n) => h('p', { class: 'news' }, n))),
      h('div', { class: 'actions' }, result.world && Q.online.state.code
        ? [h('button', { class: 'btn big fucsia', id: 'to-lobby', onclick: clickable(() => app.toLobby()) }, 'VOLVER A LA SALA'),
          h('button', { class: 'btn', id: 'to-home', onclick: clickable(() => app.quit()) }, 'Salir')]
        : [h('button', { class: 'btn big fucsia', id: 'again', onclick: clickable(() => app.play()) }, 'OTRA'),
          h('button', { class: 'btn', id: 'to-shop', onclick: clickable(() => { app.quit(); show('shop'); }) }, 'Tienda'),
          h('button', { class: 'btn celeste', id: 'to-home', onclick: clickable(() => app.quit()) }, 'Inicio')]))));
  }

  const screens = { home, shop, talents, missions, achievements, daily, help, settings, top };
  function show(name) { previews = []; screens[name](); }

  Q.ui = { init(a) { app = a; }, show, home, gate, rooms, lobby, refresh, chatLine, choose, liveChoose, matchMenu, pause, results, clear() { previews = []; mount('', null); }, animate, toast, get current() { return current; } };
})(window.Q);
