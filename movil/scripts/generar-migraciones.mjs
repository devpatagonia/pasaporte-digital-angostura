// Genera src/datos/migraciones/migraciones.generado.ts a partir de los archivos NNN_nombre.sql.
// Metro no importa .sql; este .ts exporta el MISMO texto como string. La prueba
// src/datos/migraciones/migraciones.test.ts falla si el .ts no coincide con los .sql.
// Uso: npm run migraciones:generar
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url));
const carpeta = resolve(aqui, '../src/datos/migraciones');
const destino = join(carpeta, 'migraciones.generado.ts');

const archivos = readdirSync(carpeta)
  .filter((nombre) => /^\d{3}_[a-z0-9_]+\.sql$/.test(nombre))
  .sort();

const migraciones = archivos.map((archivo, indice) => {
  const version = Number(archivo.slice(0, 3));
  if (version !== indice + 1) {
    throw new Error(`Numeracion no correlativa: ${archivo} (se esperaba ${indice + 1})`);
  }
  // Se normalizan los fines de linea para que el resultado no dependa de core.autocrlf.
  const sql = readFileSync(join(carpeta, archivo), 'utf8').replace(/\r\n/g, '\n');
  return { version, nombre: archivo.replace(/\.sql$/, ''), sql };
});

const cuerpo = migraciones
  .map(
    (m) =>
      `  {\n    version: ${m.version},\n    nombre: ${JSON.stringify(m.nombre)},\n    sql: ${JSON.stringify(m.sql)},\n  },`,
  )
  .join('\n');

const contenido = `// ARCHIVO GENERADO por scripts/generar-migraciones.mjs desde src/datos/migraciones/*.sql.
// No editar a mano: edita el .sql y ejecuta \`npm run migraciones:generar\`.
import type { Migracion } from './tipos';

export const MIGRACIONES: readonly Migracion[] = [
${cuerpo}
];
`;

writeFileSync(destino, contenido, 'utf8');
console.log(`Generado: ${destino} (${migraciones.length} migraciones)`);
