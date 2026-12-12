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
