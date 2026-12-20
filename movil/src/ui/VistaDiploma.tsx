import { useTraduccion } from '@/idiomas/Idioma';
import type { Ref } from 'react';
import { StyleSheet, useWindowDimensions, View, type HostInstance } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import {
  altoLogoCentro,
  altoLogoCompacto,
  anchoImagenDiploma,
  anchoLogoCentro,
  anchoLogoCompacto,
  anchoMaximoLogoCentro,
  anchoMaximoLogoCompacto,
  colores,
  espaciado,
  grosorBorde,
  hexagono,
  radio,
  tamanoIcono,
} from '@/tema';
import { BotonCircular } from './BotonCircular';
import { BotonHex } from './BotonHex';
import { Confeti } from './Confeti';
import { EstadoVacio } from './EstadoVacio';
import { FichaDato } from './FichaDato';
import { Hexagono } from './Hexagono';
import { fechaLarga } from './ModalInsignia';
import { Pantalla } from './Pantalla';
import { SelloPasaporte, type SelloVista } from './SelloPasaporte';
import { Texto } from './Texto';
import { ContextoTextoImagen } from './textoImagen';
import { Titulo } from './Titulo';

/**
 * Lo que muestra el diploma (Fase 4b, M2). **Sin datos personales** (RNF09): ni nombre ni campo para
 * escribirlo; solo el avance anónimo de la sesión en este teléfono.
 */
export type DiplomaVista = {
  /** Inicio de la visita (ISO 8601, hora del dispositivo); se muestra solo el día. */
  fechaVisita: string | null;
  /** Un sello por estación de la versión, en orden del recorrido. */
  sellos: SelloVista[];
  /** Nombres de las insignias obtenidas y cuántas tiene la versión. */
  insignias: { obtenidas: string[]; total: number };
  especies: { descubiertas: number; total: number };
  /**
   * Desafíos respondidos y aciertos al primer intento (RN05). `aciertos` null: la capa de datos aún no
   * lo entrega y el diploma muestra solo los respondidos.
   */
  desafios: { respondidos: number; aciertos: number | null };
  /** Gran Travesía superada (Fase B): variante «con honores». */
  conHonores?: boolean;
};

/** Cómo va «Compartir»: la pantalla escribe el motivo en su lugar si no se pudo. */
export type EstadoCompartirVista = 'libre' | 'compartiendo' | 'no_disponible' | 'error';

export const TITULO_DIPLOMA = '¡RECORRIDO COMPLETO!';
export const TEXTO_CON_HONORES = 'Con honores · Gran Travesía superada';
export const TEXTO_VER_DIPLOMA = 'Ver mi diploma';
export const TEXTO_COMPARTIR = 'Compartir';
export const TEXTO_SIN_DATOS_PERSONALES = 'Tu diploma no lleva tu nombre ni datos personales.';
export const TEXTO_COMPARTIR_NO_DISPONIBLE =
  'Este teléfono no permite compartir imágenes desde la app. Puedes mostrar el diploma en pantalla.';
export const TEXTO_COMPARTIR_ERROR = 'No pudimos compartir el diploma. Intenta de nuevo.';
export const TITULO_HOJA_COMPARTIR = 'Compartir mi diploma';

/** Recorrido completo: todas las estaciones de la versión **completadas** (RN03), no solo visitadas. */
export function recorridoCompleto(sellos: readonly Pick<SelloVista, 'estado'>[]): boolean {
  return sellos.length > 0 && sellos.every((sello) => sello.estado === 'completada');
}

/** «Visita del 12 de diciembre de 2026» (solo el día), o null si no hay fecha válida. */
export function textoFechaVisita(iso: string | null): string | null {
  const fecha = iso === null ? null : fechaLarga(iso);
  return fecha === null ? null : `Visita del ${fecha}`;
}

/** «Completaste las 8 estaciones del recorrido.» (el total sale del contenido). */
export function textoCompletaste(total: number): string {
  return total === 1
    ? 'Completaste la estación del recorrido.'
    : `Completaste las ${total} estaciones del recorrido.`;
}

/** «Te falta 1 estación por completar.» / «Te faltan 3 estaciones por completar.» */
export function textoFaltanDiploma(sellos: readonly Pick<SelloVista, 'estado'>[]): string {
  const faltan = sellos.filter((sello) => sello.estado !== 'completada').length;
  return faltan === 1
    ? 'Te falta 1 estación por completar.'
    : `Te faltan ${faltan} estaciones por completar.`;
}

/** «8 de 8». */
function deTotal(valor: number, total: number): string {
  return `${valor} de ${total}`;
}

export type PropsTarjetaDiploma = {
  diploma: DiplomaVista;
  /** Con true lanza el confeti una vez alrededor del trofeo (la pantalla lo deja en false con «reducir movimiento»). */
  celebrar?: boolean;
  /** Vista que se captura como imagen al compartir. */
  ref?: Ref<HostInstance>;
  testID?: string;
};

/**
 * La tarjeta del diploma, lo que se comparte como imagen. Marco naranja `acento` (gráfico, sin texto
 * encima), banda azul con el nombre de la app en **texto blanco** (5,29:1), logo de Angostura del Biobío
 * sobre blanco, trofeo en hexágono naranja con ícono oscuro, título Oswald oscuro, la fecha (solo día),
 * los sellos (con su ★ de completada), las cifras del recorrido, las insignias y el logo de Colbún al pie,
 * sobre blanco (04_marca.md). Fondo blanco macizo para que la imagen no salga transparente. Sin alturas
 * fijas: crece con la letra al 200 %.
 */
export function TarjetaDiploma({
  diploma,
  celebrar = false,
  ref,
  testID = 'diploma-tarjeta',
}: PropsTarjetaDiploma) {
  const traducir = useTraduccion();
  const { sellos, insignias, especies, desafios } = diploma;
  const total = sellos.length;
  const completadas = sellos.filter((sello) => sello.estado === 'completada').length;
  const fecha = textoFechaVisita(diploma.fechaVisita);

  return (
    // collapsable={false}: Android no debe aplanar esta vista, que es la que se captura.
    <View ref={ref} testID={testID} collapsable={false} style={estilos.marco}>
      <View style={estilos.banda}>
        <Texto variante="etiqueta" tono="sobrePrimario" centrado>
          PASAPORTE DIGITAL ANGOSTURA
        </Texto>
      </View>

      <View style={estilos.cuerpo}>
        <Image
          testID="diploma-logo-centro"
          source={require('../../assets/bienvenida/logo-angostura-biobio.webp')}
          accessible
          accessibilityRole="image"
          accessibilityLabel="Angostura del Biobío, Quilaco y Santa Bárbara"
          contentFit="contain"
          style={estilos.logoCentro}
        />

        <View style={estilos.trofeo}>
          <Hexagono tamano="grande" relleno="acento" borde="fondo" grosor="grueso" elevado>
            <Ionicons
              name={diploma.conHonores ? 'medal' : 'trophy'}
              size={tamanoIcono.grande}
              color={colores.texto}
              accessible={false}
            />
          </Hexagono>
          <Confeti testID="diploma-confeti" activo={celebrar} />
        </View>

        <Titulo display="mediano" centrado>
          {TITULO_DIPLOMA}
        </Titulo>
        <Texto variante="subtitulo" centrado>
          {textoCompletaste(total)}
        </Texto>
        {diploma.conHonores ? (
          <View testID="diploma-honores" accessible style={estilos.honores}>
            <Ionicons
              name="medal"
              size={tamanoIcono.normal}
              color={colores.texto}
              accessible={false}
            />
            <Texto variante="subtitulo" style={estilos.flexible}>
              {TEXTO_CON_HONORES}
            </Texto>
          </View>
        ) : null}
        {fecha !== null ? (
          <View
            testID="diploma-fecha"
            accessible
            accessibilityLabel={traducir(fecha)}
            style={estilos.fecha}
          >
            <Ionicons
              name="calendar-outline"
              size={tamanoIcono.normal}
              color={colores.primario}
              accessible={false}
            />
            <Texto tono="suave" style={estilos.flexible}>
              {fecha}
            </Texto>
          </View>
        ) : null}

        {/* Los sellos se leen como uno: «Sellos: 8 de 8 estaciones completadas». */}
        <View
          testID="diploma-sellos"
          accessible
          accessibilityLabel={traducir(
            `Sellos: ${deTotal(completadas, total)} estaciones completadas`,
          )}
          style={estilos.sellos}
        >
          {sellos.map((sello) => (
            <SelloPasaporte
              key={sello.codigo}
              numero={sello.numero}
              estado={sello.estado}
              ancho={hexagono.pequeno}
            />
          ))}
        </View>

        <View testID="diploma-cifras" style={estilos.cifras}>
          <View style={estilos.cifra}>
            <FichaDato etiqueta="Sellos" valor={deTotal(completadas, total)} />
          </View>
          <View style={estilos.cifra}>
            <FichaDato
              etiqueta="Insignias"
              valor={deTotal(insignias.obtenidas.length, insignias.total)}
            />
          </View>
          <View style={estilos.cifra}>
            <FichaDato etiqueta="Especies" valor={deTotal(especies.descubiertas, especies.total)} />
          </View>
          <View style={estilos.cifra}>
            {desafios.aciertos !== null ? (
              <FichaDato
                testID="diploma-aciertos"
                etiqueta="Aciertos al primer intento"
                valor={deTotal(desafios.aciertos, desafios.respondidos)}
              />
            ) : (
              <FichaDato
                testID="diploma-desafios"
                etiqueta="Desafíos respondidos"
                valor={desafios.respondidos}
              />
            )}
          </View>
        </View>

        {insignias.obtenidas.length > 0 ? (
          <View testID="diploma-insignias" style={estilos.insignias}>
            <Titulo>Insignias obtenidas</Titulo>
            {insignias.obtenidas.map((nombre, i) => (
              <View key={`${i}-${nombre}`} style={estilos.insignia}>
                <Hexagono tamano="mini" relleno="acento">
                  <Ionicons
                    name="ribbon"
                    size={tamanoIcono.pequeno}
                    color={colores.texto}
                    accessible={false}
                  />
                </Hexagono>
                <Texto style={estilos.flexible}>{nombre}</Texto>
              </View>
            ))}
          </View>
        ) : null}
      </View>

      <View style={estilos.pie}>
        <Image
          testID="diploma-logo-colbun"
          source={require('../../assets/marca/logo.png')}
          accessible
          accessibilityRole="image"
          accessibilityLabel="Colbún"
          contentFit="contain"
          style={estilos.logoColbun}
        />
      </View>
    </View>
  );
}

export type PropsVistaDiploma = {
  diploma: DiplomaVista;
  estadoCompartir: EstadoCompartirVista;
  onCompartir: () => void;
  onVolver: () => void;
  /** Sin el recorrido completo: lleva al Pasaporte. */
  onIrAlPasaporte: () => void;
  /** «Reducir movimiento» ya consultado: el confeti solo sale con false. */
  reducirMovimiento?: boolean | null;
  /**
   * Vista que se captura al compartir: una copia de la tarjeta fuera de la pantalla, de ancho
   * `anchoImagenDiploma` y con el texto sin ampliar, para que la imagen sea igual con cualquier letra.
   */
  refTarjeta?: Ref<HostInstance>;
  testID?: string;
};

/**
 * Diploma (Fase 4b, M2): encabezado con «MI DIPLOMA», la tarjeta y, fijo al pie, `BotonHex` «Compartir».
 * Si compartir falla o no está disponible, el motivo queda escrito sobre el botón (error en su lugar, con
 * ícono + texto; nunca un toast). Sin el recorrido completo no hay diploma: un estado vacío explica cuánto
 * falta y lleva al Pasaporte.
 */
export function VistaDiploma({
  diploma,
  estadoCompartir,
  onCompartir,
  onVolver,
  onIrAlPasaporte,
  reducirMovimiento,
  refTarjeta,
  testID,
}: PropsVistaDiploma) {
  const { width: anchoVentana } = useWindowDimensions();
  const completo = recorridoCompleto(diploma.sellos);
  const motivo =
    estadoCompartir === 'no_disponible'
      ? TEXTO_COMPARTIR_NO_DISPONIBLE
      : estadoCompartir === 'error'
        ? TEXTO_COMPARTIR_ERROR
        : null;

  const pie = completo ? (
    <View style={estilos.pieAcciones}>
      {motivo !== null ? (
        <View
          testID="diploma-compartir-motivo"
          accessible
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={estilos.motivo}
        >
          <Ionicons
            name="alert-circle"
            size={tamanoIcono.normal}
            color={colores.error}
            accessible={false}
          />
          <Texto tono="error" style={estilos.flexible}>
            {motivo}
          </Texto>
        </View>
      ) : null}
      <BotonHex
        testID="diploma-compartir"
        titulo={TEXTO_COMPARTIR}
        icono="share-social"
        cargando={estadoCompartir === 'compartiendo'}
        accessibilityHint="Comparte el diploma como imagen"
        onPress={onCompartir}
      />
      {/* Copia de la tarjeta que se captura al compartir (defecto 5 de la Fase 4b: con letra al 200 % la
        imagen salía muy alta). Ancho fijo y texto sin ampliar: la imagen es igual con cualquier letra. Va
        en el pie (fuera del área desplazable) y a la izquierda de la ventana: no se ve, no recibe toques
        y el lector no la encuentra; la tarjeta visible sigue creciendo con la letra (RNF06). */}
      <View
        testID="diploma-copia-imagen"
        pointerEvents="none"
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[estilos.copiaImagen, { right: anchoVentana }]}
      >
        <ContextoTextoImagen.Provider value>
          <TarjetaDiploma ref={refTarjeta} diploma={diploma} testID="diploma-imagen" />
        </ContextoTextoImagen.Provider>
      </View>
    </View>
  ) : undefined;

  return (
    <Pantalla testID={testID} fondoSuave contenidoStyle={estilos.raiz} pie={pie}>
      <View style={estilos.encabezado}>
        <BotonCircular icono="arrow-back" etiqueta="Volver" onPress={onVolver} />
        <Titulo display="pequeno" style={estilos.flexible}>
          MI DIPLOMA
        </Titulo>
      </View>

      {completo ? (
        <>
          <TarjetaDiploma diploma={diploma} celebrar={reducirMovimiento === false} />
          <View style={estilos.privacidad}>
            <Ionicons
              name="lock-closed-outline"
              size={tamanoIcono.normal}
              color={colores.textoSuave}
              accessible={false}
            />
            <Texto tono="suave" style={estilos.flexible}>
              {TEXTO_SIN_DATOS_PERSONALES}
            </Texto>
          </View>
        </>
      ) : (
        <EstadoVacio
          testID="diploma-pendiente"
          icono="ribbon-outline"
          titulo="Tu diploma te espera"
          mensaje={`Completa todas las estaciones para obtenerlo. ${textoFaltanDiploma(diploma.sellos)}`}
          accion={{ titulo: 'Ver mi pasaporte', icono: 'book-outline', onPress: onIrAlPasaporte }}
        />
      )}
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  // Cinta «Con honores»: naranja de marca con texto oscuro (nunca blanco sobre naranja).
  honores: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.sm,
    paddingVertical: espaciado.sm,
    paddingHorizontal: espaciado.md,
    borderRadius: radio.completo,
    backgroundColor: colores.acento,
    alignSelf: 'center',
  },
  raiz: { gap: espaciado.md },
  encabezado: { flexDirection: 'row', alignItems: 'center', gap: espaciado.md },
  // Marco del diploma: naranja grueso (gráfico) y fondo blanco macizo (la imagen no queda transparente).
  marco: {
    backgroundColor: colores.fondo,
    borderRadius: radio.lg,
    borderWidth: grosorBorde.destacado,
    borderColor: colores.acento,
    overflow: 'hidden',
  },
  banda: {
    backgroundColor: colores.primario,
    paddingHorizontal: espaciado.md,
    paddingVertical: espaciado.sm,
  },
  cuerpo: { padding: espaciado.lg, gap: espaciado.md, alignItems: 'center' },
  logoCentro: {
    width: anchoLogoCentro,
    height: altoLogoCentro,
    maxWidth: anchoMaximoLogoCentro,
  },
  trofeo: { alignItems: 'center', justifyContent: 'center' },
  fecha: { flexDirection: 'row', alignItems: 'center', gap: espaciado.sm },
  sellos: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: espaciado.sm,
  },
  // Cifras en dos columnas que se envuelven (con letra grande, una por fila si no caben).
  cifras: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: espaciado.md,
    padding: espaciado.md,
    borderRadius: radio.md,
    backgroundColor: colores.superficie,
  },
  cifra: { flexGrow: 1, flexBasis: '40%' },
  insignias: { alignSelf: 'stretch', gap: espaciado.sm },
  insignia: { flexDirection: 'row', alignItems: 'center', gap: espaciado.sm },
  pie: {
    alignItems: 'center',
    padding: espaciado.md,
    borderTopWidth: grosorBorde.fino,
    borderTopColor: colores.borde,
  },
  logoColbun: {
    width: anchoLogoCompacto,
    height: altoLogoCompacto,
    maxWidth: anchoMaximoLogoCompacto,
  },
  privacidad: { flexDirection: 'row', alignItems: 'center', gap: espaciado.sm },
  pieAcciones: { gap: espaciado.sm },
  // Fuera de la ventana: `right` (= ancho de la ventana, en línea) la deja entera a la izquierda del borde.
  copiaImagen: { position: 'absolute', top: 0, width: anchoImagenDiploma },
  motivo: { flexDirection: 'row', alignItems: 'center', gap: espaciado.sm },
  flexible: { flex: 1 },
});
