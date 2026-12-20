import { useTraduccion } from '@/idiomas/Idioma';
import { Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colores, elevacion, opacidad, tactilMinimo, tamanoIcono } from '@/tema';

/** Lado de la burbuja: holgado sobre el mínimo táctil de 44 pt (RNF06). */
export const LADO_BURBUJA = tactilMinimo + 12;

export type PropsBurbujaAsistente = {
  onPress: () => void;
  /** Posición: distancia al borde derecho e inferior de la pantalla. */
  derecha: number;
  abajo: number;
  testID?: string;
};

/** Botón flotante que abre el asistente del Centro. Ícono de chat + etiqueta para el lector (nunca solo color). */
export function BurbujaAsistente({ onPress, derecha, abajo, testID }: PropsBurbujaAsistente) {
  const traducir = useTraduccion();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={traducir('Asistente del Centro')}
      accessibilityHint={traducir(
        'Abre el chat para preguntar sobre el Centro de Visitantes. Necesita internet.',
      )}
      onPress={onPress}
      style={({ pressed }) => [
        estilos.burbuja,
        { right: derecha, bottom: abajo },
        pressed && { opacity: opacidad.presionado },
      ]}
    >
      <Ionicons
        name="chatbubble-ellipses"
        size={tamanoIcono.normal + 4}
        color={colores.primarioTexto}
        accessible={false}
      />
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  burbuja: {
    position: 'absolute',
    width: LADO_BURBUJA,
    height: LADO_BURBUJA,
    borderRadius: LADO_BURBUJA / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colores.primario,
    ...elevacion.flotante,
  },
});
