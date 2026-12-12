import { useState, type ReactNode } from 'react';
import {
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { altoMinimoIlustracion } from '@/tema';

/** Medida que la banda reporta a su contenido (pt). */
export type MedidaBanda = { ancho: number; alto: number };

export type PropsBandaElastica = {
  /** Contenido decorativo (sin texto). Recibe la medida de la banda y solo se dibuja si cabe. */
  children: (medida: MedidaBanda) => ReactNode;
  /** Bajo este alto no se dibuja nada (por defecto `altoMinimoIlustracion`). */
  altoMinimo?: number;
  /** Tope de alto como fracción del ancho medido (proporción natural de un dibujo). */
  proporcionMaxima?: number;
  /** Tope de alto absoluto en pt. */
  altoMaximo?: number;
  /** Alineación del contenido dentro de la capa de la banda (p. ej. apoyado abajo y centrado). */
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/**
 * Banda decorativa elástica: no pide alto propio, toma el alto libre de una columna que crece (hasta sus
 * topes) y se encoge hasta ocultar su contenido cuando falta espacio. Es lo primero que cede: con letra
 * grande o en pantallas bajas desaparece y el texto conserva todo su espacio. Oculta al lector de
 * pantalla y no recibe toques.
 *
 * El contenido va en una capa absoluta: nunca aporta alto a la banda. Dentro de un ScrollView, Yoga mide el
 * contenido sin alto definido e ignora `flexBasis: 0`; si el dibujo fuera en el flujo con alto fijo, la banda
 * tomaría ese alto y ya no cedería cuando otro contenido crece (p. ej. al cargar la fuente o el número de
 * estaciones), dejando el final de la pantalla bajo el pie.
 */
export function BandaElastica({
  children,
  altoMinimo = altoMinimoIlustracion,
  proporcionMaxima,
  altoMaximo,
  style,
  testID = 'banda-elastica',
}: PropsBandaElastica) {
  const [medida, setMedida] = useState<MedidaBanda>({ ancho: 0, alto: 0 });
  const alMedir = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setMedida({ ancho: width, alto: height });
  };
  const visible = medida.alto >= altoMinimo;
  // Nunca más alta que sus topes: el sobrante queda como fondo liso alrededor.
  const topes = [
    proporcionMaxima !== undefined && medida.ancho > 0
      ? medida.ancho * proporcionMaxima
      : undefined,
    altoMaximo,
  ].filter((t): t is number => t !== undefined);
  const tope = topes.length > 0 ? { maxHeight: Math.min(...topes) } : null;
  return (
    <View
      testID={testID}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      onLayout={alMedir}
      style={[estilos.banda, tope]}
    >
      {visible ? (
        <View testID={`${testID}-capa`} style={[StyleSheet.absoluteFill, style]}>
          {children(medida)}
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  // Base 0: no pide alto propio; solo toma el que sobra. En un ScrollView que desborda queda en 0.
  banda: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minHeight: 0, overflow: 'hidden' },
});
