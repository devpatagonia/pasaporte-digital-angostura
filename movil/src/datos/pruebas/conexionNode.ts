// Adaptador node:sqlite -> ConexionSqlite, SOLO para Jest (Node 22.5+). No lo importa la app.
// Ejecuta el mismo esquema (migraciones.generado.ts) y la misma logica de transacciones
// (crearBaseDatos) que la app; solo cambia el motor.
import { DatabaseSync } from 'node:sqlite';

import type { ConexionSqlite, ValorSql } from '../baseDatos';

export interface OpcionesConexionNode {
  /** Si devuelve true para una sentencia de escritura, esta lanza un error (fallo simulado). */
  fallarSi?: (sql: string) => boolean;
}

// node:sqlite devuelve filas con prototipo nulo; se copian a objetos planos.
const aPlano = <T>(fila: unknown): T => ({ ...(fila as object) }) as T;

export function abrirConexionNode(
  ruta: string,
  opciones: OpcionesConexionNode = {},
): ConexionSqlite {
  const db = new DatabaseSync(ruta);
  const params = (parametros?: readonly ValorSql[]): ValorSql[] => [...(parametros ?? [])];
  return {
    async ejecutar(sql, parametros) {
      if (opciones.fallarSi?.(sql)) {
        throw new Error(`Fallo simulado en: ${sql.trim().split('\n')[0]}`);
      }
      const resultado = db.prepare(sql).run(...params(parametros));
      return { cambios: Number(resultado.changes), ultimoId: Number(resultado.lastInsertRowid) };
    },
    async consultar<T>(sql: string, parametros?: readonly ValorSql[]) {
      return db
        .prepare(sql)
        .all(...params(parametros))
        .map((fila) => aPlano<T>(fila));
    },
    async primero<T>(sql: string, parametros?: readonly ValorSql[]) {
      const fila = db.prepare(sql).get(...params(parametros));
      return fila === undefined ? null : aPlano<T>(fila);
    },
    async ejecutarScript(sql) {
      db.exec(sql);
    },
    async cerrar() {
      db.close();
    },
  };
}
