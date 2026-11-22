// Espera creciente entre reintentos de envio (Informe 2, cliente de sincronizacion). Logica pura.

export const ESPERA_INICIAL_MS = 5_000;
export const ESPERA_MAXIMA_MS = 5 * 60_000;

/**
 * Espera antes del siguiente reintento tras `fallosSeguidos` fallos transitorios consecutivos
 * (red caida, tiempo agotado, 5xx): 5 s, 10 s, 20 s, 40 s... hasta 5 min. Con 0 fallos, 0.
 * El contador se reinicia tras un envio correcto.
 */
export function esperaReintento(fallosSeguidos: number): number {
  if (!Number.isFinite(fallosSeguidos) || fallosSeguidos < 1) {
    return 0;
  }
  // Se acota el exponente para no desbordar con contadores grandes.
  const exponente = Math.min(Math.floor(fallosSeguidos) - 1, 20);
  return Math.min(ESPERA_INICIAL_MS * 2 ** exponente, ESPERA_MAXIMA_MS);
}
