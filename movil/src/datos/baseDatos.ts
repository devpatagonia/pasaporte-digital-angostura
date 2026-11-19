// Interfaz minima asincrona de la base local. La implementan:
//   - src/datos/expo/conexionExpo.ts (expo-sqlite, en la app)
//   - src/datos/pruebas/conexionNode.ts (node:sqlite, en Jest)
// Los adaptadores solo traducen llamadas (ConexionSqlite). La exclusividad y las transacciones
// se implementan UNA vez aqui (crearBaseDatos), asi la app y las pruebas ejecutan la misma logica.
//
// Por que no se usa withExclusiveTransactionAsync de expo-sqlite: abre una conexion nueva por
// transaccion, y en ella PRAGMA foreign_keys queda apagado (el PRAGMA es no-op dentro de BEGIN).
// En su lugar, todas las operaciones pasan por una cola (mutex) sobre una sola conexion y cada
// transaccion usa BEGIN IMMEDIATE ... COMMIT / ROLLBACK. Ninguna consulta ajena puede intercalarse.

export type ValorSql = string | number | null;

export interface ResultadoEjecucion {
  cambios: number;
  ultimoId: number;
}

/** Operaciones de lectura y escritura. Dentro de una transaccion se usa el `tx` recibido. */
export interface Ejecutor {
  ejecutar(sql: string, parametros?: readonly ValorSql[]): Promise<ResultadoEjecucion>;
  consultar<T>(sql: string, parametros?: readonly ValorSql[]): Promise<T[]>;
  primero<T>(sql: string, parametros?: readonly ValorSql[]): Promise<T | null>;
  /** Ejecuta varias sentencias sin parametros (esquema, PRAGMA). */
  ejecutarScript(sql: string): Promise<void>;
}

/** Conexion cruda que entrega cada adaptador. No serializa ni maneja transacciones. */
export interface ConexionSqlite extends Ejecutor {
  cerrar(): Promise<void>;
}

export interface BaseDatos extends Ejecutor {
  /**
   * Ejecuta `tarea` en una transaccion exclusiva: si la tarea lanza, se revierte todo.
   * Dentro de la tarea se debe usar SOLO `tx`; llamar a los metodos de la base externa
   * desde la tarea la bloquearia (esperan en la misma cola).
   */
  transaccion<T>(tarea: (tx: Ejecutor) => Promise<T>): Promise<T>;
  cerrar(): Promise<void>;
}

export function crearBaseDatos(conexion: ConexionSqlite): BaseDatos {
  let cola: Promise<unknown> = Promise.resolve();
  let cerrada = false;

  function enCola<T>(operacion: () => Promise<T>): Promise<T> {
    if (cerrada) {
      return Promise.reject(new Error('La base de datos esta cerrada'));
    }
    const resultado = cola.then(operacion, operacion);
    cola = resultado.catch(() => undefined);
    return resultado;
  }

  return {
    ejecutar: (sql, parametros) => enCola(() => conexion.ejecutar(sql, parametros)),
    consultar: <T>(sql: string, parametros?: readonly ValorSql[]) =>
      enCola(() => conexion.consultar<T>(sql, parametros)),
    primero: <T>(sql: string, parametros?: readonly ValorSql[]) =>
      enCola(() => conexion.primero<T>(sql, parametros)),
    ejecutarScript: (sql) => enCola(() => conexion.ejecutarScript(sql)),

    transaccion<T>(tarea: (tx: Ejecutor) => Promise<T>): Promise<T> {
      return enCola(async () => {
        let activa = true;
        const vigente = <R>(operacion: () => Promise<R>): Promise<R> =>
          activa
            ? operacion()
            : Promise.reject(new Error('Se uso la transaccion despues de terminar'));
        const tx: Ejecutor = {
          ejecutar: (sql, parametros) => vigente(() => conexion.ejecutar(sql, parametros)),
          consultar: <R>(sql: string, parametros?: readonly ValorSql[]) =>
            vigente(() => conexion.consultar<R>(sql, parametros)),
          primero: <R>(sql: string, parametros?: readonly ValorSql[]) =>
            vigente(() => conexion.primero<R>(sql, parametros)),
          ejecutarScript: (sql) => vigente(() => conexion.ejecutarScript(sql)),
        };

        await conexion.ejecutarScript('BEGIN IMMEDIATE');
        try {
          const resultado = await tarea(tx);
          await conexion.ejecutarScript('COMMIT');
          return resultado;
        } catch (error) {
          try {
            await conexion.ejecutarScript('ROLLBACK');
          } catch {
            // SQLite pudo haber revertido ya (p. ej. tras un error de disco); se conserva el error original.
          }
          throw error;
        } finally {
          activa = false;
        }
      });
    },

    cerrar() {
      const pendiente = enCola(() => conexion.cerrar());
      cerrada = true;
      return pendiente;
    },
  };
}

/** Error de reglas de datos (no de SQLite). `codigo` permite a la interfaz elegir el mensaje. */
// Sin "parameter properties" (constructor(readonly x)): asi el archivo corre tambien con el
// TypeScript nativo de Node (solo quita tipos), que usa el script extremo a extremo.
export type CodigoErrorDatos =
  'sin_contenido' | 'sin_sesion_activa' | 'uuid_invalido' | 'dato_invalido' | 'contenido_invalido';

export class ErrorDatos extends Error {
  readonly codigo: CodigoErrorDatos;

  constructor(codigo: CodigoErrorDatos, mensaje: string) {
    super(mensaje);
    this.codigo = codigo;
    this.name = 'ErrorDatos';
  }
}
