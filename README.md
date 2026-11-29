# QUIÑE

**Battle royale de trompos. El último que sigue girando, gana.**

### [Jugar contra bots en el navegador](https://yuntabioconstruccion.github.io/qui-e.github.io/)

Para jugar con tus amigos, [publica tu propio servidor gratis](#jugar-en-línea-con-amigos):

[![Publicar en Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/yuntabioconstruccion/qui-e.github.io)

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

## Jugar en línea con amigos

Al entrar escribes tu nombre. Desde **Jugar en línea** creas una sala o entras en una.

![Sala con jugadores, código, enlace de invitación y chat](docs/sala.jpg)

- **Salas públicas y privadas** con código (`BR-1234`) y enlace de invitación. Las públicas que están esperando aparecen en el inicio.
- **Sala de espera** con chat. El anfitrión, marcado con una corona, elige el modo, si hay bots y cuándo empezar. Hasta 12 personas.
- **Servidor autoritativo:** movimiento, golpes, bajas, objetos y la tiza se calculan en el servidor a 30 ticks por segundo.
- **Reconexión:** si se te corta, un bot sigue girando tu trompo hasta que vuelvas.
- **Top Mundial:** los 10 mejores por victorias, kills y monedas. Cuentan las partidas en línea.

### Publicar el servidor

GitHub Pages solo entrega archivos, así que el modo en línea necesita un servidor. En Render hay un plan gratuito:

1. Pulsa el botón **Publicar en Render** y entra con tu cuenta de GitHub.
2. Confirma. La configuración sale de `render.yaml`, incluida la clave del ranking.
3. Espera a que termine y comparte la dirección `.onrender.com` que te asigna.

Sin el botón: **New → Web Service**, conecta el repositorio, usa `npm install` y `npm start`, elige el plan **Free** y crea la variable `CLAVE_RANKING` con un texto largo y secreto.

### Lo que conviene saber del plan gratuito

- El servidor [se duerme tras 15 minutos sin visitas](https://render.com/docs/free) y tarda cerca de un minuto en despertar. Las salas abiertas se pierden.
- Los archivos del servidor se borran al reiniciar, incluido `ranking.json`. Cada navegador guarda su perfil firmado con `CLAVE_RANKING`, y el puesto reaparece cuando ese jugador vuelve a conectarse. No cambies esa clave.
- [El tráfico de salida tiene un tope mensual](https://render.com/docs/outbound-bandwidth) (5 GB a fines de 2026). Una partida grande gasta unos 35 a 45 MB por jugador por hora.
- La tienda se guarda en cada navegador. El resultado de las partidas y el ranking los calcula el servidor.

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

Todo se compra con las chapas que ganas jugando. No hay pagos, anuncios ni cuentas. El progreso se guarda en tu navegador. En línea se ganan chapas, pero los trofeos y la racha solo cambian jugando contra bots.

![Pantalla de inicio](docs/portada.jpg)

## Jugarlo en tu PC

**Solo contra bots:** descarga el repositorio y abre `public/index.html` con un navegador actualizado (probado en Chromium). No necesita instalación ni internet.

**Con el modo en línea**, en tu propia red (Node 20 o superior):

```bash
npm install
npm start       # abre http://localhost:3000
npm test        # reglas del juego y una partida real entre dos conexiones
```

### Publicación automática

En cada cambio de la rama `main`, `.github/workflows/pages.yml` corre las pruebas y publica en GitHub Pages la versión contra bots. En **Settings → Pages → Source** debe estar elegido **GitHub Actions**.

## Por dentro

JavaScript sin frameworks. Los trompos, la mesa, los efectos y la cumbia se generan con código.

```
server.js        salas, chat, partidas en línea y ranking
public/          la página publicada (se genera con npm run build)
index.html       página de desarrollo
js/
  core.js        azar con semilla
  data.js        trompos, mejoras, modos, misiones y logros
  sim.js         física, daño, eventos y reglas (sin DOM)
  bots.js        inteligencia de los rivales
  meta.js        progreso, tienda y premios
  wire.js        lo que viaja por la red
  online.js      conexión, salas y perfil en el navegador
  art.js         dibujo de trompos, mesa y peligros
  fx.js          partículas y rótulos
  audio.js       efectos y cumbia sintetizada
  ui.js          pantallas
  main.js        bucle, cámara, marcador y controles
tools/build.js   junta todo en public/index.html
tests/           pruebas
render.yaml      configuración de Render
```

Después de cambiar algo en `js/`, `css/` o `index.html`, ejecuta `npm run build`. Para ajustar la dificultad mira `RULES` en `js/sim.js` y `skillFor`.

## Licencia

Código bajo [MIT](LICENSE). Las tipografías [Anton](fonts/OFL-Anton.txt) y [Archivo Black](fonts/OFL-ArchivoBlack.txt) van incluidas bajo la licencia SIL Open Font License 1.1.
