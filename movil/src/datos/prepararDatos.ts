// Arranque de la base local (HU02) sin depender de expo: abre la conexion, migra y carga el
// contenido. La parte expo (prepararDatosLocales.ts) solo inyecta conexion, JSON y dependencias,
// asi esta logica se prueba en Node con node:sqlite.
//
// Reglas:
//   - Contenido invalido SIN nada instalado = error de arranque (ErrorDatos 'contenido_invalido'
//     con el detalle). Con una version ya instalada, un paquete invalido o mas antiguo se descarta
//     y la app abre con lo instalado (Informe 2, SP2.4); se avisa por `alDescartar`.
//   - Si algo falla despues de abrir, se CIERRA la conexion antes de propagar: el reintento abre
//     una nueva y nunca quedan dos abiertas (una sola conexion, 02_datos_locales.md).
//   - La promesa se memoiza; si falla se descarta para permitir reintentar.
import { ErrorDatos, type BaseDatos, type ConexionSqlite } from './baseDatos';
import { cargarContenido, type ResultadoCarga } from './cargaContenido';
import { conCandadoContenido } from './candadoContenido';
import type { Dependencias } from './dependencias';
import { prepararBaseDatos } from './migraciones/aplicarMigraciones';
import type { Migracion } from './migraciones/tipos';

export interface FuentesArranque {
  abrirConexion: () => Promise<ConexionSqlite>;
  contenido: unknown;
  dependencias: Pick<Dependencias, 'ahora'>;
  /** Solo para pruebas; por omision, las migraciones generadas. */
  migraciones?: readonly Migracion[];
  /** Se llama si el paquete se descarto y se conserva lo instalado (p. ej. aviso en desarrollo). */
  alDescartar?: (carga: CargaDescartada) => void;
}

/** Resultado de carga sin el caso invalido (ese se convierte en error). */
export type CargaValida = Exclude<ResultadoCarga, { estado: 'invalido' }>;

export type CargaDescartada = Extract<ResultadoCarga, { estado: 'descartada' }>;

export interface DatosPreparados {
  db: BaseDatos;
  carga: CargaValida;
}

/** Abre, migra y carga. Ante cualquier fallo cierra lo abierto y propaga el error original. */
export async function abrirYCargar(fuentes: FuentesArranque): Promise<DatosPreparados> {
  const conexion = await fuentes.abrirConexion();
  let db: BaseDatos | null = null;
  try {
    db =
      fuentes.migraciones === undefined
        ? await prepararBaseDatos(conexion)
        : await prepararBaseDatos(conexion, fuentes.migraciones);
    const base = db;
    const carga = await conCandadoContenido(() =>
      cargarContenido(base, fuentes.contenido, fuentes.dependencias, {
        completarImagenesEmpaquetadas: true,
      }),
    );
    if (carga.estado === 'invalido') {
      throw new ErrorDatos(
        'contenido_invalido',
        `El contenido del recorrido no es valido: ${carga.errores.join('; ')}`,
      );
    }
    if (carga.estado === 'descartada') {
      try {
        fuentes.alDescartar?.(carga);
      } catch {
        // Un aviso que falla no debe impedir abrir la app con el contenido instalado.
      }
    }
    return { db, carga };
  } catch (error) {
    try {
      // El envoltorio cierra en cola (tras cualquier ROLLBACK pendiente); si aun no existe,
      // se cierra la conexion cruda.
      await (db ?? conexion).cerrar();
    } catch {
      // Se conserva el error original del arranque.
    }
    throw error;
  }
}

export interface Preparador {
  /** Idempotente: llamadas repetidas comparten la misma conexion. */
  (): Promise<DatosPreparados>;
  /**
   * SOLO DESARROLLO (la guarda __DEV__ esta en la capa expo). Espera la preparacion vigente,
   * CIERRA su conexion, ejecuta `borrar` (con la conexion ya cerrada) y prepara desde cero.
   * Mientras dura, las llamadas al preparador reciben esta misma promesa, asi nunca hay dos
   * conexiones vivas. Si `borrar` o la nueva preparacion fallan, la siguiente llamada reintenta
   * desde cero (abre lo que haya quedado en disco).
   */
  reiniciar(borrar: () => Promise<void>): Promise<DatosPreparados>;
}

/** Devuelve un preparador idempotente con opcion de reinicio (ver Preparador). */
export function crearPreparador(fuentes: FuentesArranque): Preparador {
  let preparada: Promise<DatosPreparados> | null = null;

  const memoizar = (intento: Promise<DatosPreparados>): Promise<DatosPreparados> => {
    preparada = intento;
    // Si falla, se permite reintentar en la siguiente llamada. Este manejador se registra
    // antes que el del llamador, asi un reintento hecho en su catch ya abre una conexion nueva.
    intento.catch(() => {
      if (preparada === intento) {
        preparada = null;
      }
    });
    return intento;
  };

  const preparar = (): Promise<DatosPreparados> => preparada ?? memoizar(abrirYCargar(fuentes));

  const reiniciar = (borrar: () => Promise<void>): Promise<DatosPreparados> => {
    const anterior = preparada;
    return memoizar(
      (async () => {
        if (anterior !== null) {
          let vigente: DatosPreparados | null = null;
          try {
            vigente = await anterior;
          } catch {
            // La preparacion anterior fallo: abrirYCargar ya cerro su conexion.
          }
          // Se cierra en cola: las operaciones pendientes terminan antes del cierre. Si ya estaba
          // cerrada se sigue; si el cierre real fallo, `borrar` falla (expo-sqlite no borra una
          // base abierta) y el error llega al llamador.
          await vigente?.db.cerrar().catch(() => undefined);
        }
        await borrar();
        return abrirYCargar(fuentes);
      })(),
    );
  };

  return Object.assign(preparar, { reiniciar });
}
