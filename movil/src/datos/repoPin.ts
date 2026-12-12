// Persistencia local del PIN de reinicio del centro y su estado de bloqueo (HU20, CU-12, CP-19).
// Tabla de fila unica `configuracion_local` (migracion 009). Nunca guarda ni registra el PIN en
// claro; las funciones de consulta y verificacion tampoco exponen el hash ni la sal a la interfaz.
import {
  aplicarActualizacionPin,
  ESTADO_PIN_VACIO,
  evaluarBloqueoPin,
  evaluarIntentoPin,
  MAXIMO_INTENTOS_PIN,
  tienePinConfigurado,
  type ConfiguracionCentroRemota,
  type EstadoPinLocal,
  type FuncionSha256Hex,
} from '@/dominio/pin';

import type { BaseDatos, Ejecutor } from './baseDatos';

export interface DependenciasVerificacionPin {
  sha256Hex: FuncionSha256Hex;
  ahora: () => string;
}

export interface EstadoConsultaPin {
  configurado: boolean;
  bloqueado: boolean;
  restanteMs: number;
  bloqueadoHasta: string | null;
  intentosFallidos: number;
  intentosRestantes: number;
}

export interface ResultadoGuardadoPin {
  cambiado: boolean;
  bloqueoConservado: boolean;
}

export type ResultadoVerificacionPin =
  | { estado: 'sin_pin' }
  | { estado: 'valido' }
  | { estado: 'incorrecto'; intentosFallidos: number; intentosRestantes: number }
  | {
      estado: 'bloqueado';
      recienBloqueado: boolean;
      reprogramado: boolean;
      restanteMs: number;
      bloqueadoHasta: string | null;
    };

/** Lee la fila unica de `configuracion_local`, o el estado vacio si aun no existe fila. */
export async function leerConfiguracionLocal(ejecutor: Ejecutor): Promise<EstadoPinLocal> {
  const fila = await ejecutor.primero<EstadoPinLocal>(
    `SELECT pin_reinicio_hash, pin_sal, intentos_fallidos, bloqueado_hasta, bloqueado_desde
       FROM configuracion_local
      WHERE id = 1`,
  );
  return fila ?? { ...ESTADO_PIN_VACIO };
}

async function escribirConfiguracionLocal(tx: Ejecutor, estado: EstadoPinLocal): Promise<void> {
  await tx.ejecutar(
    `INSERT OR REPLACE INTO configuracion_local
       (id, pin_reinicio_hash, pin_sal, intentos_fallidos, bloqueado_hasta, bloqueado_desde)
     VALUES (1, ?, ?, ?, ?, ?)`,
    [
      estado.pin_reinicio_hash,
      estado.pin_sal,
      estado.intentos_fallidos,
      estado.bloqueado_hasta,
      estado.bloqueado_desde,
    ],
  );
}

/**
 * Consulta si hay PIN configurado y si existe bloqueo vigente, sin evaluar ningun PIN.
 * Si el bloqueo vencio lo limpia (contador a 0); si el reloj retrocedio o una fecha es ilegible,
 * reprograma y persiste 5 minutos completos desde `ahora`.
 */
export function consultarEstadoPin(db: BaseDatos, ahora: () => string): Promise<EstadoConsultaPin> {
  return db.transaccion(async (tx) => {
    const actual = await leerConfiguracionLocal(tx);
    const bloqueo = evaluarBloqueoPin(actual, ahora());
    if ((bloqueo.bloqueado && bloqueo.reprogramado) || (!bloqueo.bloqueado && bloqueo.vencido)) {
      await escribirConfiguracionLocal(tx, bloqueo.siguienteEstado);
    }
    const estadoFinal = bloqueo.siguienteEstado;
    return {
      configurado: tienePinConfigurado(estadoFinal),
      bloqueado: bloqueo.bloqueado,
      restanteMs: bloqueo.restanteMs,
      bloqueadoHasta: bloqueo.bloqueado ? bloqueo.bloqueadoHasta : null,
      intentosFallidos: estadoFinal.intentos_fallidos,
      intentosRestantes: bloqueo.bloqueado
        ? 0
        : Math.max(0, MAXIMO_INTENTOS_PIN - estadoFinal.intentos_fallidos),
    };
  });
}

/**
 * Guarda o actualiza el hash y la sal recibidos del servidor dentro de una transaccion.
 * Nunca borra un bloqueo vigente; sin bloqueo, un hash o sal nuevos reinician el contador a 0.
 */
export function guardarPinCentro(
  db: BaseDatos,
  nuevoPin: ConfiguracionCentroRemota,
  ahora: () => string,
): Promise<ResultadoGuardadoPin> {
  return db.transaccion(async (tx) => {
    const actual = await leerConfiguracionLocal(tx);
    const aplicado = aplicarActualizacionPin(actual, nuevoPin, ahora());
    await escribirConfiguracionLocal(tx, aplicado.siguienteEstado);
    return {
      cambiado: aplicado.cambiado,
      bloqueoConservado: aplicado.bloqueoConservado,
    };
  });
}

/**
 * Verifica el PIN ingresado contra `configuracion_local` en una sola transaccion SQLite.
 * Durante un bloqueo vigente no evalua el PIN ni extiende el plazo (salvo reprogramacion por
 * reloj atrasado o fecha ilegible). Si falla SQLite, revierte cualquier cambio.
 */
export function verificarPinLocal(
  db: BaseDatos,
  pin: string,
  deps: DependenciasVerificacionPin,
): Promise<ResultadoVerificacionPin> {
  return db.transaccion(async (tx) => {
    const actual = await leerConfiguracionLocal(tx);
    const resultado = await evaluarIntentoPin(actual, pin, deps.ahora(), deps.sha256Hex);
    if (resultado.persistir) {
      await escribirConfiguracionLocal(tx, resultado.siguienteEstado);
    }
    switch (resultado.estado) {
      case 'sin_pin':
        return { estado: 'sin_pin' };
      case 'valido':
        return { estado: 'valido' };
      case 'incorrecto':
        return {
          estado: 'incorrecto',
          intentosFallidos: resultado.intentosFallidos,
          intentosRestantes: resultado.intentosRestantes,
        };
      case 'bloqueado':
        return {
          estado: 'bloqueado',
          recienBloqueado: resultado.recienBloqueado,
          reprogramado: resultado.reprogramado,
          restanteMs: resultado.restanteMs,
          bloqueadoHasta: resultado.bloqueadoHasta,
        };
    }
  });
}
