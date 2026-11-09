import { useState, type ReactNode } from 'react';
import {
  ScrollView,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { anchoMaximoContenido, colores, espaciado, grosorBorde, opacidad } from '@/tema';

// Margen de redondeo entre el alto del contenido y el del visor (medidas en punto flotante).
const TOLERANCIA_MEDIDA = 1;

export type PropsPantalla = {
  children: ReactNode;
  /** Si es true (por defecto) el contenido se desplaza, para que crezca con el texto al 200 %. */
  desplazable?: boolean;
  /**
   * Con true, el desplazamiento solo se activa cuando el contenido no cabe en el visor (letra grande o
   * pantalla pequeña). Úsalo en pantallas sin campos de texto: en iOS el teclado no cambia la medida del
   * visor y un campo podría quedar tapado sin poder desplazar.
   */
  desplazarSoloSiDesborda?: boolean;
  /** Elementos fijos al pie, fuera del área desplazable (p. ej. la acción principal): siempre visibles. */
  pie?: ReactNode;
  /** Con true, oscurece el contenido detrás del pie (no bloquea toques) para separar un panel abierto. */
  velo?: boolean;
  /** Fondo de sección (`superficie`) en lugar de blanco. */
  fondoSuave?: boolean;
  contenidoStyle?: StyleProp<ViewStyle>;
  testID?: string;
};

export function Pantalla({
  children,
  desplazable = true,
  desplazarSoloSiDesborda = false,
  pie,
  velo = false,
  fondoSuave = false,
  contenidoStyle,
  testID,
}: PropsPantalla) {
  const [altoVisor, setAltoVisor] = useState(0);
  const [altoContenido, setAltoContenido] = useState(0);
  const fondo = fondoSuave ? colores.superficie : colores.fondo;
  const interior = <View style={[estilos.columna, contenidoStyle]}>{children}</View>;

  // Sin medir el visor se asume que desborda: es preferible poder desplazar a dejar contenido atrapado.
  const desborda = altoVisor === 0 || altoContenido > altoVisor + TOLERANCIA_MEDIDA;
  const desplazamientoActivo = !desplazarSoloSiDesborda || desborda;

  return (
    <SafeAreaView testID={testID} style={[estilos.raiz, { backgroundColor: fondo }]}>
      <View style={estilos.visor}>
        {desplazable ? (
          <ScrollView
            testID="pantalla-desplazable"
            style={estilos.visor}
            contentContainerStyle={estilos.scroll}
            keyboardShouldPersistTaps="handled"
            scrollEnabled={desplazamientoActivo}
            onLayout={(e: LayoutChangeEvent) => setAltoVisor(e.nativeEvent.layout.height)}
            onContentSizeChange={(_ancho: number, alto: number) => setAltoContenido(alto)}
          >
            {interior}
          </ScrollView>
        ) : (
          <View style={[estilos.visor, estilos.scroll]}>{interior}</View>
        )}
        {velo ? (
          <View
            testID="pantalla-velo"
            pointerEvents="none"
            accessible={false}
            importantForAccessibility="no-hide-descendants"
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: colores.texto, opacity: opacidad.veloPanel },
            ]}
          />
        ) : null}
      </View>
      {pie !== undefined ? (
        // El borde superior solo se ve cuando hay más contenido detrás del pie (siempre ocupa su grosor,
        // para que el pie no salte al aparecer).
        <View
          testID="pantalla-pie"
          style={[
            estilos.pie,
            { backgroundColor: fondo },
            { borderTopColor: desplazable && desborda ? colores.borde : colores.transparente },
          ]}
        >
          <View style={estilos.columnaPie}>{pie}</View>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
  visor: { flex: 1 },
  scroll: {
    flexGrow: 1,
    alignItems: 'center',
  },
  columna: {
    flexGrow: 1,
    width: '100%',
    maxWidth: anchoMaximoContenido,
    paddingHorizontal: espaciado.md,
    paddingVertical: espaciado.md,
  },
  pie: {
    alignItems: 'center',
    borderTopWidth: grosorBorde.fino,
  },
  columnaPie: {
    width: '100%',
    maxWidth: anchoMaximoContenido,
    gap: espaciado.sm,
    paddingHorizontal: espaciado.md,
    paddingVertical: espaciado.sm,
  },
});
