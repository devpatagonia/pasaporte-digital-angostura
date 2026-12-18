import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type HostInstance,
  type ScrollViewInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  altoBoton,
  anchoMaximoContenido,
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
import {
  MAXIMO_PREGUNTA,
  type FuenteAsistente,
  type MensajeAsistente,
} from '@/asistente/clienteAsistente';
import { Boton } from './Boton';
import { BotonCircular } from './BotonCircular';
import { Chip } from './Chip';
import { PanelChatsAsistente, type PropsPanelChatsAsistente } from './PanelChatsAsistente';
import { Texto } from './Texto';
import { Titulo } from './Titulo';
import { useReducirMovimiento } from './useReducirMovimiento';

export type FaseAsistente = 'consentimiento' | 'comprobando' | 'sin_conexion' | 'chat';

export const TEXTO_SIN_CONEXION =
  'El asistente necesita conexión a internet y ahora no está disponible. El resto de la aplicación funciona igual, también sin conexión.';

export const SUGERENCIAS_ASISTENTE = [
  '¿Cuántas estaciones tiene el recorrido?',
  '¿Qué especies puedo ver?',
  '¿Dónde puedo alojar en Quilaco?',
  'Quiero saber el clima',
] as const;

export const TEXTO_AVISO_WEB =
  'La próxima pregunta también se enviará a la búsqueda de Google y el interruptor se apagará solo después. Lo que venga de la web no está validado por el Centro.';

export type PropsHojaAsistente = Pick<
  PropsPanelChatsAsistente,
  'chats' | 'idActivo' | 'onElegirChat' | 'onNuevoChat'
> & {
  onLimpiar: () => void;
  texto: string;
  onCambiarTexto: (texto: string) => void;
  abierta: boolean;
  fase: FaseAsistente;
  mensajes: readonly MensajeAsistente[];
  /** El asistente está armando una respuesta. */
  escribiendo: boolean;
  /** Aviso bajo la conversación (límite de uso, fallo del servicio); null = sin aviso. */
  aviso: string | null;
  onCerrar: () => void;
  onAceptar: () => void;
  onReintentar: () => void;
  onEnviar: (texto: string) => void;
  /** «Buscar en la web» está encendido para la próxima pregunta (un solo uso). */
  busquedaWeb: boolean;
  onCambiarBusquedaWeb: (encendida: boolean) => void;
  /** Abre una fuente de la web en el navegador. */
  onAbrirFuente: (fuente: FuenteAsistente) => void;
  testID?: string;
};

/**
 * Hoja de chat del asistente del Centro (función con internet). Cuatro estados: aviso de consentimiento (lo que se
 * escribe viaja a un servicio de IA), comprobando conexión, sin conexión (mensaje y «Reintentar») y conversación.
 * El título recibe el foco del lector al abrir; «Cerrar» está siempre visible; sin animación si se pidió reducir
 * movimiento.
 */
export function HojaAsistente({
  abierta,
  fase,
  chats,
  idActivo,
  onElegirChat,
  onNuevoChat,
  onLimpiar,
  texto,
  onCambiarTexto,
  mensajes,
  escribiendo,
  aviso,
  onCerrar,
  onAceptar,
  onReintentar,
  onEnviar,
  busquedaWeb,
  onCambiarBusquedaWeb,
  onAbrirFuente,
  testID,
}: PropsHojaAsistente) {
  const titulo = useRef<HostInstance>(null);
  const confirmacion = useRef<HostInstance>(null);
  const lista = useRef<ScrollViewInstance>(null);
  const reducir = useReducirMovimiento();
  const [capa, setCapa] = useState<'panel' | 'limpiar' | null>(null);
  const cerrarCapa = () => setCapa(null);
  const cerrar = capa ? cerrarCapa : onCerrar;
  const vacio = mensajes.length === 0;

  if (capa && (!abierta || fase !== 'chat')) setCapa(null);

  useEffect(() => {
    if (!abierta || capa === 'panel') return undefined;
    const destino = capa === 'limpiar' ? confirmacion : titulo;
    const espera = setTimeout(() => {
      if (destino.current) AccessibilityInfo.sendAccessibilityEvent(destino.current, 'focus');
    }, duracion.media);
    return () => clearTimeout(espera);
  }, [abierta, capa]);

  const enviar = (contenido: string) => {
    const limpio = contenido.trim();
    if (limpio === '' || escribiendo) return;
    onEnviar(limpio);
  };

  return (
    <Modal
      testID={testID}
      visible={abierta}
      transparent
      animationType={reducir === false ? 'slide' : 'none'}
      onRequestClose={cerrar}
      statusBarTranslucent
    >
      <KeyboardAvoidingView behavior="padding" style={estilos.fondo}>
        <Pressable
          testID="asistente-velo"
          accessible={false}
          importantForAccessibility="no"
          onPress={cerrar}
          style={[StyleSheet.absoluteFill, estilos.velo]}
        />
        <View style={estilos.hoja} accessibilityViewIsModal>
          <SafeAreaView
            testID="asistente-hoja"
            edges={['bottom']}
            accessibilityElementsHidden={capa !== null}
            importantForAccessibility={capa ? 'no-hide-descendants' : 'auto'}
            pointerEvents={capa ? 'none' : 'auto'}
            style={estilos.contenido}
          >
            <View style={[estilos.cabecera, fase === 'chat' && estilos.cabeceraChat]}>
              {fase === 'chat' ? (
                <BotonCircular
                  icono="menu"
                  etiqueta="Abrir menú de chats"
                  testID="asistente-menu"
                  onPress={() => {
                    Keyboard.dismiss();
                    setCapa('panel');
                  }}
                />
              ) : null}
              <Titulo
                ref={titulo}
                style={[estilos.tituloCabecera, fase === 'chat' && estilos.tituloChat]}
              >
                Asistente del Centro
              </Titulo>
              {fase === 'chat' ? (
                <Pressable
                  testID="asistente-limpiar"
                  accessibilityRole="button"
                  accessibilityLabel="Limpiar chat"
                  accessibilityState={{ disabled: vacio }}
                  disabled={vacio}
                  onPress={() => {
                    Keyboard.dismiss();
                    setCapa('limpiar');
                  }}
                  style={({ pressed }) => [
                    estilos.cerrar,
                    vacio && estilos.inactivo,
                    pressed && { opacity: opacidad.presionado },
                  ]}
                >
                  <Ionicons
                    name="trash-outline"
                    size={tamanoIcono.normal}
                    color={colores.texto}
                    accessible={false}
                  />
                </Pressable>
              ) : null}
              <Pressable
                testID="asistente-cerrar"
                accessibilityRole="button"
                accessibilityLabel="Cerrar el asistente"
                onPress={onCerrar}
                style={({ pressed }) => [
                  estilos.cerrar,
                  pressed && { opacity: opacidad.presionado },
                ]}
              >
                <Ionicons
                  name="close"
                  size={tamanoIcono.normal}
                  color={colores.texto}
                  accessible={false}
                />
              </Pressable>
            </View>

            {fase === 'consentimiento' ? (
              <ScrollView contentContainerStyle={estilos.centrado}>
                <Texto>
                  El asistente usa inteligencia artificial para responder preguntas sobre el Centro
                  de Visitantes, el recorrido y el destino. Lo que escribas se envía por internet a
                  nuestro servidor y a un servicio de inteligencia artificial de Google para generar
                  la respuesta.
                </Texto>
                <Texto>
                  No escribas datos personales (nombre, RUT, correo ni ubicación). Nosotros no
                  guardamos tus preguntas; el servicio de inteligencia artificial puede tratarlas
                  según sus propias condiciones.
                </Texto>
                <Texto>
                  Si enciendes «Buscar en la web», esa pregunta también se envía a la búsqueda de
                  Google. Está apagada por defecto y se apaga sola después de cada pregunta.
                </Texto>
                <Texto tono="suave">
                  Las respuestas pueden tener errores. Para confirmar un dato importante, llama al
                  Centro de Visitantes: 43 2524767.
                </Texto>
                <Boton
                  testID="asistente-aceptar"
                  titulo="Aceptar y continuar"
                  onPress={onAceptar}
                />
                <Boton
                  testID="asistente-ahora-no"
                  titulo="Ahora no"
                  variante="secundario"
                  onPress={onCerrar}
                />
              </ScrollView>
            ) : null}

            {fase === 'comprobando' ? (
              <View testID="asistente-comprobando" style={estilos.centrado}>
                <ActivityIndicator size="large" color={colores.primario} />
                <Texto centrado>Comprobando la conexión…</Texto>
              </View>
            ) : null}

            {fase === 'sin_conexion' ? (
              <View testID="asistente-sin-conexion" style={estilos.centrado}>
                <View style={estilos.iconoCentrado} accessible={false}>
                  <Ionicons
                    name="cloud-offline-outline"
                    size={tamanoIcono.grande}
                    color={colores.textoSuave}
                    accessible={false}
                  />
                </View>
                <View accessibilityRole="alert" accessible>
                  <Texto centrado>{TEXTO_SIN_CONEXION}</Texto>
                </View>
                <Boton
                  testID="asistente-reintentar"
                  titulo="Reintentar"
                  icono="refresh"
                  onPress={onReintentar}
                />
              </View>
            ) : null}

            {fase === 'chat' ? (
              <>
                <ScrollView
                  key={idActivo}
                  ref={lista}
                  testID="asistente-conversacion"
                  style={estilos.conversacion}
                  contentContainerStyle={estilos.mensajes}
                  keyboardShouldPersistTaps="handled"
                  onContentSizeChange={() => lista.current?.scrollToEnd({ animated: false })}
                >
                  <Texto variante="pequeno" tono="suave">
                    Respuestas generadas por inteligencia artificial: pueden tener errores. Para
                    confirmar un dato importante llama al Centro: 43 2524767.
                  </Texto>
                  {vacio ? (
                    <View testID="asistente-sugerencias" style={estilos.sugerencias}>
                      <Texto>
                        Pregúntame sobre el Centro, el recorrido o el destino. Por ejemplo:
                      </Texto>
                      {SUGERENCIAS_ASISTENTE.map((s) => (
                        <Chip key={s} texto={s} onPress={() => enviar(s)} />
                      ))}
                    </View>
                  ) : null}
                  {mensajes.map((m, i) => (
                    <View key={`${i}-${m.rol}`} style={estilos.columnaMensaje}>
                      <View
                        testID={`asistente-mensaje-${m.rol}`}
                        accessible
                        accessibilityLabel={`${m.rol === 'usuario' ? 'Tú' : 'Asistente'}: ${m.texto}`}
                        style={[
                          estilos.mensaje,
                          m.rol === 'usuario' ? estilos.deUsuario : estilos.deAsistente,
                        ]}
                      >
                        {m.web === true ? (
                          <Texto variante="pequeno" tono="suave">
                            Respuesta con búsqueda en la web
                          </Texto>
                        ) : null}
                        <Texto tono={m.rol === 'usuario' ? 'sobrePrimario' : 'normal'}>
                          {m.texto}
                        </Texto>
                      </View>
                      {m.fuentes !== undefined && m.fuentes.length > 0 ? (
                        <View testID="asistente-fuentes" style={estilos.fuentes}>
                          <Texto variante="pequeno" tono="suave">
                            Fuentes (no validadas por el Centro)
                          </Texto>
                          {m.fuentes.map((fuente) => (
                            <Pressable
                              key={fuente.url}
                              accessibilityRole="link"
                              accessibilityLabel={`Fuente: ${fuente.titulo}`}
                              accessibilityHint="Abre la página en el navegador"
                              onPress={() => onAbrirFuente(fuente)}
                              style={({ pressed }) => [
                                estilos.fuente,
                                pressed && { opacity: opacidad.presionado },
                              ]}
                            >
                              <Ionicons
                                name="open-outline"
                                size={tamanoIcono.normal}
                                color={colores.primario}
                                accessible={false}
                              />
                              <Texto tono="primario" style={estilos.textoFuente}>
                                {fuente.titulo}
                              </Texto>
                            </Pressable>
                          ))}
                        </View>
                      ) : null}
                    </View>
                  ))}
                  {escribiendo ? (
                    <View
                      testID="asistente-escribiendo"
                      accessible
                      accessibilityLiveRegion="polite"
                      accessibilityLabel="El asistente está escribiendo"
                      style={[estilos.mensaje, estilos.deAsistente, estilos.filaEscribiendo]}
                    >
                      <ActivityIndicator color={colores.primario} />
                      <Texto tono="suave">Escribiendo…</Texto>
                    </View>
                  ) : null}
                  {aviso !== null ? (
                    <View testID="asistente-aviso" accessible accessibilityRole="alert">
                      <Texto tono="error">{aviso}</Texto>
                    </View>
                  ) : null}
                </ScrollView>

                <View style={estilos.barraWeb}>
                  <Chip
                    testID="asistente-web"
                    texto="Buscar en la web"
                    seleccionado={busquedaWeb}
                    accessibilityLabel="Buscar en la web, solo para la próxima pregunta"
                    accessibilityHint={
                      busquedaWeb
                        ? 'Encendido. Toca para apagarlo'
                        : 'Apagado. Enciéndelo para que la próxima pregunta se busque también en internet'
                    }
                    onPress={() => onCambiarBusquedaWeb(!busquedaWeb)}
                  />
                  {busquedaWeb ? (
                    <View testID="asistente-aviso-web" accessible accessibilityLiveRegion="polite">
                      <Texto variante="pequeno" tono="suave">
                        {TEXTO_AVISO_WEB}
                      </Texto>
                    </View>
                  ) : null}
                </View>

                <View style={estilos.entrada}>
                  <TextInput
                    testID="asistente-campo"
                    value={texto}
                    onChangeText={onCambiarTexto}
                    placeholder={
                      busquedaWeb ? '¿Qué quieres buscar en la web?' : 'Escribe tu pregunta'
                    }
                    placeholderTextColor={colores.textoSuave}
                    accessibilityLabel="Pregunta para el asistente"
                    maxLength={MAXIMO_PREGUNTA}
                    multiline
                    autoCorrect
                    returnKeyType="send"
                    submitBehavior="blurAndSubmit"
                    onSubmitEditing={() => enviar(texto)}
                    style={estilos.campo}
                  />
                  <Pressable
                    testID="asistente-enviar"
                    accessibilityRole="button"
                    accessibilityLabel="Enviar pregunta"
                    accessibilityState={{ disabled: texto.trim() === '' || escribiendo }}
                    disabled={texto.trim() === '' || escribiendo}
                    onPress={() => enviar(texto)}
                    style={({ pressed }) => [
                      estilos.enviar,
                      (texto.trim() === '' || escribiendo) && estilos.inactivo,
                      pressed && { opacity: opacidad.presionado },
                    ]}
                  >
                    <Ionicons
                      name="send"
                      size={tamanoIcono.normal}
                      color={colores.primarioTexto}
                      accessible={false}
                    />
                  </Pressable>
                </View>
              </>
            ) : null}
          </SafeAreaView>
          {capa === 'panel' ? (
            <PanelChatsAsistente
              chats={chats}
              idActivo={idActivo}
              reducirMovimiento={reducir}
              onCerrar={cerrarCapa}
              onNuevoChat={() => {
                onNuevoChat();
                cerrarCapa();
              }}
              onElegirChat={(id) => {
                onElegirChat(id);
                cerrarCapa();
              }}
            />
          ) : null}
          {capa === 'limpiar' ? (
            <View
              style={StyleSheet.absoluteFill}
              accessibilityViewIsModal
              onAccessibilityEscape={cerrarCapa}
            >
              <View style={[StyleSheet.absoluteFill, estilos.velo]} />
              <ScrollView contentContainerStyle={estilos.confirmacion}>
                <View style={estilos.dialogo}>
                  <Titulo ref={confirmacion} style={tipografia.subtitulo}>
                    ¿Borrar los mensajes de este chat?
                  </Titulo>
                  <Boton
                    testID="asistente-limpiar-confirmar"
                    titulo="Borrar"
                    icono="trash-outline"
                    onPress={() => {
                      onLimpiar();
                      cerrarCapa();
                    }}
                  />
                  <Boton
                    testID="asistente-limpiar-cancelar"
                    titulo="Cancelar"
                    variante="secundario"
                    onPress={cerrarCapa}
                  />
                </View>
              </ScrollView>
            </View>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const estilos = StyleSheet.create({
  fondo: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  velo: { backgroundColor: colores.sombra, opacity: opacidad.velo },
  hoja: {
    width: '100%',
    maxWidth: anchoMaximoContenido,
    height: '85%',
    backgroundColor: colores.fondo,
    borderTopLeftRadius: radio.lg,
    borderTopRightRadius: radio.lg,
    overflow: 'hidden',
  },
  contenido: { flex: 1, paddingTop: espaciado.md },
  confirmacion: { flexGrow: 1, justifyContent: 'center', padding: espaciado.lg },
  dialogo: {
    backgroundColor: colores.fondo,
    borderRadius: radio.lg,
    padding: espaciado.lg,
    gap: espaciado.md,
  },
  cabecera: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: espaciado.sm,
    paddingHorizontal: espaciado.lg,
    paddingBottom: espaciado.sm,
  },
  tituloCabecera: { flexShrink: 1 },
  cabeceraChat: { paddingHorizontal: espaciado.md },
  tituloChat: { ...tipografia.subtitulo, flex: 1 },
  cerrar: {
    width: tactilMinimo + espaciado.xs,
    height: tactilMinimo + espaciado.xs,
    borderRadius: (tactilMinimo + espaciado.xs) / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colores.superficie,
  },
  centrado: { padding: espaciado.lg, gap: espaciado.md, alignItems: 'stretch' },
  iconoCentrado: { alignSelf: 'center' },
  conversacion: { flex: 1 },
  mensajes: { padding: espaciado.lg, gap: espaciado.sm },
  sugerencias: { gap: espaciado.sm, alignItems: 'flex-start' },
  mensaje: {
    maxWidth: '88%',
    paddingHorizontal: espaciado.md,
    paddingVertical: espaciado.sm,
    borderRadius: radio.md,
  },
  deUsuario: { alignSelf: 'flex-end', backgroundColor: colores.primario },
  deAsistente: { alignSelf: 'flex-start', backgroundColor: colores.superficie },
  filaEscribiendo: { flexDirection: 'row', alignItems: 'center', gap: espaciado.sm },
  columnaMensaje: { gap: espaciado.xs },
  fuentes: { gap: espaciado.xs, maxWidth: '88%', alignSelf: 'flex-start' },
  fuente: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.xs,
    minHeight: tactilMinimo,
  },
  textoFuente: { flexShrink: 1, textDecorationLine: 'underline' },
  barraWeb: { gap: espaciado.xs, alignItems: 'flex-start', paddingHorizontal: espaciado.lg },
  entrada: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: espaciado.sm,
    paddingHorizontal: espaciado.lg,
    paddingTop: espaciado.sm,
    paddingBottom: espaciado.sm,
  },
  campo: {
    ...tipografia.cuerpo,
    flex: 1,
    color: colores.texto,
    minHeight: altoBoton,
    maxHeight: altoBoton * 2.5,
    paddingHorizontal: espaciado.md,
    paddingVertical: espaciado.sm,
    borderWidth: grosorBorde.grueso,
    borderColor: colores.textoSuave,
    borderRadius: radio.md,
    backgroundColor: colores.fondo,
  },
  enviar: {
    width: altoBoton,
    height: altoBoton,
    borderRadius: altoBoton / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colores.primario,
  },
  inactivo: { opacity: opacidad.deshabilitado },
});
