// Calculos de progreso del pasaporte (RN03, con la regla de rondas del 19/12/2026). Logica pura, sin SQLite.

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
  /** La sesion supero al menos una ronda de quiz de esta estacion (tabla ronda_quiz). */
  rondaSuperada: boolean;
}

/**
 * Estacion completada (decision del usuario del 19/12/2026, reemplaza la redaccion de RN03 del
 * Informe 1): contenido mostrado (visitada) y, si tiene desafio, al menos una ronda de quiz de la
 * estacion superada. Responder solo el desafio oficial ya no basta. Sin desafio (EST-08) basta la visita.
 */
export function estacionCompletada(situacion: SituacionEstacion): boolean {
  if (!situacion.visitada) {
    return false;
  }
  return !situacion.tieneDesafio || situacion.rondaSuperada;
}

/** Estado de una estacion para el mapa y la ficha. Nunca se muestra solo por color (RNF06). */
export type EstadoVisita = 'pendiente' | 'visitada' | 'completada';

/** pendiente = sin visita; visitada = con visita pero sin ronda superada; completada = ver arriba. */
export function estadoVisita(situacion: SituacionEstacion): EstadoVisita {
  if (!situacion.visitada) {
    return 'pendiente';
  }
  return estacionCompletada(situacion) ? 'completada' : 'visitada';
}

/**
 * Estado de un sello del pasaporte (HU09): el estado guardado de la estacion o, si es la pendiente
 * sugerida («siguiente», la pendiente de menor `orden`), 'siguiente'. «Siguiente» no se guarda: es una
 * sugerencia, el orden del recorrido es libre.
 */
export type EstadoSello = EstadoVisita | 'siguiente';

/** Solo una pendiente puede ser 'siguiente'; una estacion con visita conserva su estado (RN03). */
export function estadoSello(estado: EstadoVisita, esSiguiente: boolean): EstadoSello {
  return estado === 'pendiente' && esSiguiente ? 'siguiente' : estado;
}

export function contarCompletadas(situaciones: readonly SituacionEstacion[]): number {
  return situaciones.filter(estacionCompletada).length;
}
