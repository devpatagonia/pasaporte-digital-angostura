import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type HostInstance,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTraduccion } from '@/idiomas/Idioma';
import {
  colores,
  duracion,
  espaciado,
  grosorBorde,
  opacidad,
  radio,
  tactilMinimo,
  tamanoIcono,
  tipografia,
} from '@/tema';
import type { FuenteAsistente } from '@/asistente/clienteAsistente';
import type { ConversacionVoz, ErrorVoz, EstadoVoz, TurnoVoz } from '@/voz/tipos';
import {
  Boton,
  BotonCircular,
  Chip,
  Pantalla,
  Tarjeta,
  Texto,
  Titulo,
  useReducirMovimiento,
  type TonoTexto,
} from '@/ui';
import { EsferaVoz } from '@/ui/EsferaVoz';
import { useConversacionVoz } from '@/voz/useConversacionVoz';
import { tomarPuenteChat } from '@/voz/puenteChat';
import { guardarVozElegida, leerVozElegida, OPCIONES_VOZ } from '@/voz/preferenciaVoz';

/** Texto exacto del aviso de voz antes del primer uso (docs/especificacion/10_voz.md). */
export const TEXTO_AVISO_VOZ =
  'Para entender lo que dices, tu voz se envía al servicio de IA de Google (Gemini) a través del servidor del Centro. No se guarda ni en el teléfono ni en el servidor. Habla solo de tu visita; no digas tu nombre ni datos personales.';

// Igual que el aviso del asistente: se acepta una vez por ejecución y no se guarda nada en SQLite.
let avisoVozAceptado = false;

/** Solo para pruebas. */
export function reiniciarAvisoVoz(): void {
  avisoVozAceptado = false;
}

type InfoEstadoVoz = {
  texto: string;
  icono: keyof typeof Ionicons.glyphMap;
  colorIcono: string;
  tonoTexto: TonoTexto;
};

/** Texto e ícono accesibles para cada estado (nunca solo color, RNF06). */
export function infoEstadoVoz(estado: EstadoVoz): InfoEstadoVoz {
  switch (estado) {
    case 'inactivo':
      return {
        texto: 'Listo para conversar',
        icono: 'mic-outline',
        colorIcono: colores.primario,
        tonoTexto: 'normal',
      };
    case 'pidiendo_permiso':
      return {
        texto: 'Pidiendo permiso de micrófono…',
        icono: 'key-outline',
        colorIcono: colores.primario,
        tonoTexto: 'normal',
      };
    case 'sin_permiso':
      return {
        texto: 'Sin permiso de micrófono',
        icono: 'mic-off-outline',
        colorIcono: colores.texto,
        tonoTexto: 'normal',
      };
    case 'escuchando':
      return {
        texto: 'Escuchando…',
        icono: 'mic',
        colorIcono: colores.primario,
        tonoTexto: 'normal',
      };
    case 'procesando':
      return {
        texto: 'Pensando…',
        icono: 'ellipsis-horizontal-circle-outline',
        colorIcono: colores.primario,
        tonoTexto: 'normal',
      };
    case 'hablando':
      return {
        texto: 'Hablando…',
        icono: 'volume-high',
        colorIcono: colores.completada,
        tonoTexto: 'normal',
      };
    case 'silenciado':
      return {
        texto: 'Micrófono silenciado',
        icono: 'mic-off',
        colorIcono: colores.pendiente,
        tonoTexto: 'normal',
      };
    case 'en_pausa':
      return {
        texto: 'Conversación en pausa',
        icono: 'pause-circle-outline',
        colorIcono: colores.pendiente,
        tonoTexto: 'normal',
      };
    case 'error':
      return {
        texto: 'No se pudo continuar',
        icono: 'alert-circle-outline',
        colorIcono: colores.error,
        tonoTexto: 'error',
      };
  }
}

/** Mensaje traducible según el tipo de fallo del último turno. */
export function mensajeErrorVoz(
  error: ErrorVoz | null,
  esperaSegundos: number | null,
): string | null {
  switch (error) {
    case null:
      return null;
    case 'sin_conexion':
      return 'Se perdió la conexión a internet. Revisa tu red e intenta de nuevo.';
    case 'limite':
      return esperaSegundos !== null && esperaSegundos > 0
        ? `Hiciste muchas preguntas seguidas. Espera ${esperaSegundos} segundos e intenta de nuevo.`
        : 'Hiciste muchas preguntas seguidas. Espera un momento e intenta de nuevo.';
    case 'no_disponible':
      return 'El modo de voz no está disponible ahora. Escribe tu pregunta.';
    case 'no_te_escuche':
      return 'No te alcancé a escuchar. Intenta hablar un poco más cerca.';
    case 'microfono':
      return 'No pudimos usar el micrófono. Intenta de nuevo o escribe tu pregunta.';
    case 'lectura':
      return 'No pudimos leer la respuesta en voz alta. Puedes leerla en pantalla.';
  }
}

function ultimoTurnoPorRol(
  turnos: readonly TurnoVoz[],
  rol: TurnoVoz['rol'],
): TurnoVoz | undefined {
  for (let i = turnos.length - 1; i >= 0; i--) {
    if (turnos[i].rol === rol) return turnos[i];
  }
  return undefined;
}

export type PropsPantallaVoz = {
  conversacion: ConversacionVoz;
  /** Cierra el modo voz para volver a escribir al asistente (por defecto navega atrás). */
  onEscribir?: () => void;
  /** Se ejecuta tras terminar la conversación (por defecto navega atrás). */
  onTerminar?: () => void;
  /** Abre una fuente web de la respuesta; por defecto el navegador del teléfono. */
  onAbrirFuente?: (fuente: FuenteAsistente) => void;
  testID?: string;
};

/**
 * Interfaz del modo voz del asistente (docs/especificacion/10_voz.md). Antes del primer uso muestra el
 * aviso de voz con «Aceptar y conversar» y «Prefiero escribir». Luego muestra la esfera, el estado con
 * texto e ícono, la última transcripción y respuesta, y los controles de conversación por turnos.
 */
export function PantallaVoz({
  conversacion,
  onEscribir,
  onTerminar,
  onAbrirFuente,
  testID = 'pantalla-asistente-voz',
}: PropsPantallaVoz) {
  const traducir = useTraduccion();
  const router = useRouter();
  const reducirMovimiento = useReducirMovimiento();
  const [avisoAceptado, setAvisoAceptado] = useState(() => avisoVozAceptado);
  const titulo = useRef<HostInstance>(null);
  const iniciado = useRef(false);
  const estadoAnterior = useRef<EstadoVoz | null>(null);
  const transcripcionAnterior = useRef<string | null>(null);

  const volver = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/mapa');
  };

  const escribir = () => {
    if (conversacion.estado !== 'inactivo') conversacion.terminar();
    if (onEscribir) onEscribir();
    else volver();
  };

  const terminarYVolver = () => {
    conversacion.terminar();
    if (onTerminar) onTerminar();
    else volver();
  };

  const aceptarAviso = () => {
    avisoVozAceptado = true;
    setAvisoAceptado(true);
    iniciado.current = true;
    void conversacion.iniciar();
  };

  // Si ya se aceptó el aviso en esta ejecución y la conversación llega inactiva, inicia una vez.
  useEffect(() => {
    if (!avisoAceptado || iniciado.current) return;
    iniciado.current = true;
    if (conversacion.estado === 'inactivo') void conversacion.iniciar();
  }, [avisoAceptado, conversacion]);

  // Lleva el foco del lector al título al abrir el aviso o al entrar a la conversación.
  useEffect(() => {
    const espera = setTimeout(() => {
      if (titulo.current) AccessibilityInfo.sendAccessibilityEvent(titulo.current, 'focus');
    }, duracion.media);
    return () => clearTimeout(espera);
  }, [avisoAceptado]);

  const infoEstado = infoEstadoVoz(conversacion.estado);
  const ultimaTranscripcion = ultimoTurnoPorRol(conversacion.turnos, 'usuario');
  const ultimaRespuesta = ultimoTurnoPorRol(conversacion.turnos, 'asistente');
  const mensajeError =
    mensajeErrorVoz(conversacion.error, conversacion.esperaSegundos) ??
    (conversacion.estado === 'error'
      ? 'Ocurrió un problema con el modo de voz. Intenta de nuevo.'
      : null);

  // En iOS las regiones vivas no anuncian solas; se anuncia cada cambio de estado o transcripción.
  useEffect(() => {
    if (!avisoAceptado) return;
    if (estadoAnterior.current !== null && estadoAnterior.current !== conversacion.estado) {
      if (Platform.OS === 'ios') {
        AccessibilityInfo.announceForAccessibility(traducir(infoEstado.texto));
      }
    }
    estadoAnterior.current = conversacion.estado;
  }, [avisoAceptado, conversacion.estado, infoEstado.texto, traducir]);

  useEffect(() => {
    if (!avisoAceptado || !ultimaTranscripcion) return;
    if (transcripcionAnterior.current !== ultimaTranscripcion.id) {
      transcripcionAnterior.current = ultimaTranscripcion.id;
      if (Platform.OS === 'ios') {
        AccessibilityInfo.announceForAccessibility(
          `${traducir('Dijiste')}: ${ultimaTranscripcion.texto}`,
        );
      }
    }
  }, [avisoAceptado, ultimaTranscripcion, traducir]);

  if (!avisoAceptado) {
    return (
      <Pantalla
        testID={`${testID}-aviso`}
        desplazarSoloSiDesborda
        pie={
          <>
            <Boton
              testID="voz-aviso-aceptar"
              titulo="Aceptar y conversar"
              icono="mic-outline"
              onPress={aceptarAviso}
            />
            <Boton
              testID="voz-aviso-escribir"
              titulo="Prefiero escribir"
              icono="chatbubble-outline"
              variante="secundario"
              onPress={escribir}
            />
          </>
        }
      >
        <View style={estilos.cabecera}>
          <BotonCircular
            testID="voz-aviso-volver"
            icono="arrow-back"
            etiqueta="Volver"
            onPress={escribir}
          />
          <Titulo ref={titulo} display="pequeno" style={estilos.tituloCabecera}>
            MODO VOZ
          </Titulo>
        </View>

        <View style={estilos.cuerpoAviso}>
          <Tarjeta style={estilos.tarjetaAviso}>
            <View style={estilos.filaIcono}>
              <View style={estilos.insigniaAviso} accessible={false}>
                <Ionicons
                  name="mic-outline"
                  size={tamanoIcono.normal}
                  color={colores.primarioTexto}
                  accessible={false}
                />
              </View>
              <Titulo style={[tipografia.subtitulo, estilos.textoFlexible]}>
                Antes de conversar por voz
              </Titulo>
            </View>
            <View testID="voz-aviso-texto">
              <Texto>{TEXTO_AVISO_VOZ}</Texto>
            </View>
          </Tarjeta>
        </View>
      </Pantalla>
    );
  }

  const sinPermiso = conversacion.estado === 'sin_permiso';
  const mostrandoActivar =
    conversacion.estado === 'silenciado' ||
    conversacion.estado === 'en_pausa' ||
    conversacion.estado === 'error' ||
    conversacion.estado === 'inactivo';
  const ofrecerEscribirEnError =
    conversacion.error === 'no_disponible' ||
    conversacion.error === 'microfono' ||
    conversacion.error === 'sin_conexion';

  const abrirFuente = (fuente: FuenteAsistente) => {
    if (onAbrirFuente) onAbrirFuente(fuente);
    else Linking.openURL(fuente.url).catch(() => undefined);
  };

  return (
    <Pantalla
      testID={testID}
      desplazarSoloSiDesborda
      pie={
        sinPermiso ? (
          <>
            <Boton
              testID="voz-escribir"
              titulo="Escribir mi pregunta"
              icono="chatbubble-outline"
              onPress={escribir}
            />
            <Boton
              testID="voz-reintentar-permiso"
              titulo="Intentar de nuevo"
              icono="mic-outline"
              variante="secundario"
              onPress={() => void conversacion.iniciar()}
            />
            <Boton
              testID="voz-terminar"
              titulo="Terminar"
              icono="close-circle-outline"
              variante="texto"
              onPress={terminarYVolver}
            />
          </>
        ) : (
          <>
            {conversacion.estado === 'hablando' ? (
              <Boton
                testID="voz-interrumpir"
                titulo="Interrumpir"
                icono="hand-left-outline"
                variante="acento"
                accessibilityHint="Detiene la respuesta y vuelve a escuchar"
                onPress={conversacion.interrumpir}
              />
            ) : null}
            <Boton
              testID="voz-alternar-microfono"
              titulo={mostrandoActivar ? 'Activar micrófono' : 'Silenciar micrófono'}
              icono={mostrandoActivar ? 'mic' : 'mic-off'}
              variante={mostrandoActivar ? 'primario' : 'secundario'}
              deshabilitado={conversacion.estado === 'pidiendo_permiso'}
              accessibilityHint={
                mostrandoActivar
                  ? 'Activa el micrófono para volver a escuchar'
                  : 'Apaga el micrófono temporalmente sin salir'
              }
              onPress={() => {
                if (conversacion.estado === 'inactivo') void conversacion.iniciar();
                else if (mostrandoActivar) conversacion.reanudar();
                else conversacion.silenciar();
              }}
            />
            <Boton
              testID="voz-terminar"
              titulo="Terminar"
              icono="close-circle-outline"
              variante="texto"
              accessibilityHint="Termina la conversación por voz y vuelve al asistente"
              onPress={terminarYVolver}
            />
          </>
        )
      }
    >
      <View style={estilos.cabecera}>
        <BotonCircular
          testID="voz-volver"
          icono="arrow-back"
          etiqueta="Volver"
          onPress={terminarYVolver}
        />
        <Titulo ref={titulo} display="pequeno" style={estilos.tituloCabecera}>
          MODO VOZ
        </Titulo>
      </View>

      <View style={estilos.zonaEsfera}>
        <EsferaVoz
          testID="voz-esfera"
          estado={conversacion.estado}
          nivel={conversacion.nivel}
          reducirMovimiento={reducirMovimiento}
        />
        <View
          testID="voz-estado"
          accessible
          accessibilityLiveRegion="polite"
          accessibilityLabel={traducir(infoEstado.texto)}
          style={estilos.pildoraEstado}
        >
          <Ionicons
            testID="voz-estado-icono"
            name={infoEstado.icono}
            size={tamanoIcono.normal}
            color={infoEstado.colorIcono}
            accessible={false}
          />
          <Texto variante="subtitulo" tono={infoEstado.tonoTexto} style={estilos.textoFlexible}>
            {infoEstado.texto}
          </Texto>
        </View>
      </View>

      <View style={estilos.contenido}>
        {conversacion.elegirVoz && conversacion.voz ? (
          <View testID="voz-selector" style={estilos.selectorVoz}>
            <Texto variante="etiqueta" tono="suave">
              Voz de la respuesta
            </Texto>
            <View style={estilos.filaChips} accessibilityRole="radiogroup">
              {OPCIONES_VOZ.map((opcion) => (
                <Chip
                  key={opcion.valor}
                  testID={`voz-opcion-${opcion.valor}`}
                  texto={opcion.texto}
                  accessibilityHint="La próxima respuesta usará esta voz"
                  seleccionado={conversacion.voz === opcion.valor}
                  onPress={() => {
                    conversacion.elegirVoz?.(opcion.valor);
                    void guardarVozElegida(opcion.valor);
                  }}
                />
              ))}
            </View>
            {conversacion.vozRespaldo ? (
              <View
                testID="voz-respaldo"
                accessible
                accessibilityLiveRegion="polite"
                style={estilos.filaIcono}
              >
                <Ionicons
                  name="phone-portrait-outline"
                  size={tamanoIcono.pequeno}
                  color={colores.primario}
                  accessible={false}
                />
                <Texto variante="etiqueta" tono="suave" style={estilos.textoFlexible}>
                  La voz elegida no está disponible ahora; respondo con la voz del teléfono.
                </Texto>
              </View>
            ) : null}
          </View>
        ) : null}

        {sinPermiso ? (
          <Tarjeta testID="voz-sin-permiso" style={estilos.tarjetaTurno}>
            <View style={estilos.filaIcono}>
              <Ionicons
                name="information-circle-outline"
                size={tamanoIcono.normal}
                color={colores.primario}
                accessible={false}
              />
              <Texto style={estilos.textoFlexible}>
                Para conversar por voz, permite el micrófono en tu teléfono. Si prefieres, puedes
                escribir tu pregunta.
              </Texto>
            </View>
          </Tarjeta>
        ) : null}

        {!sinPermiso && mensajeError !== null ? (
          <View
            testID="voz-error"
            accessible
            accessibilityRole="alert"
            accessibilityLiveRegion="assertive"
            style={estilos.cajaError}
          >
            <View style={estilos.filaIcono}>
              <Ionicons
                name="alert-circle"
                size={tamanoIcono.normal}
                color={colores.error}
                accessible={false}
              />
              <Texto tono="error" style={estilos.textoFlexible}>
                {mensajeError}
              </Texto>
            </View>
            {ofrecerEscribirEnError ? (
              <Boton
                testID="voz-error-escribir"
                titulo="Escribir mi pregunta"
                icono="chatbubble-outline"
                variante="secundario"
                onPress={escribir}
              />
            ) : null}
          </View>
        ) : null}

        {ultimaTranscripcion ? (
          <Tarjeta testID="voz-transcripcion" style={estilos.tarjetaTurno}>
            <View
              accessible
              accessibilityLiveRegion="polite"
              accessibilityLabel={`${traducir('Dijiste')}: ${ultimaTranscripcion.texto}`}
              style={estilos.bloqueTurno}
            >
              <View style={estilos.filaEtiqueta}>
                <Ionicons
                  name="person-outline"
                  size={tamanoIcono.pequeno}
                  color={colores.primario}
                  accessible={false}
                />
                <Texto variante="etiqueta" tono="suave">
                  Dijiste
                </Texto>
              </View>
              <Texto literal>{ultimaTranscripcion.texto}</Texto>
            </View>
          </Tarjeta>
        ) : null}

        {ultimaRespuesta ? (
          <Tarjeta testID="voz-respuesta" style={estilos.tarjetaTurno}>
            <View
              accessible
              accessibilityLiveRegion="polite"
              accessibilityLabel={`${traducir('Asistente')}: ${ultimaRespuesta.texto}`}
              style={estilos.bloqueTurno}
            >
              <View style={estilos.filaEtiqueta}>
                <Ionicons
                  name="sparkles"
                  size={tamanoIcono.pequeno}
                  color={colores.primario}
                  accessible={false}
                />
                <Texto variante="etiqueta" tono="suave">
                  Asistente
                </Texto>
              </View>
              <Texto literal>{ultimaRespuesta.texto}</Texto>
            </View>
            {ultimaRespuesta.fuentes !== undefined && ultimaRespuesta.fuentes.length > 0 ? (
              <View testID="voz-fuentes" style={estilos.fuentes}>
                <Texto variante="etiqueta" tono="suave">
                  Fuentes (no validadas por el Centro)
                </Texto>
                {ultimaRespuesta.fuentes.map((fuente) => (
                  <Pressable
                    key={fuente.url}
                    accessibilityRole="link"
                    accessibilityLabel={`${traducir('Fuente')}: ${fuente.titulo}`}
                    accessibilityHint={traducir('Abre la página en el navegador')}
                    onPress={() => abrirFuente(fuente)}
                    style={({ pressed }) => [
                      estilos.fuente,
                      pressed && { opacity: opacidad.presionado },
                    ]}
                  >
                    <Ionicons
                      name="link-outline"
                      size={tamanoIcono.pequeno}
                      color={colores.primario}
                      accessible={false}
                    />
                    <Texto literal variante="pequeno" tono="primario" style={estilos.textoFlexible}>
                      {fuente.titulo}
                    </Texto>
                    <Ionicons
                      name="open-outline"
                      size={tamanoIcono.pequeno}
                      color={colores.textoSuave}
                      accessible={false}
                    />
                  </Pressable>
                ))}
              </View>
            ) : null}
          </Tarjeta>
        ) : null}

        {!sinPermiso && !ultimaTranscripcion && !ultimaRespuesta && mensajeError === null ? (
          <Texto tono="suave" centrado>
            Haz una pregunta sobre el Centro, el recorrido o el destino.
          </Texto>
        ) : null}

        <Texto variante="pequeno" tono="suave" centrado>
          Respuestas generadas por inteligencia artificial: pueden tener errores. Para confirmar un
          dato importante llama al Centro: 43 2524767.
        </Texto>
      </View>
    </Pantalla>
  );
}

/**
 * Ruta `/asistente-voz`: une la pantalla con el gancho de conversación. Si se abrió desde el chat, continúa esa
 * conversación (mismo idCliente para las cuotas) y cada turno vuelve al chat.
 */
export default function AsistenteVoz() {
  const [puente] = useState(() => tomarPuenteChat());
  const conversacion = useConversacionVoz(
    puente
      ? {
          mensajes: puente.mensajes,
          dependencias: puente.dependencias,
          alAgregarTurnos: puente.agregar,
        }
      : {},
  );
  const { elegirVoz } = conversacion;
  // La voz elegida se recuerda en el teléfono; mientras se lee, vale la predeterminada.
  useEffect(() => {
    let vigente = true;
    void leerVozElegida().then((voz) => {
      if (vigente) elegirVoz?.(voz);
    });
    return () => {
      vigente = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <PantallaVoz conversacion={conversacion} />;
}

const estilos = StyleSheet.create({
  cabecera: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.md,
    marginBottom: espaciado.md,
  },
  tituloCabecera: { flexShrink: 1 },
  cuerpoAviso: { flexGrow: 1, justifyContent: 'center', paddingVertical: espaciado.md },
  tarjetaAviso: { gap: espaciado.md },
  insigniaAviso: {
    width: tactilMinimo,
    height: tactilMinimo,
    borderRadius: radio.completo,
    backgroundColor: colores.primario,
    alignItems: 'center',
    justifyContent: 'center',
  },
  zonaEsfera: {
    alignItems: 'center',
    gap: espaciado.md,
    paddingVertical: espaciado.sm,
  },
  pildoraEstado: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: espaciado.sm,
    paddingHorizontal: espaciado.md,
    paddingVertical: espaciado.sm,
    borderRadius: radio.completo,
    backgroundColor: colores.superficie,
    borderWidth: grosorBorde.fino,
    borderColor: colores.borde,
    maxWidth: '100%',
  },
  contenido: {
    gap: espaciado.md,
    marginTop: espaciado.md,
    paddingBottom: espaciado.sm,
  },
  tarjetaTurno: { gap: espaciado.sm },
  selectorVoz: { gap: espaciado.xs },
  filaChips: { flexDirection: 'row', flexWrap: 'wrap', gap: espaciado.xs },
  bloqueTurno: { gap: espaciado.xs },
  filaEtiqueta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.xs,
  },
  filaIcono: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.sm,
  },
  textoFlexible: { flexShrink: 1 },
  cajaError: {
    gap: espaciado.sm,
    padding: espaciado.md,
    borderRadius: radio.lg,
    borderWidth: grosorBorde.grueso,
    borderColor: colores.error,
    backgroundColor: colores.superficie,
  },
  fuentes: { gap: espaciado.sm, marginTop: espaciado.xs },
  fuente: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.sm,
    minHeight: tactilMinimo,
    paddingHorizontal: espaciado.md,
    paddingVertical: espaciado.xs,
    borderRadius: radio.completo,
    borderWidth: grosorBorde.fino,
    borderColor: colores.borde,
    backgroundColor: colores.fondo,
  },
});
