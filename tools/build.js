/*
 * Junta la página en un solo archivo: public/index.html.
 * El código fuente vive en index.html, css/ y js/. Después de tocarlo: npm run build
 */
'use strict';
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
/** Reglas que el servidor también ejecuta. */
const SHARED = ['core', 'data', 'bots', 'sim', 'meta', 'wire'];

function build() {
  let first = true;
  return read('index.html')
    .replace(/<link rel="stylesheet" href="(css\/[a-z]+\.css)">/g, (all, file) => `<style>\n${read(file)}</style>`)
    .replace(/<script src="js\/([a-z]+)\.js"><\/script>/g, (all, name) => {
      const code = read(`js/${name}.js`);
      if (code.includes('</script')) throw new Error(`js/${name}.js no puede contener la etiqueta de cierre de script`);
      const intro = !first ? '' : '<!-- Lo entrega el servidor. Sin él, el juego funciona solo contra bots. -->\n'
        + '  <script src="/socket.io/socket.io.js"></script>\n'
        + '  <!-- Los bloques data-shared son las reglas: server.js usa exactamente estos. -->\n  ';
      first = false;
      return `${intro}<script${SHARED.includes(name) ? ' data-shared' : ''}>\n${code}</script>`;
    });
}

module.exports = build;
if (require.main === module) {
  fs.mkdirSync(path.join(root, 'public'), { recursive: true });
  fs.writeFileSync(path.join(root, 'public', 'index.html'), build());
  console.log('public/index.html listo');
}
