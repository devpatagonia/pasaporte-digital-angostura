import { useLayoutEffect, useState } from 'react';
import { Animated, Easing } from 'react-native';
import { duracion, escalaEstampado, reboteEstampado, rotacionEstampado } from '@/tema';

/**
 * «Estampado» de un sello nuevo (07 §5, punto 06, y §6): escala `escalaEstampado` → 1 con un rebote
 * (`Easing.back`: pasa un poco por debajo de 1 y vuelve), un giro leve de `rotacionEstampado` grados que se
 * endereza con la escala, y opacidad 0 → 1, en `duracion.estampado` y con el driver nativo. El giro sale
 * de la misma escala (interpolada), así que son dos animaciones: escala y opacidad.
 *
 * Corre cada vez que `activo` pasa a true: quien lo activa decide que sea una sola vez por sello y que no
 * haya animación con «reducir movimiento». Solo cambia transform y opacidad: los toques siguen llegando
 * al sello durante la animación y el dato ya está guardado antes de animar.
 */
export function useEstampado(activo: boolean) {
  const [escala] = useState(() => new Animated.Value(1));
  const [visibilidad] = useState(() => new Animated.Value(1));
  // Escala 1,3 → giro −12°; escala 1 → 0°. Fuera del rango (el rebote baja de 1) gira un poco al otro lado.
  const [giro] = useState(() =>
    escala.interpolate({
      inputRange: [1, escalaEstampado],
      outputRange: ['0deg', `${-rotacionEstampado}deg`],
      extrapolate: 'extend',
    }),
  );
  // Antes de pintar: el sello aparece ya en su estado inicial, sin un cuadro visible antes de animar.
  useLayoutEffect(() => {
    if (!activo) return undefined;
    escala.setValue(escalaEstampado);
    visibilidad.setValue(0);
    const configuracion = { duration: duracion.estampado, useNativeDriver: true } as const;
    const animacion = Animated.parallel([
      Animated.timing(escala, {
        ...configuracion,
        toValue: 1,
        easing: Easing.out(Easing.back(reboteEstampado)),
      }),
      Animated.timing(visibilidad, {
        ...configuracion,
        toValue: 1,
        easing: Easing.out(Easing.quad),
      }),
    ]);
    animacion.start();
    return () => {
      // Si se interrumpe (sale de la pantalla, se relee), el sello queda en su estado final.
      animacion.stop();
      escala.setValue(1);
      visibilidad.setValue(1);
    };
  }, [activo, escala, visibilidad]);
  return { opacity: visibilidad, transform: [{ scale: escala }, { rotate: giro }] };
}
