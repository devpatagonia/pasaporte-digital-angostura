import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Polygon } from 'react-native-svg';
import { altoBotonHex, colores, espaciado, grosorBorde, opacidad, tamanoIcono } from '@/tema';
import { Hexagono } from './Hexagono';
import { Texto } from './Texto';

export type PropsBotonHex = {
  titulo: string;
  onPress: () => void;
  /** Ícono dentro del hexágono de la izquierda. */
  icono?: keyof typeof Ionicons.glyphMap;
  deshabilitado?: boolean;
  cargando?: boolean;
  /** Si se omite, se usa el título. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
};

/** Botón principal: hexágono alargado naranja con texto oscuro, ícono en hexágono y «›››». */
export function BotonHex({
  titulo,
  onPress,
  icono = 'arrow-forward',
  deshabilitado = false,
  cargando = false,
  accessibilityLabel,
  accessibilityHint,
  testID,
}: PropsBotonHex) {
  const [medida, setMedida] = useState({ ancho: 0, alto: 0 });
  const inactivo = deshabilitado || cargando;

  const alMedir = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setMedida({ ancho: width, alto: height });
  };

  // Hexágono alargado: puntas a izquierda y derecha, inclinación igual a la mitad del alto.
  const { ancho, alto } = medida;
  const punta = alto / 2;
  const mitad = grosorBorde.grueso / 2;
  const puntos =
    ancho > 0
      ? [
          [mitad, alto / 2],
          [punta, mitad],
          [ancho - punta, mitad],
          [ancho - mitad, alto / 2],
          [ancho - punta, alto - mitad],
          [punta, alto - mitad],
        ]
          .map(([x, y]) => `${x},${y}`)
          .join(' ')
      : '';

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? titulo}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactivo, busy: cargando }}
      disabled={inactivo}
      onPress={onPress}
      onLayout={alMedir}
      style={({ pressed }) => [
        estilos.base,
        deshabilitado && { opacity: opacidad.deshabilitado },
        pressed && !inactivo && { opacity: opacidad.presionado },
      ]}
    >
      {puntos !== '' ? (
        <Svg width={ancho} height={alto} style={StyleSheet.absoluteFill} pointerEvents="none">
          <Polygon
            points={puntos}
            fill={colores.acento}
            stroke={colores.texto}
            strokeWidth={grosorBorde.grueso}
            strokeLinejoin="round"
          />
        </Svg>
      ) : null}
      <View style={estilos.contenido}>
        <Hexagono tamano="pequeno" relleno="fondo" borde="texto">
          {cargando ? (
            <ActivityIndicator color={colores.texto} />
          ) : (
            <Ionicons name={icono} size={tamanoIcono.normal} color={colores.texto} />
          )}
        </Hexagono>
        <View style={estilos.titulo}>
          <Texto variante="boton">{cargando ? `${titulo}…` : titulo}</Texto>
        </View>
        <Texto variante="boton" style={estilos.flechas}>
          ›››
        </Texto>
      </View>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  base: { minHeight: altoBotonHex, justifyContent: 'center' },
  contenido: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.sm,
    paddingVertical: espaciado.xs,
    paddingHorizontal: espaciado.md,
  },
  titulo: { flex: 1 },
  flechas: { paddingRight: espaciado.sm },
});
