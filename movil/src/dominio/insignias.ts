// Reglas de insignias (RN07). Logica pura: recibe conteos y devuelve que insignias corresponden.

export const TIPOS_REGLA = [
  'estaciones_visitadas',
  'recorrido_completo',
  'especies_descubiertas',
  'desafios_respondidos',
  // Version 104 del contenido (decision del usuario del 19/12/2026): rondas del desafio.
  'rondas_superadas',
  'plumas_obtenidas',
  // Version 105 (Fase B del juego, 19/12/2026).
  'vuelo_perfecto',
  'racha_maxima',
  'gran_travesia',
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
  /** Estaciones distintas de la version de la sesion con al menos una ronda superada. */
  rondasSuperadas: number;
  /** Suma, por estacion, de las mejores plumas (0 a 3) de sus rondas superadas en la sesion. */
  plumasObtenidas: number;
  /** Estaciones distintas con alguna ronda superada en modo 'experto' con 3 plumas. */
  vueloPerfecto: number;
  /** Maxima `mejor_racha` de la sesion entre rondas y Gran Travesia (superadas o no). */
  rachaMaxima: number;
  /** 1 si la sesion tiene una Gran Travesia superada; si no, 0. */
  granTravesia: number;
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
    case 'rondas_superadas':
      actual = conteos.rondasSuperadas;
      break;
    case 'plumas_obtenidas':
      actual = conteos.plumasObtenidas;
      break;
    case 'vuelo_perfecto':
      actual = conteos.vueloPerfecto;
      break;
    case 'racha_maxima':
      actual = conteos.rachaMaxima;
      break;
    case 'gran_travesia':
      actual = conteos.granTravesia;
      break;
  }
  const cumplida = meta > 0 && actual >= meta;
  return { actual: Math.min(actual, meta), meta, cumplida };
}

/** «1 estación» / «3 estaciones». */
function cantidad(n: number, singular: string, plural: string): string {
  return `${n} ${n === 1 ? singular : plural}`;
}

/**
 * Condicion de una insignia en lenguaje del visitante (HU10, Pasaporte «por obtener»):
 * «Visita 3 estaciones», «Descubre 6 especies», «Responde 4 desafíos» o
 * «Completa el recorrido: visita las 8 estaciones», «Supera las rondas de 4 estaciones» o
 * «Reúne 10 plumas», «Consigue 3 plumas en modo Experto en 1 estación», «Logra 10 aciertos
 * seguidos» o «Supera la Gran Travesía». En `recorrido_completo` se pasa la meta
 * (total de estaciones), que el validador de contenido iguala al umbral.
 */
export function condicionInsignia(regla: Pick<ReglaInsignia, 'tipo_regla' | 'umbral'>): string {
  const n = regla.umbral;
  switch (regla.tipo_regla) {
    case 'estaciones_visitadas':
      return `Visita ${cantidad(n, 'estación', 'estaciones')}`;
    case 'especies_descubiertas':
      return `Descubre ${cantidad(n, 'especie', 'especies')}`;
    case 'desafios_respondidos':
      return `Responde ${cantidad(n, 'desafío', 'desafíos')}`;
    case 'recorrido_completo':
      return n === 1
        ? 'Completa el recorrido: visita su estación'
        : `Completa el recorrido: visita las ${n} estaciones`;
    case 'rondas_superadas':
      return n === 1 ? 'Supera la ronda de 1 estación' : `Supera las rondas de ${n} estaciones`;
    case 'plumas_obtenidas':
      return `Reúne ${cantidad(n, 'pluma', 'plumas')}`;
    case 'vuelo_perfecto':
      return `Consigue 3 plumas en modo Experto en ${cantidad(n, 'estación', 'estaciones')}`;
    case 'racha_maxima':
      return n === 1 ? 'Logra 1 acierto seguido' : `Logra ${n} aciertos seguidos`;
    case 'gran_travesia':
      return 'Supera la Gran Travesía';
  }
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
