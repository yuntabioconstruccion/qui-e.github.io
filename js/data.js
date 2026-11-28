/* Todo el contenido: trompos, mejoras, modos, rivales, misiones y logros. */
(function (Q) {
  'use strict';

  // stats: multiplicadores sobre un trompo base (giro, fuerza, peso, velocidad, recarga: menor es mejor)
  const TROMPOS = [
    { id: 'clasico', name: 'El Clásico', price: 0, text: 'De madera y sin trucos.', colors: ['#d98a3d', '#e8262f', '#ffe600', '#1b8f4d'], stats: {} },
    { id: 'sandia', name: 'La Sandía', price: 150, text: 'Aguanta más girando.', colors: ['#1f9e4b', '#ff3d5a', '#b8ff6a', '#0c5c2c'], stats: { giro: 1.12, fuerza: 0.95 } },
    { id: 'cumbia', name: 'La Cumbiambera', price: 300, text: 'Ligera y con ritmo.', colors: ['#ff2e88', '#ffe600', '#23d8ff', '#7a1fd1'], stats: { velocidad: 1.1, recarga: 0.92, peso: 0.9 } },
    { id: 'mototaxi', name: 'La Mototaxi', price: 450, text: 'Se mete por cualquier lado.', colors: ['#1767e8', '#ffffff', '#e8262f', '#0b2f6b'], stats: { velocidad: 1.18, giro: 0.94 } },
    { id: 'huaco', name: 'El Huaco', price: 600, text: 'Arcilla antigua, cuesta quebrarlo.', colors: ['#b5562c', '#f1d2a2', '#4a1f13', '#d98a3d'], stats: { defensa: 1.18, velocidad: 0.95 } },
    { id: 'plomo', name: 'El Plomazo', price: 850, text: 'Pesa como deuda. Nadie lo mueve.', colors: ['#7d8797', '#2e3440', '#cdd6e4', '#ff7a00'], stats: { peso: 1.35, fuerza: 1.08, velocidad: 0.88 } },
    { id: 'zancudo', name: 'El Zancudo', price: 850, text: 'Pica y se va.', colors: ['#7dff3a', '#10200a', '#d9ff4a', '#2c6b12'], stats: { recarga: 0.75, velocidad: 1.06, giro: 0.9, peso: 0.9 } },
    { id: 'rocoto', name: 'El Rocoto', price: 1100, text: 'Cada golpe arde.', colors: ['#e8120f', '#ff7a00', '#ffe600', '#2f8f2a'], stats: { fuerza: 1.2, defensa: 0.92 } },
    { id: 'galaxia', name: 'La Galaxia', price: 1800, text: 'Un poco mejor en casi todo.', colors: ['#2a1670', '#9a4dff', '#23d8ff', '#ff2e88'], stats: { giro: 1.07, fuerza: 1.07, velocidad: 1.05 } },
    { id: 'oro', name: 'El Inti de Oro', price: 3500, text: 'Para presumir. Gana más chapas.', colors: ['#ffc400', '#fff2a8', '#c77d00', '#ffffff'], stats: { giro: 1.08, fuerza: 1.08, defensa: 1.05, suerte: 1.25 } },
  ];

  const CARAS = [
    { id: 'normal', name: 'De siempre', price: 0 },
    { id: 'lentes', name: 'Lentes de sol', price: 200 },
    { id: 'bigote', name: 'Bigotazo', price: 250 },
    { id: 'parche', name: 'Pirata', price: 350 },
    { id: 'chullo', name: 'Chullo', price: 500 },
    { id: 'corona', name: 'Corona', price: 1500 },
  ];

  const ESTELAS = [
    { id: 'nada', name: 'Sin estela', price: 0, colors: [] },
    { id: 'chispas', name: 'Chispitas', price: 150, colors: ['#ffe600', '#ff7a00'], shape: 'spark' },
    { id: 'confeti', name: 'Picapica', price: 300, colors: ['#ff2e88', '#ffe600', '#23d8ff', '#7dff3a'], shape: 'square' },
    { id: 'corazon', name: 'Corazones', price: 400, colors: ['#ff2e88', '#ff7ab8'], shape: 'heart' },
    { id: 'musica', name: 'Pura cumbia', price: 550, colors: ['#23d8ff', '#ffffff'], shape: 'note' },
    { id: 'fuego', name: 'Candela', price: 800, colors: ['#ff3300', '#ff7a00', '#ffe600'], shape: 'flame' },
    { id: 'estrellas', name: 'Estrellato', price: 1200, colors: ['#ffffff', '#ffe600'], shape: 'star' },
  ];

  const TALENTS = [
    { id: 'giro', name: 'Cuerda firme', text: '+4% de giro máximo', max: 5 },
    { id: 'fuerza', name: 'Muñeca brava', text: '+3% de daño', max: 5 },
    { id: 'velocidad', name: 'Punta lisa', text: '+2% de velocidad', max: 5 },
    { id: 'suerte', name: 'Buena estrella', text: '+8% de chapas ganadas', max: 5 },
  ];
  const talentCost = (level) => Math.round((100 * Math.pow(level + 1, 1.6)) / 10) * 10;

  // Mejoras que se eligen durante la partida.
  const UPGRADES = [
    { id: 'punta', icon: '▲', name: 'Punta de acero', text: '+18% de daño', max: 4 },
    { id: 'madera', icon: '■', name: 'Madera de guayacán', text: 'Recibes 14% menos daño', max: 4 },
    { id: 'cordel', icon: '∞', name: 'Cordel largo', text: 'El quiñe recarga 18% antes', max: 3 },
    { id: 'cera', icon: '◐', name: 'Cera de vela', text: 'Giras 25% más tiempo', max: 3 },
    { id: 'turbo', icon: '»', name: 'Hélice', text: '+10% de velocidad', max: 3 },
    { id: 'gordo', icon: '●', name: 'Trompo gordo', text: 'Más grande, pesado y con más giro', max: 3 },
    { id: 'sangre', icon: '♥', name: 'Robagiro', text: 'Recuperas parte del daño que haces', max: 3 },
    { id: 'espinas', icon: '✱', name: 'Espinas', text: 'Quien te golpea también sufre', max: 3 },
    { id: 'onda', icon: '◎', name: 'Onda chicha', text: 'Tu quiñe empuja a todos alrededor', max: 3 },
    { id: 'candela', icon: '♨', name: 'Candela', text: 'Tu quiñe deja un rastro de fuego', max: 3 },
    { id: 'rayo', icon: 'ϟ', name: 'Chispazo', text: 'Tus golpes saltan a un rival cercano', max: 3 },
    { id: 'orbita', icon: '❂', name: 'Canicas guardianas', text: 'Canicas giran contigo y pegan', max: 3 },
    { id: 'iman', icon: 'U', name: 'Imán', text: 'Recoges desde mucho más lejos', max: 2 },
    { id: 'doble', icon: '2', name: 'Doble quiñe', text: 'Guardas dos quiñes seguidos', max: 1 },
  ];

  const MODES = {
    clasico: { name: 'La Ronda', text: '16 trompos. Gana el último que siga girando.', players: 16, radius: 1150, unlock: 0, mult: 1, events: 1 },
    duelo: { name: 'Mano a mano', text: 'Un rival, un círculo chico. Menos de un minuto.', players: 2, radius: 560, unlock: 0, mult: 0.45, events: 0.5 },
    caos: { name: 'Jarana', text: '20 trompos, chancletazos seguidos y quiñes sin freno.', players: 20, radius: 1200, unlock: 150, mult: 1.5, events: 2.6 },
    mostro: { name: 'El Mostro', text: 'Tú y siete más contra un trompo gigante.', players: 9, radius: 850, unlock: 400, mult: 1.7, events: 0.8 },
  };

  const RANKS = [
    { at: 0, name: 'Chibolo', color: '#cdd6e4' },
    { at: 100, name: 'Del barrio', color: '#7dff3a' },
    { at: 300, name: 'Del distrito', color: '#23d8ff' },
    { at: 600, name: 'Provincial', color: '#ff7a00' },
    { at: 1000, name: 'Nacional', color: '#ff2e88' },
    { at: 1600, name: 'Leyenda', color: '#ffe600' },
  ];

  const BOT_NAMES = ['Doña Peta', 'El Chato', 'Rulo', 'La Flaca', 'Tío Lucho', 'Chispita', 'Pichón', 'La Gringa', 'Cachito', 'El Profe', 'Nena', 'Toñito', 'La Tía Veneno', 'Gordo Beto', 'Yuyo', 'Panchita', 'El Sereno', 'Chalaquito', 'Mechita', 'Don Fulgencio', 'Kike', 'La Chola Power', 'Pelao', 'Wasaberto'];

  const STYLES = {
    bravo: { agresivo: 1.4, botin: 0.5, miedo: 18, defensa: 0.35 },
    ratero: { agresivo: 0.55, botin: 1.5, miedo: 40, defensa: 0.45 },
    vivo: { agresivo: 0.95, botin: 0.9, miedo: 28, defensa: 0.9 },
    carronero: { agresivo: 1.0, botin: 1.0, miedo: 35, defensa: 0.5 },
  };

  const TAUNTS = {
    kill: ['¡Quiñado!', '¡Ya fuiste!', 'Fuera, causa', '¡Toma!', 'Así no era', 'Anda a tu casa'],
    hurt: ['¡Oye!', '¡Mi pintura!', 'Abusivo', '¡Asu!', 'Esa dolió'],
    die: ['Estaba lagueado', 'Me empujaron', 'Revancha…', 'Se me enredó'],
  };

  const MISSIONS = [
    { id: 'kills', text: 'Saca {n} trompos', stat: 'kills', n: [4, 8, 15], pay: [90, 160, 300] },
    { id: 'wins', text: 'Gana {n} partidas', stat: 'wins', n: [1, 2, 4], pay: [140, 240, 420] },
    { id: 'top', text: 'Queda entre los 5 primeros {n} veces (Ronda o Jarana)', stat: 'top5', n: [2, 4, 7], pay: [100, 190, 330] },
    { id: 'parry', text: 'Haz {n} paradas', stat: 'parries', n: [3, 8, 16], pay: [110, 200, 340] },
    { id: 'hits', text: 'Acierta {n} quiñes', stat: 'hits', n: [15, 40, 80], pay: [80, 160, 300] },
    { id: 'canicas', text: 'Junta {n} canicas', stat: 'canicas', n: [80, 200, 450], pay: [80, 150, 280] },
    { id: 'level', text: 'Llega al nivel {n} en una partida', stat: 'level', n: [5, 7, 9], pay: [90, 170, 320], best: true },
    { id: 'games', text: 'Juega {n} partidas', stat: 'games', n: [3, 6, 12], pay: [70, 130, 240] },
    { id: 'chapas', text: 'Recoge {n} chapas del suelo', stat: 'pickups', n: [15, 40, 90], pay: [80, 150, 260] },
  ];

  const ACHIEVEMENTS = [
    { id: 'debut', name: 'Primera vuelta', text: 'Juega una partida', stat: 'games', n: 1, pay: 50 },
    { id: 'sangre', name: 'Primer quiñado', text: 'Saca un trompo', stat: 'kills', n: 1, pay: 50 },
    { id: 'rey', name: 'Dueño de la cuadra', text: 'Gana una partida', stat: 'wins', n: 1, pay: 150 },
    { id: 'rey10', name: 'Terror del barrio', text: 'Gana 10 partidas', stat: 'wins', n: 10, pay: 500 },
    { id: 'masacre', name: 'Barrida', text: 'Saca 6 trompos en una partida', stat: 'bestKills', n: 6, pay: 300 },
    { id: 'parador', name: 'Pared', text: 'Haz 25 paradas', stat: 'parries', n: 25, pay: 250 },
    { id: 'martillo', name: 'Martillo', text: 'Acierta 200 quiñes', stat: 'hits', n: 200, pay: 300 },
    { id: 'sabio', name: 'Maestro trompero', text: 'Llega al nivel 10 en una partida', stat: 'bestLevel', n: 10, pay: 300 },
    { id: 'coleccion', name: 'Coleccionista', text: 'Ten 5 trompos', stat: 'trompos', n: 5, pay: 400 },
    { id: 'racha', name: 'Encendido', text: 'Queda en el podio 5 veces seguidas', stat: 'bestStreak', n: 5, pay: 400 },
    { id: 'mostro', name: 'Mata mostros', text: 'Vence a El Mostro', stat: 'bossWins', n: 1, pay: 600 },
    { id: 'leyenda', name: 'Leyenda viva', text: 'Llega a 1600 trofeos', stat: 'bestTrophies', n: 1600, pay: 1500 },
  ];

  const DAILY = [60, 80, 100, 130, 160, 200, 400];

  Object.assign(Q, { TROMPOS, CARAS, ESTELAS, TALENTS, talentCost, UPGRADES, MODES, RANKS, BOT_NAMES, STYLES, TAUNTS, MISSIONS, ACHIEVEMENTS, DAILY });
})(typeof window !== 'undefined' ? window.Q : module.exports);
