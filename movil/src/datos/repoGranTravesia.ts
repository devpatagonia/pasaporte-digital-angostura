// Gran Travesia (Fase B del juego, decision del usuario del 19/12/2026; migracion 013).
//
// Ronda final de 20 preguntas que se desbloquea cuando la sesion supero al menos una ronda en TODAS las
// estaciones con desafio de su version. Igual que las rondas de estacion, es solo local: no genera evento
// propio ni pasa por la cola. En la MISMA transaccion se guarda la travesia, se suman sus preguntas
// falladas y se otorgan las insignias nuevas (evento insignia_obtenida + fila): si algo falla, no queda
// nada. Superarla habilita la insignia `gran_travesia` y el diploma con honores.
// Sin datos personales (RNF09): solo el UUID anonimo de la sesion y numeros del juego.
import { esUuidV4 } from '@/dominio/uuid';

import { avisarAvanceRegistrado } from './avisosAvance';
import { avisarEventoRegistrado } from './avisosCola';
import { ErrorDatos, type BaseDatos, type Ejecutor } from './baseDatos';
import type { Dependencias } from './dependencias';
import { normalizarFalladas, preguntasFalladas, sumarFalladas } from './preguntasFalladas';
import { otorgarInsigniasNuevas, type InsigniaOtorgada } from './repoInsignias';
import { aPlumas, MODOS_RONDA, type ModoRonda, type Plumas } from './repoRondas';
import { sesionActiva } from './repoSesion';

/** Preguntas fijas de la Gran Travesia. */
export const CANTIDAD_GRAN_TRAVESIA = 20;

export interface EntradaGranTravesia {
  modo: ModoRonda;
  aciertos: number;
  errores: number;
  gotas_restantes: number;
  /** Aciertos seguidos maximos: entero 0..20. */
  mejor_racha: number;
  plumas: Plumas;
  superada: boolean;
  /** Codigos PRG-NNN del banco falladas (repetidos cuentan una vez; otro formato => 'invalida'). */
  falladas: readonly string[];
}

export type ResultadoGranTravesia =
  | {
      estado: 'registrada';
      /** Primera Gran Travesia superada de la sesion. */
      superadaAhora: boolean;
      /** Mejores plumas de las travesias superadas de la sesion, contando esta. */
      mejoresPlumas: Plumas;
      /** Insignias otorgadas en la misma transaccion. */
      insigniasNuevas: InsigniaOtorgada[];
    }
  /** Aun falta superar una ronda en alguna estacion con desafio. No se guarda nada. */
  | { estado: 'bloqueada' }
  /** Valores incoherentes. No se guarda nada. */
  | { estado: 'invalida' };

export interface EstadoGranTravesia {
  /** Todas las estaciones con desafio de la version tienen al menos una ronda superada. */
  desbloqueada: boolean;
  /** Estaciones con desafio de la version con al menos una ronda superada. */
  estacionesSuperadas: number;
  /** Estaciones con desafio de la version de la sesion. */
  totalEstaciones: number;
  /** La sesion tiene al menos una Gran Travesia superada. */
  superada: boolean;
  /** Mejores plumas de las travesias superadas (0 si ninguna). */
  mejoresPlumas: Plumas;
}

function esEnteroNoNegativo(valor: unknown): valor is number {
  return typeof valor === 'number' && Number.isSafeInteger(valor) && valor >= 0;
}

/** Coherencia de los valores (sin tocar la base). Mismos invariantes que rondaCoherente, con 20 fijas. */
export function granTravesiaCoherente(entrada: EntradaGranTravesia): boolean {
  const { modo, aciertos, errores, gotas_restantes, mejor_racha, plumas, superada } = entrada;
  if (!(MODOS_RONDA as readonly unknown[]).includes(modo)) return false;
  if (!([0, 1, 2, 3] as readonly unknown[]).includes(plumas)) return false;
  if (typeof superada !== 'boolean') return false;
  if (!esEnteroNoNegativo(aciertos) || !esEnteroNoNegativo(errores)) return false;
  if (!esEnteroNoNegativo(gotas_restantes)) return false;
  if (aciertos + errores > CANTIDAD_GRAN_TRAVESIA) return false;
  if (!esEnteroNoNegativo(mejor_racha) || mejor_racha > CANTIDAD_GRAN_TRAVESIA) return false;
  if (!superada && plumas !== 0) return false;
  if (superada && plumas === 0) return false;
  if (normalizarFalladas(entrada.falladas) === null) return false;
  return true;
}

/** Estado de la Gran Travesia de una sesion en su version (lectura; usar dentro de una transaccion). */
async function estadoGranTravesiaCon(
  ejecutor: Ejecutor,
  uuidSesion: string,
  idVersion: number,
): Promise<EstadoGranTravesia> {
  const fila = await ejecutor.primero<{
    total: number;
    superadas: number;
    travesias: number;
    mejores: number | null;
  }>(
    `SELECT
       (SELECT COUNT(*) FROM estacion e
         WHERE e.id_version = ?
           AND EXISTS (SELECT 1 FROM desafio d WHERE d.id_estacion = e.id_estacion)) AS total,
       (SELECT COUNT(*) FROM estacion e
         WHERE e.id_version = ?
           AND EXISTS (SELECT 1 FROM desafio d WHERE d.id_estacion = e.id_estacion)
           AND EXISTS (SELECT 1 FROM ronda_quiz q
                        WHERE q.id_estacion = e.id_estacion AND q.uuid_sesion = ?
                          AND q.superada = 1)) AS superadas,
       (SELECT COUNT(*) FROM gran_travesia WHERE uuid_sesion = ? AND superada = 1) AS travesias,
       (SELECT MAX(plumas) FROM gran_travesia WHERE uuid_sesion = ? AND superada = 1) AS mejores`,
    [idVersion, idVersion, uuidSesion, uuidSesion, uuidSesion],
  );
  const total = fila?.total ?? 0;
  const superadas = fila?.superadas ?? 0;
  return {
    // Una version sin estaciones con desafio no desbloquea nada.
    desbloqueada: total > 0 && superadas === total,
    estacionesSuperadas: superadas,
    totalEstaciones: total,
    superada: (fila?.travesias ?? 0) > 0,
    mejoresPlumas: aPlumas(fila?.mejores),
  };
}

/**
 * Estado de la Gran Travesia de la sesion `uuidSesion` (activa o cerrada), en la version de esa sesion
 * (RN01). Una sesion inexistente da todo en cero y bloqueada.
 */
export async function estadoGranTravesia(
  ejecutor: Ejecutor,
  uuidSesion: string,
): Promise<EstadoGranTravesia> {
  const sesion = await ejecutor.primero<{ id_version: number }>(
    'SELECT id_version FROM sesion WHERE uuid_sesion = ?',
    [uuidSesion],
  );
  return estadoGranTravesiaCon(ejecutor, uuidSesion, sesion?.id_version ?? -1);
}

/** Igual que estadoEstaciones: recibe la sesion de la app y lee en una transaccion consistente. */
export function estadoGranTravesiaSesion(
  db: BaseDatos,
  sesion: { uuid_sesion: string; id_version: number },
): Promise<EstadoGranTravesia> {
  return db.transaccion((tx) => estadoGranTravesiaCon(tx, sesion.uuid_sesion, sesion.id_version));
}

/** Preguntas falladas de la sesion de la app (codigo -> veces). */
export function preguntasFalladasSesion(
  db: BaseDatos,
  sesion: { uuid_sesion: string },
): Promise<Map<string, number>> {
  return db.transaccion((tx) => preguntasFalladas(tx, sesion.uuid_sesion));
}

/**
 * Registra una Gran Travesia terminada en la sesion activa, en UNA transaccion: valida, exige que este
 * desbloqueada, inserta la fila, suma las preguntas falladas y otorga las insignias nuevas.
 * Lanza ErrorDatos 'sin_sesion_activa' si no hay sesion activa y 'uuid_invalido' si el UUID generado
 * no es v4 (en ambos casos no se guarda nada).
 */
export function registrarGranTravesia(
  db: BaseDatos,
  entrada: EntradaGranTravesia,
  dependencias: Dependencias,
): Promise<ResultadoGranTravesia> {
  const coherente = granTravesiaCoherente(entrada);
  const falladas = normalizarFalladas(entrada.falladas) ?? [];

  const registro = db.transaccion<ResultadoGranTravesia>(async (tx) => {
    const sesion = await sesionActiva(tx);
    if (sesion === null) {
      throw new ErrorDatos('sin_sesion_activa', 'No hay una sesion activa');
    }
    if (!coherente) {
      return { estado: 'invalida' };
    }
    const previo = await estadoGranTravesiaCon(tx, sesion.uuid_sesion, sesion.id_version);
    if (!previo.desbloqueada) {
      return { estado: 'bloqueada' };
    }
    const id = dependencias.generarUuid();
    if (!esUuidV4(id)) {
      throw new ErrorDatos('uuid_invalido', 'El UUID de la Gran Travesia no es un UUID v4');
    }
    const ocurridoEn = dependencias.ahora();
    await tx.ejecutar(
      `INSERT INTO gran_travesia
         (id, uuid_sesion, modo, aciertos, errores, gotas_restantes, mejor_racha, plumas, superada,
          ocurrido_en)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        sesion.uuid_sesion,
        entrada.modo,
        entrada.aciertos,
        entrada.errores,
        entrada.gotas_restantes,
        entrada.mejor_racha,
        entrada.plumas,
        entrada.superada ? 1 : 0,
        ocurridoEn,
      ],
    );
    await sumarFalladas(tx, sesion.uuid_sesion, falladas);
    // Tras toda travesia: `racha_maxima` puede cumplirse aunque no se supere.
    const insigniasNuevas = await otorgarInsigniasNuevas(tx, sesion, ocurridoEn, dependencias);
    const mejoresPlumas =
      entrada.superada && entrada.plumas > previo.mejoresPlumas
        ? entrada.plumas
        : previo.mejoresPlumas;
    return {
      estado: 'registrada',
      superadaAhora: entrada.superada && !previo.superada,
      mejoresPlumas,
      insigniasNuevas,
    };
  });
  // Fuera de la transaccion, ya confirmada: solo las insignias agregan eventos a la cola.
  return registro.then((resultado) => {
    if (resultado.estado === 'registrada' && resultado.insigniasNuevas.length > 0) {
      avisarEventoRegistrado(dependencias);
    }
    if (resultado.estado === 'registrada') avisarAvanceRegistrado(dependencias);
    return resultado;
  });
}

/** Travesias de la sesion en orden de ocurrencia (historial local; pruebas y pantallas). */
export interface GranTravesiaRegistrada {
  id: string;
  modo: ModoRonda;
  aciertos: number;
  errores: number;
  gotas_restantes: number;
  mejor_racha: number;
  plumas: Plumas;
  superada: boolean;
  ocurrido_en: string;
}

export async function granTravesiasDeSesion(
  ejecutor: Ejecutor,
  uuidSesion: string,
): Promise<GranTravesiaRegistrada[]> {
  const filas = await ejecutor.consultar<
    Omit<GranTravesiaRegistrada, 'superada'> & { superada: number }
  >(
    `SELECT id, modo, aciertos, errores, gotas_restantes, mejor_racha, plumas, superada, ocurrido_en
       FROM gran_travesia WHERE uuid_sesion = ?
      ORDER BY ocurrido_en, rowid`,
    [uuidSesion],
  );
  return filas.map((fila) => ({ ...fila, superada: fila.superada === 1 }));
}

export { preguntasFalladas };
