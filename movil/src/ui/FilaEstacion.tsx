import type { ReactNode } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  anchoMinimoNombreFila,
  colores,
  escalaTextoUnaColumna,
  espaciado,
  tamanoIcono,
} from '@/tema';
import { ChipEstado } from './ChipEstado';
import { SelloMapa } from './SelloMapa';
import { Tarjeta } from './Tarjeta';
import { Texto } from './Texto';
import { CHIP_ESTADO_MAPA, etiquetaEstacion, pistaEstacion, type EstadoMapa } from './estadoMapa';

export type PropsFilaEstacion = {
  numero: number;
  nombre: string;
  estado: EstadoMapa;
  /** Estación con sello y desafío respondido (o sin desafío): el chip dice «★ Completada». */
  completada?: boolean;
  /**
   * Hexágono decorativo de la fila (no tocable: la fila es el botón). Por defecto, el sello del mapa;
   * el Pasaporte entrega el suyo (color de la paleta).
   */
  sello?: ReactNode;
  onPress: () => void;
  testID?: string;
};

/**
 * Fila compacta de la lista de estaciones (Mapa y Pasaporte con letra grande): hexágono con el número,
 * nombre y chip de estado (ícono + texto) a su derecha, y la flecha «›». Toda la fila es un botón con la
 * misma acción que el sello del plano; su etiqueta dice «Estación N, nombre, estado».
 *
 * Sin alturas fijas ni `numberOfLines` (RNF06): el nombre y el chip van en una fila que se envuelve. El
 * nombre nunca queda más angosto que `anchoMinimoNombreFila` × escala; si junto a él no cabe el chip, el
 * chip baja bajo el nombre. Con letra ≥ `escalaTextoUnaColumna` el chip va siempre en su propia línea.
 */
export function FilaEstacion({
  numero,
  nombre,
  estado,
  completada = false,
  sello,
  onPress,
  testID,
}: PropsFilaEstacion) {
  const { fontScale } = useWindowDimensions();
  const escala = fontScale || 1;
  const chipBajoNombre = escala >= escalaTextoUnaColumna;
  const mostrarCompletada = completada && estado === 'sellada';
  return (
    <Tarjeta
      testID={testID}
      onPress={onPress}
      accessibilityLabel={etiquetaEstacion(numero, nombre, estado, mostrarCompletada)}
      accessibilityHint={pistaEstacion(estado)}
      style={estilos.tarjeta}
    >
      <View style={estilos.fila}>
        {sello ?? (
          <SelloMapa
            estado={estado}
            numero={numero}
            completada={mostrarCompletada}
            tamano="pequeno"
          />
        )}
        <View testID={testID ? `${testID}-textos` : undefined} style={estilos.textos}>
          <View
            testID={testID ? `${testID}-nombre` : undefined}
            style={[
              estilos.nombre,
              chipBajoNombre
                ? estilos.nombreLineaPropia
                : { flexBasis: anchoMinimoNombreFila * escala },
            ]}
          >
            <Texto>{nombre}</Texto>
          </View>
          {/* Envoltorio sin flex: el chip se centra en alto junto a un nombre de dos líneas. */}
          <View testID={testID ? `${testID}-estado` : undefined}>
            <ChipEstado estado={mostrarCompletada ? 'completada' : CHIP_ESTADO_MAPA[estado]} />
          </View>
        </View>
        <Ionicons
          name="chevron-forward"
          size={tamanoIcono.normal}
          color={colores.textoSuave}
          accessible={false}
        />
      </View>
    </Tarjeta>
  );
}

const estilos = StyleSheet.create({
  // Relleno vertical mínimo: el alto lo da el hexágono (≈ 55 dp) o el texto si crece. El horizontal es `sm`
  // para dejar ancho al nombre y al chip en la misma línea.
  tarjeta: { paddingVertical: espaciado.xs, paddingHorizontal: espaciado.sm },
  fila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.sm,
  },
  textos: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: espaciado.sm,
    rowGap: espaciado.xs,
  },
  nombre: { flexGrow: 1, flexShrink: 1 },
  nombreLineaPropia: { flexBasis: '100%' },
});
