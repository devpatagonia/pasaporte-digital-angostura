// Sombras (iOS: shadow*, Android: elevation). Usan colores.sombra (no es de marca).
import { colores } from './colores';

export const elevacion = {
  tarjeta: {
    shadowColor: colores.sombra,
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  flotante: {
    shadowColor: colores.sombra,
    shadowOpacity: 0.14,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
} as const;
