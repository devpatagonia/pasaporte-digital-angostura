import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { anchoMinimoTableta, colores } from '@/tema';

// Fondos entregados y autorizados por el Centro (04_marca.md, excepción de color de la Bienvenida).
// JPEG sin metadatos, ≤ 300 KB (RNF12): teléfono 900 × 1600 (9:16) y tableta 1200 × 1600 (3:4).
export const FONDO_TELEFONO = require('../../assets/bienvenida/fondo-telefono.jpg');
export const FONDO_TABLETA = require('../../assets/bienvenida/fondo-tableta.jpg');

export type PropsFondoPaisaje = {
  testID?: string;
};

/**
 * Paisaje del Centro a pantalla completa (Bienvenida). Elige la versión de teléfono o de tableta según el
 * ancho de la ventana y la recorta para cubrir sin deformarse. Es solo decorativo: oculto al lector de
 * pantalla, sin toques y **sin texto directo encima** (todo texto va en superficies de la paleta).
 * Mientras se decodifica se ve `cieloClaro`, para que no destelle blanco.
 */
export function FondoPaisaje({ testID = 'fondo-paisaje' }: PropsFondoPaisaje) {
  const { width } = useWindowDimensions();
  const tableta = width >= anchoMinimoTableta;
  return (
    <View
      testID={testID}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, estilos.raiz]}
    >
      <Image
        testID={`${testID}-${tableta ? 'tableta' : 'telefono'}`}
        source={tableta ? FONDO_TABLETA : FONDO_TELEFONO}
        accessible={false}
        contentFit="cover"
        contentPosition="center"
        style={StyleSheet.absoluteFill}
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { backgroundColor: colores.cieloClaro },
});
