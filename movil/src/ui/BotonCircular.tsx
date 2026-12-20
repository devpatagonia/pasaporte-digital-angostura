import { useTraduccion } from '@/idiomas/Idioma';
import { Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  colores,
  elevacion,
  escalaPresionado,
  espaciado,
  opacidad,
  radio,
  tamanoIcono,
  tactilMinimo,
} from '@/tema';

// Botón circular de 48 × 48 (≥ tactilMinimo).
const LADO_BOTON = tactilMinimo + espaciado.xs;

export type PropsBotonCircular = {
  icono: keyof typeof Ionicons.glyphMap;
  /** Etiqueta accesible (obligatoria: el botón no tiene texto visible). */
  etiqueta: string;
  onPress: () => void;
  testID?: string;
};

/** Botón redondo blanco con ícono oscuro (atrás, cerrar). Sirve sobre cielo claro y sobre naranja. */
export function BotonCircular({ icono, etiqueta, onPress, testID }: PropsBotonCircular) {
  const traducir = useTraduccion();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={traducir(etiqueta)}
      onPress={onPress}
      style={({ pressed }) => [estilos.boton, pressed && estilos.presionado]}
    >
      <Ionicons name={icono} size={tamanoIcono.normal} color={colores.texto} accessible={false} />
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  boton: {
    width: LADO_BOTON,
    height: LADO_BOTON,
    borderRadius: radio.completo,
    backgroundColor: colores.fondo,
    alignItems: 'center',
    justifyContent: 'center',
    ...elevacion.tarjeta,
  },
  presionado: { opacity: opacidad.presionado, transform: [{ scale: escalaPresionado }] },
});
