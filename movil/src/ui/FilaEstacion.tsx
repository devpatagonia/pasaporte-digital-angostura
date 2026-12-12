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
import {
  CHIP_ESTADO_MAPA,
  TEXTO_ESTACION_GUIADA,
  etiquetaEstacion,
  pistaEstacion,
  type EstadoMapa,
} from './estadoMapa';

export type PropsFilaEstacion = {
  numero: number;
  nombre: string;
  estado: EstadoMapa;
  /** Estación con sello y desafío respondido (o sin desafío): el chip dice «★ Completada». */
  completada?: boolean;
  /** Estación guiada (no autoguiada): bajo el nombre dice «Estación guiada» con un ícono de personas. */
  guiada?: boolean;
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
 * misma acción que el sello del plano; su etiqueta dice «Estación N, nombre, estado». La estación guiada
 * lleva bajo el nombre «Estación guiada» (ícono + texto) y su etiqueta lo incluye tras el nombre.
 *
 * Sin alturas fijas ni `numberOfLines` (RNF06): el nombre y el chip van en una fila que se envuelve. El
 * nombre nunca queda más angosto que `anchoMinimoNombreFila` × escala; si junto a él no cabe el chip, el
 * chip baja bajo el nombre. Con letra ≥ `escalaTextoUnaColumna` nombre y chip van en columna.
 */
export function FilaEstacion({
  numero,
  nombre,
  estado,
  completada = false,
  guiada = false,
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
      accessibilityLabel={etiquetaEstacion(numero, nombre, estado, mostrarCompletada, guiada)}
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
        <View
          testID={testID ? `${testID}-textos` : undefined}
          style={chipBajoNombre ? estilos.textosColumna : estilos.textos}
        >
          <View
            testID={testID ? `${testID}-nombre` : undefined}
            style={
              chipBajoNombre
                ? estilos.nombreColumna
                : [estilos.nombre, { flexBasis: anchoMinimoNombreFila * escala }]
            }
          >
            <Texto>{nombre}</Texto>
            {guiada ? (
              <View testID={testID ? `${testID}-guiada` : undefined} style={estilos.guiada}>
                <Ionicons
                  name="people-outline"
                  size={tamanoIcono.pequeno}
                  color={colores.textoSuave}
                  accessible={false}
                />
                <Texto variante="pequeno" tono="suave" style={estilos.textoGuiada}>
                  {TEXTO_ESTACION_GUIADA}
                </Texto>
              </View>
            ) : null}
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
  // Sin encoger bajo la base: así Yoga baja el chip a otra línea en vez de aplastar el nombre (con
  // `flexShrink: 1` el nombre quedaba de dos letras de ancho). Crece para llenar la línea.
  nombre: { flexGrow: 1, flexShrink: 0 },
  // Letra grande: columna, sin porcentajes (en el dispositivo `flexBasis: '100%'` se resolvía casi a 0 y el
  // chip quedaba junto a un nombre de dos letras de ancho).
  textosColumna: { flex: 1, alignItems: 'flex-start', gap: espaciado.xs },
  nombreColumna: { alignSelf: 'stretch' },
  guiada: { flexDirection: 'row', alignItems: 'center', gap: espaciado.xs },
  textoGuiada: { flexShrink: 1 },
});
