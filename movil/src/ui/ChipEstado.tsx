import { useTraduccion } from '@/idiomas/Idioma';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colores, espaciado, grosorBorde, radio, tamanoIcono } from '@/tema';
import { Texto } from './Texto';

// «visitada» es el nombre interno (RN02); al visitante se le dice «sello» (01_pantallas.md).
export type EstadoEstacion = 'pendiente' | 'visitada' | 'completada';
/**
 * Estados que muestra el chip. «siguiente» no es un estado guardado: es la pendiente de menor `orden` que
 * el mapa y el pasaporte sugieren visitar (el orden es libre).
 */
export type EstadoChip = EstadoEstacion | 'siguiente';

type Definicion = {
  icono: keyof typeof Ionicons.glyphMap;
  texto: string;
  /** Color del borde (y del ícono si no se indica `colorIcono`). */
  color: string;
  colorIcono?: string;
  grosor?: number;
};

const DEFINICION = {
  pendiente: { icono: 'ellipse-outline', texto: 'Pendiente', color: colores.pendiente },
  // Borde naranja grueso como el sello «Siguiente» del mapa; el ícono va oscuro (el naranja sobre blanco
  // no llega a 3:1).
  siguiente: {
    icono: 'footsteps',
    texto: 'Siguiente',
    color: colores.acento,
    colorIcono: colores.texto,
    grosor: grosorBorde.grueso,
  },
  visitada: { icono: 'checkmark-circle', texto: 'Sello obtenido', color: colores.visitada },
  completada: { icono: 'star', texto: 'Completada', color: colores.completada },
} as const satisfies Record<EstadoChip, Definicion>;

export type PropsChipEstado = {
  estado: EstadoChip;
  testID?: string;
};

/** Estado de una estación: siempre ícono + texto, nunca solo color (RNF06). */
export function ChipEstado({ estado, testID }: PropsChipEstado) {
  const traducir = useTraduccion();
  const definicion: Definicion = DEFINICION[estado];
  const { icono, texto, color } = definicion;
  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={traducir(texto)}
      style={[
        estilos.chip,
        { borderColor: color, borderWidth: definicion.grosor ?? grosorBorde.fino },
      ]}
    >
      <Ionicons
        name={icono}
        size={tamanoIcono.normal}
        color={definicion.colorIcono ?? color}
        accessible={false}
      />
      <Texto variante="etiqueta" style={estilos.texto}>
        {texto}
      </Texto>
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
    borderRadius: radio.completo,
  },
  texto: { flexShrink: 1 },
});
