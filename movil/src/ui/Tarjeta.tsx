import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colores, elevacion, espaciado, grosorBorde, opacidad, radio, tactilMinimo } from '@/tema';

export type PropsTarjeta = {
  children: ReactNode;
  /** Si se entrega, la tarjeta es tocable (rol botón). */
  onPress?: () => void;
  /** Recomendada si es tocable; describe el contenido y la acción. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

export function Tarjeta({
  children,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  style,
  testID,
}: PropsTarjeta) {
  if (onPress) {
    return (
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
        onPress={onPress}
        style={({ pressed }) => [
          estilos.tarjeta,
          pressed && { opacity: opacidad.presionado },
          style,
        ]}
      >
        {children}
      </Pressable>
    );
  }
  return (
    <View testID={testID} style={[estilos.tarjeta, style]}>
      {children}
    </View>
  );
}

const estilos = StyleSheet.create({
  tarjeta: {
    backgroundColor: colores.fondo,
    borderRadius: radio.lg,
    borderWidth: grosorBorde.fino,
    borderColor: colores.borde,
    padding: espaciado.md,
    minHeight: tactilMinimo,
    ...elevacion.tarjeta,
  },
});
