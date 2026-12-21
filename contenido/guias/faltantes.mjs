// Lista (JSON, en orden) los textos de las guías de estación que aún no tienen traducción en movil/src/idiomas/.
// Uso: node contenido/guias/faltantes.mjs > falta.json  y luego  python contenido/guias/traducir.py falta.json en.json
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const ts = require('../../movil/node_modules/typescript');
const R = new URL('../../movil/src', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const cat = {};
for (const f of readdirSync(`${R}/idiomas`).filter((x) => x.endsWith('.json'))) Object.assign(cat, JSON.parse(readFileSync(`${R}/idiomas/${f}`, 'utf8')));
const falta = new Set();
for (const f of readdirSync(`${R}/dominio/guias`).filter((x) => x.endsWith('.ts') && x !== 'todas.ts')) {
  const js = ts.transpileModule(readFileSync(`${R}/dominio/guias/${f}`, 'utf8'), { compilerOptions: { module: 'commonjs', target: 'es2022' } }).outputText;
  const m = { exports: {} }; new Function('module', 'exports', js)(m, m.exports);
  const g = Object.values(m.exports)[0];
  const t = [g.titulo, g.boton, g.indicacion, g.introduccion, g.notaPie, ...g.grupos.flatMap((x) => [x.nombre, x.descripcion, x.cierre]), ...g.fuentes.map((x) => x.titulo),
    ...g.entradas.flatMap((e) => [e.titulo, e.subtitulo, e.textoAlternativo, ...e.secciones.flatMap((s) => [s.titulo, s.texto]), ...(e.datos ?? []).map((d) => d.etiqueta), ...(e.etiquetas ?? [])])];
  for (const x of t) if (x && !(cat[x] ?? '').trim()) falta.add(x);
}
console.log(JSON.stringify([...falta], null, 1));
