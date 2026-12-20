// Quiz de práctica del recorrido (ampliación del desafío, 12/12/2026). Lógica pura, sin E/S.
//
// Es un modo APARTE del desafío de cada estación: no da sellos, no cuenta para «Completada» (RN03), no
// es primer intento de nada (RN05), no otorga insignias y no genera eventos de sincronización. No guarda
// datos personales (RNF09): el historial de preguntas vistas vive solo en memoria.
//
// El banco viene de contenido/banco_preguntas.json, generado desde contenido/banco_preguntas.csv por
// `npm run banco:cargar` (carga masiva). Cada pregunta pertenece a una estación (su tema) y a una
// dificultad; la primera opción del CSV es la correcta y el orden se mezcla al armar cada quiz.
//
// Pistas (comodín «Pista del guía», 19/12/2026): cada pregunta trae `pista`, una oración de hasta
// `LARGO_MAXIMO_PISTA` caracteres que orienta sin decir la respuesta, y el banco trae `pistas_desafio` con
// la pista del desafío oficial de cada estación autoguiada (de contenido/pistas_desafios.csv).
// `pistaDesafio` es la única función de este archivo que lee el banco empaquetado.

import bancoEmpaquetadoJson from '../../assets/contenido/banco_preguntas.json';

export type Dificultad = 'facil' | 'medio' | 'dificil';
export const DIFICULTADES: readonly Dificultad[] = ['facil', 'medio', 'dificil'];
export const NOMBRE_DIFICULTAD: Readonly<Record<Dificultad, string>> = {
  facil: 'Fácil',
  medio: 'Medio',
  dificil: 'Difícil',
};

/** Cantidades que el visitante puede elegir: de 5 en 5, entre 5 y 20. */
export const CANTIDADES_QUIZ = [5, 10, 15, 20] as const;
export type CantidadQuiz = (typeof CANTIDADES_QUIZ)[number];

/** «Todo el recorrido» o el código de una estación (`EST-03`). */
export type AlcanceQuiz = 'todas' | string;
export const ALCANCE_TODAS = 'todas';

export interface OpcionBanco {
  texto: string;
  es_correcta: boolean;
}

export interface PreguntaBanco {
  codigo: string; // PRG-001
  estacion: string; // EST-01
  dificultad: Dificultad;
  enunciado: string;
  opciones: OpcionBanco[]; // 3 o 4, exactamente una correcta
  retroalimentacion: string;
  fuente: string;
  pista: string; // comodín «Pista del guía»: no contiene el texto de la opción correcta
}

export interface BancoPreguntas {
  version: number;
  preguntas: PreguntaBanco[];
  /** Pista del desafío oficial por código de estación (`EST-01`); la estación guiada no tiene. */
  pistas_desafio?: Record<string, string>;
}

/** Largo máximo de una pista (comodín «Pista del guía»). */
export const LARGO_MAXIMO_PISTA = 120;

export type ResultadoValidacionBanco =
  { valido: true; banco: BancoPreguntas } | { valido: false; errores: string[] };

/** Mínimo de preguntas por dificultad en todo el recorrido: alcanza para un quiz de 20. */
export const MINIMO_POR_DIFICULTAD = CANTIDADES_QUIZ[CANTIDADES_QUIZ.length - 1];

const FORMATO_CODIGO = /^PRG-\d{3}$/;
const FORMATO_ESTACION = /^EST-\d{2}$/;
const normalizar = (texto: string) => texto.trim().toLocaleLowerCase('es');

function textoNoVacio(valor: unknown): valor is string {
  return typeof valor === 'string' && valor.trim().length > 0;
}

/**
 * Valida el banco: códigos `PRG-NNN` únicos, estación `EST-NN` (y, si se entregan, una de
 * `codigosEstacion`), dificultad conocida, textos no vacíos, 3 o 4 opciones distintas con exactamente
 * una correcta, pista de hasta `LARGO_MAXIMO_PISTA` caracteres que no contenga el texto de la opción
 * correcta, `pistas_desafio` (si viene) con textos de hasta ese largo, y al menos
 * `MINIMO_POR_DIFICULTAD` preguntas por dificultad.
 */
export function validarBanco(
  datos: unknown,
  codigosEstacion?: readonly string[],
): ResultadoValidacionBanco {
  const errores: string[] = [];
  if (typeof datos !== 'object' || datos === null) {
    return { valido: false, errores: ['El banco debe ser un objeto'] };
  }
  const { version, preguntas, pistas_desafio } = datos as {
    version?: unknown;
    preguntas?: unknown;
    pistas_desafio?: unknown;
  };
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    errores.push('"version" debe ser un entero mayor que 0');
  }
  if (!Array.isArray(preguntas)) {
    return { valido: false, errores: [...errores, '"preguntas" debe ser una lista'] };
  }
  const estaciones = codigosEstacion ? new Set(codigosEstacion) : null;
  const vistos = new Set<string>();
  const porDificultad: Record<Dificultad, number> = { facil: 0, medio: 0, dificil: 0 };

  preguntas.forEach((crudo: unknown, indice) => {
    const p = (typeof crudo === 'object' && crudo !== null ? crudo : {}) as Record<string, unknown>;
    const lugar = textoNoVacio(p.codigo) ? `Pregunta ${p.codigo}` : `Pregunta ${indice + 1}`;
    if (!textoNoVacio(p.codigo) || !FORMATO_CODIGO.test(p.codigo)) {
      errores.push(`${lugar}: "codigo" debe tener formato PRG-NNN`);
    } else if (vistos.has(p.codigo)) {
      errores.push(`${lugar}: "codigo" repetido`);
    } else {
      vistos.add(p.codigo);
    }
    if (!textoNoVacio(p.estacion) || !FORMATO_ESTACION.test(p.estacion)) {
      errores.push(`${lugar}: "estacion" debe tener formato EST-NN`);
    } else if (estaciones && !estaciones.has(p.estacion)) {
      errores.push(`${lugar}: la estacion ${p.estacion} no existe en el contenido`);
    }
    if (typeof p.dificultad !== 'string' || !DIFICULTADES.includes(p.dificultad as Dificultad)) {
      errores.push(`${lugar}: "dificultad" debe ser facil, medio o dificil`);
    } else {
      porDificultad[p.dificultad as Dificultad] += 1;
    }
    for (const campo of ['enunciado', 'retroalimentacion', 'fuente'] as const) {
      if (!textoNoVacio(p[campo])) errores.push(`${lugar}: falta "${campo}"`);
    }
    if (!textoNoVacio(p.pista)) {
      errores.push(`${lugar}: falta "pista"`);
    } else if (p.pista.length > LARGO_MAXIMO_PISTA) {
      errores.push(`${lugar}: "pista" supera ${LARGO_MAXIMO_PISTA} caracteres`);
    }
    if (!Array.isArray(p.opciones) || p.opciones.length < 3 || p.opciones.length > 4) {
      errores.push(`${lugar}: debe tener 3 o 4 opciones`);
      return;
    }
    const opciones = p.opciones as unknown[];
    const textos = new Set<string>();
    let correctas = 0;
    opciones.forEach((opcion, o) => {
      const op = (typeof opcion === 'object' && opcion !== null ? opcion : {}) as Record<
        string,
        unknown
      >;
      if (!textoNoVacio(op.texto)) {
        errores.push(`${lugar}: la opcion ${o + 1} no tiene texto`);
      } else {
        const normal = op.texto.trim().toLocaleLowerCase('es');
        if (textos.has(normal)) errores.push(`${lugar}: opciones repetidas`);
        textos.add(normal);
      }
      if (typeof op.es_correcta !== 'boolean') {
        errores.push(`${lugar}: la opcion ${o + 1} debe indicar "es_correcta"`);
      } else if (op.es_correcta) {
        correctas += 1;
        if (
          textoNoVacio(op.texto) &&
          textoNoVacio(p.pista) &&
          normalizar(p.pista).includes(normalizar(op.texto))
        ) {
          errores.push(`${lugar}: "pista" contiene el texto de la opcion correcta`);
        }
      }
    });
    if (correctas !== 1) errores.push(`${lugar}: debe tener exactamente una opcion correcta`);
  });

  if (pistas_desafio !== undefined) {
    if (
      typeof pistas_desafio !== 'object' ||
      pistas_desafio === null ||
      Array.isArray(pistas_desafio)
    ) {
      errores.push('"pistas_desafio" debe ser un objeto { "EST-01": "..." }');
    } else {
      for (const [codigo, pista] of Object.entries(pistas_desafio)) {
        if (!FORMATO_ESTACION.test(codigo)) {
          errores.push(`pistas_desafio: "${codigo}" debe tener formato EST-NN`);
        } else if (estaciones && !estaciones.has(codigo)) {
          errores.push(`pistas_desafio: la estacion ${codigo} no existe en el contenido`);
        }
        if (!textoNoVacio(pista) || pista.length > LARGO_MAXIMO_PISTA) {
          errores.push(
            `pistas_desafio ${codigo}: la pista debe tener entre 1 y ${LARGO_MAXIMO_PISTA} caracteres`,
          );
        }
      }
    }
  }

  for (const dificultad of DIFICULTADES) {
    if (porDificultad[dificultad] < MINIMO_POR_DIFICULTAD) {
      errores.push(
        `Dificultad ${dificultad}: tiene ${porDificultad[dificultad]} preguntas y necesita al menos ${MINIMO_POR_DIFICULTAD}`,
      );
    }
  }
  return errores.length > 0
    ? { valido: false, errores }
    : { valido: true, banco: datos as BancoPreguntas };
}

/** Pista del desafío oficial de una estación en `banco`, o `null` si no tiene (p. ej. EST-08, guiada). */
export function pistaDesafioEn(banco: BancoPreguntas, codigoEstacion: string): string | null {
  const pista = banco.pistas_desafio?.[codigoEstacion];
  return textoNoVacio(pista) ? pista : null;
}

/**
 * Pista del desafío oficial de una estación según el banco empaquetado con la app
 * (assets/contenido/banco_preguntas.json), o `null` si no tiene (EST-08 es guiada y sin desafío).
 */
export function pistaDesafio(codigoEstacion: string): string | null {
  return pistaDesafioEn(bancoEmpaquetadoJson as BancoPreguntas, codigoEstacion);
}

/** Preguntas del alcance (todo el recorrido o una estación) y la dificultad elegidos. */
export function preguntasDisponibles(
  banco: BancoPreguntas,
  alcance: AlcanceQuiz,
  dificultad: Dificultad,
): PreguntaBanco[] {
  return banco.preguntas.filter(
    (p) => p.dificultad === dificultad && (alcance === ALCANCE_TODAS || p.estacion === alcance),
  );
}

/** Cantidades elegibles con `total` preguntas disponibles (las mayores se ofrecen deshabilitadas). */
export function cantidadesDisponibles(total: number): CantidadQuiz[] {
  return CANTIDADES_QUIZ.filter((cantidad) => cantidad <= total);
}

/** Generador aleatorio en [0, 1): por omisión Math.random; las pruebas entregan uno fijo. */
export type Aleatorio = () => number;

/** Fisher-Yates sobre una copia (no muta la lista recibida). */
export function mezclar<T>(lista: readonly T[], aleatorio: Aleatorio = Math.random): T[] {
  const copia = [...lista];
  for (let i = copia.length - 1; i > 0; i -= 1) {
    const j = Math.floor(aleatorio() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
}

/** Pregunta lista para mostrar: opciones ya mezcladas; `correcta` es el índice en `opciones`. */
export interface PreguntaQuiz {
  codigo: string;
  estacion: string;
  enunciado: string;
  opciones: string[];
  correcta: number;
  retroalimentacion: string;
  fuente: string;
  pista: string;
}

/**
 * Arma un quiz de `cantidad` preguntas (o menos, si no hay tantas) sin repetir ninguna dentro del quiz.
 * Al azar, pero primero las que NO están en `recientes` (las vistas en quizzes anteriores de esta
 * sesión de la app), para que no salgan siempre las mismas. El orden de las opciones también se mezcla.
 */
export function armarQuiz(
  disponibles: readonly PreguntaBanco[],
  cantidad: number,
  {
    aleatorio = Math.random,
    recientes = new Set<string>(),
  }: {
    aleatorio?: Aleatorio;
    recientes?: ReadonlySet<string>;
  } = {},
): PreguntaQuiz[] {
  const nuevas = mezclar(
    disponibles.filter((p) => !recientes.has(p.codigo)),
    aleatorio,
  );
  const vistas = mezclar(
    disponibles.filter((p) => recientes.has(p.codigo)),
    aleatorio,
  );
  return [...nuevas, ...vistas].slice(0, Math.max(0, cantidad)).map((p) => {
    const opciones = mezclar(p.opciones, aleatorio);
    return {
      codigo: p.codigo,
      estacion: p.estacion,
      enunciado: p.enunciado,
      opciones: opciones.map((o) => o.texto),
      correcta: opciones.findIndex((o) => o.es_correcta),
      retroalimentacion: p.retroalimentacion,
      fuente: p.fuente,
      pista: p.pista,
    };
  });
}

/**
 * Historial en memoria de las preguntas mostradas (sin persistir: RNF09 y sin migraciones). Recuerda a
 * lo más `maximo` códigos; al pasarse olvida los más antiguos.
 */
export function registrarVistas(
  historial: readonly string[],
  codigos: readonly string[],
  maximo = 200,
): string[] {
  const sinRepetir = historial.filter((c) => !codigos.includes(c));
  return [...sinRepetir, ...codigos].slice(-maximo);
}

/** «7 de 10 correctas». */
export function textoPuntaje(correctas: number, total: number): string {
  return total === 1 ? `${correctas} de 1 correcta` : `${correctas} de ${total} correctas`;
}
