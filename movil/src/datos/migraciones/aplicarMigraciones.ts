// Configura la conexion y aplica las migraciones pendientes segun PRAGMA user_version.
import { crearBaseDatos, type BaseDatos, type ConexionSqlite, type Ejecutor } from '../baseDatos';
import { MIGRACIONES } from './migraciones.generado';
import type { Migracion } from './tipos';

async function leerEntero(ejecutor: Ejecutor, pragma: string): Promise<number> {
  const fila = await ejecutor.primero<Record<string, number>>(`PRAGMA ${pragma}`);
  return fila === null ? 0 : Number(Object.values(fila)[0]);
}

/** Version del esquema instalada en la base (PRAGMA user_version). */
export function versionEsquema(ejecutor: Ejecutor): Promise<number> {
  return leerEntero(ejecutor, 'user_version');
}

/**
 * Aplica, en orden, cada migracion con version mayor a la instalada. Cada una corre en su propia
 * transaccion junto con su `PRAGMA user_version = N`: si falla, la base queda en la version anterior.
 */
export async function aplicarMigraciones(
  db: BaseDatos,
  migraciones: readonly Migracion[] = MIGRACIONES,
): Promise<number> {
  let actual = await versionEsquema(db);
  for (const migracion of migraciones) {
    if (migracion.version <= actual) {
      continue;
    }
    if (migracion.version !== actual + 1) {
      throw new Error(`Falta la migracion ${actual + 1} antes de ${migracion.nombre}`);
    }
    await db.transaccion(async (tx) => {
      await tx.ejecutarScript(migracion.sql);
      await tx.ejecutarScript(`PRAGMA user_version = ${migracion.version}`);
    });
    actual = migracion.version;
  }
  return actual;
}

/**
 * Activa los PRAGMA obligatorios (WAL y claves foraneas; ambos fuera de transaccion),
 * envuelve la conexion y migra. Es el unico punto de entrada para abrir la base.
 */
export async function prepararBaseDatos(
  conexion: ConexionSqlite,
  migraciones: readonly Migracion[] = MIGRACIONES,
): Promise<BaseDatos> {
  await conexion.ejecutarScript('PRAGMA journal_mode = WAL;');
  await conexion.ejecutarScript('PRAGMA foreign_keys = ON;');
  if ((await leerEntero(conexion, 'foreign_keys')) !== 1) {
    throw new Error('No se pudo activar PRAGMA foreign_keys');
  }
  const db = crearBaseDatos(conexion);
  await aplicarMigraciones(db, migraciones);
  return db;
}
