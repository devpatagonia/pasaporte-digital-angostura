import { useTraduccion } from '@/idiomas/Idioma';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  colores,
  espaciado,
  grosorBorde,
  opacidad,
  radio,
  tactilMinimo,
  tamanoIcono,
} from '@/tema';
import { Texto } from './Texto';

export type PropsCasillaVerificacion = {
  /** Frase visible junto a la casilla; también es su nombre accesible. */
  texto: string;
  marcada: boolean;
  onCambiar: (marcada: boolean) => void;
  deshabilitada?: boolean;
  testID?: string;
};

/**
 * Casilla de aceptación (rol `checkbox`): toda la fila es tocable (≥ 44 pt de alto) y el estado se ve con
 * ícono (casilla vacía / con ✓) además del color del borde. Crece con el texto al 200 %.
 */
export function CasillaVerificacion({
  texto,
  marcada,
  onCambiar,
  deshabilitada = false,
  testID,
}: PropsCasillaVerificacion) {
  const traducir = useTraduccion();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="checkbox"
      accessibilityLabel={traducir(texto)}
      accessibilityState={{ checked: marcada, disabled: deshabilitada }}
      disabled={deshabilitada}
      onPress={() => onCambiar(!marcada)}
      style={({ pressed }) => [
        estilos.fila,
        marcada && estilos.filaMarcada,
        deshabilitada && { opacity: opacidad.deshabilitado },
        pressed && !deshabilitada && { opacity: opacidad.presionado },
      ]}
    >
      <Ionicons
        name={marcada ? 'checkbox' : 'square-outline'}
        size={tamanoIcono.normal}
        color={marcada ? colores.primario : colores.textoSuave}
        accessible={false}
      />
      <View style={estilos.texto}>
        <Texto>{texto}</Texto>
      </View>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  fila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.sm,
    minHeight: tactilMinimo,
    paddingHorizontal: espaciado.md,
    paddingVertical: espaciado.sm,
    borderRadius: radio.md,
    borderWidth: grosorBorde.grueso,
    borderColor: colores.borde,
    backgroundColor: colores.fondo,
  },
  filaMarcada: { borderColor: colores.primario },
  texto: { flex: 1 },
});
