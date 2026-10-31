import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { anchoMaximoContenido, colores, espaciado } from '@/tema';

export type PropsPantalla = {
  children: ReactNode;
  /** Si es true (por defecto) el contenido se desplaza, para que crezca con el texto al 200 %. */
  desplazable?: boolean;
  /** Fondo de sección (`superficie`) en lugar de blanco. */
  fondoSuave?: boolean;
  contenidoStyle?: StyleProp<ViewStyle>;
  testID?: string;
};

export function Pantalla({
  children,
  desplazable = true,
  fondoSuave = false,
  contenidoStyle,
  testID,
}: PropsPantalla) {
  const fondo = fondoSuave ? colores.superficie : colores.fondo;
  const interior = <View style={[estilos.columna, contenidoStyle]}>{children}</View>;

  return (
    <SafeAreaView testID={testID} style={[estilos.raiz, { backgroundColor: fondo }]}>
      {desplazable ? (
        <ScrollView contentContainerStyle={estilos.scroll} keyboardShouldPersistTaps="handled">
          {interior}
        </ScrollView>
      ) : (
        <View style={estilos.scroll}>{interior}</View>
      )}
    </SafeAreaView>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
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
});
