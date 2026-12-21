import { Image } from 'expo-image';
import { useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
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
import type { FuenteImagenVista } from './ImagenContenido';
import { Texto } from './Texto';

/** Foto real que reemplaza a la ilustración como portada (el crédito queda en los datos, no se muestra). */
export type FotoEncabezadoVista = {
  fuente: FuenteImagenVista;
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
   * letra igual que el dibujo. Sin texto encima ni crédito visible (21/12/2026). No vale con `elastico`.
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
  if (conFoto && foto !== null) {
    return (
      <EncabezadoConFoto
        foto={foto}
        etiquetaFoto={traducir(foto.textoAlternativo)}
        onAtras={onAtras}
        accionDerecha={accionDerecha}
        // Portada: la foto llena el encabezado (alto ≈ ancho); con letra grande cede como el dibujo.
        altoMinimo={anchoBanda * PROPORCION_PORTADA * Math.max(fraccion, 0.5)}
        alMedir={cedeConLetra ? alMedir : undefined}
        testID={testID}
      >
        {children}
      </EncabezadoConFoto>
    );
  }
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
          {conIlustracion ? (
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

/** Alto de la portada con foto respecto de su ancho (casi cuadrada, como una portada de viaje). */
const PROPORCION_PORTADA = 1.05;
/** Opacidad del velo oscuro detrás del texto: blanco sobre la foto más clara queda sobre 4,5:1 (RNF06). */
const OPACIDAD_VELO = 0.74;
/** Alto del degradado que funde la foto con el velo, sobre el bloque de texto. */
const ALTO_FUNDIDO = 96;

/**
 * Portada con foto (21/12/2026, pedido del usuario con referencias): la foto cubre todo el encabezado; arriba van
 * los botones y abajo el título en blanco sobre un velo oscuro que nace de un degradado. El velo cubre todo el
 * bloque de texto, así el contraste no depende de la foto ni del tamaño de letra.
 */
function EncabezadoConFoto({
  foto,
  etiquetaFoto,
  onAtras,
  accionDerecha,
  altoMinimo,
  alMedir,
  children,
  testID,
}: {
  foto: FotoEncabezadoVista;
  etiquetaFoto: string;
  onAtras?: () => void;
  accionDerecha?: AccionEncabezado;
  altoMinimo: number;
  alMedir?: (e: LayoutChangeEvent) => void;
  children?: ReactNode;
  testID?: string;
}) {
  return (
    <View
      testID={testID}
      onLayout={alMedir}
      style={[estilos.raiz, estilos.portada, { minHeight: altoMinimo }]}
    >
      <Image
        testID="encabezado-foto"
        source={foto.fuente}
        contentFit="cover"
        style={StyleSheet.absoluteFill}
        accessible
        accessibilityRole="image"
        accessibilityLabel={etiquetaFoto}
      />
      <View style={[estilos.fila, estilos.filaPortada]}>
        {onAtras ? (
          <BotonCircular icono="arrow-back" etiqueta="Volver" onPress={onAtras} />
        ) : (
          <View />
        )}
        {accionDerecha ? <BotonCircular {...accionDerecha} /> : null}
      </View>
      {children !== undefined ? (
        <View testID="encabezado-contenido" style={estilos.textoPortada}>
          <Svg
            pointerEvents="none"
            style={estilos.fundido}
            width="100%"
            height={ALTO_FUNDIDO}
            accessible={false}
          >
            <Defs>
              <LinearGradient id="fundido" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={colores.texto} stopOpacity={0} />
                <Stop offset="1" stopColor={colores.texto} stopOpacity={OPACIDAD_VELO} />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="100%" fill="url(#fundido)" />
          </Svg>
          <View pointerEvents="none" style={estilos.velo} />
          <View style={estilos.contenidoPortada}>{children}</View>
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  portada: {
    justifyContent: 'space-between',
    overflow: 'hidden',
    backgroundColor: colores.texto,
  },
  filaPortada: { padding: espaciado.md },
  textoPortada: { paddingTop: ALTO_FUNDIDO },
  fundido: { position: 'absolute', top: 0, left: 0, right: 0 },
  velo: {
    position: 'absolute',
    top: ALTO_FUNDIDO,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colores.texto,
    opacity: OPACIDAD_VELO,
  },
  contenidoPortada: { gap: espaciado.md, padding: espaciado.md, paddingTop: 0 },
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
