import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { colores, espaciado } from '@/tema';
import { BandaElastica } from './BandaElastica';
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
   * hexágono tape la etiqueta cuando el texto al 200 % la parte en dos líneas. `ninguna` la omite: la
   * pantalla ya muestra una foto real con su crédito y la etiqueta confundiría.
   */
  etiquetaIlustracion?: 'dentro' | 'pie' | 'ninguna';
  testID?: string;
};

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
  const etiquetaDentro = etiquetaIlustracion === 'dentro';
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
        <BandaElastica testID="encabezado-banda" proporcionMaxima={proporcionIlustracion(variante)}>
          {() => <Ilustracion variante={variante} relleno testID="encabezado-ilustracion" />}
        </BandaElastica>
      ) : (
        <View>
          <Ilustracion
            variante={variante}
            etiqueta={etiquetaDentro}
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
