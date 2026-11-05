import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';
import {
  colores,
  grosorBorde,
  hexagono,
  opacidad,
  proporcionHexagono,
  tactilMinimo,
  type NombreColor,
} from '@/tema';

export type TamanoHexagono = keyof typeof hexagono;

export type PropsHexagono = {
  tamano?: TamanoHexagono;
  /** Color de relleno (nombre del tema). */
  relleno?: NombreColor;
  /** Color del borde (nombre del tema). Sin borde si se omite. */
  borde?: NombreColor;
  /** Borde punteado (p. ej. estación pendiente). */
  punteado?: boolean;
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

/** Hexágono de punta arriba: base de sellos, íconos de especie, insignias y letras de opciones. */
export function Hexagono({
  tamano = 'mediano',
  relleno = 'fondo',
  borde,
  punteado = false,
  children,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  style,
  testID,
}: PropsHexagono) {
  const ancho = hexagono[tamano];
  const alto = ancho * proporcionHexagono;
  const mitad = grosorBorde.grueso / 2; // el borde se dibuja hacia adentro
  const puntos = [
    [ancho / 2, mitad],
    [ancho - mitad, alto / 4],
    [ancho - mitad, (alto * 3) / 4],
    [ancho / 2, alto - mitad],
    [mitad, (alto * 3) / 4],
    [mitad, alto / 4],
  ]
    .map(([x, y]) => `${x},${y}`)
    .join(' ');

  const dibujo = (
    <>
      <Svg width={ancho} height={alto} style={StyleSheet.absoluteFill} pointerEvents="none">
        <Polygon
          points={puntos}
          fill={colores[relleno]}
          stroke={borde ? colores[borde] : colores.transparente}
          strokeWidth={grosorBorde.grueso}
          strokeLinejoin="round"
          strokeDasharray={punteado ? [grosorBorde.grueso * 3, grosorBorde.grueso * 2] : undefined}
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
