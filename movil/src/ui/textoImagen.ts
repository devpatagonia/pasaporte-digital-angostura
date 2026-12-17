import { createContext, useContext } from 'react';
import { escalaTextoImagen } from '@/tema';

/**
 * Marca una copia que solo se exporta como imagen (el diploma al compartir): dentro, `Texto`, `Titulo`,
 * `FichaDato` y `SelloPasaporte` no amplían el texto más allá de `escalaTextoImagen`, para que la imagen
 * tenga la misma proporción con cualquier letra del sistema. Nunca en texto que se ve o se lee en pantalla
 * (RNF06): esa copia va fuera de la pantalla y oculta al lector; la versión visible sigue creciendo.
 */
export const ContextoTextoImagen = createContext(false);

/** Tope de ampliación del texto dentro de una copia para imagen; `undefined` fuera de ella (sin cambios). */
export function useEscalaTextoImagen(): number | undefined {
  return useContext(ContextoTextoImagen) ? escalaTextoImagen : undefined;
}
