import { letraOpcion } from './OpcionDesafio';

// Textos de la retroalimentación de una respuesta (Desafío y Quiz). La presentación vive en
// `HojaRetroalimentacion` (hoja inferior, 12/12/2026); antes era un recuadro en línea con este nombre.

export const TEXTO_CORRECTO = '¡Correcto!';
export const TEXTO_INCORRECTO = 'No es la correcta';

/** «Fuente: Ministerio del Medio Ambiente». */
export function textoFuente(fuente: string): string {
  return `Fuente: ${fuente}`;
}

/** «La respuesta correcta es la A: …» si falló; null si acertó o la posición no existe. */
export function textoRespuestaCorrecta(
  esCorrecta: boolean,
  opciones: readonly string[],
  indiceCorrecta: number,
): string | null {
  if (esCorrecta || indiceCorrecta < 0 || indiceCorrecta >= opciones.length) return null;
  return `La respuesta correcta es la ${letraOpcion(indiceCorrecta + 1)}: ${opciones[indiceCorrecta]}.`;
}

/** Todo lo que se lee de la retroalimentación, en orden: titular, correcta, explicación y fuente. */
export function anuncioRetroalimentacion(
  esCorrecta: boolean,
  opciones: readonly string[],
  indiceCorrecta: number,
  retroalimentacion: string,
  fuente?: string,
  traducir: (texto: string) => string = (texto) => texto,
): string {
  return [
    esCorrecta ? TEXTO_CORRECTO : TEXTO_INCORRECTO,
    textoRespuestaCorrecta(esCorrecta, opciones, indiceCorrecta),
    retroalimentacion,
    fuente ? textoFuente(fuente) : null,
  ]
    .filter((texto): texto is string => Boolean(texto))
    .map(traducir)
    .join(' ');
}
