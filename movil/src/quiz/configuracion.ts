// Textos y ajustes de la pantalla Configurar del Quiz de práctica (sin E/S).
import { cantidadesDisponibles, CANTIDADES_QUIZ } from '@/dominio/quiz';

export const MENSAJE_BANCO_INVALIDO = 'No pudimos cargar las preguntas del quiz.';
export const TEXTO_TODO_EL_RECORRIDO = 'Todo el recorrido';
/** Cantidad elegida al abrir el quiz (se ajusta si no alcanza). */
export const CANTIDAD_INICIAL = 10;
/** Mínimo de preguntas para poder jugar: la cantidad más chica. */
export const MINIMO_PREGUNTAS: number = CANTIDADES_QUIZ[0];

export type EstacionQuiz = { codigo: string; orden: number; nombre: string };

/** «Estación 3 · Fauna local». */
export function textoEstacionQuiz(estacion: EstacionQuiz): string {
  return `Estación ${estacion.orden} · ${estacion.nombre}`;
}

/** «12 preguntas» para la dificultad elegida. */
export function textoPreguntasAlcance(total: number): string {
  if (total === 0) return 'Sin preguntas en esta dificultad';
  return total === 1 ? '1 pregunta' : `${total} preguntas`;
}

/** Si la cantidad elegida ya no alcanza, la mayor disponible; si ninguna alcanza, se mantiene. */
export function ajustarCantidad(cantidad: number, total: number): number {
  const posibles: readonly number[] = cantidadesDisponibles(total);
  if (posibles.length === 0 || posibles.includes(cantidad)) return cantidad;
  return posibles[posibles.length - 1];
}

/**
 * Desafío de la estación (unificado con el quiz, 19/12/2026): la primera pregunta es siempre el desafío oficial
 * de la estación (cuenta para RN03 y RN05 y se sincroniza); las demás salen del banco de esa estación y la
 * dificultad elegida (práctica). 1 = solo el desafío oficial.
 */
export const CANTIDADES_DESAFIO = [1, 3, 6] as const;
export const CANTIDAD_INICIAL_DESAFIO = 3;

/** Preguntas posibles en el desafío: el oficial más las del banco de la estación y dificultad. */
export function totalDesafio(delBanco: number): number {
  return 1 + delBanco;
}

/** Si la cantidad elegida no alcanza, la mayor de CANTIDADES_DESAFIO que alcanza (1 siempre alcanza). */
export function ajustarCantidadDesafio(cantidad: number, total: number): number {
  const posibles = CANTIDADES_DESAFIO.filter((c) => c <= total);
  if ((posibles as readonly number[]).includes(cantidad)) return cantidad;
  return posibles[posibles.length - 1] ?? 1;
}
