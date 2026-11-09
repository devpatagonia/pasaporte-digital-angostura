import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';
import {
  colores,
  grosorBorde,
  hexagono,
  opacidad,
  proporcionHexagono,
  sombraForma,
  tactilMinimo,
  type NombreColor,
} from '@/tema';

export type TamanoHexagono = keyof typeof hexagono;

export type PropsHexagono = {
  tamano?: TamanoHexagono;
  /** Color de relleno (nombre del tema). */
  relleno?: NombreColor;
  /**
   * Color del borde (nombre del tema). Sin borde si se omite. Nunca contorno negro: el borde es una
   * señal de estado (p. ej. «Siguiente» en naranja) o la línea suave `borde` sobre fondo blanco.
   */
  borde?: NombreColor;
  /** Grosor del borde (token). Por defecto fino. */
  grosor?: keyof typeof grosorBorde;
  /** Borde punteado (p. ej. estación pendiente). */
  punteado?: boolean;
  /** Profundidad con la sombra de forma (`sombraForma`) en lugar de un contorno. */
  elevado?: boolean;
  /** Contenido centrado (número, ícono, letra). */
  children?: ReactNode;
  /** Si se entrega, el hexágono es tocable (rol botón). */
  onPress?: () => void;
  /** Obligatoria si es tocable; si no, el hexágono es decorativo y su contenido se lee solo. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/** Puntos de un hexágono de punta arriba dentro de una caja, con un margen interior (medio borde). */
function puntosHexagono(ancho: number, alto: number, margen: number, desplazamientoY = 0) {
  return [
    [ancho / 2, margen],
    [ancho - margen, alto / 4],
    [ancho - margen, (alto * 3) / 4],
    [ancho / 2, alto - margen],
    [margen, (alto * 3) / 4],
    [margen, alto / 4],
  ]
    .map(([x, y]) => `${x},${y + desplazamientoY}`)
    .join(' ');
}

/** Hexágono de punta arriba: base de sellos, íconos de especie, insignias y letras de opciones. */
export function Hexagono({
  tamano = 'mediano',
  relleno = 'fondo',
  borde,
  grosor = 'fino',
  punteado = false,
  elevado = false,
  children,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  style,
  testID,
}: PropsHexagono) {
  const ancho = hexagono[tamano];
  const alto = ancho * proporcionHexagono;
  const trazo = borde ? grosorBorde[grosor] : 0;
  const puntos = puntosHexagono(ancho, alto, trazo / 2); // el borde se dibuja hacia adentro

  const dibujo = (
    <>
      <Svg width={ancho} height={alto} style={StyleSheet.absoluteFill} pointerEvents="none">
        {elevado ? (
          // Copia desplazada hacia abajo: se ve como sombra bajo los lados inferiores.
          <Polygon
            testID="hexagono-sombra"
            points={puntosHexagono(ancho, alto, 0, sombraForma.desplazamiento)}
            fill={colores.sombra}
            fillOpacity={sombraForma.opacidad}
          />
        ) : null}
        <Polygon
          testID="hexagono-forma"
          points={puntos}
          fill={colores[relleno]}
          stroke={borde ? colores[borde] : undefined}
          strokeWidth={trazo}
          strokeLinejoin="round"
          strokeDasharray={punteado && trazo > 0 ? [trazo * 4, trazo * 3] : undefined}
        />
      </Svg>
      <View style={estilos.contenido}>{children}</View>
    </>
  );

  const medidas = { width: ancho, height: alto };

  if (onPress) {
    return (
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
        onPress={onPress}
        hitSlop={Math.max(0, (tactilMinimo - Math.min(ancho, alto)) / 2)}
        style={({ pressed }) => [medidas, pressed && { opacity: opacidad.presionado }, style]}
      >
        {dibujo}
      </Pressable>
    );
  }
  return (
    <View
      testID={testID}
      accessible={accessibilityLabel ? true : undefined}
      accessibilityLabel={accessibilityLabel}
      style={[medidas, style]}
    >
      {dibujo}
    </View>
  );
}

const estilos = StyleSheet.create({
  contenido: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
