import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * «Reducir movimiento» del sistema (07 §6): true, false o null mientras se consulta. Quien anima trata el
 * null como «no animar» (lo prudente), así que nunca hay movimiento si el visitante lo desactivó. Se
 * actualiza si el visitante cambia el ajuste con la app abierta.
 *
 * Usa `AccessibilityInfo` de React Native (no `useReducedMotion` de Reanimated): Reanimated aún no tiene
 * configuración en Jest y cualquier import suyo en `src/ui` rompe las pruebas (ver AvisoLogros).
 */
export function useReducirMovimiento(): boolean | null {
  const [reducir, setReducir] = useState<boolean | null>(null);
  useEffect(() => {
    let activo = true;
    AccessibilityInfo.isReduceMotionEnabled().then(
      (valor) => {
        if (activo) setReducir(valor);
      },
      () => {
        if (activo) setReducir(true);
      },
    );
    const suscripcion = AccessibilityInfo.addEventListener('reduceMotionChanged', (valor) => {
      if (activo) setReducir(valor);
    });
    return () => {
      activo = false;
      suscripcion?.remove();
    };
  }, []);
  return reducir;
}
