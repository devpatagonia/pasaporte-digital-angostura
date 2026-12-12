// Historial en memoria de las preguntas del Quiz ya mostradas, mientras la app está abierta. No se
// persiste (RNF09, sin migraciones): al cerrar la app se olvida. Sirve para que «Jugar otra vez» no repita
// siempre las mismas preguntas.
import { registrarVistas, type PreguntaBanco } from '@/dominio/quiz';

let vistas: string[] = [];

/** Agrega al historial los códigos de un quiz terminado (los más recientes quedan al final). */
export function registrarPreguntasVistas(codigos: readonly string[]): void {
  vistas = registrarVistas(vistas, codigos);
}

/** Copia del historial, de la más antigua a la más reciente. */
export function preguntasVistas(): readonly string[] {
  return [...vistas];
}

/**
 * Preguntas que conviene evitar en el próximo quiz de `cantidad` preguntas sobre `disponibles`: las vistas
 * más recientemente, dejando fuera tantas como sobren (`disponibles − cantidad`). Así el quiz siguiente
 * nunca repite el anterior si hay preguntas suficientes, y cuando ya se vieron todas vuelven primero las
 * más antiguas (en vez de cualquiera al azar).
 */
export function recientesParaQuiz(
  disponibles: readonly PreguntaBanco[],
  cantidad: number,
): ReadonlySet<string> {
  const codigos = new Set(disponibles.map((p) => p.codigo));
  const vistasAqui = vistas.filter((c) => codigos.has(c));
  const evitar = Math.max(0, disponibles.length - cantidad);
  return new Set(evitar === 0 ? [] : vistasAqui.slice(-evitar));
}

/** Solo pruebas: vacía el historial. */
export function reiniciarHistorialQuiz(): void {
  vistas = [];
}
