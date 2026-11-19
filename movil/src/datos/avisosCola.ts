// Aviso en memoria de "la cola de eventos cambio" (se registro una accion del visitante).
// Lo emiten los repositorios DESPUES del COMMIT (via dependencias.alRegistrarEvento en la app) y lo
// escucha el sincronizador para refrescar los contadores y programar el envio. Nunca se emite
// dentro de una transaccion: la regla de oro (accion + evento en la misma transaccion) no cambia.
import type { Dependencias } from './dependencias';

type Oyente = () => void;

const oyentes = new Set<Oyente>();

/** Notifica a los oyentes; un oyente que falla no afecta a los demas ni a quien avisa. */
export function notificarColaCambiada(): void {
  for (const oyente of [...oyentes]) {
    try {
      oyente();
    } catch {
      // El aviso es informativo: nunca afecta la accion ya guardada.
    }
  }
}

/** Suscribe un oyente; devuelve como quitarlo. */
export function suscribirColaCambiada(oyente: Oyente): () => void {
  oyentes.add(oyente);
  return () => {
    oyentes.delete(oyente);
  };
}

/**
 * Llama a `dependencias.alRegistrarEvento` tras confirmar una transaccion que agrego eventos.
 * Ignora sus errores: la accion ya quedo guardada.
 */
export function avisarEventoRegistrado(
  dependencias: Pick<Dependencias, 'alRegistrarEvento'>,
): void {
  try {
    dependencias.alRegistrarEvento?.();
  } catch {
    // Ver arriba.
  }
}
