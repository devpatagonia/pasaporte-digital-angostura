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
  /** Título y datos sobre el cielo (texto oscuro). El encabezado crece con el contenido. */
  children?: ReactNode;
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

/** Ilustración arriba con botón atrás circular, acción opcional a la derecha y contenido encima. */
export function EncabezadoIlustrado({
  variante,
  onAtras,
  accionDerecha,
  children,
  testID,
}: PropsEncabezadoIlustrado) {
  return (
    <View testID={testID} style={estilos.raiz}>
      <Ilustracion variante={variante} relleno />
      <View style={estilos.contenido}>
        {onAtras || accionDerecha ? (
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
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { width: '100%', overflow: 'hidden' },
  // El espacio inferior deja ver los cerros bajo el contenido, que nunca los pisa.
  contenido: {
    gap: espaciado.md,
    paddingTop: espaciado.md,
    paddingHorizontal: espaciado.md,
    paddingBottom: espaciado.xxl,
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
