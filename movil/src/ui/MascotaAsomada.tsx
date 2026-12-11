import { useCallback, useLayoutEffect, useState } from 'react';
import { Animated, Easing, StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import { altoMaximoMascota, altoMinimoMascota, duracion, proporcionMascota } from '@/tema';
import { BandaElastica, type MedidaBanda } from './BandaElastica';
import { useReducirMovimiento } from './useReducirMovimiento';

// Mascota del Centro (autorizada, 04_marca.md). WebP con transparencia; Metro elige @1x o @2x.
export const IMAGEN_MASCOTA = require('../../assets/bienvenida/mascota.webp');

export type PropsMascotaAsomada = {
  testID?: string;
};

type PropsAsomo = MedidaBanda & {
  animar: boolean;
  onAsomo: () => void;
  testID: string;
};

/** La imagen, del mayor tamaño que cabe en la banda; si `animar`, sube una vez desde el borde inferior. */
function Asomo({ ancho, alto, animar, onAsomo, testID }: PropsAsomo) {
  // Se decide al aparecer: un cambio posterior (ya asomó, cambia el ajuste) no corta ni repite la entrada.
  const [animarAlAparecer] = useState(animar);
  const altoImagen = Math.min(alto, ancho / proporcionMascota);
  const anchoImagen = altoImagen * proporcionMascota;
  // 1 = escondida bajo el borde de la banda (detrás de la tarjeta); 0 = asomada. Sin animar, empieza en 0.
  const [bajada] = useState(() => new Animated.Value(animarAlAparecer ? 1 : 0));

  // Antes de pintar: si anima, ningún cuadro la muestra arriba antes de empezar.
  useLayoutEffect(() => {
    onAsomo();
    if (!animarAlAparecer) return undefined;
    const animacion = Animated.timing(bajada, {
      toValue: 0,
      duration: duracion.asomo,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animacion.start();
    return () => {
      // Si se interrumpe (sale de la pantalla), queda en su estado final.
      animacion.stop();
      bajada.setValue(0);
    };
  }, [animarAlAparecer, bajada, onAsomo]);

  const translateY = bajada.interpolate({ inputRange: [0, 1], outputRange: [0, altoImagen] });
  return (
    <Animated.View
      testID={`${testID}-asomo`}
      style={{ width: anchoImagen, height: altoImagen, transform: [{ translateY }] }}
    >
      <Image
        testID={`${testID}-imagen`}
        source={IMAGEN_MASCOTA}
        accessible={false}
        contentFit="contain"
        style={estilos.imagen}
      />
    </Animated.View>
  );
}

/**
 * Mascota del Centro asomada sobre la tarjeta de Bienvenida. Va en una `BandaElastica`: toma el alto libre
 * hasta `altoMaximoMascota`, se apoya abajo y bajo `altoMinimoMascota` no se dibuja (pantallas bajas o letra
 * grande). Es decorativa: oculta al lector, sin toques y sin texto encima. Entra una sola vez subiendo
 * desde detrás de la tarjeta; con «reducir movimiento» activo (o aún sin saberlo) aparece ya asomada.
 */
export function MascotaAsomada({ testID = 'mascota' }: PropsMascotaAsomada) {
  const reducir = useReducirMovimiento();
  // Si la banda desaparece y vuelve (p. ej. aparece un aviso), no repite la entrada.
  const [yaAsomo, setYaAsomo] = useState(false);
  const marcarAsomo = useCallback(() => setYaAsomo(true), []);
  return (
    <BandaElastica
      testID={`${testID}-banda`}
      altoMinimo={altoMinimoMascota}
      altoMaximo={altoMaximoMascota}
      style={estilos.banda}
    >
      {(medida) => (
        <Asomo
          {...medida}
          animar={reducir === false && !yaAsomo}
          onAsomo={marcarAsomo}
          testID={testID}
        />
      )}
    </BandaElastica>
  );
}

const estilos = StyleSheet.create({
  // Apoyada en el borde inferior (sobre la tarjeta) y centrada.
  banda: { justifyContent: 'flex-end', alignItems: 'center' },
  imagen: { width: '100%', height: '100%' },
});
