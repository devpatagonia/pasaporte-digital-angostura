import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  altoMinimoIlustracion,
  colores,
  elevacion,
  espaciado,
  opacidad,
  radio,
  tamanoIcono,
  tactilMinimo,
} from '@/tema';
import { Ilustracion, proporcionIlustracion, type VarianteIlustracion } from './Ilustracion';

// Botones circulares del encabezado: 48 × 48 (≥ tactilMinimo).
const LADO_BOTON = tactilMinimo + espaciado.xs;

export type AccionEncabezado = {
  icono: keyof typeof Ionicons.glyphMap;
  /** Etiqueta accesible (obligatoria: el botón no tiene texto visible). */
  etiqueta: string;
  onPress: () => void;
};

export type PropsEncabezadoIlustrado = {
  variante: VarianteIlustracion;
  /** Si se entrega, muestra el botón «Volver» a la izquierda. */
  onAtras?: () => void;
  accionDerecha?: AccionEncabezado;
  /**
   * Título y datos (texto oscuro) sobre cielo liso, ARRIBA de la ilustración: nunca encima del dibujo,
   * así ninguna línea de la ilustración cruza un texto, ni siquiera al 200 %. El bloque crece con el
   * contenido.
   */
  children?: ReactNode;
  /**
   * Elemento SIN texto (p. ej. un `Hexagono` con ícono) superpuesto a la ilustración, centrado y apoyado
   * en su parte baja. Es lo único que puede ir sobre el dibujo; el texto nunca.
   */
  flotante?: ReactNode;
  /**
   * Con true, la ilustración es una banda elástica: ocupa el alto libre de la pantalla (hasta su
   * proporción natural) y se encoge hasta ocultarse cuando falta espacio. El encabezado debe ser hijo
   * de una columna que crece (p. ej. el contenido de `Pantalla`). Es decorativa: es lo primero que cede.
   * En este modo no se dibuja `flotante` (la banda puede desaparecer).
   */
  elastico?: boolean;
  testID?: string;
};

/** Banda de ilustración que se adapta al alto libre; bajo `altoMinimoIlustracion` no dibuja nada. */
function BandaElastica({ variante }: { variante: VarianteIlustracion }) {
  const [medida, setMedida] = useState({ ancho: 0, alto: 0 });
  const alMedir = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setMedida({ ancho: width, alto: height });
  };
  const visible = medida.alto >= altoMinimoIlustracion;
  // Nunca más alta que su proporción natural: el sobrante queda como cielo liso encima.
  const tope =
    medida.ancho > 0 ? { maxHeight: medida.ancho * proporcionIlustracion(variante) } : null;
  return (
    <View
      testID="encabezado-banda"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      onLayout={alMedir}
      style={[estilos.banda, tope]}
    >
      {visible ? <Ilustracion variante={variante} relleno testID="encabezado-ilustracion" /> : null}
    </View>
  );
}

function BotonCircular({ icono, etiqueta, onPress }: AccionEncabezado) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      onPress={onPress}
      style={({ pressed }) => [estilos.boton, pressed && { opacity: opacidad.presionado }]}
    >
      <Ionicons name={icono} size={tamanoIcono.normal} color={colores.texto} accessible={false} />
    </Pressable>
  );
}

/**
 * Encabezado de pantalla: bloque de cielo claro con botón atrás circular, acción opcional a la derecha y
 * contenido; debajo, la ilustración como banda (solo con su etiqueta «Ilustración provisional»).
 */
export function EncabezadoIlustrado({
  variante,
  onAtras,
  accionDerecha,
  children,
  flotante,
  elastico = false,
  testID,
}: PropsEncabezadoIlustrado) {
  const hayBotones = Boolean(onAtras || accionDerecha);
  const hayContenido = hayBotones || children !== undefined;
  return (
    <View testID={testID} style={[estilos.raiz, elastico && estilos.raizElastica]}>
      {hayContenido ? (
        <View testID="encabezado-contenido" style={estilos.contenido}>
          {hayBotones ? (
            <View style={estilos.fila}>
              {onAtras ? (
                <BotonCircular icono="arrow-back" etiqueta="Volver" onPress={onAtras} />
              ) : (
                <View />
              )}
              {accionDerecha ? <BotonCircular {...accionDerecha} /> : null}
            </View>
          ) : null}
          {children}
        </View>
      ) : null}
      {elastico ? (
        <BandaElastica variante={variante} />
      ) : (
        <View>
          <Ilustracion variante={variante} testID="encabezado-ilustracion" />
          {flotante !== undefined ? (
            <View testID="encabezado-flotante" pointerEvents="box-none" style={estilos.flotante}>
              {flotante}
            </View>
          ) : null}
        </View>
      )}
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { width: '100%' },
  // Crece con el alto libre; el contenido queda arriba y la banda abajo, y el sobrante (si la banda ya
  // llegó a su proporción natural) se ve como cielo liso entre ambos.
  raizElastica: {
    flexGrow: 1,
    justifyContent: 'space-between',
    backgroundColor: colores.cieloClaro,
  },
  // Base 0: no pide alto propio; solo toma el que sobra. En un ScrollView que desborda queda en 0.
  banda: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minHeight: 0, overflow: 'hidden' },
  // Mismo color que la parte alta del cielo de la ilustración: el bloque y la banda se ven continuos.
  contenido: {
    gap: espaciado.md,
    padding: espaciado.md,
    backgroundColor: colores.cieloClaro,
  },
  flotante: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: espaciado.md,
    alignItems: 'center',
  },
  fila: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  boton: {
    width: LADO_BOTON,
    height: LADO_BOTON,
    borderRadius: radio.completo,
    backgroundColor: colores.fondo,
    alignItems: 'center',
    justifyContent: 'center',
    ...elevacion.tarjeta,
  },
});
