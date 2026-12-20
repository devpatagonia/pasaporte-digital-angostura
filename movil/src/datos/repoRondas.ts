// Rondas de quiz de cada estacion (HU08, decision del usuario del 19/12/2026).
//
// Una estacion con desafio queda completada solo cuando la sesion SUPERA una ronda de esa estacion.
// La primera pregunta de cada ronda es el desafio oficial y se guarda aparte con responderDesafio
// (RN05, evento respuesta_desafio); este repositorio no la toca.
//
// La ronda es solo local. No genera evento ni pasa por la cola de sincronizacion. Tras TODA ronda
// registrada (superada o no) se evaluan las insignias con el mismo mecanismo de las visitas y
// respuestas (otorgarInsigniasNuevas: evento insignia_obtenida + fila), en la MISMA transaccion que la
// ronda: si algo falla, no queda ni la ronda ni la insignia. Desde la Fase B (version 105) una ronda
// perdida tambien puede desbloquear: `racha_maxima` mira la mejor racha, superada o no. Cada insignia se
// otorga una sola vez (insigniasPorOtorgar + UNIQUE en la base).
// En la misma transaccion se guarda `mejor_racha` y se suma cada pregunta fallada (pregunta_fallada).
// Sin datos personales (RNF09): solo el UUID anonimo de la sesion y numeros del juego.
import { normalizarCodigo } from '@/dominio/codigos';
import { esUuidV4 } from '@/dominio/uuid';

import { avisarAvanceRegistrado } from './avisosAvance';
import { avisarEventoRegistrado } from './avisosCola';
import { ErrorDatos, type BaseDatos, type Ejecutor } from './baseDatos';
import type { Dependencias } from './dependencias';
import { normalizarFalladas, sumarFalladas } from './preguntasFalladas';
import { otorgarInsigniasNuevas, type InsigniaOtorgada } from './repoInsignias';
import { sesionActiva } from './repoSesion';

export const MODOS_RONDA = ['explorador', 'guardaparques', 'experto'] as const;
export type ModoRonda = (typeof MODOS_RONDA)[number];

export const CANTIDADES_RONDA = [5, 10, 15, 20] as const;
export type CantidadRonda = (typeof CANTIDADES_RONDA)[number];

/** Plumas de una ronda: 0 si no se supero; 1 a 3 segun el desempeno al superarla. */
export type Plumas = 0 | 1 | 2 | 3;

export interface EntradaRonda {
  /** Codigo de la estacion: 'EST-03', '3' o la URL del QR (se normaliza como en el lector). */
  codigo_estacion: string;
  modo: ModoRonda;
  cantidad: CantidadRonda;
  aciertos: number;
  errores: number;
  gotas_restantes: number;
  plumas: Plumas;
  superada: boolean;
  /** Aciertos seguidos maximos de la ronda: entero 0..cantidad. */
  mejor_racha: number;
  /**
   * Codigos PRG-NNN del banco falladas en la ronda. Los repetidos cuentan una vez. Un codigo con otro
   * formato (p. ej. 'DESAFIO', el desafio oficial) hace la ronda invalida: el llamador debe filtrarlo.
   */
  falladas: readonly string[];
}

export type ResultadoRonda =
  | {
      estado: 'registrada';
      /** Esta ronda superada completo la estacion por primera vez en la sesion. */
      completadaAhora: boolean;
      /** Mejores plumas de la sesion en esta estacion, contando la ronda recien guardada. */
      mejoresPlumas: Plumas;
      /** Insignias otorgadas en la misma transaccion (tambien en rondas no superadas). */
      insigniasNuevas: InsigniaOtorgada[];
    }
  /** La estacion existe en la version de la sesion y tiene desafio, pero no tiene visita (RN02). */
  | { estado: 'estacion_no_visitada' }
  /**
   * Codigo inexistente en la version de la sesion (RN01), estacion sin desafio (EST-08) o valores
   * incoherentes. No se guarda nada.
   */
  | { estado: 'invalida' };

function esEnteroNoNegativo(valor: unknown): valor is number {
  return typeof valor === 'number' && Number.isSafeInteger(valor) && valor >= 0;
}

/**
 * Coherencia de los valores de la ronda (sin tocar la base). Solo invariantes estructurales: las
 * reglas del juego (gotas por modo, umbral de plumas) son de src/dominio/ronda.ts.
 * - modo, cantidad y plumas dentro de sus valores;
 * - aciertos, errores y gotas enteros no negativos, y aciertos + errores <= cantidad;
 * - no superada => 0 plumas; superada => 1 a 3 plumas (calcularPlumas de src/dominio/ronda.ts);
 * - mejor_racha entero 0..cantidad; falladas, lista de codigos PRG-NNN (normalizarFalladas).
 * No se exige gota restante al superar: las gotas se cuentan en medias y `gotas_restantes` es la parte
 * entera, asi que una ronda superada con media gota llega con 0.
 */
export function rondaCoherente(entrada: EntradaRonda): boolean {
  const { modo, cantidad, aciertos, errores, gotas_restantes, plumas, superada } = entrada;
  if (!(MODOS_RONDA as readonly unknown[]).includes(modo)) return false;
  if (!(CANTIDADES_RONDA as readonly unknown[]).includes(cantidad)) return false;
  if (!([0, 1, 2, 3] as readonly unknown[]).includes(plumas)) return false;
  if (typeof superada !== 'boolean') return false;
  if (!esEnteroNoNegativo(aciertos) || !esEnteroNoNegativo(errores)) return false;
  if (!esEnteroNoNegativo(gotas_restantes)) return false;
  if (aciertos + errores > cantidad) return false;
  if (!superada && plumas !== 0) return false;
  if (superada && plumas === 0) return false;
  if (!esEnteroNoNegativo(entrada.mejor_racha) || entrada.mejor_racha > cantidad) return false;
  if (normalizarFalladas(entrada.falladas) === null) return false;
  return true;
}

/** Normaliza un MAX(plumas) leido de SQLite (null = sin ronda superada) al tipo Plumas. */
export function aPlumas(valor: number | null | undefined): Plumas {
  return valor === 1 || valor === 2 || valor === 3 ? valor : 0;
}

/**
 * Mejores plumas por estacion de las rondas SUPERADAS de la sesion. Solo trae estaciones con al
 * menos una ronda superada: que una estacion este en el mapa equivale a «ronda superada».
 */
export async function mejoresPlumasPorEstacion(
  ejecutor: Ejecutor,
  uuidSesion: string,
): Promise<Map<number, Plumas>> {
  const filas = await ejecutor.consultar<{ id_estacion: number; mejores: number }>(
    `SELECT id_estacion, MAX(plumas) AS mejores FROM ronda_quiz
      WHERE uuid_sesion = ? AND superada = 1
      GROUP BY id_estacion`,
    [uuidSesion],
  );
  return new Map(filas.map((fila) => [fila.id_estacion, aPlumas(fila.mejores)]));
}

/**
 * Registra una ronda terminada de la estacion `codigo_estacion` en la sesion activa, en UNA
 * transaccion: valida (estacion de la version de la sesion, con desafio, visitada, valores
 * coherentes), inserta la fila con su mejor_racha, suma las preguntas falladas y otorga las insignias
 * que correspondan y aun no tenga la sesion (evento insignia_obtenida + insignia_obtenida), aunque la
 * ronda no se haya superado.
 * Lanza ErrorDatos 'sin_sesion_activa' si no hay sesion activa y 'uuid_invalido' si el UUID
 * generado no es v4 (en ambos casos no se guarda nada).
 */
export function registrarRonda(
  db: BaseDatos,
  entrada: EntradaRonda,
  dependencias: Dependencias,
): Promise<ResultadoRonda> {
  const codigo = normalizarCodigo(entrada.codigo_estacion);
  const coherente = rondaCoherente(entrada);
  const falladas = normalizarFalladas(entrada.falladas) ?? [];

  const registro = db.transaccion<ResultadoRonda>(async (tx) => {
    const sesion = await sesionActiva(tx);
    if (sesion === null) {
      throw new ErrorDatos('sin_sesion_activa', 'No hay una sesion activa');
    }
    if (codigo === null || !coherente) {
      return { estado: 'invalida' };
    }
    // RN01: la estacion debe ser de la version de la sesion y tener desafio.
    const estacion = await tx.primero<{ id_estacion: number; visitada: number }>(
      `SELECT e.id_estacion,
              EXISTS (SELECT 1 FROM visita_estacion v
                       WHERE v.id_estacion = e.id_estacion AND v.uuid_sesion = ?) AS visitada
         FROM estacion e
        WHERE e.id_version = ? AND e.codigo = ?
          AND EXISTS (SELECT 1 FROM desafio d WHERE d.id_estacion = e.id_estacion)`,
      [sesion.uuid_sesion, sesion.id_version, codigo],
    );
    if (estacion === null) {
      return { estado: 'invalida' };
    }
    if (estacion.visitada !== 1) {
      return { estado: 'estacion_no_visitada' };
    }
    const previa = await tx.primero<{ superadas: number; mejores: number | null }>(
      `SELECT COUNT(*) AS superadas, MAX(plumas) AS mejores FROM ronda_quiz
        WHERE uuid_sesion = ? AND id_estacion = ? AND superada = 1`,
      [sesion.uuid_sesion, estacion.id_estacion],
    );
    const yaCompletada = (previa?.superadas ?? 0) > 0;

    const id = dependencias.generarUuid();
    if (!esUuidV4(id)) {
      throw new ErrorDatos('uuid_invalido', 'El UUID de la ronda no es un UUID v4');
    }
    const ocurridoEn = dependencias.ahora();
    await tx.ejecutar(
      `INSERT INTO ronda_quiz
         (id, uuid_sesion, id_estacion, modo, cantidad, aciertos, errores, gotas_restantes, plumas,
          superada, mejor_racha, ocurrido_en)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        sesion.uuid_sesion,
        estacion.id_estacion,
        entrada.modo,
        entrada.cantidad,
        entrada.aciertos,
        entrada.errores,
        entrada.gotas_restantes,
        entrada.plumas,
        entrada.superada ? 1 : 0,
        entrada.mejor_racha,
        ocurridoEn,
      ],
    );
    await sumarFalladas(tx, sesion.uuid_sesion, falladas);
    const completadaAhora = entrada.superada && !yaCompletada;
    // Se evalua tras toda ronda: una ronda perdida puede cumplir `racha_maxima` (version 105).
    const insigniasNuevas = await otorgarInsigniasNuevas(tx, sesion, ocurridoEn, dependencias);
    const anteriores = aPlumas(previa?.mejores);
    const mejoresPlumas =
      entrada.superada && entrada.plumas > anteriores ? entrada.plumas : anteriores;
    return { estado: 'registrada', completadaAhora, mejoresPlumas, insigniasNuevas };
  });
  // Fuera de la transaccion, ya confirmada: solo las insignias agregan eventos a la cola (la ronda no).
  return registro.then((resultado) => {
    if (resultado.estado === 'registrada' && resultado.insigniasNuevas.length > 0) {
      avisarEventoRegistrado(dependencias);
    }
    if (resultado.estado === 'registrada') avisarAvanceRegistrado(dependencias);
    return resultado;
  });
}

/** Rondas de la sesion en orden de ocurrencia (historial local; pruebas y pantallas). */
export interface RondaRegistrada {
  id: string;
  id_estacion: number;
  codigo_estacion: string;
  modo: ModoRonda;
  cantidad: CantidadRonda;
  aciertos: number;
  errores: number;
  gotas_restantes: number;
  plumas: Plumas;
  superada: boolean;
  mejor_racha: number;
  ocurrido_en: string;
}

export async function rondasDeSesion(
  ejecutor: Ejecutor,
  uuidSesion: string,
): Promise<RondaRegistrada[]> {
  const filas = await ejecutor.consultar<Omit<RondaRegistrada, 'superada'> & { superada: number }>(
    `SELECT q.id, q.id_estacion, e.codigo AS codigo_estacion, q.modo, q.cantidad, q.aciertos,
            q.errores, q.gotas_restantes, q.plumas, q.superada, q.mejor_racha, q.ocurrido_en
       FROM ronda_quiz q JOIN estacion e ON e.id_estacion = q.id_estacion
      WHERE q.uuid_sesion = ?
      ORDER BY q.ocurrido_en, q.rowid`,
    [uuidSesion],
  );
  return filas.map((fila) => ({ ...fila, superada: fila.superada === 1 }));
}
