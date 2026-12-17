import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';
import { colores, confeti, duracion, proporcionHexagono, type NombreColor } from '@/tema';

// Colores de la paleta de Colbún. Lima y amarillo son solo decorativos (07 §2): aquí no llevan texto.
const COLORES_CONFETI: readonly NombreColor[] = [
  'amarillo',
  'celeste',
  'verdeLima',
  'acento',
  'verde',
  'azul',
];

/** Hexágono de punta arriba que cabe en `ancho` × `ancho · proporcionHexagono` (puntos de un Polygon). */
export function puntosHexagono(ancho: number): string {
  const alto = ancho * proporcionHexagono;
  const m = ancho / 2;
  const c = alto / 4;
  return [
    `${m},0`,
    `${ancho},${c}`,
    `${ancho},${alto - c}`,
    `${m},${alto}`,
    `0,${alto - c}`,
    `0,${c}`,
  ].join(' ');
}

/** Dirección y distancia de cada pieza: repartidas en círculo, con alcances alternados (sin azar). */
export function trayectoriaPieza(indice: number, total: number) {
  const angulo = (indice / total) * 2 * Math.PI - Math.PI / 2;
  const alcance = confeti.alcance * (indice % 2 === 0 ? 1 : 0.7);
  return {
    x: Math.cos(angulo) * alcance,
    y: Math.sin(angulo) * alcance,
    giro: indice % 2 === 0 ? 180 : -180,
    color: COLORES_CONFETI[indice % COLORES_CONFETI.length],
  };
}

export type PropsConfeti = {
  /** Con true lanza una ráfaga (una sola vez por montaje). Quien lo usa lo deja en false con «reducir movimiento». */
  activo: boolean;
  /** Espera antes de la ráfaga (ms), p. ej. para que termine el estampado del sello. */
  retraso?: number;
  testID?: string;
};

/**
 * Confeti ligero (Fase 4b, M3): `confeti.piezas` hexágonos pequeños de la paleta que salen del centro de
 * su contenedor, giran y se apagan en `duracion.celebracion`. Un solo `Animated.Value` (driver nativo)
 * mueve todas las piezas; al terminar se desmonta. Es decorativo: no recibe toques, el lector de pantalla
 * no lo ve y no ocupa lugar (capa absoluta del tamaño del padre). Nada se anuncia con él: el logro ya está
 * escrito al lado.
 *
 * El origen se centra con flexbox dentro de una capa `absoluteFill`, nunca con `left`/`top` en porcentaje:
 * Yoga resuelve el porcentaje de una vista absoluta contra el ancho *disponible* del padre, no contra su
 * ancho final, y en un padre que se ajusta a su contenido (el trofeo del diploma, centrado en la tarjeta)
 * la ráfaga salía corrida a la derecha. Los bordes en 0 sí toman el tamaño final del padre.
 */
export function Confeti({ activo, retraso = 0, testID = 'confeti' }: PropsConfeti) {
  const [avance] = useState(() => new Animated.Value(0));
  const [terminado, setTerminado] = useState(false);

  useEffect(() => {
    if (!activo) return undefined;
    avance.setValue(0);
    const animacion = Animated.sequence([
      Animated.delay(retraso),
      Animated.timing(avance, {
        toValue: 1,
        duration: duracion.celebracion,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    ]);
    animacion.start(({ finished }) => {
      if (finished) setTerminado(true);
    });
    return () => animacion.stop();
    // Una ráfaga por montaje: un cambio de `retraso` no la repite.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activo]);

  if (!activo || terminado) return null;

  const lado = confeti.tamanoPieza;
  return (
    <View
      testID={testID}
      pointerEvents="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={estilos.capa}
    >
      <View testID={`${testID}-origen`} style={estilos.origen}>
        {Array.from({ length: confeti.piezas }, (_, i) => {
          const { x, y, giro, color } = trayectoriaPieza(i, confeti.piezas);
          const estilo = {
            opacity: avance.interpolate({
              inputRange: [0, 0.1, 0.7, 1],
              outputRange: [0, 1, 1, 0],
            }),
            transform: [
              { translateX: avance.interpolate({ inputRange: [0, 1], outputRange: [0, x] }) },
              {
                // Cae un poco al final, como papel.
                translateY: avance.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, y + lado],
                }),
              },
              {
                rotate: avance.interpolate({
                  inputRange: [0, 1],
                  outputRange: ['0deg', `${giro}deg`],
                }),
              },
            ],
          };
          return (
            <Animated.View key={i} style={[estilos.pieza, estilo]}>
              <Svg width={lado} height={lado * proporcionHexagono}>
                <Polygon points={puntosHexagono(lado)} fill={colores[color]} />
              </Svg>
            </Animated.View>
          );
        })}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  // Capa del tamaño del padre (no cambia el diseño de nadie) que centra el origen con flexbox.
  capa: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  // Punto de origen, sin tamaño propio: las piezas salen de aquí.
  origen: { width: 0, height: 0 },
  pieza: {
    position: 'absolute',
    left: -confeti.tamanoPieza / 2,
    top: (-confeti.tamanoPieza * proporcionHexagono) / 2,
  },
});
