/*
 * Pruebas de la página informativa (infra/sitio/e/). Sin red y sin paquetes nuevos: usa node:test y el
 * jsdom que ya instala jest-expo en movil/node_modules.
 *
 * Desde la raíz del repositorio (PowerShell):
 *   node --test infra\sitio\prueba_codigo.test.js
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');

const DIR_SITIO = __dirname;
const DIR_E = path.join(DIR_SITIO, 'e');
const RAIZ_REPO = path.resolve(DIR_SITIO, '..', '..');

function cargarJsdom() {
  const requerirDesdeMovil = createRequire(path.join(RAIZ_REPO, 'movil', 'package.json'));
  try {
    return requerirDesdeMovil('jsdom');
  } catch (error) {
    throw new Error(
      'No se encontró jsdom en movil/node_modules. Ejecuta «npm install» en movil/ (viene con jest-expo). ' +
        error.message,
    );
  }
}

const { JSDOM } = cargarJsdom();

const HTML = fs.readFileSync(path.join(DIR_E, 'index.html'), 'utf8');
const CSS = fs.readFileSync(path.join(DIR_E, 'estilos.css'), 'utf8');
const JS = fs.readFileSync(path.join(DIR_E, 'codigo.js'), 'utf8');
const ORIGEN = 'https://pasaporte.ejemplo.invalid';

// Carga index.html en la ruta dada, ejecuta codigo.js y devuelve el DOM antes y después.
function abrir(ruta, html = HTML) {
  const dom = new JSDOM(html, { url: ORIGEN + ruta, runScripts: 'outside-only' });
  const antes = dom.serialize();
  dom.window.eval(JS);
  return { dom, documento: dom.window.document, antes, despues: dom.serialize() };
}

// ---------------------------------------------------------------------------------------------------
// Código escaneado
// ---------------------------------------------------------------------------------------------------

test('EST-03 válido: muestra «Escaneaste el código EST-03»', () => {
  const { documento } = abrir('/e/EST-03');
  const aviso = documento.getElementById('aviso-codigo');
  assert.equal(aviso.hasAttribute('hidden'), false);
  assert.equal(
    documento.getElementById('codigo-escaneado').textContent,
    'Escaneaste el código EST-03',
  );
  assert.equal(documento.getElementById('codigo-manual').textContent, 'EST-03');
  assert.equal(aviso.getAttribute('role'), 'status');
});

test('EST-03 válido: el código va en un span «codigo» (no se parte en dos líneas)', () => {
  const { documento } = abrir('/e/EST-03');
  const envoltura = documento.querySelector('#codigo-escaneado > span.codigo');
  assert.ok(envoltura);
  assert.equal(envoltura.textContent, 'EST-03');
});

test('Acepta la barra final y otras estaciones (EST-08/)', () => {
  const { documento } = abrir('/e/EST-08/');
  assert.equal(documento.getElementById('aviso-codigo').hasAttribute('hidden'), false);
  assert.equal(
    documento.getElementById('codigo-escaneado').textContent,
    'Escaneaste el código EST-08',
  );
});

const RUTAS_INVALIDAS = [
  '/e/EST-3',
  '/e/est-03',
  '/e/EST-03x',
  '/e/<script>alert(1)</script>',
  '/e/%3Cimg%20src%3Dx%3E',
  '/e/',
  '/e',
  '/',
  '/e/EST-003',
  '/e/EST-03/x',
  '/e/EST-03//',
  '/x/e/EST-03',
  '/e/EST-03%0A',
  '/e/EST-%30%33',
  '/e/EST-０３', // dígitos de ancho completo
  '/e/EST-%2F03',
  '/e/EST-03.html',
];

for (const ruta of RUTAS_INVALIDAS) {
  test(`Ruta inválida ${JSON.stringify(ruta)}: la página queda igual y no refleja la entrada`, () => {
    const { documento, antes, despues } = abrir(ruta);
    const ventana = documento.defaultView;
    const recibido = ventana.location.pathname;

    assert.equal(despues, antes, 'El DOM no debe cambiar');
    assert.equal(documento.getElementById('aviso-codigo').hasAttribute('hidden'), true);
    assert.equal(documento.getElementById('codigo-escaneado').textContent, '');
    assert.equal(documento.getElementById('codigo-manual').textContent, '');

    const crudo = ruta.replace(/^\/e\/?/, '');
    const textoPagina = documento.body.textContent;
    for (const fragmento of [crudo, recibido, decodeURIComponentSeguro(recibido)]) {
      // Se omiten los fragmentos que la página ya trae escritos (rutas de sus recursos y el ejemplo).
      if (fragmento && !['/', '/e', '/e/', 'EST-03'].includes(fragmento)) {
        assert.ok(!despues.includes(fragmento), `No debe aparecer ${JSON.stringify(fragmento)}`);
      }
    }
    for (const prohibido of ['alert', 'src=x', '%3C', 'Escaneaste']) {
      assert.ok(!despues.includes(prohibido), `No debe aparecer ${prohibido}`);
    }
    // El marcado sí trae un <img> (el logo): en el texto visible no debe haber etiquetas.
    for (const prohibido of ['<', '>', 'Escaneaste', 'script']) {
      assert.ok(!textoPagina.includes(prohibido), `No debe verse ${prohibido}`);
    }
    assert.equal(documento.querySelectorAll('img').length, 1, 'Solo el logo');
    assert.equal(documento.querySelectorAll('script').length, 1, 'Solo /e/codigo.js');
  });
}

function decodeURIComponentSeguro(texto) {
  try {
    return decodeURIComponent(texto);
  } catch {
    return texto;
  }
}

// La consulta y el fragmento no forman parte de la ruta: el código es válido, pero solo se muestra él.
for (const ruta of ['/e/EST-05?x=%3Cscript%3E#%3Cimg%3E', '/e/EST-05?a=<b>', '/e/EST-05#<b>']) {
  test(`Con consulta o fragmento ${JSON.stringify(ruta)} solo se muestra el código`, () => {
    const { documento, despues } = abrir(ruta);
    assert.equal(
      documento.getElementById('codigo-escaneado').textContent,
      'Escaneaste el código EST-05',
    );
    assert.equal(documento.getElementById('codigo-manual').textContent, 'EST-05');
    for (const prohibido of ['%3C', '<b>', '?a=', '?x=', '#<', '<script>']) {
      assert.ok(!despues.includes(prohibido), `No debe aparecer ${prohibido}`);
    }
  });
}

test('Sin los elementos del aviso no falla ni crea nada', () => {
  const html = '<!doctype html><html lang="es"><body><p>Hola</p></body></html>';
  const { antes, despues } = abrir('/e/EST-03', html);
  assert.equal(despues, antes);
});

// ---------------------------------------------------------------------------------------------------
// Estructura y accesibilidad del HTML (sin JavaScript)
// ---------------------------------------------------------------------------------------------------

test('Sin JavaScript la página está completa y bien estructurada', () => {
  const dom = new JSDOM(HTML, { url: ORIGEN + '/e/EST-03' });
  const d = dom.window.document;
  assert.equal(d.documentElement.getAttribute('lang'), 'es');
  assert.ok(d.title.trim().length > 0);
  assert.equal(d.querySelectorAll('h1').length, 1, 'Un solo h1');
  assert.equal(d.querySelectorAll('body > header').length, 1);
  assert.equal(d.querySelectorAll('main').length, 1);
  assert.equal(d.querySelectorAll('body > footer').length, 1);
  assert.ok(d.querySelector('meta[name="viewport"]'));
  assert.equal(d.querySelector('meta[name="robots"]').getAttribute('content'), 'noindex');
  assert.equal(d.querySelector('meta[name="referrer"]').getAttribute('content'), 'no-referrer');
  for (const img of d.querySelectorAll('img')) {
    assert.ok((img.getAttribute('alt') || '').trim(), 'Toda imagen con contenido lleva alt');
  }
  for (const svg of d.querySelectorAll('svg')) {
    assert.ok(svg.closest('[aria-hidden="true"]'), 'Los SVG son decorativos y van ocultos');
  }
  // Los h2 siguen al h1 y no se salta niveles.
  const niveles = [...d.querySelectorAll('h1, h2, h3')].map((h) => Number(h.tagName[1]));
  for (let i = 1; i < niveles.length; i += 1) {
    assert.ok(niveles[i] - niveles[i - 1] <= 1, 'Sin saltos de nivel en los encabezados');
  }
  // El enlace de salto apunta al main.
  assert.equal(d.querySelector('a.saltar').getAttribute('href'), '#' + d.querySelector('main').id);
  // Contenido requerido.
  const texto = d.body.textContent.replace(/\s+/g, ' ');
  for (const frase of [
    'Pasaporte Digital Angostura',
    'Colbún',
    'guía',
    '[PRUEBA] La aplicación aún no está disponible en las tiendas.',
    '«Escanear»',
    '«Ingresar código»',
    'sin internet',
    'anónimos',
    'opcional',
    'visita presencial',
  ]) {
    assert.ok(texto.includes(frase), `Falta «${frase}»`);
  }
  // El aviso del código está oculto hasta que el script valide la ruta.
  assert.equal(d.getElementById('aviso-codigo').hasAttribute('hidden'), true);
});

// ---------------------------------------------------------------------------------------------------
// Comprobaciones estáticas (CSP estricta, sin recursos externos, tamaño)
// ---------------------------------------------------------------------------------------------------

function archivosDe(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entrada) => {
    const ruta = path.join(dir, entrada.name);
    return entrada.isDirectory() ? archivosDe(ruta) : [ruta];
  });
}

test('El sitio pesa menos de 1 MB', () => {
  const total = archivosDe(DIR_SITIO).reduce((suma, ruta) => suma + fs.statSync(ruta).size, 0);
  assert.ok(total < 1024 * 1024, `Pesa ${total} bytes`);
});

test('Sin direcciones http:// ni https:// en index.html ni estilos.css', () => {
  for (const [nombre, contenido] of [
    ['index.html', HTML],
    ['estilos.css', CSS],
  ]) {
    assert.ok(!/https?:\/\//i.test(contenido), `${nombre} tiene una dirección externa`);
    assert.ok(!/(^|[\s"'(=])\/\/[a-z0-9]/i.test(contenido), `${nombre} tiene una dirección //`);
  }
  assert.ok(!/@import/i.test(CSS), 'Sin @import');
  assert.ok(!/url\(/i.test(CSS), 'Sin url() en CSS');
});

test('Compatible con CSP estricta: sin estilos, scripts ni manejadores en línea', () => {
  assert.ok(!/\sstyle\s*=/i.test(HTML), 'Sin atributos style=');
  assert.ok(!/\son[a-z]+\s*=/i.test(HTML), 'Sin atributos on...=');
  assert.ok(!/<style[\s>]/i.test(HTML), 'Sin <style>');
  assert.ok(!/javascript:/i.test(HTML), 'Sin javascript:');
  const scripts = HTML.match(/<script\b[^>]*>[\s\S]*?<\/script>/gi) || [];
  assert.ok(scripts.length >= 1);
  for (const etiqueta of scripts) {
    assert.match(etiqueta, /^<script src="\/e\/[a-z0-9_-]+\.js"><\/script>$/i, 'Solo <script src>');
  }
});

test('codigo.js sin eval, innerHTML ni otras vías de inyección', () => {
  const sinComentarios = JS.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  for (const prohibido of [
    /\beval\s*\(/,
    /innerHTML/,
    /outerHTML/,
    /insertAdjacentHTML/,
    /document\.write/,
    /new\s+Function/,
    /setTimeout\s*\(\s*['"]/,
    /\bimport\b/,
    /\brequire\s*\(/,
    /=>/,
    /`/,
    /\b(let|const|class)\b/,
  ]) {
    assert.ok(!prohibido.test(sinComentarios), `codigo.js contiene ${prohibido}`);
  }
});

test('Recursos con ruta absoluta /e/… que existen en infra/sitio/e/', () => {
  const referencias = [...HTML.matchAll(/\b(?:src|href)="([^"]*)"/g)].map((m) => m[1]);
  assert.ok(referencias.length > 0);
  for (const ref of referencias) {
    if (ref.startsWith('#') || ref === 'data:,') continue;
    assert.ok(ref.startsWith('/e/'), `Ruta no absoluta: ${ref}`);
    assert.ok(fs.existsSync(path.join(DIR_E, ref.slice(3))), `No existe ${ref}`);
  }
});

// ---------------------------------------------------------------------------------------------------
// Colores: solo los del tema de la app y contraste AA en ambos esquemas
// ---------------------------------------------------------------------------------------------------

const COLORES_TEMA = new Set(
  [
    ...fs
      .readFileSync(path.join(RAIZ_REPO, 'movil', 'src', 'tema', 'colores.ts'), 'utf8')
      .matchAll(/#[0-9a-f]{6}(?:[0-9a-f]{2})?\b/gi),
  ].map((m) => m[0].toLowerCase()),
);

test('Todo color de estilos.css e index.html sale de movil/src/tema/colores.ts', () => {
  for (const [nombre, contenido] of [
    ['estilos.css', CSS],
    ['index.html', HTML],
  ]) {
    const hex = [...contenido.matchAll(/#[0-9a-f]{3,8}\b/gi)].map((m) => m[0].toLowerCase());
    for (const color of hex) {
      assert.ok(COLORES_TEMA.has(color), `${nombre}: ${color} no es un token del tema`);
    }
  }
  // Las únicas rgba son la sombra (colores.sombra #000000 con la opacidad de elevacion.tarjeta).
  for (const m of CSS.matchAll(/rgba?\(([^)]*)\)/gi)) {
    assert.match(m[1].replace(/\s/g, ''), /^0,0,0,0\.08$/);
  }
});

function variables(bloque) {
  const mapa = {};
  for (const m of bloque.matchAll(/--([a-z0-9-]+)\s*:\s*([^;]+);/gi)) mapa[m[1]] = m[2].trim();
  return mapa;
}

function luminancia(hex) {
  const v = hex.replace('#', '').slice(0, 6);
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(v.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contraste(a, b) {
  const [l1, l2] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

test('Contraste ≥ 4,5:1 en todo texto, en tema claro y oscuro', () => {
  const claro = variables(CSS.match(/:root\s*\{([\s\S]*?)\n\}/)[1]);
  const bloqueOscuro = CSS.match(/prefers-color-scheme:\s*dark\)\s*\{\s*:root\s*\{([\s\S]*?)\}/);
  assert.ok(bloqueOscuro, 'Falta el bloque prefers-color-scheme: dark');
  const oscuro = { ...claro, ...variables(bloqueOscuro[1]) };

  // [texto, fondo, mínimo]
  const pares = [
    ['color-texto', 'color-fondo', 4.5],
    ['color-texto-suave', 'color-fondo', 4.5],
    ['color-texto', 'color-superficie', 4.5],
    ['color-texto-suave', 'color-superficie', 4.5],
    ['color-primario-texto', 'color-primario', 4.5], // enlace de salto
    ['color-sobre-acento', 'color-acento', 4.5], // números en hexágono naranja
    ['color-sobre-acento', 'color-completada', 3], // ícono ✓ (gráfico, 3:1)
    ['color-texto-suave', 'color-banda-logo', 4.5], // «Ilustración provisional» en tema claro
    ['color-foco', 'color-fondo', 3], // contorno de foco (gráfico)
  ];
  for (const [nombreTema, tema] of [
    ['claro', claro],
    ['oscuro', oscuro],
  ]) {
    for (const [texto, fondo, minimo] of pares) {
      if (
        nombreTema === 'oscuro' &&
        texto === 'color-texto-suave' &&
        fondo === 'color-banda-logo'
      ) {
        continue; // en oscuro la etiqueta va sobre color-fondo, ya cubierto
      }
      const valor = contraste(tema[texto], tema[fondo]);
      assert.ok(
        valor >= minimo,
        `${nombreTema}: ${texto} sobre ${fondo} = ${valor.toFixed(2)}:1 (< ${minimo})`,
      );
    }
    // Regla de marca: nunca texto blanco sobre verde, naranja, celeste, lima o amarillo.
    for (const fondo of ['color-acento', 'color-completada']) {
      assert.notEqual(tema['color-sobre-acento'].toLowerCase(), '#ffffff', fondo);
    }
  }
});
