// Calculos de progreso del pasaporte (RN03). Logica pura, sin SQLite.

/** Porcentaje del pasaporte: visitas de la sesion / estaciones de la version x 100, redondeado. */
export function porcentajeAvance(visitadas: number, totalEstaciones: number): number {
  if (!Number.isFinite(visitadas) || !Number.isFinite(totalEstaciones) || totalEstaciones <= 0) {
    return 0;
  }
  const porcentaje = Math.round((visitadas / totalEstaciones) * 100);
  return Math.min(100, Math.max(0, porcentaje));
}

export interface SituacionEstacion {
  visitada: boolean;
  tieneDesafio: boolean;
  desafioRespondido: boolean;
}

/**
 * RN03: estacion completada = contenido mostrado (visitada) y, si tiene desafio,
 * respondido con retroalimentacion. Acertar no es requisito.
 */
export function estacionCompletada(situacion: SituacionEstacion): boolean {
  if (!situacion.visitada) {
    return false;
  }
  return !situacion.tieneDesafio || situacion.desafioRespondido;
}

/** Estado de una estacion para el mapa y la ficha. Nunca se muestra solo por color (RNF06). */
export type EstadoVisita = 'pendiente' | 'visitada' | 'completada';

/** pendiente = sin visita; visitada = con visita pero desafio sin responder; completada = RN03. */
export function estadoVisita(situacion: SituacionEstacion): EstadoVisita {
  if (!situacion.visitada) {
    return 'pendiente';
  }
  return estacionCompletada(situacion) ? 'completada' : 'visitada';
}

export function contarCompletadas(situaciones: readonly SituacionEstacion[]): number {
  return situaciones.filter(estacionCompletada).length;
}
