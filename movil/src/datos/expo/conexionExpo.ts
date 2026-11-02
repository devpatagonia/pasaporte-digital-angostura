// Adaptador expo-sqlite -> ConexionSqlite. Solo traduce llamadas; la cola y las transacciones
// estan en crearBaseDatos (baseDatos.ts), compartidas con el adaptador de pruebas.
import * as SQLite from 'expo-sqlite';

import type { ConexionSqlite, ValorSql } from '../baseDatos';

export const NOMBRE_BASE = 'pasaporte.db';

export async function abrirConexionExpo(nombre: string = NOMBRE_BASE): Promise<ConexionSqlite> {
  const db = await SQLite.openDatabaseAsync(nombre);
  const params = (parametros?: readonly ValorSql[]): ValorSql[] => [...(parametros ?? [])];
  return {
    async ejecutar(sql, parametros) {
      const resultado = await db.runAsync(sql, params(parametros));
      return { cambios: resultado.changes, ultimoId: resultado.lastInsertRowId };
    },
    consultar: <T>(sql: string, parametros?: readonly ValorSql[]) =>
      db.getAllAsync<T>(sql, params(parametros)),
    primero: <T>(sql: string, parametros?: readonly ValorSql[]) =>
      db.getFirstAsync<T>(sql, params(parametros)),
    ejecutarScript: (sql) => db.execAsync(sql),
    cerrar: () => db.closeAsync(),
  };
}
