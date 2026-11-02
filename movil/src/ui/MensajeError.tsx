import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colores, espaciado, tamanoIcono } from '@/tema';
import { Boton } from './Boton';
import { Texto } from './Texto';

export type PropsMensajeError = {
  /** Qué pasó y qué hacer, en frases cortas. */
  mensaje: string;
  onReintentar?: () => void;
  textoReintentar?: string;
};

export function MensajeError({
  mensaje,
  onReintentar,
  textoReintentar = 'Reintentar',
}: PropsMensajeError) {
  return (
    <View style={estilos.caja}>
      <View
        accessible
        accessibilityRole="alert"
        accessibilityLiveRegion="assertive"
        style={estilos.mensaje}
      >
        <Ionicons
          name="alert-circle"
          size={tamanoIcono.grande}
          color={colores.error}
          accessible={false}
        />
        <Texto tono="error" centrado>
          {mensaje}
        </Texto>
      </View>
      {onReintentar ? (
        <Boton
          titulo={textoReintentar}
          variante="secundario"
          icono="refresh"
          onPress={onReintentar}
        />
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  mensaje: { alignItems: 'center', gap: espaciado.md },
  caja: {
    alignItems: 'center',
    gap: espaciado.md,
    padding: espaciado.lg,
  },
});
