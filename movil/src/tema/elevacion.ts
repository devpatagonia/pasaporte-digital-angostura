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

// Sombra de formas SVG (hexágonos, BotonHex): una copia de la forma en `colores.sombra`, desplazada hacia
// abajo y translúcida. `elevation` de Android no proyecta sombra en vistas sin fondo, así que las formas
// dibujadas con react-native-svg dan su profundidad así, igual en Android e iOS (en vez de un contorno).
export const sombraForma = {
  desplazamiento: 3,
  opacidad: 0.16,
} as const;
