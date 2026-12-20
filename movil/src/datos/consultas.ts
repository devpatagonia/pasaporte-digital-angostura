// Consultas derivadas (no se guardan, se calculan): estaciones de la version, visitas y avance.
import { normalizarCodigo } from '@/dominio/codigos';
import type { GrupoEspecie } from '@/dominio/contenido';
import type { TipoMimeImagen } from '@/dominio/imagenes';
import {
  estacionCompletada,
  estadoSello,
  estadoVisita,
  porcentajeAvance,
  type EstadoSello,
  type EstadoVisita,
} from '@/dominio/progreso';

import { ErrorDatos, type BaseDatos, type Ejecutor } from './baseDatos';
import { conteosProgreso, insigniasObtenidas, type InsigniaOtorgada } from './repoInsignias';
import { aPlumas, mejoresPlumasPorEstacion, type Plumas } from './repoRondas';

export interface EstacionResumen {
  id_estacion: number;
  codigo: string;
  nombre: string;
  tema: string;
  orden: number;
  autoguiada: boolean;
  pos_x: number;
  pos_y: number;
  tiene_desafio: boolean;
}

export interface EstadoEstacion extends EstacionResumen {
  visitada: boolean;
  /** Visitada y, si tiene desafio, con al menos una ronda de quiz superada (19/12/2026). */
  completada: boolean;
  /** Mismo dato que visitada/completada en una sola etiqueta. */
  estado: EstadoVisita;
  /** Mejores plumas de la sesion en las rondas de esta estacion; 0 si no supero ninguna. */
  plumas: Plumas;
}

/** Sesion minima que necesitan las consultas: su UUID y la version asociada (RN01). */
export interface SesionConsulta {
  uuid_sesion: string;
  id_version: number;
}

export interface EstadoRecorrido {
  /** Todas las estaciones de la version, ordenadas por `orden`. */
  estaciones: EstadoEstacion[];
  /** Estacion pendiente de menor `orden`; null si todas estan visitadas. */
  siguiente: EstadoEstacion | null;
  /** Una estacion completada cuenta como visitada. */
  conteo: { visitadas: number; total: number };
}

/** Un sello del pasaporte (HU09, CU-09): una estacion de la version de la sesion. */
export interface SelloPasaporte {
  id_estacion: number;
  /** Posicion en el recorrido (1..n); los sellos vienen ordenados por este campo. */
  orden: number;
  /** Codigo normalizado ('EST-03'). */
  codigo: string;
  nombre: string;
  /**
   * 'pendiente' | 'siguiente' | 'visitada' | 'completada'. 'siguiente' es la misma que
   * `EstadoRecorrido.siguiente` del mapa (la pendiente de menor `orden`); hay a lo sumo una.
   */
  estado: EstadoSello;
  /** `ocurrido_en` de la visita (hora del dispositivo, ISO 8601); null si no tiene visita. */
  visitada_en: string | null;
  /** La estacion tiene desafio (y por tanto ronda de quiz); la guiada (EST-08) no. */
  tiene_desafio: boolean;
  /** Mejores plumas de la sesion en las rondas de esta estacion; 0 si no supero ninguna. */
  plumas: Plumas;
}

/** Avance del pasaporte. Coincide con `EstadoRecorrido.conteo` y con `AvanceSesion`. */
export interface AvancePasaporte {
  /** Estaciones con sello: visitadas o completadas (una completada cuenta como visitada). */
  sellos: number;
  /** Estaciones de la version de la sesion (sale del contenido, no es un 8 fijo). */
  total: number;
  /** `porcentajeAvance(sellos, total)`: 0..100, redondeado. */
  porcentaje: number;
}

/** Pasaporte de la sesion (HU09, CU-09). */
export interface PasaporteSesion {
  /** Todas las estaciones de la version de la sesion (RN01), ordenadas por `orden`. */
  sellos: SelloPasaporte[];
  avance: AvancePasaporte;
}

export interface EspecieDeEstacion {
  id_especie: number;
  nombre_comun: string;
  nombre_cientifico: string;
  /** Igual que en coleccionSesion: null solo en contenido instalado antes de la migracion 002. */
  grupo: GrupoEspecie | null;
}

export interface DetalleEstacion {
  id_estacion: number;
  codigo: string;
  nombre: string;
  tema: string;
  orden: number;
  autoguiada: boolean;
  texto: string;
  fuente: string;
  imagen: string | null;
  imagen_sha256: string | null;
  tipo_mime: TipoMimeImagen | null;
  licencia_imagen: string | null;
  origen_imagen: string | null;
  texto_alternativo: string | null;
  tiene_desafio: boolean;
  /** Nunca 'pendiente': una estacion sin visita no se abre. */
  estado: Exclude<EstadoVisita, 'pendiente'>;
  /** Hay al menos una respuesta al desafio oficial en la sesion (ya no implica «completada»). */
  desafioRespondido: boolean;
  /** La sesion supero al menos una ronda de esta estacion: con desafio, eso la completa. */
  rondaSuperada: boolean;
  /** Mejores plumas de la sesion en las rondas de esta estacion; 0 si no supero ninguna. */
  plumas: Plumas;
  especies: EspecieDeEstacion[];
}

export interface OpcionDesafio {
  id_opcion: number;
  texto: string;
  /**
   * Posicion 1..n en que se muestra. La tabla `opcion` no tiene columna `orden`: se deriva de
   * `id_opcion`, que conserva el orden del JSON porque la carga inserta las opciones en secuencia.
   */
  orden: number;
}

export interface DesafioEstacion {
  id_desafio: number;
  id_estacion: number;
  /** Codigo normalizado ('EST-03'), para volver a la estacion. */
  codigo_estacion: string;
  enunciado: string;
  /** Explicacion que se muestra siempre tras responder, acierte o no. */
  retroalimentacion: string;
  /** Ordenadas por `orden`. No incluyen `es_correcta`: se usa `id_opcion_correcta`. */
  opciones: OpcionDesafio[];
  id_opcion_correcta: number;
  /**
   * Hay al menos una respuesta al desafio oficial en la sesion (RN05: las siguientes son practica).
   * Ya no implica «completada»: eso lo decide `ronda_superada`.
   */
  respondido: boolean;
  /** La sesion supero al menos una ronda de quiz de esta estacion (la estacion queda completada). */
  ronda_superada: boolean;
  /** Mejores plumas de la sesion en las rondas de esta estacion; 0 si no supero ninguna. */
  plumas: Plumas;
}

export interface VisitaSesion {
  uuid_evento: string;
  id_estacion: number;
  codigo: string;
  metodo: 'qr' | 'manual';
  ocurrido_en: string;
}

export interface AvanceSesion {
  totalEstaciones: number;
  visitadas: number;
  completadas: number;
  porcentaje: number;
  especiesDescubiertas: number;
  desafiosRespondidos: number;
  insignias: (InsigniaOtorgada & { ocurrido_en: string })[];
}

/**
 * Numero de estaciones de la version instalada (la vigente). Sirve antes de iniciar sesion,
 * p. ej. el subtitulo de Bienvenida. Devuelve 0 si aun no hay contenido cargado.
 */
export async function totalEstacionesInstaladas(ejecutor: Ejecutor): Promise<number> {
  const fila = await ejecutor.primero<{ total: number }>(
    `SELECT COUNT(*) AS total FROM estacion
      WHERE id_version = (SELECT id_version FROM version_recorrido ORDER BY numero DESC LIMIT 1)`,
  );
  return fila?.total ?? 0;
}

interface FilaEstacion extends Omit<EstacionResumen, 'autoguiada' | 'tiene_desafio'> {
  autoguiada: number;
  tiene_desafio: number;
}

/** Estaciones de la version ordenadas por `orden`. */
export async function estacionesDeVersion(
  ejecutor: Ejecutor,
  idVersion: number,
): Promise<EstacionResumen[]> {
  const filas = await ejecutor.consultar<FilaEstacion>(
    `SELECT e.id_estacion, e.codigo, e.nombre, e.tema, e.orden, e.autoguiada, e.pos_x, e.pos_y,
            EXISTS (SELECT 1 FROM desafio d WHERE d.id_estacion = e.id_estacion) AS tiene_desafio
       FROM estacion e WHERE e.id_version = ? ORDER BY e.orden`,
    [idVersion],
  );
  return filas.map((fila) => ({
    ...fila,
    autoguiada: fila.autoguiada === 1,
    tiene_desafio: fila.tiene_desafio === 1,
  }));
}

export function visitasDeSesion(ejecutor: Ejecutor, uuidSesion: string): Promise<VisitaSesion[]> {
  return ejecutor.consultar<VisitaSesion>(
    `SELECT v.uuid_evento, v.id_estacion, e.codigo, v.metodo, v.ocurrido_en
       FROM visita_estacion v JOIN estacion e ON e.id_estacion = v.id_estacion
      WHERE v.uuid_sesion = ? ORDER BY v.ocurrido_en, e.orden`,
    [uuidSesion],
  );
}

async function estadoEstacionesCon(
  ejecutor: Ejecutor,
  uuidSesion: string,
  idVersion: number,
): Promise<EstadoEstacion[]> {
  const estaciones = await estacionesDeVersion(ejecutor, idVersion);
  const visitadas = new Set(
    (
      await ejecutor.consultar<{ id_estacion: number }>(
        'SELECT id_estacion FROM visita_estacion WHERE uuid_sesion = ?',
        [uuidSesion],
      )
    ).map((fila) => fila.id_estacion),
  );
  // Solo hay filas de estaciones con al menos una ronda superada (ver mejoresPlumasPorEstacion).
  const plumasPorEstacion = await mejoresPlumasPorEstacion(ejecutor, uuidSesion);
  return estaciones.map((estacion) => {
    const situacion = {
      visitada: visitadas.has(estacion.id_estacion),
      tieneDesafio: estacion.tiene_desafio,
      rondaSuperada: plumasPorEstacion.has(estacion.id_estacion),
    };
    return {
      ...estacion,
      visitada: situacion.visitada,
      completada: estacionCompletada(situacion),
      estado: estadoVisita(situacion),
      plumas: plumasPorEstacion.get(estacion.id_estacion) ?? 0,
    };
  });
}

/**
 * Mapa del recorrido (HU03, CP-05): estado de cada estacion, la siguiente sugerida y el conteo.
 * Lectura consistente en una transaccion.
 */
export function estadoRecorrido(db: BaseDatos, sesion: SesionConsulta): Promise<EstadoRecorrido> {
  return db.transaccion((tx) => estadoRecorridoCon(tx, sesion));
}

/** Calculo de `estadoRecorrido` dentro de una transaccion ya abierta (lo comparte el pasaporte). */
async function estadoRecorridoCon(
  ejecutor: Ejecutor,
  sesion: SesionConsulta,
): Promise<EstadoRecorrido> {
  const estaciones = await estadoEstacionesCon(ejecutor, sesion.uuid_sesion, sesion.id_version);
  // estadoEstacionesCon ya viene ordenado por `orden`.
  const siguiente = estaciones.find((estacion) => estacion.estado === 'pendiente') ?? null;
  return {
    estaciones,
    siguiente,
    conteo: {
      visitadas: estaciones.filter((estacion) => estacion.estado !== 'pendiente').length,
      total: estaciones.length,
    },
  };
}

/**
 * Pasaporte de la sesion (HU09, CU-09): un sello por estacion de la version de la sesion (RN01),
 * ordenados por `orden`, con su estado y la hora de su visita, mas el avance (sellos, total y
 * porcentaje). Estados, «siguiente» y conteo salen del mismo calculo que el mapa
 * (`estadoRecorrido`). Lectura consistente en una transaccion; no escribe nada.
 */
export function pasaporteSesion(db: BaseDatos, sesion: SesionConsulta): Promise<PasaporteSesion> {
  return db.transaccion(async (tx) => {
    const recorrido = await estadoRecorridoCon(tx, sesion);
    const visitas = await tx.consultar<{ id_estacion: number; ocurrido_en: string }>(
      'SELECT id_estacion, ocurrido_en FROM visita_estacion WHERE uuid_sesion = ?',
      [sesion.uuid_sesion],
    );
    // UNIQUE (uuid_sesion, id_estacion): a lo sumo una visita por estacion (RN02).
    const visitadaEn = new Map(visitas.map((visita) => [visita.id_estacion, visita.ocurrido_en]));
    const idSiguiente = recorrido.siguiente?.id_estacion ?? null;
    const sellos = recorrido.estaciones.map((estacion): SelloPasaporte => ({
      id_estacion: estacion.id_estacion,
      orden: estacion.orden,
      codigo: estacion.codigo,
      nombre: estacion.nombre,
      estado: estadoSello(estacion.estado, estacion.id_estacion === idSiguiente),
      visitada_en:
        estacion.estado === 'pendiente' ? null : (visitadaEn.get(estacion.id_estacion) ?? null),
      tiene_desafio: estacion.tiene_desafio,
      plumas: estacion.plumas,
    }));
    const { visitadas, total } = recorrido.conteo;
    return {
      sellos,
      avance: { sellos: visitadas, total, porcentaje: porcentajeAvance(visitadas, total) },
    };
  });
}

interface FilaDetalle extends Omit<
  DetalleEstacion,
  | 'autoguiada'
  | 'tiene_desafio'
  | 'estado'
  | 'desafioRespondido'
  | 'rondaSuperada'
  | 'plumas'
  | 'especies'
> {
  autoguiada: number;
  tiene_desafio: number;
  visitada: number;
  desafio_respondido: number;
  /** MAX(plumas) de las rondas superadas; null si no hay ninguna superada. */
  mejores_plumas: number | null;
}

/**
 * Contenido de una estacion (HU05). Devuelve null si el codigo no corresponde a una estacion
 * de la version de la sesion o si la estacion aun no esta visitada (una pendiente no se abre).
 * `codigo` acepta lo mismo que el lector: 'EST-03', '3' o la URL del QR (se normaliza).
 * Lectura consistente en una transaccion.
 */
export function detalleEstacion(
  db: BaseDatos,
  sesion: SesionConsulta,
  codigo: string,
): Promise<DetalleEstacion | null> {
  const normalizado = normalizarCodigo(codigo);
  if (normalizado === null) {
    return Promise.resolve(null);
  }
  return db.transaccion(async (tx) => {
    const fila = await tx.primero<FilaDetalle>(
      `SELECT e.id_estacion, e.codigo, e.nombre, e.tema, e.orden, e.autoguiada, e.texto, e.fuente,
              e.imagen, e.imagen_sha256, e.tipo_mime, e.licencia_imagen, e.origen_imagen,
              e.texto_alternativo,
              EXISTS (SELECT 1 FROM desafio d WHERE d.id_estacion = e.id_estacion) AS tiene_desafio,
              EXISTS (SELECT 1 FROM visita_estacion v
                       WHERE v.id_estacion = e.id_estacion AND v.uuid_sesion = ?) AS visitada,
              EXISTS (SELECT 1 FROM respuesta_desafio r
                        JOIN desafio d ON d.id_desafio = r.id_desafio
                       WHERE d.id_estacion = e.id_estacion AND r.uuid_sesion = ?) AS desafio_respondido,
              (SELECT MAX(q.plumas) FROM ronda_quiz q
                WHERE q.id_estacion = e.id_estacion AND q.uuid_sesion = ? AND q.superada = 1)
                AS mejores_plumas
         FROM estacion e
        WHERE e.id_version = ? AND e.codigo = ?`,
      [sesion.uuid_sesion, sesion.uuid_sesion, sesion.uuid_sesion, sesion.id_version, normalizado],
    );
    if (fila === null || fila.visitada !== 1) {
      return null;
    }
    const especies = await tx.consultar<EspecieDeEstacion>(
      `SELECT es.id_especie, es.nombre_comun, es.nombre_cientifico, es.grupo
         FROM estacion_especie ee JOIN especie es ON es.id_especie = ee.id_especie
        WHERE ee.id_estacion = ? ORDER BY es.id_especie`,
      [fila.id_estacion],
    );
    const { visitada, desafio_respondido, mejores_plumas, autoguiada, tiene_desafio, ...resto } =
      fila;
    const situacion = {
      visitada: visitada === 1,
      tieneDesafio: tiene_desafio === 1,
      rondaSuperada: mejores_plumas !== null,
    };
    const estado = estadoVisita(situacion);
    // visitada === 1 garantiza que no es 'pendiente'.
    return {
      ...resto,
      autoguiada: autoguiada === 1,
      tiene_desafio: situacion.tieneDesafio,
      estado: estado === 'completada' ? 'completada' : 'visitada',
      desafioRespondido: desafio_respondido === 1,
      rondaSuperada: situacion.rondaSuperada,
      plumas: aPlumas(mejores_plumas),
      especies,
    };
  });
}

/**
 * Desafio de una estacion (HU08, CU-07). Devuelve null si el codigo no corresponde a una estacion
 * de la version de la sesion (RN01), si la estacion aun no esta visitada (no se puede responder,
 * igual que en responderDesafio) o si no tiene desafio (EST-08).
 * `codigo` acepta lo mismo que el lector: 'EST-03', '3' o la URL del QR (se normaliza).
 * Lectura consistente en una transaccion; no escribe nada.
 */
export function desafioDeEstacion(
  db: BaseDatos,
  sesion: SesionConsulta,
  codigo: string,
): Promise<DesafioEstacion | null> {
  const normalizado = normalizarCodigo(codigo);
  if (normalizado === null) {
    return Promise.resolve(null);
  }
  return db.transaccion(async (tx) => {
    const fila = await tx.primero<{
      id_desafio: number;
      id_estacion: number;
      codigo_estacion: string;
      enunciado: string;
      retroalimentacion: string;
      respondido: number;
      mejores_plumas: number | null;
    }>(
      `SELECT d.id_desafio, e.id_estacion, e.codigo AS codigo_estacion, d.enunciado,
              d.retroalimentacion,
              EXISTS (SELECT 1 FROM respuesta_desafio r
                       WHERE r.id_desafio = d.id_desafio AND r.uuid_sesion = ?) AS respondido,
              (SELECT MAX(q.plumas) FROM ronda_quiz q
                WHERE q.id_estacion = e.id_estacion AND q.uuid_sesion = ? AND q.superada = 1)
                AS mejores_plumas
         FROM estacion e
         JOIN desafio d ON d.id_estacion = e.id_estacion
        WHERE e.id_version = ? AND e.codigo = ?
          AND EXISTS (SELECT 1 FROM visita_estacion v
                       WHERE v.id_estacion = e.id_estacion AND v.uuid_sesion = ?)`,
      [sesion.uuid_sesion, sesion.uuid_sesion, sesion.id_version, normalizado, sesion.uuid_sesion],
    );
    if (fila === null) {
      return null;
    }
    const filasOpcion = await tx.consultar<{
      id_opcion: number;
      texto: string;
      es_correcta: number;
    }>('SELECT id_opcion, texto, es_correcta FROM opcion WHERE id_desafio = ? ORDER BY id_opcion', [
      fila.id_desafio,
    ]);
    const correctas = filasOpcion.filter((opcion) => opcion.es_correcta === 1);
    if (correctas.length !== 1) {
      // La carga valida exactamente una correcta; si no, el contenido local esta danado.
      throw new ErrorDatos(
        'contenido_invalido',
        `El desafio ${fila.id_desafio} no tiene exactamente una opcion correcta`,
      );
    }
    return {
      id_desafio: fila.id_desafio,
      id_estacion: fila.id_estacion,
      codigo_estacion: fila.codigo_estacion,
      enunciado: fila.enunciado,
      retroalimentacion: fila.retroalimentacion,
      opciones: filasOpcion.map((opcion, indice) => ({
        id_opcion: opcion.id_opcion,
        texto: opcion.texto,
        orden: indice + 1,
      })),
      id_opcion_correcta: correctas[0].id_opcion,
      respondido: fila.respondido === 1,
      ronda_superada: fila.mejores_plumas !== null,
      plumas: aPlumas(fila.mejores_plumas),
    };
  });
}

/** Estado de cada estacion para el mapa (CP-05). Lectura consistente en una transaccion. */
export function estadoEstaciones(
  db: BaseDatos,
  sesion: { uuid_sesion: string; id_version: number },
): Promise<EstadoEstacion[]> {
  return db.transaccion((tx) => estadoEstacionesCon(tx, sesion.uuid_sesion, sesion.id_version));
}

/** Avance del pasaporte (HU09, HU11). Lectura consistente en una transaccion. */
export function avanceSesion(
  db: BaseDatos,
  sesion: { uuid_sesion: string; id_version: number },
): Promise<AvanceSesion> {
  return db.transaccion(async (tx) => {
    const conteos = await conteosProgreso(tx, sesion.uuid_sesion, sesion.id_version);
    const estados = await estadoEstacionesCon(tx, sesion.uuid_sesion, sesion.id_version);
    const insignias = await insigniasObtenidas(tx, sesion.uuid_sesion);
    return {
      totalEstaciones: conteos.totalEstaciones,
      visitadas: conteos.estacionesVisitadas,
      completadas: estados.filter((estado) => estado.completada).length,
      porcentaje: porcentajeAvance(conteos.estacionesVisitadas, conteos.totalEstaciones),
      especiesDescubiertas: conteos.especiesDescubiertas,
      desafiosRespondidos: conteos.desafiosRespondidos,
      insignias,
    };
  });
}

/**
 * Desafios respondidos (uno por desafio) y cuantos se acertaron al primer intento (RN05). Es la consulta
 * propia del diploma, por eso trae tambien `conHonores`.
 */
export interface AciertosPrimerIntento {
  correctas: number;
  respondidos: number;
  /** La sesion supero la Gran Travesia (Fase B, migracion 013): diploma con honores. */
  conHonores: boolean;
}

/**
 * Aciertos al primer intento de la sesion (RN05, CP-07; diploma de la Fase 4b). Solo lee.
 * - `respondidos`: primeros intentos, únicos por sesión y desafío (índice uq_primer_intento).
 * - `correctas`: de esos, los que se acertaron en el primer intento. Acertar en un reintento es
 *   practica y no cuenta.
 * Solo cuenta desafios de la version de la sesion (RN01).
 * - `conHonores`: la sesion tiene al menos una Gran Travesia superada.
 */
export async function aciertosPrimerIntento(
  db: BaseDatos,
  sesion: SesionConsulta,
): Promise<AciertosPrimerIntento> {
  const fila = await db.transaccion((tx) =>
    tx.primero<{ correctas: number; respondidos: number; honores: number }>(
      `SELECT COUNT(*) FILTER (WHERE r.es_correcta = 1) AS correctas,
              COUNT(*) AS respondidos,
              EXISTS (SELECT 1 FROM gran_travesia g
                       WHERE g.uuid_sesion = ? AND g.superada = 1) AS honores
         FROM respuesta_desafio r
         JOIN desafio d ON d.id_desafio = r.id_desafio
         JOIN estacion e ON e.id_estacion = d.id_estacion
        WHERE r.uuid_sesion = ? AND e.id_version = ? AND r.es_primer_intento = 1`,
      [sesion.uuid_sesion, sesion.uuid_sesion, sesion.id_version],
    ),
  );
  return {
    correctas: fila?.correctas ?? 0,
    respondidos: fila?.respondidos ?? 0,
    conHonores: fila?.honores === 1,
  };
}
