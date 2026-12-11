// Copia el contenido que empaqueta la app (contenido/contenido_real.json) y solo los binarios
// verificados de SU manifiesto a movil/assets/. Genera el mapa estatico sha256 -> require(...) en
// movil/src/datos/imagenesEmpaquetadas.generado.ts (Metro no importa archivos fuera de movil/).
// Las imagenes de contenido/imagenes/ que no estan en el manifiesto (p. ej. las de
// contenido_prueba.json, que usan Jest y pytest desde su ubicacion original) se ignoran, y las de
// movil/assets/imagenes/ que no estan en el manifiesto se eliminan: nunca llegan a la app.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const MIME_POR_EXTENSION = new Map([
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.webp', 'image/webp'],
  ['.png', 'image/png'],
]);
const TAMANO_MAXIMO_IMAGEN = 300 * 1024;
const TAMANO_MAXIMO_PAQUETE = 80 * 1024 * 1024;

const aqui = dirname(fileURLToPath(import.meta.url));
const ARCHIVO_CONTENIDO = 'contenido_real.json';
const origenJson = resolve(aqui, '../../contenido', ARCHIVO_CONTENIDO);
const destinoJson = resolve(aqui, '../assets/contenido', ARCHIVO_CONTENIDO);
const crudo = readFileSync(origenJson);
const paquete = JSON.parse(crudo.toString('utf8'));
const manifiesto = new Map();
let tamanoTotal = Buffer.byteLength(JSON.stringify(paquete), 'utf8');
for (const entrada of paquete.imagenes ?? []) {
  const { sha256, tamano_bytes: tamano, tipo_mime: mime } = entrada;
  if (
    typeof sha256 !== 'string' ||
    !/^[a-f0-9]{64}$/.test(sha256) ||
    manifiesto.has(sha256) ||
    !Number.isInteger(tamano) ||
    tamano < 1 ||
    tamano > TAMANO_MAXIMO_IMAGEN ||
    ![...MIME_POR_EXTENSION.values()].includes(mime)
  ) {
    throw new Error(`Entrada inválida en el manifiesto de imágenes: ${sha256}`);
  }
  manifiesto.set(sha256, entrada);
  tamanoTotal += tamano;
}
if (tamanoTotal > TAMANO_MAXIMO_PAQUETE) {
  throw new Error('El paquete con sus imágenes supera 80 MiB');
}

const origenImagenes = resolve(aqui, '../../contenido/imagenes');
const destinoImagenes = resolve(aqui, '../assets/imagenes');
const archivosOrigen = existsSync(origenImagenes)
  ? readdirSync(origenImagenes, { withFileTypes: true })
      .filter((archivo) => archivo.isFile())
      .map((archivo) => archivo.name)
      .sort()
  : [];

const disponibles = new Map();
for (const nombre of archivosOrigen) {
  const mime = MIME_POR_EXTENSION.get(extname(nombre).toLowerCase());
  if (mime === undefined) continue;
  const datos = readFileSync(join(origenImagenes, nombre));
  const sha256 = createHash('sha256').update(datos).digest('hex');
  const entrada = manifiesto.get(sha256);
  if (entrada?.tipo_mime === mime && !disponibles.has(sha256)) {
    disponibles.set(sha256, { sha256, nombre, datos });
  }
}
const entradas = [...manifiesto.keys()].sort().map((sha256) => {
  const archivo = disponibles.get(sha256);
  if (archivo === undefined) {
    throw new Error(`Falta la imagen del manifiesto con SHA-256 ${sha256} y extensión compatible`);
  }
  if (archivo.datos.length !== manifiesto.get(sha256).tamano_bytes) {
    throw new Error(`El tamaño de ${archivo.nombre} no coincide con el manifiesto`);
  }
  return archivo;
});

// Verifica todo el manifiesto antes de modificar los recursos de la app.
mkdirSync(dirname(destinoJson), { recursive: true });
mkdirSync(destinoImagenes, { recursive: true });
const nombres = new Set(entradas.map(({ nombre }) => nombre));
for (const existente of readdirSync(destinoImagenes)) {
  if (MIME_POR_EXTENSION.has(extname(existente).toLowerCase()) && !nombres.has(existente)) {
    rmSync(join(destinoImagenes, existente));
  }
}
for (const { nombre, datos } of entradas) {
  writeFileSync(join(destinoImagenes, nombre), datos);
}
writeFileSync(destinoJson, crudo);

const destinoMapa = resolve(aqui, '../src/datos/imagenesEmpaquetadas.generado.ts');
mkdirSync(dirname(destinoMapa), { recursive: true });
const claveObjeto = (sha256) => (/^[0-9]/.test(sha256) ? `'${sha256}'` : sha256);
const lineasMapa = entradas
  .map(
    ({ sha256, nombre }) =>
      `  ${claveObjeto(sha256)}:\n    require('../../assets/imagenes/${nombre}') as number,`,
  )
  .join('\n');

// Sin imagenes se escribe `{}` (lo que deja Prettier), para que format:check no falle.
const cuerpoMapa = entradas.length === 0 ? '{}' : `{\n${lineasMapa}\n}`;
const contenidoMapa = `// ARCHIVO GENERADO por scripts/copiar-contenido.mjs desde contenido/imagenes/.
// No editar a mano: ejecuta \`npm run contenido:copiar\`.
export const IMAGENES_EMPAQUETADAS: Readonly<Record<string, number>> = ${cuerpoMapa};
`;

writeFileSync(destinoMapa, contenidoMapa, 'utf8');
console.log(
  `Copiado ${ARCHIVO_CONTENIDO} (v${paquete.version?.numero}), ${entradas.length} imagen(es) en ` +
    `${destinoImagenes} y generado ${destinoMapa}`,
);
