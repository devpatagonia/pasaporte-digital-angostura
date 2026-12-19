// Genera contenido/asistente/base_conocimiento.md: el texto del que el asistente (chat con conexion) saca TODAS sus
// respuestas. Junta lo que ya trae la app (contenido_real.json, plano oficial, guia de servicios), asi que no se
// escribe nada nuevo del Centro: si un dato no esta aqui, el asistente debe decir que no lo sabe.
// Uso: npm run asistente:base   (despues de cambiar el contenido, el plano o la guia)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = resolve(aqui, '../..');

// Los modulos de dominio son TypeScript puro sin dependencias: se compilan al vuelo y se evaluan.
function cargarModuloTs(ruta) {
  const fuente = readFileSync(resolve(raiz, ruta), 'utf8');
  const { outputText } = ts.transpileModule(fuente, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const modulo = { exports: {} };
  new Function('module', 'exports', 'require', outputText)(modulo, modulo.exports, require);
  return modulo.exports;
}

const contenido = JSON.parse(readFileSync(resolve(raiz, 'contenido/contenido_real.json'), 'utf8'));
const mapa = cargarModuloTs('movil/src/dominio/puntosMapa.ts');
const guia = cargarModuloTs('movil/src/dominio/guiaServicios.ts');

const lineas = [];
const L = (texto = '') => lineas.push(texto);

L('# Base de conocimiento del asistente del Centro de Visitantes Angostura');
L();
L(
  'Generado automáticamente (npm run asistente:base). No editar a mano: se corrige en el contenido de la app y se vuelve a generar.',
);
L();
L('## Sobre el Centro y el Pasaporte Digital');
L();
L(
  '- El Centro de Visitantes Angostura es de Colbún S.A. y está en el destino Angostura del Biobío, entre las comunas de Santa Bárbara y Quilaco (región del Biobío).',
);
L(
  '- El Pasaporte Digital Visitante Angostura es una aplicación móvil que acompaña la visita. En cada estación se escanea un código QR (o se escribe el código, por ejemplo EST-03 o 3), se lee el contenido, se descubren especies, se responde un desafío y se gana un sello.',
);
L(
  '- El recorrido tiene 8 estaciones: las 7 primeras son autoguiadas y la octava, el Tour de la Energía, es guiada por el personal del Centro. El recorrido orientativo dura unos 20 minutos.',
);
L(
  '- La app funciona sin conexión a internet. Los datos de la visita son anónimos; solo se envían al servicio central si el visitante lo acepta. El uso de la app es voluntario.',
);
L(
  '- Acertar un desafío no es requisito para avanzar. Solo el primer intento de cada desafío cuenta para las estadísticas.',
);
L(
  '- Contacto del Centro de Visitantes: teléfono 43 2524767, correo cdv@parqueangostura.cl, sitio www.angosturadelbiobio.cl.',
);
L(`- Aviso del contenido: ${contenido.aviso}`);
L();

L('## Estaciones del recorrido');
L();
const especiePorClave = new Map(contenido.especies.map((e) => [e.clave, e]));
for (const e of contenido.estaciones) {
  L(`### ${e.codigo} · ${e.nombre} (${e.autoguiada ? 'autoguiada' : 'guiada por el personal'})`);
  L(`Tema: ${e.tema}`);
  L(e.texto);
  const especies = (e.especies ?? [])
    .map((c) => especiePorClave.get(c)?.nombre_comun)
    .filter(Boolean);
  if (especies.length > 0) L(`Especies de esta estación: ${especies.join(', ')}.`);
  L(`Fuente: ${e.fuente}`);
  L();
}

L('## Especies');
L();
for (const s of contenido.especies) {
  const cientifico = s.nombre_cientifico ? ` (${s.nombre_cientifico})` : '';
  const estado = s.estado_conservacion ? ` Estado de conservación: ${s.estado_conservacion}.` : '';
  const lugar = s.lugar_observacion ? ` Dónde se observa: ${s.lugar_observacion}.` : '';
  L(`- ${s.nombre_comun}${cientifico}, ${s.grupo}. ${s.descripcion}${estado}${lugar}`);
}
L();

L('## Insignias del pasaporte');
L();
for (const i of contenido.insignias) L(`- ${i.nombre}: ${i.descripcion}.`);
L();

L('## Atractivos del destino (plano oficial)');
L();
for (const comuna of ['Santa Bárbara', 'Quilaco']) {
  L(`### ${comuna}`);
  for (const p of mapa.puntosDeComuna(comuna)) {
    const datos = p.datos.length > 0 ? ` ${p.datos.join(' ')}` : '';
    L(`- Atractivo ${p.numero}: ${p.nombre}. ${p.descripcion}${datos} (Fuente: ${p.fuente})`);
  }
  L();
}

L('## Tipos de servicio del plano');
L();
for (const s of mapa.SERVICIOS_MAPA)
  L(`- ${s.nombre}: ${s.descripcion} ${s.datos.join(' ')}`.trim());
L();

L('## Principales festividades');
L();
L('Solo se conoce el nombre y el mes que trae el plano oficial; no hay más datos.');
for (const f of mapa.FESTIVIDADES_MAPA) L(`- ${f.comuna}: ${f.nombre} (${f.mes}).`);
L();

L('## Oficinas de información turística');
L();
for (const o of guia.OFICINAS_INFORMACION) {
  L(
    `- ${o.nombre}: teléfono ${o.telefono}, correo ${o.correo}, sitio ${o.web}, Facebook «${o.facebook}».`,
  );
}
L();

L('## Guía de servicios (folleto oficial del destino)');
L();
L(
  'Negocios y servicios con su teléfono, tal como los trae el folleto oficial. Los datos pueden estar desactualizados: se recomienda confirmar por teléfono. RG = Registrado en SERNATUR; Q = Sello de calidad turística.',
);
let sector = '';
for (const e of guia.GUIA_SERVICIOS) {
  const clave = `${e.comuna} · ${e.sector}`;
  if (clave !== sector) {
    sector = clave;
    L();
    L(`### ${clave}`);
  }
  const marcas = [e.registroSernatur ? 'RG' : null, e.selloCalidad ? 'Q' : null].filter(Boolean);
  L(
    `- ${e.nombre} — ${e.rubro} (${e.categoria}) — tel. ${e.telefono}${marcas.length ? ` [${marcas.join(', ')}]` : ''}`,
  );
}
L();

L('## Aves del embalse Angostura');
L();
L(
  'Según Colbún (5/12/2024), el sector de avistamiento de aves del embalse alberga 101 especies identificadas, que pueden verse por cámaras conectadas en vivo con el Centro de Visitantes. En diciembre de 2023 el Complejo Biobío de Colbún publicó la 1ª Guía de Aves del embalse Angostura (casi cien páginas). Este es el listado de 100 especies de esa guía (confirmado por el equipo), por grupo, con su familia y su categoría UICN cuando se conoce. Las fichas con foto de 7 de ellas están en la Colección del pasaporte.',
);
const aves = JSON.parse(readFileSync(resolve(raiz, 'contenido/aves/aves_angostura.json'), 'utf8'));
const GRUPOS_AVES = {
  patos_cisnes_cauquenes: 'Patos, cisnes y caiquenes',
  taguas_pidencos_zambullidores: 'Taguas, pidenes y zambullidores',
  garzas_ibis_otras_acuaticas: 'Garzas, ibis y otras acuáticas',
  gaviotas_playeros_riberenas: 'Gaviotas, playeros y ribereñas',
  rapaces_diurnas_carroñeras: 'Rapaces diurnas y carroñeras',
  aves_nocturnas: 'Aves nocturnas',
  loros_carpinteros_picaflores: 'Loros, carpinteros y picaflores',
  bosque_nativo_sotobosque: 'Bosque nativo y sotobosque',
  praderas_matorrales_espacios_abiertos: 'Praderas, matorrales y espacios abiertos',
};
let grupoAve = '';
for (const a of aves) {
  if (a.categoria !== grupoAve) {
    grupoAve = a.categoria;
    L();
    L(`### ${GRUPOS_AVES[a.categoria] ?? a.categoria}`);
  }
  const datos = [a.taxonomia.familia, a.conservacion.uicn].filter(Boolean).join(', ');
  L(`- ${a.nombre_comun} (${a.nombre_cientifico})${datos ? ` — ${datos}` : ''}`);
}
L();

const destino = resolve(raiz, 'contenido/asistente/base_conocimiento.md');
mkdirSync(dirname(destino), { recursive: true });
writeFileSync(destino, lineas.join('\n'), 'utf8');
console.log(`Base del asistente: ${destino} (${lineas.join('\n').length} caracteres)`);
