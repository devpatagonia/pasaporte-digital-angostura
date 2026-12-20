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

export type PropsChip = {
  texto: string;
  /**
   * Si se entrega, el chip es un filtro tocable (rol botón, alto ≥ 44). Sin `onPress` es una etiqueta
   * informativa pequeña (p. ej. «Flora» sobre una tarjeta).
   */
  onPress?: () => void;
  /** Solo filtros: el seleccionado lleva fondo azul, letra más gruesa y ✓ (no solo color, RNF06). */
  seleccionado?: boolean;
  /** Si se omite, se usa el texto visible. Debe empezar con ese texto (lo que se ve es lo que se dice). */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  /**
   * Solo etiquetas (sin `onPress`): ícono decorativo antes del texto (p. ej. ✓ de «Descubierta»). El
   * texto siempre acompaña al ícono (RNF06).
   */
  icono?: keyof typeof Ionicons.glyphMap;
  /** Color del ícono de la etiqueta (por defecto `primario`, ≥ 3:1 sobre blanco). */
  colorIcono?: string;
  testID?: string;
};

/** Filtro (Todas · Flora · Fauna) o etiqueta corta. */
export function Chip({
  texto,
  onPress,
  seleccionado = false,
  accessibilityLabel,
  accessibilityHint,
  icono,
  colorIcono = colores.primario,
  testID,
}: PropsChip) {
  const traducir = useTraduccion();
  if (!onPress) {
    return (
      <View
        testID={testID}
        accessible
        accessibilityLabel={traducir(accessibilityLabel ?? texto)}
        style={[estilos.etiqueta, icono !== undefined && estilos.etiquetaConIcono]}
      >
        {icono !== undefined ? (
          <Ionicons
            testID="chip-icono"
            name={icono}
            size={tamanoIcono.pequeno}
            color={colorIcono}
            accessible={false}
          />
        ) : null}
        <Texto variante="etiqueta" style={estilos.texto}>
          {texto}
        </Texto>
      </View>
    );
  }

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={traducir(accessibilityLabel ?? texto)}
      accessibilityHint={traducir(accessibilityHint)}
      accessibilityState={{ selected: seleccionado }}
      onPress={onPress}
      style={({ pressed }) => [
        estilos.filtro,
        seleccionado ? estilos.seleccionado : estilos.normal,
        pressed && { opacity: opacidad.presionado },
      ]}
    >
      {seleccionado ? (
        <Ionicons
          testID="chip-marca"
          name="checkmark"
          size={tamanoIcono.normal}
          color={colores.primarioTexto}
          accessible={false}
        />
      ) : null}
      <Texto
        variante={seleccionado ? 'chipSeleccionado' : 'chip'}
        tono={seleccionado ? 'sobrePrimario' : 'normal'}
        style={estilos.texto}
      >
        {texto}
      </Texto>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  filtro: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: espaciado.xs,
    minHeight: tactilMinimo,
    minWidth: tactilMinimo,
    paddingHorizontal: espaciado.md,
    paddingVertical: espaciado.xs,
    borderRadius: radio.completo,
  },
  // Borde gris oscuro (no el `borde` claro): el contorno del filtro se ve al sol.
  normal: {
    backgroundColor: colores.fondo,
    borderWidth: grosorBorde.fino,
    borderColor: colores.textoSuave,
  },
  seleccionado: {
    backgroundColor: colores.primario,
    borderWidth: grosorBorde.grueso,
    borderColor: colores.primario,
  },
  texto: { flexShrink: 1 },
  etiqueta: {
    alignSelf: 'flex-start',
    paddingVertical: espaciado.xs,
    paddingHorizontal: espaciado.sm,
    backgroundColor: colores.fondo,
    borderWidth: grosorBorde.fino,
    borderColor: colores.borde,
    borderRadius: radio.completo,
  },
  etiquetaConIcono: { flexDirection: 'row', alignItems: 'center', gap: espaciado.xs },
});
