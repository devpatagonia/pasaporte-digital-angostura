import { useState } from 'react';
import { StyleSheet, View, type DimensionValue, type LayoutChangeEvent } from 'react-native';
import Svg, { Polyline } from 'react-native-svg';
import {
  anchoMaximoPlano,
  anchoPlanoSellosMedianos,
  colores,
  espaciado,
  hexagono,
  proporcionHexagono,
  sendero,
} from '@/tema';
import { Ilustracion, proporcionIlustracion } from './Ilustracion';
import { Texto } from './Texto';
import { SelloMapa } from './SelloMapa';
import { etiquetaEstacion, fraccionPlano, pistaEstacion, type EstadoMapa } from './estadoMapa';

export type EstacionPlano = {
  codigo: string;
  /** Número visible (el `orden` del recorrido). */
  numero: number;
  nombre: string;
  /** Posición en el plano, de 0 a 100 (% del ancho y del alto, 03_contenido.md). */
  pos_x: number;
  pos_y: number;
  estado: EstadoMapa;
  /** Estación guiada (no autoguiada): su etiqueta accesible lo dice; la lista lo muestra en texto. */
  guiada?: boolean;
};

export type PropsPlanoRecorrido = {
  estaciones: readonly EstacionPlano[];
  onPressEstacion: (codigo: string) => void;
  testID?: string;
};

// Alto ÷ ancho del plano: el de su ilustración, para que el dibujo nunca se estire ni se recorte.
const PROPORCION = proporcionIlustracion('mapa');

/** Centro de un sello en píxeles, sin que el sello (ni su insignia) se salga del plano. */
function centro(fraccion: number, total: number, medida: number) {
  const margen = medida / 2 + espaciado.xs;
  return Math.min(Math.max(fraccion * total, margen), Math.max(margen, total - margen));
}

/**
 * Plano ilustrado del recorrido: embalse al centro, estaciones como sellos hexagonales en `pos_x`/`pos_y`
 * unidas por un sendero punteado en orden. Conserva la proporción de la ilustración y se centra con un
 * ancho máximo (en tablet no se estira). La misma información va en texto en la lista de la pantalla.
 */
export function PlanoRecorrido({ estaciones, onPressEstacion, testID }: PropsPlanoRecorrido) {
  const [ancho, setAncho] = useState(0);
  const alto = ancho * PROPORCION;
  const tamano = ancho >= anchoPlanoSellosMedianos ? 'mediano' : 'pequeno';
  const anchoSello = hexagono[tamano];
  const altoSello = anchoSello * proporcionHexagono;
  const enOrden = [...estaciones].sort((a, b) => a.numero - b.numero);

  const alMedir = (e: LayoutChangeEvent) => setAncho(e.nativeEvent.layout.width);

  // Antes de medir se ubica con porcentajes; medido, en píxeles y sin salirse del borde.
  const posicion = (e: EstacionPlano): { left: DimensionValue; top: DimensionValue } =>
    ancho > 0
      ? {
          left: centro(fraccionPlano(e.pos_x), ancho, anchoSello) - anchoSello / 2,
          top: centro(fraccionPlano(e.pos_y), alto, altoSello) - altoSello / 2,
        }
      : {
          left: `${fraccionPlano(e.pos_x) * 100}%`,
          top: `${fraccionPlano(e.pos_y) * 100}%`,
        };

  const puntos =
    ancho > 0
      ? enOrden
          .map(
            (e) =>
              `${centro(fraccionPlano(e.pos_x), ancho, anchoSello)},${centro(fraccionPlano(e.pos_y), alto, altoSello)}`,
          )
          .join(' ')
      : '';

  return (
    <View style={estilos.contenedor}>
      <View
        testID={testID}
        onLayout={alMedir}
        style={[estilos.plano, { aspectRatio: 1 / PROPORCION }]}
      >
        <Ilustracion variante="mapa" relleno redondeada etiqueta={false} />
        {ancho > 0 && enOrden.length > 1 ? (
          <Svg
            width={ancho}
            height={alto}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
            accessible={false}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <Polyline
              testID="plano-sendero"
              points={puntos}
              fill="none"
              stroke={colores.fondo}
              strokeWidth={sendero.grosor}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={[1, sendero.separacion]}
            />
          </Svg>
        ) : null}
        {enOrden.map((e) => (
          <View
            key={e.codigo}
            pointerEvents="box-none"
            style={[
              estilos.lugar,
              posicion(e),
              ancho > 0 ? null : { marginLeft: -anchoSello / 2, marginTop: -altoSello / 2 },
            ]}
          >
            <SelloMapa
              testID={`plano-sello-${e.codigo}`}
              estado={e.estado}
              numero={e.numero}
              tamano={tamano}
              onPress={() => onPressEstacion(e.codigo)}
              accessibilityLabel={etiquetaEstacion(
                e.numero,
                e.nombre,
                e.estado,
                false,
                e.guiada === true,
              )}
              accessibilityHint={pistaEstacion(e.estado)}
            />
          </View>
        ))}
      </View>
      {/* Pie fuera del dibujo: con letra grande crece hacia abajo sin tapar ningún sello. */}
      <Texto variante="etiqueta" tono="suave" style={estilos.pie}>
        Ilustración provisional
      </Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  contenedor: { width: '100%', maxWidth: anchoMaximoPlano, alignSelf: 'center', gap: espaciado.xs },
  pie: { textAlign: 'left' },
  plano: {
    width: '100%',
    maxWidth: anchoMaximoPlano,
    alignSelf: 'center',
  },
  lugar: { position: 'absolute' },
});
