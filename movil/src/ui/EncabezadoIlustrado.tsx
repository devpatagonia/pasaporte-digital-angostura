import { useState, type ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { altoMinimoIlustracion, colores, espaciado } from '@/tema';
import { BotonCircular, type PropsBotonCircular } from './BotonCircular';
import { Ilustracion, proporcionIlustracion, type VarianteIlustracion } from './Ilustracion';
import { Texto } from './Texto';

/** Botón circular del encabezado (48 × 48) con ícono y etiqueta accesible obligatoria. */
export type AccionEncabezado = Omit<PropsBotonCircular, 'testID'>;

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
  /**
   * Dónde va la etiqueta «Ilustración provisional»: `dentro` (arriba a la izquierda, sobre el cielo del
   * dibujo) o `pie` (debajo del dibujo, sobre blanco). Con un `flotante` grande, `pie` evita que el
   * hexágono tape la etiqueta cuando el texto al 200 % la parte en dos líneas.
   */
  etiquetaIlustracion?: 'dentro' | 'pie';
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
  etiquetaIlustracion = 'dentro',
  testID,
}: PropsEncabezadoIlustrado) {
  const etiquetaAlPie = etiquetaIlustracion === 'pie';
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
          <Ilustracion
            variante={variante}
            etiqueta={!etiquetaAlPie}
            testID="encabezado-ilustracion"
          />
          {flotante !== undefined ? (
            <View testID="encabezado-flotante" pointerEvents="box-none" style={estilos.flotante}>
              {flotante}
            </View>
          ) : null}
        </View>
      )}
      {etiquetaAlPie && !elastico ? (
        // Decorativa como la ilustración: oculta al lector de pantalla.
        <View
          testID="encabezado-etiqueta-pie"
          accessible={false}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={estilos.etiquetaPie}
        >
          <Texto variante="etiqueta" tono="suave">
            Ilustración provisional
          </Texto>
        </View>
      ) : null}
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
  etiquetaPie: { paddingHorizontal: espaciado.md, paddingTop: espaciado.xs },
});
