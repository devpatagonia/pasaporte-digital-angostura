// Copia contenido/contenido_prueba.json a movil/assets/contenido/, copia contenido/imagenes/ a
// movil/assets/imagenes/ y genera el mapa estatico sha256 -> require(...) en
// movil/src/datos/imagenesEmpaquetadas.generado.ts (Metro no importa archivos fuera de movil/).
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const EXTENSIONES_IMAGEN = new Set(['.jpg', '.jpeg', '.webp', '.png']);

const aqui = dirname(fileURLToPath(import.meta.url));
const origenJson = resolve(aqui, '../../contenido/contenido_prueba.json');
const destinoJson = resolve(aqui, '../assets/contenido/contenido_prueba.json');
mkdirSync(dirname(destinoJson), { recursive: true });
copyFileSync(origenJson, destinoJson);
console.log(`Copiado: ${origenJson} -> ${destinoJson}`);

const origenImagenes = resolve(aqui, '../../contenido/imagenes');
const destinoImagenes = resolve(aqui, '../assets/imagenes');
mkdirSync(destinoImagenes, { recursive: true });

const archivosOrigen = existsSync(origenImagenes)
  ? readdirSync(origenImagenes)
      .filter((nombre) => EXTENSIONES_IMAGEN.has(extname(nombre).toLowerCase()))
      .sort()
  : [];

const conjuntoOrigen = new Set(archivosOrigen);
for (const existente of readdirSync(destinoImagenes)) {
  if (EXTENSIONES_IMAGEN.has(extname(existente).toLowerCase()) && !conjuntoOrigen.has(existente)) {
    rmSync(join(destinoImagenes, existente));
  }
}

const entradas = [];
for (const nombre of archivosOrigen) {
  const rutaOrigen = join(origenImagenes, nombre);
  const rutaDestino = join(destinoImagenes, nombre);
  copyFileSync(rutaOrigen, rutaDestino);
  const sha256 = createHash('sha256').update(readFileSync(rutaOrigen)).digest('hex');
  entradas.push({ sha256, nombre });
}
entradas.sort((a, b) => a.sha256.localeCompare(b.sha256));

const destinoMapa = resolve(aqui, '../src/datos/imagenesEmpaquetadas.generado.ts');
const claveObjeto = (sha256) => (/^[0-9]/.test(sha256) ? `'${sha256}'` : sha256);
const lineasMapa = entradas
  .map(
    ({ sha256, nombre }) =>
      `  ${claveObjeto(sha256)}:\n    require('../../assets/imagenes/${nombre}') as ImageSourcePropType,`,
  )
  .join('\n');

const contenidoMapa = `// ARCHIVO GENERADO por scripts/copiar-contenido.mjs desde contenido/imagenes/.
// No editar a mano: ejecuta \`npm run contenido:copiar\`.
import type { ImageSourcePropType } from 'react-native';

export const IMAGENES_EMPAQUETADAS: Readonly<Record<string, ImageSourcePropType>> = {
${lineasMapa}
};
`;

writeFileSync(destinoMapa, contenidoMapa, 'utf8');
console.log(
  `Copiadas ${entradas.length} imagen(es) en ${destinoImagenes} y generado ${destinoMapa}`,
);
