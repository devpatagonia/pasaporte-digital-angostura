import type { ReactNode } from 'react';
import { useTraduccion } from '@/idiomas/Idioma';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { anchoMaximoContenido, colores, escalaTextoUnaColumna, espaciado, hexagono } from '@/tema';
import { AvisoEstacionPendiente } from './AvisoEstacionPendiente';
import { BarraProgreso } from './BarraProgreso';
import { EncabezadoIlustrado, type FotoEncabezadoVista } from './EncabezadoIlustrado';
import { FilaEstacion } from './FilaEstacion';
import { anchoHexagonoPanal, PanalSellos } from './PanalSellos';
import { Pantalla } from './Pantalla';
import { SeccionInsignias } from './SeccionInsignias';
import { estadoMapaDeSello, SelloPasaporte, type SelloVista } from './SelloPasaporte';
import type { InsigniaTarjetaVista } from './TarjetaInsignia';
import { Tarjeta } from './Tarjeta';
import { TarjetaQuiz } from './TarjetaQuiz';
import { TarjetaVerDiploma } from './TarjetaVerDiploma';
import { Texto } from './Texto';
import { Titulo } from './Titulo';
import { TarjetaPlumas, type PlumasEstacionVista } from './TarjetaPlumas';
import { TarjetaGranTravesia, type GranTravesiaVista } from './TarjetaGranTravesia';

export type AvanceVista = { sellos: number; total: number; porcentaje: number };

export type PropsVistaPasaporte = {
  /** Foto de portada del encabezado (21/12/2026); sin ella se dibuja la ilustración. */
  fondo?: FotoEncabezadoVista | null;
  /** Un sello por estación de la versión, en orden del recorrido. */
  sellos: SelloVista[];
  avance: AvanceVista;
  /** Insignias de la versión, obtenidas y por obtener (HU10). */
  insignias: InsigniaTarjetaVista[];
  /**
   * Códigos de los sellos que hacen el «estampado» una vez (obtenidos y aún no vistos). La pantalla lo
   * deja vacío si el visitante pidió reducir movimiento.
   */
  estampar?: readonly string[];
  /** Sello sin obtener que se tocó: muestra el aviso «Escanea el código de esta estación». */
  pendiente: SelloVista | null;
  /** Tocar un sello: la pantalla abre la estación (con sello) o el aviso (sin sello). */
  onTocarSello: (sello: SelloVista) => void;
  onEscanear: () => void;
  onCerrarAviso: () => void;
  /** Abre el Quiz de práctica; si se omite, no se muestra su tarjeta. */
  onJugarQuiz?: () => void;
  /** Plumas de la Travesía por estación con desafío; si se omite o está vacío, no se muestra la tarjeta. */
  plumas?: readonly PlumasEstacionVista[];
  /** Gran Travesía (Fase B); si se omite, no se muestra su tarjeta. */
  granTravesia?: GranTravesiaVista;
  onAbrirGranTravesia?: () => void;
  /**
   * Abre el diploma. La pantalla lo entrega solo con el recorrido completo (todas las estaciones
   * completadas); si se omite, no se muestra la tarjeta «Ver mi diploma».
   */
  onVerDiploma?: () => void;
  /**
   * Tarjeta «Tu avatar» (08_avatar.md), junto a Plumas y Gran Travesía. La pantalla entrega la tarjeta
   * conectada, que no dibuja nada sin EXPO_PUBLIC_AVATAR_ACTIVO=1.
   */
  tarjetaAvatar?: ReactNode;
  testID?: string;
};

/** «38 %»: espacio sin corte para que el signo no quede solo en otra línea. */
export function textoPorcentaje(porcentaje: number): string {
  return `${porcentaje} %`;
}

/** «3 de 8 sellos». */
export function textoSellos({ sellos, total }: AvanceVista): string {
  return `${sellos} de ${total} sellos`;
}

/** Cuánto falta, con datos del avance (nunca un número fijo). */
export function textoFaltan({ sellos, total }: AvanceVista): string {
  const faltan = Math.max(0, total - sellos);
  if (faltan === 0) return '¡Completaste tu pasaporte!';
  return faltan === 1
    ? 'Te falta 1 sello para completarlo.'
    : `Te faltan ${faltan} sellos para completarlo.`;
}

/**
 * Cómo se muestran los sellos: el ancho de cada hexágono del panal, o null para la lista de una
 * columna. Lista con letra grande (≥ `escalaTextoUnaColumna`, que también capta el 1,2999999 de
 * Android) o si la pantalla es tan angosta que el hexágono no alcanza el tamaño mediano.
 */
export function useAnchoPanal(): number | null {
  const { width, fontScale } = useWindowDimensions();
  if ((fontScale || 1) >= escalaTextoUnaColumna) return null;
  const anchoContenido = Math.min(width, anchoMaximoContenido) - 2 * espaciado.md;
  return anchoHexagonoPanal(anchoContenido);
}

/**
 * Pasaporte (06): encabezado ilustrado «MI PASAPORTE»; tarjeta con el porcentaje en texto, «N de M
 * sellos» y la barra segmentada; panal de sellos (lista de una columna con letra grande), donde los
 * sellos nuevos hacen su «estampado»; las insignias (carrusel o lista, con su detalle en un modal); y la
 * tarjeta del Quiz de práctica. El ancho lo acota `Pantalla` (iPad). Todo se desplaza y crece con el texto.
 */
export function VistaPasaporte({
  sellos,
  avance,
  insignias,
  estampar = [],
  pendiente,
  onTocarSello,
  onEscanear,
  onCerrarAviso,
  onJugarQuiz,
  plumas,
  granTravesia,
  onAbrirGranTravesia,
  onVerDiploma,
  tarjetaAvatar,
  fondo = null,
  testID,
}: PropsVistaPasaporte) {
  const traducir = useTraduccion();
  const anchoPanal = useAnchoPanal();
  const { fontScale } = useWindowDimensions();
  const letraGrande = (fontScale || 1) >= escalaTextoUnaColumna;

  return (
    <Pantalla
      testID={testID}
      fondoSuave
      contenidoStyle={estilos.raiz}
      velo={pendiente !== null}
      pie={
        pendiente ? (
          <AvisoEstacionPendiente
            testID="aviso-pendiente"
            numero={pendiente.numero}
            nombre={pendiente.nombre}
            onEscanear={onEscanear}
            onCerrar={onCerrarAviso}
          />
        ) : undefined
      }
    >
      {/* Portada: la foto llena el encabezado y el título va encima en blanco sobre el velo oscuro. */}
      <EncabezadoIlustrado variante="pasaporte" foto={fondo} cedeConLetra={fondo !== null}>
        <Titulo display="mediano" style={fondo !== null ? estilos.tituloSobreFoto : undefined}>
          MI PASAPORTE
        </Titulo>
      </EncabezadoIlustrado>

      <View style={estilos.cuerpo}>
        <Tarjeta testID="pasaporte-avance" style={estilos.avance}>
          {/* Un solo elemento para el lector: «3 de 8 sellos, 38 %. Te faltan…». */}
          <View
            testID="pasaporte-avance-texto"
            accessible
            accessibilityLabel={traducir(
              `${textoSellos(avance)}, ${textoPorcentaje(avance.porcentaje)}. ${textoFaltan(avance)}`,
            )}
            style={letraGrande ? estilos.avanceColumna : estilos.avanceFila}
          >
            <Titulo display="grande" encabezado={false}>
              {textoPorcentaje(avance.porcentaje)}
            </Titulo>
            <View style={estilos.avanceTextos}>
              <Texto variante="subtitulo">{textoSellos(avance)}</Texto>
              <Texto tono="suave">{textoFaltan(avance)}</Texto>
            </View>
          </View>
          <BarraProgreso
            testID="pasaporte-barra"
            valor={avance.sellos}
            total={avance.total}
            accessibilityLabel="Avance del pasaporte"
            textoValor={textoSellos(avance)}
          />
        </Tarjeta>

        {onVerDiploma ? (
          <TarjetaVerDiploma testID="pasaporte-diploma" onVerDiploma={onVerDiploma} />
        ) : null}

        <Titulo>Sellos de estaciones</Titulo>
        {anchoPanal !== null ? (
          <PanalSellos
            testID="pasaporte-panal"
            sellos={sellos}
            anchoHexagono={anchoPanal}
            estampar={estampar}
            onTocar={onTocarSello}
          />
        ) : (
          <View testID="pasaporte-lista" style={estilos.lista}>
            {sellos.map((sello) => (
              <FilaEstacion
                key={sello.codigo}
                testID={`fila-${sello.codigo}`}
                numero={sello.numero}
                nombre={sello.nombre}
                estado={estadoMapaDeSello(sello.estado)}
                completada={sello.estado === 'completada'}
                sello={
                  <SelloPasaporte
                    numero={sello.numero}
                    estado={sello.estado}
                    ancho={hexagono.pequeno}
                    estampar={estampar.includes(sello.codigo)}
                  />
                }
                onPress={() => onTocarSello(sello)}
              />
            ))}
          </View>
        )}

        {plumas && plumas.length > 0 ? <TarjetaPlumas estaciones={plumas} /> : null}

        {granTravesia && onAbrirGranTravesia ? (
          <TarjetaGranTravesia travesia={granTravesia} onAbrir={onAbrirGranTravesia} />
        ) : null}

        {tarjetaAvatar}

        <SeccionInsignias testID="pasaporte-insignias" insignias={insignias} />

        {onJugarQuiz ? <TarjetaQuiz testID="pasaporte-quiz" onJugar={onJugarQuiz} /> : null}
      </View>
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  tituloSobreFoto: { color: colores.primarioTexto },
  raiz: { paddingHorizontal: 0, paddingVertical: 0 },
  cuerpo: { padding: espaciado.md, gap: espaciado.lg },
  avance: { gap: espaciado.md },
  avanceFila: { flexDirection: 'row', alignItems: 'center', gap: espaciado.md },
  avanceColumna: { gap: espaciado.xs },
  avanceTextos: { flexShrink: 1, gap: espaciado.xs },
  // Mismo espacio entre filas que la lista del Mapa (FilaEstacion compacta).
  lista: { gap: espaciado.xs },
});
