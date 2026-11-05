import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colores, elevacion, espaciado, opacidad, radio, tamanoIcono, tactilMinimo } from '@/tema';
import { Ilustracion, type VarianteIlustracion } from './Ilustracion';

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
  testID?: string;
};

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
  testID,
}: PropsEncabezadoIlustrado) {
  const hayBotones = Boolean(onAtras || accionDerecha);
  const hayContenido = hayBotones || children !== undefined;
  return (
    <View testID={testID} style={estilos.raiz}>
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
      <View>
        <Ilustracion variante={variante} testID="encabezado-ilustracion" />
        {flotante !== undefined ? (
          <View testID="encabezado-flotante" pointerEvents="box-none" style={estilos.flotante}>
            {flotante}
          </View>
        ) : null}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { width: '100%' },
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
