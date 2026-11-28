# QUIÑE

**Battle royale de trompos. El último que sigue girando, gana.**

### [Jugar ahora en el navegador](https://yuntabioconstruccion.github.io/qui-e.github.io/)

![Una partida: quiñes, paradas y chancletazos](docs/partida.gif)

<sub>Partida real grabada en el juego; en esta toma al trompo lo maneja un bot de prueba.</sub>

Dieciséis trompos en una mesa pintada. La tiza se va cerrando, las canicas te suben de nivel, desde arriba caen chancletas y cada rival tiene sus mañas. Una partida dura alrededor de un minuto o minuto y medio: justo para "una más".

## Cómo se juega

| Acción | Control |
| --- | --- |
| Guiar tu trompo | Ratón (o `W` `A` `S` `D` y flechas) |
| **Quiñe**: embestir | Clic izquierdo (o `Shift`) |
| **Parada**: plantarte y devolver el golpe | Clic derecho o `Espacio` |
| Elegir mejora | `1` `2` `3` o clic |
| Pausa, sonido, pantalla completa | `P`, `M`, `F` |
| Jugar otra | `Enter` |

- **El giro es tu vida.** Se gasta solo y con cada golpe. Las pilas lo recargan, y sacar a un rival también.
- **Parar es el arte.** Si te embisten justo cuando te plantas, el daño se lo lleva el otro y recuperas tu quiñe.
- **Saca rivales de la mesa.** Un buen empujón cerca del borde vale más que diez golpes.
- **La tiza se cierra.** Fuera del círculo amarillo pierdes giro.
- **Mira arriba.** Un círculo parpadeante anuncia un chancletazo; una franja amarilla, una canica gigante.

## Modos

| Modo | De qué va | Se abre con |
| --- | --- | --- |
| La Ronda | 16 trompos, gana el último | Desde el inicio |
| Mano a mano | Duelo 1 contra 1 | Desde el inicio |
| Jarana | 20 trompos, más chancletas, quiñes más seguidos y más premio | 150 trofeos |
| El Mostro | Tú y siete aliados contra un trompo gigante | 400 trofeos |

## Mientras juegas: 14 mejoras que se combinan

![Elección de mejora al subir de nivel](docs/mejoras.jpg)

Punta de acero, Robagiro, Candela, Chispazo, Onda chicha, Canicas guardianas, Doble quiñe y más. En cada nivel eliges una de tres.

## Entre partidas

![Tienda de trompos](docs/tienda.jpg)

- **Tienda:** 10 trompos con atributos distintos, 6 pintas y 6 estelas.
- **Mejoras permanentes:** giro, daño, velocidad y suerte.
- **Misiones:** siempre tienes tres activas; al cobrar una llega otra.
- **12 logros**, **6 rangos** (de Chibolo a Leyenda), racha de podios y premio por cada día que entres.
- **Rivales que crecen contigo:** a más trofeos, mejor apuntan y mejor paran.

Todo se compra con las chapas que ganas jugando. No hay pagos, anuncios ni cuentas. El progreso se guarda en tu navegador.

![Pantalla de inicio](docs/portada.jpg)

## Jugarlo en tu PC

Descarga el repositorio y abre `index.html` con un navegador actualizado (probado en Chromium). No necesita instalación ni internet.

```bash
npm start     # servidor local opcional, usa Python 3
npm test      # pruebas de las reglas, Node 20 o superior
```

### Publicación

El flujo `.github/workflows/pages.yml` corre las pruebas y publica el juego en cada cambio de la rama `main`. En **Settings → Pages → Source** debe estar elegido **GitHub Actions**.

## Por dentro

JavaScript sin frameworks ni compilación. Los trompos, la mesa, los efectos y la cumbia se generan con código.

```
js/
  core.js    azar con semilla
  data.js    trompos, mejoras, modos, misiones y logros
  sim.js     física, daño, eventos y reglas (sin DOM)
  bots.js    inteligencia de los rivales
  meta.js    progreso, tienda y premios
  art.js     dibujo de trompos, mesa y peligros
  fx.js      partículas y rótulos
  audio.js   efectos y cumbia sintetizada
  ui.js      pantallas
  main.js    bucle, cámara, marcador y controles
tests/       pruebas
```

Para ajustar la dificultad mira `RULES` en `js/sim.js` y `skillFor`.

## Licencia

Código bajo [MIT](LICENSE). Las tipografías [Anton](fonts/OFL-Anton.txt) y [Archivo Black](fonts/OFL-ArchivoBlack.txt) van incluidas bajo la licencia SIL Open Font License 1.1.
