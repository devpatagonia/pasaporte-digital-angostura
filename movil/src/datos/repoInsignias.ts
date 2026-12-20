// Evaluacion y otorgamiento de insignias (RN07) dentro de la transaccion de la accion que las gatilla.
import { PATRON_CODIGO_INSIGNIA } from '@/dominio/contenido';
import { insigniasPorOtorgar, type ConteosProgreso, type TipoRegla } from '@/dominio/insignias';

import { ErrorDatos, type Ejecutor } from './baseDatos';
import type { Dependencias } from './dependencias';
import { insertarEvento } from './eventos';

export interface InsigniaOtorgada {
  id_insignia: number;
  nombre: string;
  descripcion: string;
  tipo_regla: TipoRegla;
  umbral: number;
}

/**
 * Conteos de la sesion (02_datos_locales.md, "Progreso de insignias").
 * - rondasSuperadas: estaciones distintas de la version de la sesion con al menos una ronda superada.
 * - plumasObtenidas: suma por estacion de MAX(plumas) de sus rondas superadas, igual que
 *   mejoresPlumasPorEstacion (repoRondas.ts); una estacion aporta 0 a 3.
 * - vueloPerfecto: estaciones distintas de la version de la sesion con alguna ronda superada en modo
 *   'experto' y 3 plumas.
 * - rachaMaxima: MAX(mejor_racha) de la sesion entre ronda_quiz y gran_travesia, superadas o no.
 * - granTravesia: 1 si la sesion tiene alguna Gran Travesia superada; si no, 0.
 */
export async function conteosProgreso(
  ejecutor: Ejecutor,
  uuidSesion: string,
  idVersion: number,
): Promise<ConteosProgreso> {
  const fila = await ejecutor.primero<{
    visitadas: number;
    total: number;
    especies: number;
    desafios: number;
    rondas: number;
    plumas: number | null;
    perfectas: number;
    racha: number | null;
    travesia: number;
  }>(
    `SELECT
       (SELECT COUNT(*) FROM visita_estacion WHERE uuid_sesion = ?) AS visitadas,
       (SELECT COUNT(*) FROM estacion WHERE id_version = ?) AS total,
       (SELECT COUNT(DISTINCT ee.id_especie)
          FROM estacion_especie ee
          JOIN visita_estacion v ON v.id_estacion = ee.id_estacion
         WHERE v.uuid_sesion = ?) AS especies,
       (SELECT COUNT(DISTINCT id_desafio) FROM respuesta_desafio WHERE uuid_sesion = ?) AS desafios,
       (SELECT COUNT(DISTINCT q.id_estacion)
          FROM ronda_quiz q JOIN estacion e ON e.id_estacion = q.id_estacion
         WHERE q.uuid_sesion = ? AND q.superada = 1 AND e.id_version = ?) AS rondas,
       (SELECT SUM(mejores) FROM (
          SELECT MAX(q.plumas) AS mejores
            FROM ronda_quiz q JOIN estacion e ON e.id_estacion = q.id_estacion
           WHERE q.uuid_sesion = ? AND q.superada = 1 AND e.id_version = ?
           GROUP BY q.id_estacion)) AS plumas,
       (SELECT COUNT(DISTINCT q.id_estacion)
          FROM ronda_quiz q JOIN estacion e ON e.id_estacion = q.id_estacion
         WHERE q.uuid_sesion = ? AND q.superada = 1 AND q.modo = 'experto' AND q.plumas = 3
           AND e.id_version = ?) AS perfectas,
       (SELECT MAX(racha) FROM (
          SELECT mejor_racha AS racha FROM ronda_quiz WHERE uuid_sesion = ?
          UNION ALL
          SELECT mejor_racha AS racha FROM gran_travesia WHERE uuid_sesion = ?)) AS racha,
       EXISTS (SELECT 1 FROM gran_travesia WHERE uuid_sesion = ? AND superada = 1) AS travesia`,
    [
      uuidSesion,
      idVersion,
      uuidSesion,
      uuidSesion,
      uuidSesion,
      idVersion,
      uuidSesion,
      idVersion,
      uuidSesion,
      idVersion,
      uuidSesion,
      uuidSesion,
      uuidSesion,
    ],
  );
  return {
    estacionesVisitadas: fila?.visitadas ?? 0,
    totalEstaciones: fila?.total ?? 0,
    especiesDescubiertas: fila?.especies ?? 0,
    desafiosRespondidos: fila?.desafios ?? 0,
    rondasSuperadas: fila?.rondas ?? 0,
    plumasObtenidas: fila?.plumas ?? 0,
    vueloPerfecto: fila?.perfectas ?? 0,
    rachaMaxima: fila?.racha ?? 0,
    granTravesia: fila?.travesia === 1 ? 1 : 0,
  };
}

/**
 * Otorga las insignias recien cumplidas: por cada una, evento(insignia_obtenida) y luego
 * insignia_obtenida. Debe llamarse con el `tx` de la accion que las gatilla.
 * Lanza ErrorDatos 'contenido_invalido' si una insignia por otorgar no tiene codigo INS-NN.
 */
export async function otorgarInsigniasNuevas(
  tx: Ejecutor,
  sesion: { uuid_sesion: string; id_version: number },
  ocurridoEn: string,
  dependencias: Dependencias,
): Promise<InsigniaOtorgada[]> {
  const conteos = await conteosProgreso(tx, sesion.uuid_sesion, sesion.id_version);
  // Una sola lectura: la regla y su clave estable (C1) vienen de la misma fila.
  const reglas = await tx.consultar<InsigniaOtorgada & { codigo: string | null }>(
    `SELECT id_insignia, codigo, nombre, descripcion, tipo_regla, umbral
       FROM insignia WHERE id_version = ? ORDER BY id_insignia`,
    [sesion.id_version],
  );
  const obtenidas = await tx.consultar<{ id_insignia: number }>(
    'SELECT id_insignia FROM insignia_obtenida WHERE uuid_sesion = ?',
    [sesion.uuid_sesion],
  );
  const nuevas = insigniasPorOtorgar(
    reglas,
    conteos,
    obtenidas.map((fila) => fila.id_insignia),
  );
  // Se revisan todas antes de escribir. La migracion 003 y validarContenido exigen el codigo al
  // insertar, pero una fila danada (p. ej. un UPDATE posterior) no debe producir un evento que el
  // servidor rechazaria: se lanza y la transaccion de la accion que la gatilla se revierte entera.
  const porOtorgar: { insignia: InsigniaOtorgada; codigo: string }[] = [];
  for (const { codigo, ...insignia } of nuevas) {
    if (codigo === null || !PATRON_CODIGO_INSIGNIA.test(codigo)) {
      throw new ErrorDatos(
        'contenido_invalido',
        `La insignia ${insignia.id_insignia} no tiene un codigo valido (formato INS-NN)`,
      );
    }
    porOtorgar.push({ insignia, codigo });
  }
  for (const { insignia, codigo } of porOtorgar) {
    const uuidEvento = dependencias.generarUuid();
    await insertarEvento(tx, {
      uuid_evento: uuidEvento,
      uuid_sesion: sesion.uuid_sesion,
      carga: { tipo: 'insignia_obtenida', codigo_insignia: codigo },
      ocurrido_en: ocurridoEn,
    });
    await tx.ejecutar(
      `INSERT INTO insignia_obtenida (uuid_evento, uuid_sesion, id_insignia, ocurrido_en)
       VALUES (?, ?, ?, ?)`,
      [uuidEvento, sesion.uuid_sesion, insignia.id_insignia, ocurridoEn],
    );
  }
  // Sin `codigo`: los llamadores reciben la misma forma de siempre.
  return porOtorgar.map(({ insignia }) => insignia);
}

/** Insignias ya obtenidas por la sesion, en orden de obtencion. */
export function insigniasObtenidas(
  ejecutor: Ejecutor,
  uuidSesion: string,
): Promise<(InsigniaOtorgada & { ocurrido_en: string })[]> {
  return ejecutor.consultar(
    `SELECT i.id_insignia, i.nombre, i.descripcion, i.tipo_regla, i.umbral, io.ocurrido_en
       FROM insignia_obtenida io JOIN insignia i ON i.id_insignia = io.id_insignia
      WHERE io.uuid_sesion = ?
      ORDER BY io.ocurrido_en, i.id_insignia`,
    [uuidSesion],
  );
}
