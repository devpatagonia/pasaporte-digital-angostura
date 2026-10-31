// Reglas de insignias (RN07). Logica pura: recibe conteos y devuelve que insignias corresponden.

export const TIPOS_REGLA = [
  'estaciones_visitadas',
  'recorrido_completo',
  'especies_descubiertas',
  'desafios_respondidos',
] as const;

export type TipoRegla = (typeof TIPOS_REGLA)[number];

export function esTipoRegla(valor: unknown): valor is TipoRegla {
  return typeof valor === 'string' && (TIPOS_REGLA as readonly string[]).includes(valor);
}

export interface ReglaInsignia {
  id_insignia: number;
  tipo_regla: TipoRegla;
  umbral: number;
}

/** Conteos de la sesion activa (ver 02_datos_locales.md, "Progreso de insignias"). */
export interface ConteosProgreso {
  estacionesVisitadas: number;
  totalEstaciones: number;
  especiesDescubiertas: number;
  /** Desafios distintos con al menos una respuesta. */
  desafiosRespondidos: number;
}

export interface ProgresoRegla {
  actual: number;
  meta: number;
  cumplida: boolean;
}

/**
 * Avance de una regla. En `recorrido_completo` la meta es el total de estaciones de la version
 * (el validador de contenido exige umbral = total de estaciones).
 */
export function progresoRegla(regla: ReglaInsignia, conteos: ConteosProgreso): ProgresoRegla {
  let actual: number;
  let meta = regla.umbral;
  switch (regla.tipo_regla) {
    case 'estaciones_visitadas':
      actual = conteos.estacionesVisitadas;
      break;
    case 'recorrido_completo':
      actual = conteos.estacionesVisitadas;
      meta = conteos.totalEstaciones;
      break;
    case 'especies_descubiertas':
      actual = conteos.especiesDescubiertas;
      break;
    case 'desafios_respondidos':
      actual = conteos.desafiosRespondidos;
      break;
  }
  const cumplida = meta > 0 && actual >= meta;
  return { actual: Math.min(actual, meta), meta, cumplida };
}

export function cumpleRegla(regla: ReglaInsignia, conteos: ConteosProgreso): boolean {
  return progresoRegla(regla, conteos).cumplida;
}

/**
 * Insignias que corresponde otorgar ahora: cumplen su regla y aun no estan obtenidas.
 * Se devuelven ordenadas por id para que el orden de los eventos sea determinista.
 */
export function insigniasPorOtorgar<T extends ReglaInsignia>(
  reglas: readonly T[],
  conteos: ConteosProgreso,
  idsObtenidas: ReadonlySet<number> | readonly number[],
): T[] {
  const obtenidas = new Set(idsObtenidas);
  return reglas
    .filter((regla) => !obtenidas.has(regla.id_insignia) && cumpleRegla(regla, conteos))
    .sort((a, b) => a.id_insignia - b.id_insignia);
}
