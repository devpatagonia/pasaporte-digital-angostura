import { useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';
import { colores, espaciado, grosorBorde, sombraForma, tipografia } from '@/tema';
import { Texto } from './Texto';
import { Titulo } from './Titulo';

// Alto de las puntas superior e inferior de la tarjeta hexagonal de la pregunta.
const PUNTA_TARJETA = espaciado.lg;

/** Hexágono ancho (puntas arriba y abajo) que ocupa `ancho` × `alto`, bajado `desplazamientoY`. */
function puntosTarjeta(ancho: number, alto: number, desplazamientoY = 0) {
  return [
    [0, PUNTA_TARJETA],
    [ancho / 2, 0],
    [ancho, PUNTA_TARJETA],
    [ancho, alto - PUNTA_TARJETA],
    [ancho / 2, alto],
    [0, alto - PUNTA_TARJETA],
  ]
    .map(([x, y]) => `${x},${y + desplazamientoY}`)
    .join(' ');
}

export type PropsTarjetaPregunta = {
  /** Línea corta sobre la pregunta (nombre de la estación). */
  etiqueta: string;
  enunciado: string;
  /** Ronda del juego: relleno mínimo sobre las puntas, para que todo quepa sin desplazarse. */
  compacta?: boolean;
  testID?: string;
};

/**
 * Pregunta en una tarjeta hexagonal blanca que crece con el texto: la forma se dibuja detrás, a la medida
 * del contenido, con borde fino y sombra de forma (como `Hexagono`). Sube sobre la banda del encabezado
 * (margen negativo), en el Desafío y en el Quiz.
 */
export function TarjetaPregunta({
  etiqueta,
  enunciado,
  compacta = false,
  testID = 'desafio-pregunta',
}: PropsTarjetaPregunta) {
  const [medida, setMedida] = useState({ ancho: 0, alto: 0 });
  const alMedir = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setMedida({ ancho: width, alto: height });
  };
  const altoForma = medida.alto - sombraForma.desplazamiento;
  const dibujable = medida.ancho > 0 && altoForma > 2 * PUNTA_TARJETA;
  return (
    <View
      testID={testID}
      onLayout={alMedir}
      style={[estilos.tarjeta, compacta && estilos.tarjetaCompacta]}
    >
      {dibujable ? (
        <Svg
          width={medida.ancho}
          height={medida.alto}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        >
          <Polygon
            points={puntosTarjeta(medida.ancho, altoForma, sombraForma.desplazamiento)}
            fill={colores.sombra}
            fillOpacity={sombraForma.opacidad}
          />
          <Polygon
            testID={`${testID}-forma`}
            points={puntosTarjeta(medida.ancho, altoForma)}
            fill={colores.fondo}
            stroke={colores.borde}
            strokeWidth={grosorBorde.fino}
            strokeLinejoin="round"
          />
        </Svg>
      ) : null}
      <Texto variante="etiqueta" tono="suave" centrado>
        {etiqueta}
      </Texto>
      <Titulo centrado style={tipografia.subtitulo}>
        {enunciado}
      </Titulo>
    </View>
  );
}

const estilos = StyleSheet.create({
  tarjeta: {
    marginTop: -espaciado.xl,
    marginHorizontal: espaciado.md,
    gap: espaciado.sm,
    paddingHorizontal: espaciado.lg,
    paddingTop: PUNTA_TARJETA + espaciado.sm,
    paddingBottom: PUNTA_TARJETA + espaciado.sm + sombraForma.desplazamiento,
  },
  tarjetaCompacta: {
    gap: espaciado.xs,
    paddingTop: PUNTA_TARJETA,
    paddingBottom: PUNTA_TARJETA + sombraForma.desplazamiento,
  },
});
