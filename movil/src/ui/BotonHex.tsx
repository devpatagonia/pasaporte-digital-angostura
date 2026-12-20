import { useTraduccion } from '@/idiomas/Idioma';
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
import {
  altoBotonHex,
  colores,
  escalaPresionado,
  espaciado,
  hexagono,
  opacidad,
  proporcionHexagono,
  sombraForma,
  tamanoIcono,
} from '@/tema';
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

/**
 * Ancho máximo de cada punta: el que tiene el botón de una línea (hexágono del ícono + relleno vertical).
 * Con el texto al 200 % el botón crece en alto; si la punta siguiera creciendo (mitad del alto) se comería
 * el ancho y el ícono y «›››» quedarían fuera de la forma. Así, más alto = lados más empinados.
 */
export const PUNTA_MAXIMA_BOTON_HEX =
  (hexagono.pequeno * proporcionHexagono + 2 * espaciado.xs) / 2;

/** Hexágono alargado (puntas a izquierda y derecha) que ocupa `ancho` × `alto`, bajado `desplazamientoY`. */
export function puntosHexAlargado(ancho: number, alto: number, desplazamientoY = 0) {
  // Inclinación igual a la mitad del alto, pero nunca más ancha que la de una línea.
  const punta = Math.min(alto / 2, PUNTA_MAXIMA_BOTON_HEX);
  return [
    [0, alto / 2],
    [punta, 0],
    [ancho - punta, 0],
    [ancho, alto / 2],
    [ancho - punta, alto],
    [punta, alto],
  ]
    .map(([x, y]) => `${x},${y + desplazamientoY}`)
    .join(' ');
}

/**
 * Botón principal: hexágono alargado naranja con texto oscuro, ícono en hexágono blanco y «›››».
 * Sin contorno: la profundidad la da una sombra de forma bajo el hexágono (`sombraForma`).
 */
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
  const traducir = useTraduccion();
  const [medida, setMedida] = useState({ ancho: 0, alto: 0 });
  const inactivo = deshabilitado || cargando;

  const alMedir = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setMedida({ ancho: width, alto: height });
  };

  // La forma deja abajo el espacio de la sombra; el contenido se centra en la forma, no en la caja.
  const { ancho, alto } = medida;
  const altoForma = alto - sombraForma.desplazamiento;
  const dibujable = ancho > 0 && altoForma > 0;

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={traducir(accessibilityLabel ?? titulo)}
      accessibilityHint={traducir(accessibilityHint)}
      accessibilityState={{ disabled: inactivo, busy: cargando }}
      disabled={inactivo}
      onPress={onPress}
      onLayout={alMedir}
      style={({ pressed }) => [
        estilos.base,
        deshabilitado && { opacity: opacidad.deshabilitado },
        pressed &&
          !inactivo && { opacity: opacidad.presionado, transform: [{ scale: escalaPresionado }] },
      ]}
    >
      {dibujable ? (
        <Svg width={ancho} height={alto} style={StyleSheet.absoluteFill} pointerEvents="none">
          <Polygon
            testID="botonhex-sombra"
            points={puntosHexAlargado(ancho, altoForma, sombraForma.desplazamiento)}
            fill={colores.sombra}
            fillOpacity={sombraForma.opacidad}
          />
          <Polygon
            testID="botonhex-forma"
            points={puntosHexAlargado(ancho, altoForma)}
            fill={colores.acento}
          />
        </Svg>
      ) : null}
      <View style={estilos.contenido}>
        <Hexagono tamano="pequeno" relleno="fondo">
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
    paddingTop: espaciado.xs,
    paddingBottom: espaciado.xs + sombraForma.desplazamiento,
    paddingHorizontal: espaciado.md,
  },
  titulo: { flex: 1 },
  flechas: { paddingRight: espaciado.sm },
});
