import { Image } from 'expo-image';
import { useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import { useTraduccion } from '@/idiomas/Idioma';
import {
  altoMinimoIlustracion,
  anchoMaximoContenido,
  colores,
  escalaTextoSinIlustracion,
  espaciado,
} from '@/tema';
import { BandaElastica } from './BandaElastica';
import { BotonCircular, type PropsBotonCircular } from './BotonCircular';
import { Ilustracion, proporcionIlustracion, type VarianteIlustracion } from './Ilustracion';
import { textoPieImagen } from './ImagenContenido';
import { Texto } from './Texto';

/** Foto real que reemplaza a la ilustración (misma banda y proporción), con su crédito debajo. */
export type FotoEncabezadoVista = {
  fuente: number;
  textoAlternativo: string;
  origen: string;
  licencia: string;
};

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
  /**
   * Con true (y sin `elastico`), la ilustración cede alto cuando crece la letra del sistema: con letra
   * normal se ve igual; entre 1 y `escalaTextoSinIlustracion` pierde alto en proporción (se recorta el
   * cielo de arriba y quedan los cerros y el agua) y desde ahí, o bajo `altoMinimoIlustracion`, no se
   * dibuja. Así lo que va debajo del encabezado (p. ej. el aviso de una insignia en Estación) queda a la
   * vista al abrir con letra al 200 %. Reducida, la etiqueta `dentro` pasa al pie.
   */
  cedeConLetra?: boolean;
  /**
   * Foto del tema (p. ej. la de cada estación) en lugar de la ilustración: ocupa la misma banda, cede con la
   * letra igual que el dibujo y lleva debajo «Imagen: autor · licencia». Sin texto encima. No vale con `elastico`.
   */
  foto?: FotoEncabezadoVista | null;
  testID?: string;
};

/**
 * Fracción del alto natural de la ilustración que se dibuja con la escala de texto `fontScale` en un
 * encabezado que cede con la letra: 1 con letra normal (o menor) y baja en línea recta hasta 0 en
 * `escalaTextoSinIlustracion`.
 */
export function fraccionIlustracionConLetra(fontScale: number): number {
  const escala = fontScale || 1;
  if (escala <= 1) return 1;
  return Math.max(0, (escalaTextoSinIlustracion - escala) / (escalaTextoSinIlustracion - 1));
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
  cedeConLetra = false,
  foto = null,
  testID,
}: PropsEncabezadoIlustrado) {
  const traducir = useTraduccion();
  const { width: anchoVentana, fontScale } = useWindowDimensions();
  const [anchoMedido, setAnchoMedido] = useState(0);
  const fraccion = cedeConLetra && !elastico ? fraccionIlustracionConLetra(fontScale) : 1;
  const reducida = fraccion < 1;
  // Antes de medir, el ancho de la columna de `Pantalla` (la banda nunca es más ancha).
  const anchoBanda = anchoMedido > 0 ? anchoMedido : Math.min(anchoVentana, anchoMaximoContenido);
  const altoBanda = anchoBanda * proporcionIlustracion(variante) * fraccion;
  // Decorativa: lo primero que cede. Bajo el alto mínimo no se dibuja (nada de un dibujo ilegible).
  const conIlustracion = !reducida || (fraccion > 0 && altoBanda >= altoMinimoIlustracion);
  const alMedir = (e: LayoutChangeEvent) => setAnchoMedido(e.nativeEvent.layout.width);

  const conFoto = foto !== null && !elastico;
  const etiquetaDentro = etiquetaIlustracion === 'dentro' && !reducida && !conFoto;
  // Con la banda reducida el cielo de arriba ya no está: la etiqueta `dentro` va al pie, sobre blanco.
  const etiquetaAlPie =
    conIlustracion &&
    !conFoto &&
    (etiquetaIlustracion === 'pie' || (etiquetaIlustracion === 'dentro' && reducida));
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
        <View testID="encabezado-zona-ilustracion" onLayout={cedeConLetra ? alMedir : undefined}>
          {conIlustracion && conFoto && foto !== null ? (
            <Image
              testID="encabezado-foto"
              source={foto.fuente}
              contentFit="cover"
              style={{
                width: '100%',
                aspectRatio: 1 / (proporcionIlustracion(variante) * fraccion),
              }}
              accessible
              accessibilityRole="image"
              accessibilityLabel={traducir(foto.textoAlternativo)}
            />
          ) : conIlustracion ? (
            <Ilustracion
              variante={variante}
              etiqueta={etiquetaDentro}
              testID="encabezado-ilustracion"
              // Reducida: más ancha que alta en la misma medida; el dibujo se apoya abajo (xMidYMax) y
              // pierde el cielo de arriba.
              style={
                reducida
                  ? { aspectRatio: 1 / (proporcionIlustracion(variante) * fraccion) }
                  : undefined
              }
            />
          ) : null}
          {flotante !== undefined && conIlustracion ? (
            <View testID="encabezado-flotante" pointerEvents="box-none" style={estilos.flotante}>
              {flotante}
            </View>
          ) : null}
        </View>
      )}
      {conFoto && conIlustracion && foto !== null ? (
        <View testID="encabezado-credito-foto" style={estilos.etiquetaPie}>
          <Texto variante="pequeno" tono="suave">
            {textoPieImagen(foto.origen, foto.licencia)}
          </Texto>
        </View>
      ) : null}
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
