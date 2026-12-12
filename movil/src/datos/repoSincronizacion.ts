// Lecturas y escrituras de la cola para el cliente de sincronizacion (src/sincronizacion).
// Reglas:
//   - Solo se envian eventos de sesiones con consentimiento 'aceptado' (RN09).
//   - Lotes de hasta 200 eventos 'pendiente' por sesion, en orden de ocurrencia.
//   - La respuesta del servidor se aplica en UNA transaccion: aceptado -> 'confirmado',
//     rechazado -> 'rechazado' con su motivo. Solo se tocan eventos 'pendiente' del lote: los
//     'confirmado' y 'rechazado' nunca cambian, y NUNCA se borra un evento (06_flujo_trabajo.md).
import type { BaseDatos, Ejecutor } from './baseDatos';
import type { FilaEvento } from './eventos';

export const MAXIMO_LOTE = 200;
const LARGO_MOTIVO = 200;
export const CLAVE_ULTIMO_ENVIO = 'sincronizacion.ultimo_envio_correcto';

export interface SesionPorEnviar {
  uuid_sesion: string;
  /** Numero de la version de contenido de la sesion (RN01). */
  numero_version: number;
  version_aviso: string | null;
  /** null = aun no registrada en el servidor. */
  registrada_en: string | null;
}

/** Sesiones con consentimiento y al menos un evento pendiente, de la mas antigua a la mas nueva. */
export function sesionesPorEnviar(ejecutor: Ejecutor): Promise<SesionPorEnviar[]> {
  return ejecutor.consultar<SesionPorEnviar>(
    `SELECT s.uuid_sesion, v.numero AS numero_version, s.version_aviso, s.registrada_en
       FROM sesion s JOIN version_recorrido v ON v.id_version = s.id_version
      WHERE s.consentimiento = 'aceptado'
        AND EXISTS (SELECT 1 FROM evento e
                     WHERE e.uuid_sesion = s.uuid_sesion AND e.estado = 'pendiente')
      ORDER BY s.creada_en, s.rowid`,
  );
}

/** true si la sesion sigue con consentimiento aceptado (puede revocarse a mitad de un envio). */
export async function consentimientoAceptado(
  ejecutor: Ejecutor,
  uuidSesion: string,
): Promise<boolean> {
  const fila = await ejecutor.primero<{ consentimiento: string | null }>(
    'SELECT consentimiento FROM sesion WHERE uuid_sesion = ?',
    [uuidSesion],
  );
  return fila?.consentimiento === 'aceptado';
}

/** Persiste la posibilidad de envío antes de llamar al transporte del registro. */
export async function marcarRegistroDespachado(db: BaseDatos, uuidSesion: string): Promise<void> {
  await db.ejecutar(
    `INSERT OR IGNORE INTO registro_sesion_despachado (uuid_sesion)
     SELECT uuid_sesion FROM sesion WHERE uuid_sesion = ?`,
    [uuidSesion],
  );
}

/** Marca (hora) o desmarca (null) la sesión como registrada en el servidor. */
export function marcarSesionRegistrada(
  db: BaseDatos,
  uuidSesion: string,
  cuando: string | null,
): Promise<void> {
  return db.transaccion(async (tx) => {
    const { cambios } = await tx.ejecutar(
      'UPDATE sesion SET registrada_en = ? WHERE uuid_sesion = ?',
      [cuando, uuidSesion],
    );
    if (cambios === 0 && cuando !== null) {
      // El registro respondió dentro del plazo, mientras se borraba la visita local.
      await tx.ejecutar(
        "UPDATE borrado_pendiente SET registrada_en = ? WHERE uuid_sesion = ? AND fase = 'pendiente'",
        [cuando, uuidSesion],
      );
    }
  });
}

/** Hasta `limite` eventos pendientes de la sesion, en orden de ocurrencia. */
export function lotePendiente(
  ejecutor: Ejecutor,
  uuidSesion: string,
  limite: number = MAXIMO_LOTE,
): Promise<FilaEvento[]> {
  return ejecutor.consultar<FilaEvento>(
    `SELECT uuid_evento, uuid_sesion, tipo, carga, ocurrido_en, estado, intentos, motivo_rechazo
       FROM evento
      WHERE uuid_sesion = ? AND estado = 'pendiente'
      ORDER BY ocurrido_en, rowid
      LIMIT ?`,
    [uuidSesion, Math.max(1, Math.min(limite, MAXIMO_LOTE))],
  );
}

export interface RechazoEvento {
  uuid: string | null;
  motivo: string;
}

export interface ResultadoAplicado {
  confirmados: number;
  rechazados: number;
  /** Eventos del lote que el servidor no menciono: siguen pendientes. */
  sinRespuesta: number;
}

const normalizar = (uuid: string) => uuid.toLowerCase();

const recortar = (motivo: string) =>
  motivo.length <= LARGO_MOTIVO ? motivo : `${motivo.slice(0, LARGO_MOTIVO - 1)}…`;

/**
 * Aplica la respuesta de POST /eventos en UNA transaccion. Cada evento del lote suma un intento;
 * los aceptados pasan a 'confirmado', los rechazados a 'rechazado' con su motivo y el resto sigue
 * 'pendiente'. UUID de la respuesta que no son del lote se ignoran. Si `envioCorrecto` viene, se
 * guarda como hora del ultimo envio correcto en la misma transaccion.
 */
export function aplicarResultadoLote(
  db: BaseDatos,
  uuidsLote: readonly string[],
  respuesta: { aceptados: readonly string[]; rechazados: readonly RechazoEvento[] },
  envioCorrecto: string | null,
): Promise<ResultadoAplicado> {
  const aceptados = new Set(respuesta.aceptados.map(normalizar));
  const motivos = new Map<string, string>();
  for (const rechazo of respuesta.rechazados) {
    if (rechazo.uuid !== null) motivos.set(normalizar(rechazo.uuid), rechazo.motivo);
  }
  return db.transaccion(async (tx) => {
    const resultado: ResultadoAplicado = { confirmados: 0, rechazados: 0, sinRespuesta: 0 };
    for (const uuid of uuidsLote) {
      const clave = normalizar(uuid);
      if (aceptados.has(clave)) {
        const { cambios } = await tx.ejecutar(
          `UPDATE evento SET estado = 'confirmado', motivo_rechazo = NULL, intentos = intentos + 1
            WHERE uuid_evento = ? AND estado = 'pendiente'`,
          [uuid],
        );
        resultado.confirmados += cambios;
      } else if (motivos.has(clave)) {
        const { cambios } = await tx.ejecutar(
          `UPDATE evento SET estado = 'rechazado', motivo_rechazo = ?, intentos = intentos + 1
            WHERE uuid_evento = ? AND estado = 'pendiente'`,
          [recortar(motivos.get(clave) ?? 'Rechazado.'), uuid],
        );
        resultado.rechazados += cambios;
      } else {
        await tx.ejecutar(
          `UPDATE evento SET intentos = intentos + 1 WHERE uuid_evento = ? AND estado = 'pendiente'`,
          [uuid],
        );
        resultado.sinRespuesta += 1;
      }
    }
    if (envioCorrecto !== null) {
      await tx.ejecutar('INSERT OR REPLACE INTO ajuste (clave, valor) VALUES (?, ?)', [
        CLAVE_ULTIMO_ENVIO,
        envioCorrecto,
      ]);
    }
    return resultado;
  });
}

/** Suma un intento a los eventos pendientes del lote (envio fallido, sin respuesta util). */
export function sumarIntento(db: BaseDatos, uuidsLote: readonly string[]): Promise<void> {
  return db.transaccion(async (tx) => {
    for (const uuid of uuidsLote) {
      await tx.ejecutar(
        `UPDATE evento SET intentos = intentos + 1 WHERE uuid_evento = ? AND estado = 'pendiente'`,
        [uuid],
      );
    }
  });
}

export interface ResumenCola {
  /** Sesion de referencia: la activa o, si no hay, la mas reciente. null si no hay sesiones. */
  uuid_sesion: string | null;
  consentimiento: 'aceptado' | 'rechazado' | null;
  pendientes: number;
  confirmados: number;
  rechazados: number;
  ultimoEnvioCorrecto: string | null;
}

/** Contadores de la cola de la sesion de referencia y hora del ultimo envio correcto. */
export async function resumenCola(ejecutor: Ejecutor): Promise<ResumenCola> {
  const sesion = await ejecutor.primero<{
    uuid_sesion: string;
    consentimiento: 'aceptado' | 'rechazado' | null;
  }>(
    `SELECT uuid_sesion, consentimiento FROM sesion
      ORDER BY (cerrada_en IS NULL) DESC, creada_en DESC, rowid DESC LIMIT 1`,
  );
  const ultimo = await ejecutor.primero<{ valor: string }>(
    'SELECT valor FROM ajuste WHERE clave = ?',
    [CLAVE_ULTIMO_ENVIO],
  );
  const conteos = { pendiente: 0, confirmado: 0, rechazado: 0 };
  if (sesion !== null) {
    const filas = await ejecutor.consultar<{ estado: keyof typeof conteos; n: number }>(
      'SELECT estado, COUNT(*) AS n FROM evento WHERE uuid_sesion = ? GROUP BY estado',
      [sesion.uuid_sesion],
    );
    for (const fila of filas) conteos[fila.estado] = fila.n;
  }
  return {
    uuid_sesion: sesion?.uuid_sesion ?? null,
    consentimiento: sesion?.consentimiento ?? null,
    pendientes: conteos.pendiente,
    confirmados: conteos.confirmado,
    rechazados: conteos.rechazado,
    ultimoEnvioCorrecto: ultimo?.valor ?? null,
  };
}

export interface ResumenPendientesReinicio {
  /** Total de eventos pendientes en TODAS las sesiones locales (activas y cerradas). */
  totalPendientes: number;
  /** Eventos pendientes en sesiones con consentimiento aceptado (sincronizables). */
  pendientesConConsentimiento: number;
}

/**
 * Cuenta los eventos pendientes de todas las sesiones locales para el aviso previo al reinicio
 * (HU20, CU-12 paso 5 / 5a), distinguiendo los que pertenecen a sesiones con consentimiento
 * aceptado (RN09).
 */
export async function resumenPendientesReinicio(
  ejecutor: Ejecutor,
): Promise<ResumenPendientesReinicio> {
  const fila = await ejecutor.primero<{
    total_pendientes: number;
    pendientes_con_consentimiento: number;
  }>(
    `SELECT COUNT(*) AS total_pendientes,
            COALESCE(SUM(CASE WHEN s.consentimiento = 'aceptado' THEN 1 ELSE 0 END), 0)
              AS pendientes_con_consentimiento
       FROM evento e
       JOIN sesion s ON s.uuid_sesion = e.uuid_sesion
      WHERE e.estado = 'pendiente'`,
  );
  return {
    totalPendientes: fila?.total_pendientes ?? 0,
    pendientesConConsentimiento: fila?.pendientes_con_consentimiento ?? 0,
  };
}
