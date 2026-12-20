// Respaldo del avance para el avatar del pasaporte (docs/especificacion/08_avatar.md).
//
// exportarRespaldo: foto del avance de una sesion por CODIGOS (estacion, opcion por orden, insignia,
//   pregunta), nunca ids locales ni UUID de eventos o de la sesion. Solo lee.
// importarRespaldo: crea una sesion NUEVA sobre la version instalada e inserta el avance en UNA
//   transaccion, SIN filas en `evento`: lo importado ya se conto en el telefono original y no debe
//   duplicar indicadores. Las filas de visita, respuesta e insignia van con `importada = 1` (migracion
//   014: la clave foranea a evento se reemplazo por triggers que solo exigen evento cuando importada = 0).
//   Tampoco se avisa a la cola ni se devuelven insignias «nuevas»: no hay nada que celebrar.
//   Lo que no exista en la version instalada se omite y se cuenta. Un respaldo con forma invalida se
//   rechaza entero sin escribir nada.
// Sin datos personales (RNF09).
import {
  FORMATO_RESPALDO,
  esIconoAvatar,
  type GranTravesiaRespaldo,
  type IconoAvatar,
  type InsigniaRespaldo,
  type PreguntaFalladaRespaldo,
  type RespaldoAvance,
  type RespuestaRespaldo,
  type RondaRespaldo,
  type VisitaRespaldo,
} from '@/dominio/avatar';
import { esUuidV4 } from '@/dominio/uuid';

import { ErrorDatos, type BaseDatos, type Ejecutor } from './baseDatos';
import { versionVigente } from './cargaContenido';
import type { Dependencias } from './dependencias';
import { PATRON_CODIGO_PREGUNTA } from './preguntasFalladas';
import { guardarAvatarLocal } from './repoAvatar';
import { granTravesiaCoherente } from './repoGranTravesia';
import { rondaCoherente, type CantidadRonda } from './repoRondas';
import { sesionActiva, type Sesion } from './repoSesion';

/** Tope defensivo por lista (un recorrido real tiene decenas de filas). */
export const MAXIMO_ELEMENTOS_LISTA = 2000;

const PATRON_ESTACION = /^EST-\d{2}$/;
const PATRON_INSIGNIA = /^INS-\d{2}$/;

// ---------------------------------------------------------------------------------------------
// Validacion (pura)

type Objeto = Record<string, unknown>;

function esObjeto(valor: unknown): valor is Objeto {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function esFecha(valor: unknown): valor is string {
  return (
    typeof valor === 'string' &&
    valor.length > 0 &&
    valor.length <= 40 &&
    Number.isFinite(Date.parse(valor))
  );
}

function esEntero(valor: unknown, minimo: number, maximo: number): valor is number {
  return (
    typeof valor === 'number' && Number.isSafeInteger(valor) && valor >= minimo && valor <= maximo
  );
}

function lista<T>(valor: unknown, convertir: (elemento: Objeto) => T | null): T[] | null {
  if (!Array.isArray(valor) || valor.length > MAXIMO_ELEMENTOS_LISTA) return null;
  const salida: T[] = [];
  for (const elemento of valor) {
    if (!esObjeto(elemento)) return null;
    const convertido = convertir(elemento);
    if (convertido === null) return null;
    salida.push(convertido);
  }
  return salida;
}

function visita(e: Objeto): VisitaRespaldo | null {
  if (typeof e.codigo_estacion !== 'string' || !PATRON_ESTACION.test(e.codigo_estacion))
    return null;
  if (e.metodo !== 'qr' && e.metodo !== 'manual') return null;
  if (!esFecha(e.fecha)) return null;
  return { codigo_estacion: e.codigo_estacion, metodo: e.metodo, fecha: e.fecha };
}

function respuesta(e: Objeto): RespuestaRespaldo | null {
  if (typeof e.codigo_estacion !== 'string' || !PATRON_ESTACION.test(e.codigo_estacion))
    return null;
  if (!esEntero(e.orden_opcion, 1, 99)) return null;
  if (typeof e.es_correcta !== 'boolean' || typeof e.es_primer_intento !== 'boolean') return null;
  if (!esFecha(e.fecha)) return null;
  return {
    codigo_estacion: e.codigo_estacion,
    orden_opcion: e.orden_opcion,
    es_correcta: e.es_correcta,
    es_primer_intento: e.es_primer_intento,
    fecha: e.fecha,
  };
}

function insignia(e: Objeto): InsigniaRespaldo | null {
  if (typeof e.codigo !== 'string' || !PATRON_INSIGNIA.test(e.codigo)) return null;
  if (!esFecha(e.fecha)) return null;
  return { codigo: e.codigo, fecha: e.fecha };
}

function ronda(e: Objeto): RondaRespaldo | null {
  if (typeof e.codigo_estacion !== 'string' || !PATRON_ESTACION.test(e.codigo_estacion))
    return null;
  if (!esFecha(e.fecha)) return null;
  const candidata = {
    codigo_estacion: e.codigo_estacion,
    modo: e.modo,
    cantidad: e.cantidad,
    aciertos: e.aciertos,
    errores: e.errores,
    gotas_restantes: e.gotas_restantes,
    plumas: e.plumas,
    superada: e.superada,
    mejor_racha: e.mejor_racha,
  } as unknown as RondaRespaldo;
  // Mismos invariantes que registrarRonda (y que los CHECK de ronda_quiz).
  if (
    !rondaCoherente({ ...candidata, cantidad: candidata.cantidad as CantidadRonda, falladas: [] })
  ) {
    return null;
  }
  return { ...candidata, fecha: e.fecha };
}

function granTravesia(e: Objeto): GranTravesiaRespaldo | null {
  if (!esFecha(e.fecha)) return null;
  const candidata = {
    modo: e.modo,
    aciertos: e.aciertos,
    errores: e.errores,
    gotas_restantes: e.gotas_restantes,
    mejor_racha: e.mejor_racha,
    plumas: e.plumas,
    superada: e.superada,
  } as unknown as GranTravesiaRespaldo;
  if (!granTravesiaCoherente({ ...candidata, falladas: [] })) return null;
  return { ...candidata, fecha: e.fecha };
}

function preguntaFallada(e: Objeto): PreguntaFalladaRespaldo | null {
  if (typeof e.codigo !== 'string' || !PATRON_CODIGO_PREGUNTA.test(e.codigo)) return null;
  if (!esEntero(e.veces, 1, 1_000_000)) return null;
  return { codigo: e.codigo, veces: e.veces };
}

/**
 * Valida un respaldo recibido del servidor (o cualquier valor). Devuelve el respaldo tipado y limpio
 * (solo los campos conocidos) o null si algo no tiene la forma del formato 1: en ese caso no se importa
 * nada (no se importa a medias un respaldo corrupto).
 */
export function validarRespaldo(valor: unknown): RespaldoAvance | null {
  if (!esObjeto(valor) || valor.formato !== FORMATO_RESPALDO) return null;
  if (!esEntero(valor.version_contenido, 1, Number.MAX_SAFE_INTEGER)) return null;
  if (!esFecha(valor.exportado_en)) return null;
  const visitas = lista(valor.visitas, visita);
  const respuestas = lista(valor.respuestas, respuesta);
  const insignias = lista(valor.insignias, insignia);
  const rondas = lista(valor.rondas, ronda);
  const travesias = lista(valor.gran_travesia, granTravesia);
  const falladas = lista(valor.preguntas_falladas, preguntaFallada);
  if (
    visitas === null ||
    respuestas === null ||
    insignias === null ||
    rondas === null ||
    travesias === null ||
    falladas === null
  ) {
    return null;
  }
  return {
    formato: FORMATO_RESPALDO,
    version_contenido: valor.version_contenido,
    exportado_en: valor.exportado_en,
    visitas,
    respuestas,
    insignias,
    rondas,
    gran_travesia: travesias,
    preguntas_falladas: falladas,
  };
}

// ---------------------------------------------------------------------------------------------
// Exportar

export interface SesionRespaldo {
  uuid_sesion: string;
  id_version: number;
}

/** Foto del avance de la sesion (activa o cerrada), leida en una transaccion consistente. */
export function exportarRespaldo(
  db: BaseDatos,
  sesion: SesionRespaldo,
  ahora: () => string = () => new Date().toISOString(),
): Promise<RespaldoAvance> {
  return db.transaccion((tx) => exportarCon(tx, sesion, ahora()));
}

async function exportarCon(
  tx: Ejecutor,
  sesion: SesionRespaldo,
  exportadoEn: string,
): Promise<RespaldoAvance> {
  const uuid = sesion.uuid_sesion;
  const version = await tx.primero<{ numero: number }>(
    'SELECT numero FROM version_recorrido WHERE id_version = ?',
    [sesion.id_version],
  );
  if (version === null) {
    throw new ErrorDatos('sin_contenido', 'La version de la sesion no esta instalada');
  }
  const visitas = await tx.consultar<VisitaRespaldo>(
    `SELECT e.codigo AS codigo_estacion, v.metodo, v.ocurrido_en AS fecha
       FROM visita_estacion v JOIN estacion e ON e.id_estacion = v.id_estacion
      WHERE v.uuid_sesion = ? ORDER BY v.ocurrido_en, v.rowid`,
    [uuid],
  );
  const respuestas = await tx.consultar<{
    codigo_estacion: string;
    orden_opcion: number;
    es_correcta: number;
    es_primer_intento: number;
    fecha: string;
  }>(
    `SELECT e.codigo AS codigo_estacion, o.orden AS orden_opcion, r.es_correcta, r.es_primer_intento,
            r.ocurrido_en AS fecha
       FROM respuesta_desafio r
       JOIN desafio d ON d.id_desafio = r.id_desafio
       JOIN estacion e ON e.id_estacion = d.id_estacion
       JOIN opcion o ON o.id_opcion = r.id_opcion
      WHERE r.uuid_sesion = ? ORDER BY r.ocurrido_en, r.rowid`,
    [uuid],
  );
  const insignias = await tx.consultar<InsigniaRespaldo>(
    `SELECT i.codigo, o.ocurrido_en AS fecha
       FROM insignia_obtenida o JOIN insignia i ON i.id_insignia = o.id_insignia
      WHERE o.uuid_sesion = ? ORDER BY o.ocurrido_en, o.rowid`,
    [uuid],
  );
  const rondas = await tx.consultar<Omit<RondaRespaldo, 'superada'> & { superada: number }>(
    `SELECT e.codigo AS codigo_estacion, q.modo, q.cantidad, q.aciertos, q.errores, q.gotas_restantes,
            q.plumas, q.superada, q.mejor_racha, q.ocurrido_en AS fecha
       FROM ronda_quiz q JOIN estacion e ON e.id_estacion = q.id_estacion
      WHERE q.uuid_sesion = ? ORDER BY q.ocurrido_en, q.rowid`,
    [uuid],
  );
  const travesias = await tx.consultar<
    Omit<GranTravesiaRespaldo, 'superada'> & { superada: number }
  >(
    `SELECT modo, aciertos, errores, gotas_restantes, mejor_racha, plumas, superada, ocurrido_en AS fecha
       FROM gran_travesia WHERE uuid_sesion = ? ORDER BY ocurrido_en, rowid`,
    [uuid],
  );
  const falladas = await tx.consultar<PreguntaFalladaRespaldo>(
    'SELECT codigo, veces FROM pregunta_fallada WHERE uuid_sesion = ? ORDER BY codigo',
    [uuid],
  );
  return {
    formato: FORMATO_RESPALDO,
    version_contenido: version.numero,
    exportado_en: exportadoEn,
    visitas: visitas.map((v) => ({
      codigo_estacion: v.codigo_estacion,
      metodo: v.metodo,
      fecha: v.fecha,
    })),
    respuestas: respuestas.map((r) => ({
      codigo_estacion: r.codigo_estacion,
      orden_opcion: r.orden_opcion,
      es_correcta: r.es_correcta === 1,
      es_primer_intento: r.es_primer_intento === 1,
      fecha: r.fecha,
    })),
    insignias: insignias.map((i) => ({ codigo: i.codigo, fecha: i.fecha })),
    rondas: rondas.map((q) => ({
      codigo_estacion: q.codigo_estacion,
      modo: q.modo,
      cantidad: q.cantidad,
      aciertos: q.aciertos,
      errores: q.errores,
      gotas_restantes: q.gotas_restantes,
      plumas: q.plumas,
      superada: q.superada === 1,
      mejor_racha: q.mejor_racha,
      fecha: q.fecha,
    })),
    gran_travesia: travesias.map((g) => ({
      modo: g.modo,
      aciertos: g.aciertos,
      errores: g.errores,
      gotas_restantes: g.gotas_restantes,
      mejor_racha: g.mejor_racha,
      plumas: g.plumas,
      superada: g.superada === 1,
      fecha: g.fecha,
    })),
    preguntas_falladas: falladas.map((p) => ({ codigo: p.codigo, veces: p.veces })),
  };
}

// ---------------------------------------------------------------------------------------------
// Importar

export interface ConteoImportacion {
  visitas: number;
  respuestas: number;
  insignias: number;
  rondas: number;
  gran_travesia: number;
  preguntas_falladas: number;
}

export interface AvatarAImportar {
  id_avatar: string;
  apodo: string;
  icono: IconoAvatar;
  /** actualizado_en del servidor: el respaldo en la nube coincide con lo importado. */
  respaldado_en: string | null;
  /** version_respaldo del servidor al recuperar (migracion 015); null = no la informo. */
  version_respaldo?: number | null;
}

export type ResultadoImportacion =
  | {
      estado: 'importada';
      sesion: Sesion;
      importados: ConteoImportacion;
      /** Por tipo: lo que no existe en la version instalada (o se repite) y no se inserto. */
      omitidosPorTipo: Omit<ConteoImportacion, 'gran_travesia' | 'preguntas_falladas'>;
      /** Total omitido. */
      omitidos: number;
    }
  /** Hay una sesion activa: la recuperacion se ofrece desde Bienvenida (sin sesion). Nada escrito. */
  | { estado: 'hay_sesion_activa' }
  /** El respaldo no tiene la forma del formato 1. Nada escrito. */
  | { estado: 'respaldo_invalido' }
  /** No hay contenido instalado. Nada escrito. */
  | { estado: 'sin_contenido' };

/**
 * Importa un respaldo (o null = pasaporte vacio) en una sesion nueva, en UNA transaccion, sin eventos.
 * Si se pasa `avatar`, en la misma transaccion queda como avatar del telefono ligado a la sesion nueva.
 * Lanza solo ante errores de SQLite o un UUID no v4 (y entonces no queda nada).
 */
export async function importarRespaldo(
  db: BaseDatos,
  respaldo: unknown,
  dependencias: Pick<Dependencias, 'generarUuid' | 'ahora'>,
  opciones: { avatar?: AvatarAImportar } = {},
): Promise<ResultadoImportacion> {
  const datos = respaldo === null ? null : validarRespaldo(respaldo);
  if (respaldo !== null && datos === null) return { estado: 'respaldo_invalido' };
  if (opciones.avatar !== undefined && !esIconoAvatar(opciones.avatar.icono)) {
    return { estado: 'respaldo_invalido' };
  }

  const nuevoUuid = (): string => {
    const uuid = dependencias.generarUuid();
    if (!esUuidV4(uuid)) throw new ErrorDatos('uuid_invalido', 'El UUID generado no es un UUID v4');
    return uuid;
  };

  return db.transaccion<ResultadoImportacion>(async (tx) => {
    if ((await sesionActiva(tx)) !== null) return { estado: 'hay_sesion_activa' };
    const version = await versionVigente(tx);
    if (version === null) return { estado: 'sin_contenido' };

    const sesion: Sesion = {
      uuid_sesion: nuevoUuid(),
      id_version: version.id_version,
      creada_en: dependencias.ahora(),
      consentimiento: null,
      version_aviso: null,
      cerrada_en: null,
    };
    await tx.ejecutar('INSERT INTO sesion (uuid_sesion, id_version, creada_en) VALUES (?, ?, ?)', [
      sesion.uuid_sesion,
      sesion.id_version,
      sesion.creada_en,
    ]);

    const importados: ConteoImportacion = {
      visitas: 0,
      respuestas: 0,
      insignias: 0,
      rondas: 0,
      gran_travesia: 0,
      preguntas_falladas: 0,
    };
    const omitidos = { visitas: 0, respuestas: 0, insignias: 0, rondas: 0 };

    if (datos !== null) {
      // Contenido de la version instalada, por codigo (RN01: la sesion nueva usa la vigente).
      const estaciones = new Map(
        (
          await tx.consultar<{ codigo: string; id_estacion: number; id_desafio: number | null }>(
            `SELECT e.codigo, e.id_estacion,
                    (SELECT MIN(d.id_desafio) FROM desafio d WHERE d.id_estacion = e.id_estacion)
                      AS id_desafio
               FROM estacion e WHERE e.id_version = ?`,
            [version.id_version],
          )
        ).map((fila) => [fila.codigo, fila]),
      );
      const opciones_ = new Map(
        (
          await tx.consultar<{ id_desafio: number; orden: number; id_opcion: number }>(
            `SELECT o.id_desafio, o.orden, o.id_opcion
               FROM opcion o JOIN desafio d ON d.id_desafio = o.id_desafio
               JOIN estacion e ON e.id_estacion = d.id_estacion
              WHERE e.id_version = ?`,
            [version.id_version],
          )
        ).map((fila) => [`${fila.id_desafio}:${fila.orden}`, fila.id_opcion]),
      );
      const insigniasVersion = new Map(
        (
          await tx.consultar<{ codigo: string; id_insignia: number }>(
            'SELECT codigo, id_insignia FROM insignia WHERE id_version = ?',
            [version.id_version],
          )
        ).map((fila) => [fila.codigo, fila.id_insignia]),
      );

      // Visitas (RN02: una por estacion; la primera gana).
      const visitadas = new Set<number>();
      for (const v of ordenarPorFecha(datos.visitas)) {
        const estacion = estaciones.get(v.codigo_estacion);
        if (estacion === undefined || visitadas.has(estacion.id_estacion)) {
          omitidos.visitas += 1;
          continue;
        }
        await tx.ejecutar(
          `INSERT INTO visita_estacion (uuid_evento, uuid_sesion, id_estacion, metodo, ocurrido_en, importada)
           VALUES (?, ?, ?, ?, ?, 1)`,
          [nuevoUuid(), sesion.uuid_sesion, estacion.id_estacion, v.metodo, v.fecha],
        );
        visitadas.add(estacion.id_estacion);
        importados.visitas += 1;
      }

      // Respuestas: estacion visitada con desafio y opcion existente; un solo primer intento (RN05).
      const conPrimerIntento = new Set<number>();
      for (const r of ordenarPorFecha(datos.respuestas)) {
        const estacion = estaciones.get(r.codigo_estacion);
        const idDesafio = estacion?.id_desafio ?? null;
        const idOpcion =
          idDesafio === null ? undefined : opciones_.get(`${idDesafio}:${r.orden_opcion}`);
        if (
          estacion === undefined ||
          idDesafio === null ||
          idOpcion === undefined ||
          !visitadas.has(estacion.id_estacion) ||
          (r.es_primer_intento && conPrimerIntento.has(idDesafio))
        ) {
          omitidos.respuestas += 1;
          continue;
        }
        await tx.ejecutar(
          `INSERT INTO respuesta_desafio
             (uuid_evento, uuid_sesion, id_desafio, id_opcion, es_correcta, es_primer_intento, ocurrido_en,
              importada)
           VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
          [
            nuevoUuid(),
            sesion.uuid_sesion,
            idDesafio,
            idOpcion,
            r.es_correcta ? 1 : 0,
            r.es_primer_intento ? 1 : 0,
            r.fecha,
          ],
        );
        if (r.es_primer_intento) conPrimerIntento.add(idDesafio);
        importados.respuestas += 1;
      }

      // Insignias: solo las que existen en la version instalada, una vez cada una. No se reevaluan:
      // otorgarlas aqui generaria eventos (las que falten se otorgaran con la proxima accion real).
      const obtenidas = new Set<number>();
      for (const i of ordenarPorFecha(datos.insignias)) {
        const idInsignia = insigniasVersion.get(i.codigo);
        if (idInsignia === undefined || obtenidas.has(idInsignia)) {
          omitidos.insignias += 1;
          continue;
        }
        await tx.ejecutar(
          `INSERT INTO insignia_obtenida (uuid_evento, uuid_sesion, id_insignia, ocurrido_en, importada)
           VALUES (?, ?, ?, ?, 1)`,
          [nuevoUuid(), sesion.uuid_sesion, idInsignia, i.fecha],
        );
        obtenidas.add(idInsignia);
        importados.insignias += 1;
      }

      // Rondas: estacion visitada y con desafio (como registrarRonda).
      for (const q of ordenarPorFecha(datos.rondas)) {
        const estacion = estaciones.get(q.codigo_estacion);
        if (
          estacion === undefined ||
          estacion.id_desafio === null ||
          !visitadas.has(estacion.id_estacion)
        ) {
          omitidos.rondas += 1;
          continue;
        }
        await tx.ejecutar(
          `INSERT INTO ronda_quiz
             (id, uuid_sesion, id_estacion, modo, cantidad, aciertos, errores, gotas_restantes, plumas,
              superada, mejor_racha, ocurrido_en)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            nuevoUuid(),
            sesion.uuid_sesion,
            estacion.id_estacion,
            q.modo,
            q.cantidad,
            q.aciertos,
            q.errores,
            q.gotas_restantes,
            q.plumas,
            q.superada ? 1 : 0,
            q.mejor_racha,
            q.fecha,
          ],
        );
        importados.rondas += 1;
      }

      // Gran Travesia: no depende del contenido (preguntas fijas del banco).
      for (const g of ordenarPorFecha(datos.gran_travesia)) {
        await tx.ejecutar(
          `INSERT INTO gran_travesia
             (id, uuid_sesion, modo, aciertos, errores, gotas_restantes, mejor_racha, plumas, superada,
              ocurrido_en)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            nuevoUuid(),
            sesion.uuid_sesion,
            g.modo,
            g.aciertos,
            g.errores,
            g.gotas_restantes,
            g.mejor_racha,
            g.plumas,
            g.superada ? 1 : 0,
            g.fecha,
          ],
        );
        importados.gran_travesia += 1;
      }

      // Preguntas falladas (un codigo repetido en el respaldo suma sus veces).
      for (const p of datos.preguntas_falladas) {
        await tx.ejecutar(
          `INSERT INTO pregunta_fallada (uuid_sesion, codigo, veces) VALUES (?, ?, ?)
           ON CONFLICT (uuid_sesion, codigo) DO UPDATE SET veces = veces + excluded.veces`,
          [sesion.uuid_sesion, p.codigo, p.veces],
        );
        importados.preguntas_falladas += 1;
      }
    }

    if (opciones.avatar !== undefined) {
      await guardarAvatarLocal(tx, {
        id_avatar: opciones.avatar.id_avatar,
        uuid_sesion: sesion.uuid_sesion,
        apodo: opciones.avatar.apodo,
        icono: opciones.avatar.icono,
        creado_en: dependencias.ahora(),
        respaldado_en: opciones.avatar.respaldado_en,
        version_respaldo: opciones.avatar.version_respaldo ?? null,
        desplazado: false,
      });
    }

    return {
      estado: 'importada',
      sesion,
      importados,
      omitidosPorTipo: omitidos,
      omitidos: omitidos.visitas + omitidos.respuestas + omitidos.insignias + omitidos.rondas,
    };
  });
}

/** Copia ordenada por fecha (estable: a igual fecha, el orden del respaldo). */
function ordenarPorFecha<T extends { fecha: string }>(filas: readonly T[]): T[] {
  return filas
    .map((fila, indice) => ({ fila, indice, t: Date.parse(fila.fecha) }))
    .sort((a, b) => a.t - b.t || a.indice - b.indice)
    .map((x) => x.fila);
}
