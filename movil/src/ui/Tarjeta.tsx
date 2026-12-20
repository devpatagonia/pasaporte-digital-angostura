import { useTraduccion } from '@/idiomas/Idioma';
import type { ReactNode, Ref } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type HostInstance,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import {
  colores,
  elevacion,
  escalaPresionado,
  espaciado,
  grosorBorde,
  opacidad,
  radio,
  tactilMinimo,
} from '@/tema';

export type PropsTarjeta = {
  children: ReactNode;
  /** Si se entrega, la tarjeta es tocable (rol botón). */
  onPress?: () => void;
  /** Recomendada si es tocable; describe el contenido y la acción. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  /** Para devolver el foco del lector a la tarjeta (p. ej. al cerrar el modal que abrió). */
  ref?: Ref<HostInstance>;
};

export function Tarjeta({
  children,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  style,
  testID,
  ref,
}: PropsTarjeta) {
  const traducir = useTraduccion();
  if (onPress) {
    return (
      <Pressable
        ref={ref}
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={traducir(accessibilityLabel)}
        accessibilityHint={traducir(accessibilityHint)}
        onPress={onPress}
        style={({ pressed }) => [estilos.tarjeta, pressed && estilos.presionada, style]}
      >
        {children}
      </Pressable>
    );
  }
  return (
    <View ref={ref} testID={testID} style={[estilos.tarjeta, style]}>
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
  // Al presionar: más tenue y un poco más chica (cambio instantáneo, sin animación).
  presionada: { opacity: opacidad.presionado, transform: [{ scale: escalaPresionado }] },
});
