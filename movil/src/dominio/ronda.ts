// Ronda del desafío de la estación («Travesía del Biobío», 19/12/2026): motor de juego puro, sin E/S.
// - Gotas (vidas): responder mal resta una gota; sin gotas la ronda termina sin superarse.
// - Modos: Explorador (5 gotas, empieza en fácil), Guardaparques (3, medio), Experto (2, difícil).
// - Curva adaptativa: dos aciertos seguidos suben un nivel; un error lo baja.
// - Corriente: 3 aciertos seguidos devuelven una gota (sin pasar del máximo).
// - Repaso: una pregunta del banco fallada vuelve una vez, tres preguntas después, con las opciones en otro
//   orden; acertarla devuelve media gota.
// - Plumas (1–3) al superar la ronda: 1 por superarla, +1 con la mitad o más de las gotas, +1 sin errores.
// La pregunta 1 es siempre el desafío oficial de la estación (la guarda la pantalla con responderDesafio, RN05).
// Las gotas se cuentan en medias (2 medias = 1 gota) para poder devolver media gota sin decimales.
import {
  armarQuiz,
  DIFICULTADES,
  mezclar,
  type Aleatorio,
  type Dificultad,
  type PreguntaBanco,
  type PreguntaQuiz,
} from './quiz';

export type ModoRonda = 'explorador' | 'guardaparques' | 'experto';
export const MODOS_RONDA: readonly ModoRonda[] = ['explorador', 'guardaparques', 'experto'];

export interface ConfigModo {
  nombre: string;
  gotas: number;
  nivelInicial: Dificultad;
  descripcion: string;
}

export const CONFIG_MODOS: Readonly<Record<ModoRonda, ConfigModo>> = {
  explorador: {
    nombre: 'Explorador',
    gotas: 5,
    nivelInicial: 'facil',
    descripcion: '5 gotas · empieza con preguntas fáciles',
  },
  guardaparques: {
    nombre: 'Guardaparques',
    gotas: 3,
    nivelInicial: 'medio',
    descripcion: '3 gotas · empieza con preguntas medias',
  },
  experto: {
    nombre: 'Experto',
    gotas: 2,
    nivelInicial: 'dificil',
    descripcion: '2 gotas · empieza con preguntas difíciles',
  },
};

export const CANTIDADES_RONDA = [5, 10, 15, 20] as const;
export type CantidadRonda = (typeof CANTIDADES_RONDA)[number];
/** Aciertos seguidos que devuelven una gota. */
export const RACHA_CORRIENTE = 3;
/** Aciertos seguidos en un nivel para subir al siguiente. */
export const ACIERTOS_PARA_SUBIR = 2;
/** Cuántas preguntas después vuelve una pregunta fallada. */
export const DISTANCIA_REPASO = 3;
export const CODIGO_DESAFIO_OFICIAL = 'DESAFIO';

export type Plumas = 0 | 1 | 2 | 3;

/** Pregunta de la ronda: la del quiz más su nivel y si es un repaso. */
export interface PreguntaRonda extends PreguntaQuiz {
  /** null en el desafío oficial (no tiene dificultad). */
  nivel: Dificultad | null;
  repaso: boolean;
}

interface RepasoPendiente {
  pregunta: PreguntaBanco;
  /** Número de pregunta (1..cantidad) desde el que puede volver. */
  desde: number;
}

export interface EstadoRonda {
  modo: ModoRonda;
  cantidad: number;
  /** Gotas en medias (2 = una gota). */
  medias: number;
  mediasMaximas: number;
  nivel: Dificultad;
  /** Aciertos seguidos en el nivel actual (para la curva). */
  seguidasNivel: number;
  /** Aciertos seguidos (corriente). */
  racha: number;
  mejorRacha: number;
  aciertos: number;
  errores: number;
  /** 1..cantidad: número de la pregunta actual. */
  numero: number;
  pregunta: PreguntaRonda;
  /** Códigos del banco ya mostrados en esta ronda. */
  usadas: string[];
  repasos: RepasoPendiente[];
  /** Códigos que ya tuvieron su repaso (vuelven una sola vez). */
  repasadas: string[];
  /** Preguntas falladas (para «Lo que aprendiste»), sin repetir. */
  falladas: PreguntaRonda[];
  /** null mientras se juega; 'superada' al responder la última con gotas; 'sin_gotas' al quedarse sin gotas. */
  final: 'superada' | 'sin_gotas' | null;
  /** Tras quedarse sin gotas, el visitante sigue como práctica: no hay gotas ni plumas. */
  practica: boolean;
}

/** Lo que pasó con la última respuesta, para mostrarlo con texto (RNF06). */
export interface EfectoRespuesta {
  correcta: boolean;
  gotaPerdida: boolean;
  /** La corriente devolvió una gota. */
  gotaPorCorriente: boolean;
  /** Repaso acertado: media gota. */
  mediaGotaPorRepaso: boolean;
  nivelAnterior: Dificultad;
  nivelNuevo: Dificultad;
}

export interface ResumenRonda {
  superada: boolean;
  plumas: Plumas;
  aciertos: number;
  errores: number;
  /** Gotas enteras que quedaron (redondeo hacia abajo). */
  gotasRestantes: number;
  mejorRacha: number;
}

/** Preguntas posibles en una ronda: el desafío oficial más las del banco de la estación. */
export function maximoPreguntasRonda(bancoEstacion: readonly PreguntaBanco[]): number {
  return 1 + bancoEstacion.length;
}

export function cantidadesDisponiblesRonda(maximo: number): CantidadRonda[] {
  return CANTIDADES_RONDA.filter((c) => c <= maximo);
}

/** La elegida si alcanza; si no, la mayor que alcanza; si ninguna alcanza, la menor (la ronda será más corta). */
export function ajustarCantidadRonda(cantidad: number, maximo: number): CantidadRonda {
  const posibles = cantidadesDisponiblesRonda(maximo);
  if ((posibles as readonly number[]).includes(cantidad)) return cantidad as CantidadRonda;
  return posibles[posibles.length - 1] ?? CANTIDADES_RONDA[0];
}

const indiceNivel = (n: Dificultad) => DIFICULTADES.indexOf(n);
const nivelEn = (i: number): Dificultad =>
  DIFICULTADES[Math.min(DIFICULTADES.length - 1, Math.max(0, i))];

function aPreguntaRonda(p: PreguntaBanco, repaso: boolean, aleatorio: Aleatorio): PreguntaRonda {
  const [armada] = armarQuiz([p], 1, { aleatorio });
  return { ...armada, nivel: p.dificultad, repaso };
}

/** Siguiente pregunta nueva del banco: en el nivel pedido o en el más cercano; primero las no recientes. */
function elegirDelBanco(
  banco: readonly PreguntaBanco[],
  nivel: Dificultad,
  usadas: readonly string[],
  recientes: ReadonlySet<string>,
  aleatorio: Aleatorio,
): PreguntaBanco | null {
  const libres = banco.filter((p) => !usadas.includes(p.codigo));
  if (libres.length === 0) return null;
  const distancia = (p: PreguntaBanco) => Math.abs(indiceNivel(p.dificultad) - indiceNivel(nivel));
  const menor = Math.min(...libres.map(distancia));
  const cercanas = libres.filter((p) => distancia(p) === menor);
  const nuevas = cercanas.filter((p) => !recientes.has(p.codigo));
  const grupo = nuevas.length > 0 ? nuevas : cercanas;
  return mezclar(grupo, aleatorio)[0] ?? null;
}

export function iniciarRonda(
  oficial: PreguntaQuiz,
  modo: ModoRonda,
  cantidad: number,
): EstadoRonda {
  const config = CONFIG_MODOS[modo];
  return {
    modo,
    cantidad: Math.max(1, cantidad),
    medias: config.gotas * 2,
    mediasMaximas: config.gotas * 2,
    nivel: config.nivelInicial,
    seguidasNivel: 0,
    racha: 0,
    mejorRacha: 0,
    aciertos: 0,
    errores: 0,
    numero: 1,
    pregunta: { ...oficial, codigo: CODIGO_DESAFIO_OFICIAL, nivel: null, repaso: false },
    usadas: [],
    repasos: [],
    repasadas: [],
    falladas: [],
    final: null,
    practica: false,
  };
}

/** Aplica la respuesta (índice de la opción tocada) a la pregunta actual. */
export function responderRonda(
  estado: EstadoRonda,
  indice: number,
): { estado: EstadoRonda; efecto: EfectoRespuesta } {
  const correcta = indice === estado.pregunta.correcta;
  const nivelAnterior = estado.nivel;
  let { medias, nivel, seguidasNivel, racha } = estado;
  let gotaPerdida = false;
  let gotaPorCorriente = false;
  let mediaGotaPorRepaso = false;
  const repasos = [...estado.repasos];
  const falladas = [...estado.falladas];
  const enJuego = !estado.practica;

  if (correcta) {
    racha += 1;
    seguidasNivel += 1;
    if (seguidasNivel >= ACIERTOS_PARA_SUBIR && indiceNivel(nivel) < DIFICULTADES.length - 1) {
      nivel = nivelEn(indiceNivel(nivel) + 1);
      seguidasNivel = 0;
    }
    if (enJuego && racha % RACHA_CORRIENTE === 0 && medias < estado.mediasMaximas) {
      medias = Math.min(estado.mediasMaximas, medias + 2);
      gotaPorCorriente = true;
    }
    if (enJuego && estado.pregunta.repaso && !gotaPorCorriente && medias < estado.mediasMaximas) {
      medias += 1;
      mediaGotaPorRepaso = true;
    }
  } else {
    racha = 0;
    seguidasNivel = 0;
    if (indiceNivel(nivel) > 0) nivel = nivelEn(indiceNivel(nivel) - 1);
    if (enJuego) {
      medias = Math.max(0, medias - 2);
      gotaPerdida = true;
    }
    if (!falladas.some((f) => f.codigo === estado.pregunta.codigo)) falladas.push(estado.pregunta);
  }

  const nuevo: EstadoRonda = {
    ...estado,
    medias,
    nivel,
    seguidasNivel,
    racha,
    mejorRacha: Math.max(estado.mejorRacha, racha),
    aciertos: estado.aciertos + (correcta ? 1 : 0),
    errores: estado.errores + (correcta ? 0 : 1),
    repasos,
    falladas,
  };
  if (enJuego && medias <= 0) nuevo.final = 'sin_gotas';
  else if (enJuego && estado.numero >= estado.cantidad) nuevo.final = 'superada';
  return {
    estado: nuevo,
    efecto: {
      correcta,
      gotaPerdida,
      gotaPorCorriente,
      mediaGotaPorRepaso,
      nivelAnterior,
      nivelNuevo: nivel,
    },
  };
}

/**
 * Agenda el repaso de la pregunta actual si se falló (solo preguntas del banco, una vez). Va aparte de
 * `responderRonda` porque necesita la pregunta original del banco (con las opciones sin mezclar).
 */
export function agendarRepaso(estado: EstadoRonda, original: PreguntaBanco | null): EstadoRonda {
  if (original === null || estado.pregunta.repaso) return estado;
  if (estado.repasadas.includes(original.codigo)) return estado;
  if (estado.repasos.some((r) => r.pregunta.codigo === original.codigo)) return estado;
  return {
    ...estado,
    repasos: [...estado.repasos, { pregunta: original, desde: estado.numero + DISTANCIA_REPASO }],
  };
}

/**
 * Pasa a la siguiente pregunta. Devuelve null si ya no quedan (fin de la ronda o banco agotado).
 * Primero un repaso que ya toca; si no, una nueva del banco según la curva.
 */
export function siguientePregunta(
  estado: EstadoRonda,
  banco: readonly PreguntaBanco[],
  {
    aleatorio = Math.random,
    recientes = new Set<string>(),
  }: { aleatorio?: Aleatorio; recientes?: ReadonlySet<string> } = {},
): EstadoRonda | null {
  if (estado.numero >= estado.cantidad) return null;
  const numero = estado.numero + 1;
  const quedan = estado.cantidad - estado.numero;
  // Un repaso que ya toca; o cualquiera pendiente si no quedan más preguntas nuevas o se acaba la ronda.
  const nueva = elegirDelBanco(banco, estado.nivel, estado.usadas, recientes, aleatorio);
  const idxRepaso = estado.repasos.findIndex(
    (r) => r.desde <= numero || nueva === null || quedan <= estado.repasos.length,
  );
  if (idxRepaso >= 0) {
    const repaso = estado.repasos[idxRepaso];
    return {
      ...estado,
      numero,
      pregunta: aPreguntaRonda(repaso.pregunta, true, aleatorio),
      repasos: estado.repasos.filter((_, i) => i !== idxRepaso),
      repasadas: [...estado.repasadas, repaso.pregunta.codigo],
    };
  }
  if (nueva === null) return null;
  return {
    ...estado,
    numero,
    pregunta: aPreguntaRonda(nueva, false, aleatorio),
    usadas: [...estado.usadas, nueva.codigo],
  };
}

/** Tras quedarse sin gotas: termina las preguntas como práctica (sin gotas, sin plumas, sin completar). */
export function seguirComoPractica(estado: EstadoRonda): EstadoRonda {
  return { ...estado, practica: true, final: null };
}

export function calcularPlumas(estado: EstadoRonda): Plumas {
  if (estado.final !== 'superada' || estado.practica) return 0;
  let plumas = 1;
  if (estado.medias * 2 >= estado.mediasMaximas) plumas += 1;
  if (estado.errores === 0) plumas += 1;
  return plumas as Plumas;
}

export function resumirRonda(estado: EstadoRonda): ResumenRonda {
  const superada = estado.final === 'superada' && !estado.practica;
  return {
    superada,
    plumas: calcularPlumas(estado),
    aciertos: estado.aciertos,
    errores: estado.errores,
    gotasRestantes: Math.floor(estado.medias / 2),
    mejorRacha: estado.mejorRacha,
  };
}

/** «2 gotas», «2 y media gotas», «1 gota», «media gota», «sin gotas». */
export function textoGotas(medias: number): string {
  const enteras = Math.floor(medias / 2);
  const media = medias % 2 === 1;
  if (enteras === 0) return media ? 'media gota' : 'sin gotas';
  const base = enteras === 1 && !media ? '1 gota' : `${enteras}${media ? ' y media' : ''} gotas`;
  return base;
}

/** «Gotas: 2 y media de 3». */
export function etiquetaGotas(medias: number, mediasMaximas: number): string {
  const enteras = Math.floor(medias / 2);
  const media = medias % 2 === 1;
  const valor = enteras === 0 && media ? 'media' : `${enteras}${media ? ' y media' : ''}`;
  return `Gotas: ${valor} de ${mediasMaximas / 2}`;
}

/** «Pluma 2 de 3», para etiquetas accesibles. */
export function textoPlumas(plumas: number): string {
  return plumas === 1 ? '1 pluma de 3' : `${plumas} plumas de 3`;
}
