import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colores, espaciado, grosorBorde, radio, tamanoIcono } from '@/tema';
import { Texto } from './Texto';

// «visitada» es el nombre interno (RN02); al visitante se le dice «sello» (01_pantallas.md).
export type EstadoEstacion = 'pendiente' | 'visitada' | 'completada';

const DEFINICION = {
  pendiente: { icono: 'ellipse-outline', texto: 'Pendiente', color: colores.pendiente },
  visitada: { icono: 'checkmark-circle', texto: 'Sello obtenido', color: colores.visitada },
  completada: { icono: 'star', texto: 'Completada', color: colores.completada },
} as const satisfies Record<
  EstadoEstacion,
  { icono: keyof typeof Ionicons.glyphMap; texto: string; color: string }
>;

export type PropsChipEstado = {
  estado: EstadoEstacion;
  testID?: string;
};

/** Estado de una estación: siempre ícono + texto, nunca solo color (RNF06). */
export function ChipEstado({ estado, testID }: PropsChipEstado) {
  const { icono, texto, color } = DEFINICION[estado];
  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={texto}
      style={[estilos.chip, { borderColor: color }]}
    >
      <Ionicons name={icono} size={tamanoIcono.normal} color={color} accessible={false} />
      <Texto variante="etiqueta">{texto}</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: espaciado.xs,
    paddingVertical: espaciado.xs,
    paddingHorizontal: espaciado.sm,
    backgroundColor: colores.fondo,
    borderWidth: grosorBorde.fino,
    borderRadius: radio.completo,
  },
});
