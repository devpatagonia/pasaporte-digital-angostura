// Aviso en memoria de «el avance del visitante cambio» (visita, ronda o Gran Travesia registradas).
// Lo emiten los repositorios DESPUES del COMMIT (dependencias.alRegistrarAvance en la app) y lo escucha el
// respaldo automatico del avatar (src/avatar). Nunca se emite dentro de una transaccion ni puede romper o
// retrasar la accion: los oyentes se llaman de forma sincrona y cualquier error se ignora; el respaldo en
// si corre en segundo plano (no se espera aqui).
import type { Dependencias } from './dependencias';

type Oyente = () => void;

const oyentes = new Set<Oyente>();

export function notificarAvanceRegistrado(): void {
  for (const oyente of [...oyentes]) {
    try {
      oyente();
    } catch {
      // Informativo: la accion ya quedo guardada.
    }
  }
}

/** Suscribe un oyente; devuelve como quitarlo. */
export function suscribirAvanceRegistrado(oyente: Oyente): () => void {
  oyentes.add(oyente);
  return () => {
    oyentes.delete(oyente);
  };
}

/** Llama a `dependencias.alRegistrarAvance` tras el COMMIT; ignora sus errores. */
export function avisarAvanceRegistrado(
  dependencias: Pick<Dependencias, 'alRegistrarAvance'>,
): void {
  try {
    dependencias.alRegistrarAvance?.();
  } catch {
    // Ver arriba.
  }
}
