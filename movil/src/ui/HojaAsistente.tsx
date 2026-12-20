import { useTraduccion } from '@/idiomas/Idioma';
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
  type ImagenAsistente,
  type MensajeAsistente,
} from '@/asistente/clienteAsistente';
import { Boton } from './Boton';
import { BotonCircular } from './BotonCircular';
import { Chip } from './Chip';
import { MiniaturaAsistente } from './MiniaturaAsistente';
import { PanelChatsAsistente, type PropsPanelChatsAsistente } from './PanelChatsAsistente';
import { Texto } from './Texto';
import { TextoFormateado, textoSinFormato } from './TextoFormateado';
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

let avisoImagenAceptado = false;

/** Activa el botón «Conversar por voz»: EXPO_PUBLIC_VOZ_ACTIVO=1 al iniciar Metro o construir el APK. */
export function vozActiva(valor: string | undefined = process.env.EXPO_PUBLIC_VOZ_ACTIVO): boolean {
  return valor?.trim() === '1';
}

/** Solo para pruebas. */
export function reiniciarAvisoImagenAsistente() {
  avisoImagenAceptado = false;
}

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
  /** La última pregunta quedó sin respuesta: se ofrece «Reenviar pregunta». */
  pendiente?: boolean;
  onReenviar?: () => void;
  onCerrar: () => void;
  onAceptar: () => void;
  onReintentar: () => void;
  onEnviar: (texto: string) => void;
  imagen?: ImagenAsistente;
  preparando: boolean;
  onElegirImagen: (origen: 'camara' | 'galeria') => void;
  onQuitarImagen: () => void;
  /** «Buscar en la web» está encendido para la próxima pregunta (un solo uso). */
  busquedaWeb: boolean;
  onCambiarBusquedaWeb: (encendida: boolean) => void;
  /** Abre una fuente de la web en el navegador. */
  onAbrirFuente: (fuente: FuenteAsistente) => void;
  /** Se puede forzar en pruebas; por defecto lo decide EXPO_PUBLIC_VOZ_ACTIVO=1. */
  vozHabilitada?: boolean;
  /** Abre el modo de conversación por voz (10_voz.md). */
  onAbrirVoz?: () => void;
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
  pendiente = false,
  onReenviar,
  onCerrar,
  onAceptar,
  onReintentar,
  onEnviar,
  imagen,
  preparando,
  onElegirImagen,
  onQuitarImagen,
  busquedaWeb,
  onCambiarBusquedaWeb,
  onAbrirFuente,
  vozHabilitada,
  onAbrirVoz,
  testID,
}: PropsHojaAsistente) {
  const traducir = useTraduccion();
  const titulo = useRef<HostInstance>(null);
  const confirmacion = useRef<HostInstance>(null);
  const lista = useRef<ScrollViewInstance>(null);
  const reducir = useReducirMovimiento();
  const [capa, setCapa] = useState<'panel' | 'limpiar' | 'avisoImagen' | 'imagen' | null>(null);
  const cerrarCapa = () => setCapa(null);
  const cerrar = capa ? cerrarCapa : onCerrar;
  const vacio = mensajes.length === 0;
  const ocupado = escribiendo || preparando;
  const envioInactivo = ocupado || (!imagen && texto.trim() === '');
  const mostrarVoz = fase === 'chat' && (vozHabilitada ?? vozActiva());

  if (capa && (!abierta || fase !== 'chat')) setCapa(null);

  useEffect(() => {
    if (!abierta || capa === 'panel') return undefined;
    const destino = capa ? confirmacion : titulo;
    const espera = setTimeout(() => {
      if (destino.current) AccessibilityInfo.sendAccessibilityEvent(destino.current, 'focus');
    }, duracion.media);
    return () => clearTimeout(espera);
  }, [abierta, capa]);

  const enviar = (contenido: string) => {
    if (ocupado) return;
    const pregunta =
      contenido.trim() ||
      (imagen ? traducir('Describe esta imagen en relación con el destino.') : '');
    if (pregunta) onEnviar(pregunta);
  };

  const elegirImagen = (origen: 'camara' | 'galeria') => {
    cerrarCapa();
    onElegirImagen(origen);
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
                  accessibilityLabel={traducir('Limpiar chat')}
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
                accessibilityLabel={traducir('Cerrar el asistente')}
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
                        <Chip key={s} texto={s} onPress={() => enviar(traducir(s))} />
                      ))}
                    </View>
                  ) : null}
                  {mensajes.map((m, i) => (
                    <View key={`${i}-${m.rol}`} style={estilos.columnaMensaje}>
                      <View
                        testID={`asistente-mensaje-${m.rol}`}
                        accessible
                        accessibilityLabel={`${traducir(m.rol === 'usuario' ? 'Tú' : 'Asistente')}: ${m.miniatura ? traducir('Imagen adjunta.') + ' ' : ''}${m.rol === 'usuario' ? m.texto : textoSinFormato(m.texto)}`}
                        style={
                          m.rol === 'usuario'
                            ? [estilos.mensaje, estilos.deUsuario]
                            : estilos.deAsistente
                        }
                      >
                        {m.miniatura ? (
                          <MiniaturaAsistente testID="asistente-imagen-enviada" uri={m.miniatura} />
                        ) : null}
                        {m.rol === 'asistente' ? (
                          <View style={estilos.cabeceraAsistente}>
                            <View style={estilos.iconoAsistente}>
                              <Ionicons
                                name="sparkles"
                                size={tamanoIcono.pequeno}
                                color={colores.primario}
                                accessible={false}
                              />
                            </View>
                            <Texto variante="etiqueta" tono="suave">
                              Asistente
                            </Texto>
                            {m.web === true ? (
                              <View style={estilos.pildoraWeb}>
                                <Ionicons
                                  name="globe-outline"
                                  size={tamanoIcono.pequeno}
                                  color={colores.textoSuave}
                                  accessible={false}
                                />
                                <Texto variante="pequeno" tono="suave">
                                  Respuesta con búsqueda en la web
                                </Texto>
                              </View>
                            ) : null}
                          </View>
                        ) : null}
                        {m.rol === 'usuario' ? (
                          <Texto literal tono="sobrePrimario">
                            {m.texto}
                          </Texto>
                        ) : (
                          <TextoFormateado texto={m.texto} />
                        )}
                      </View>
                      {m.fuentes !== undefined && m.fuentes.length > 0 ? (
                        <View testID="asistente-fuentes" style={estilos.fuentes}>
                          <Texto variante="etiqueta" tono="suave">
                            Fuentes (no validadas por el Centro)
                          </Texto>
                          {m.fuentes.map((fuente) => (
                            <Pressable
                              key={fuente.url}
                              accessibilityRole="link"
                              accessibilityLabel={`${traducir('Fuente')}: ${fuente.titulo}`}
                              accessibilityHint={traducir('Abre la página en el navegador')}
                              onPress={() => onAbrirFuente(fuente)}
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
                              <Texto
                                literal
                                variante="pequeno"
                                tono="primario"
                                numberOfLines={1}
                                style={estilos.textoFuente}
                              >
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
                      {m.rol === 'asistente' &&
                      i === mensajes.length - 1 &&
                      !escribiendo &&
                      m.sugerencias !== undefined &&
                      m.sugerencias.length > 0 ? (
                        <View testID="asistente-seguimiento" style={estilos.seguimiento}>
                          <Texto variante="etiqueta" tono="suave">
                            Sigue preguntando
                          </Texto>
                          {m.sugerencias.map((sugerencia) => (
                            <Pressable
                              key={sugerencia}
                              testID="asistente-seguimiento-opcion"
                              accessibilityRole="button"
                              accessibilityLabel={sugerencia}
                              accessibilityHint={traducir('Envía esta pregunta al asistente')}
                              disabled={ocupado}
                              onPress={() => enviar(sugerencia)}
                              style={({ pressed }) => [
                                estilos.sugerencia,
                                pressed && { opacity: opacidad.presionado },
                              ]}
                            >
                              <Ionicons
                                name="chatbubble-ellipses-outline"
                                size={tamanoIcono.pequeno}
                                color={colores.primario}
                                accessible={false}
                              />
                              <Texto
                                literal
                                variante="pequeno"
                                tono="primario"
                                style={estilos.textoSugerencia}
                              >
                                {sugerencia}
                              </Texto>
                              <Ionicons
                                name="arrow-forward"
                                size={tamanoIcono.pequeno}
                                color={colores.primario}
                                accessible={false}
                              />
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
                      accessibilityLabel={traducir('El asistente está escribiendo')}
                      style={[estilos.mensaje, estilos.burbujaEscribiendo, estilos.filaEscribiendo]}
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
                  {pendiente && onReenviar ? (
                    <View style={estilos.quitar}>
                      <Boton
                        testID="asistente-reenviar"
                        titulo="Reenviar pregunta"
                        variante="secundario"
                        onPress={onReenviar}
                      />
                    </View>
                  ) : null}
                  {busquedaWeb ? (
                    <View testID="asistente-aviso-web" accessible accessibilityLiveRegion="polite">
                      <Texto variante="pequeno" tono="suave">
                        {TEXTO_AVISO_WEB}
                      </Texto>
                    </View>
                  ) : null}
                  {imagen ? (
                    <View style={estilos.vista}>
                      <MiniaturaAsistente
                        testID="asistente-imagen-vista"
                        uri={`data:image/jpeg;base64,${imagen.datos}`}
                      />
                      <View style={estilos.quitar}>
                        <Boton
                          testID="asistente-imagen-quitar"
                          titulo="Quitar imagen"
                          variante="secundario"
                          onPress={onQuitarImagen}
                        />
                      </View>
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
                  {mostrarVoz ? (
                    <Boton
                      testID="asistente-voz"
                      titulo="Conversar por voz"
                      icono="mic-outline"
                      variante="secundario"
                      compacto
                      deshabilitado={ocupado}
                      accessibilityHint="Abre el modo de conversación por voz con el asistente"
                      onPress={() => {
                        Keyboard.dismiss();
                        onAbrirVoz?.();
                      }}
                    />
                  ) : null}
                </View>

                <View style={estilos.entrada}>
                  <Pressable
                    testID="asistente-imagen"
                    accessibilityRole="button"
                    accessibilityLabel={traducir('Imagen')}
                    accessibilityState={{ disabled: ocupado, busy: preparando }}
                    disabled={ocupado}
                    onPress={() => {
                      Keyboard.dismiss();
                      setCapa(avisoImagenAceptado ? 'imagen' : 'avisoImagen');
                    }}
                    style={({ pressed }) => [
                      estilos.cerrar,
                      ocupado && estilos.inactivo,
                      pressed && { opacity: opacidad.presionado },
                    ]}
                  >
                    {preparando ? (
                      <ActivityIndicator color={colores.primario} />
                    ) : (
                      <Ionicons
                        name="image-outline"
                        size={tamanoIcono.normal}
                        color={colores.primario}
                        accessible={false}
                      />
                    )}
                  </Pressable>
                  <TextInput
                    testID="asistente-campo"
                    value={texto}
                    onChangeText={onCambiarTexto}
                    placeholder={traducir(
                      busquedaWeb ? '¿Qué quieres buscar en la web?' : 'Escribe tu pregunta',
                    )}
                    placeholderTextColor={colores.textoSuave}
                    accessibilityLabel={traducir('Pregunta para el asistente')}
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
                    accessibilityLabel={traducir('Enviar pregunta')}
                    accessibilityState={{ disabled: envioInactivo }}
                    disabled={envioInactivo}
                    onPress={() => enviar(texto)}
                    style={({ pressed }) => [
                      estilos.enviar,
                      envioInactivo && estilos.inactivo,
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
          {capa && capa !== 'panel' ? (
            <View
              style={StyleSheet.absoluteFill}
              accessibilityViewIsModal
              onAccessibilityEscape={cerrarCapa}
            >
              <View style={[StyleSheet.absoluteFill, estilos.velo]} />
              <ScrollView key={capa} contentContainerStyle={estilos.confirmacion}>
                <View style={estilos.dialogo}>
                  {capa === 'avisoImagen' ? (
                    <>
                      <Titulo ref={confirmacion} style={tipografia.subtitulo}>
                        Antes de enviar una imagen
                      </Titulo>
                      <View testID="asistente-imagen-aviso">
                        <Texto>
                          La imagen se envía por internet a nuestro servidor y a un servicio de
                          inteligencia artificial de Google para analizarla. No la guardamos. Evita
                          fotos con personas, rostros, documentos o datos personales. Para reconocer
                          especies, las respuestas son solo orientativas y pueden tener errores.
                        </Texto>
                      </View>
                      <Boton
                        testID="asistente-imagen-aceptar"
                        titulo="Aceptar y continuar"
                        onPress={() => {
                          avisoImagenAceptado = true;
                          setCapa('imagen');
                        }}
                      />
                      <Boton
                        testID="asistente-imagen-ahora-no"
                        titulo="Ahora no"
                        variante="secundario"
                        onPress={cerrarCapa}
                      />
                    </>
                  ) : capa === 'imagen' ? (
                    <>
                      <Titulo ref={confirmacion} style={tipografia.subtitulo}>
                        Adjuntar imagen
                      </Titulo>
                      <Boton
                        testID="asistente-imagen-camara"
                        titulo="Tomar foto"
                        icono="camera-outline"
                        onPress={() => elegirImagen('camara')}
                      />
                      <Boton
                        testID="asistente-imagen-galeria"
                        titulo="Elegir de la galería"
                        icono="image-outline"
                        variante="secundario"
                        onPress={() => elegirImagen('galeria')}
                      />
                      <Boton titulo="Cancelar" variante="texto" onPress={cerrarCapa} />
                    </>
                  ) : (
                    <>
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
                    </>
                  )}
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
  // Pregunta: burbuja azul con la esquina de salida más recta. Respuesta: sin burbuja, a todo el ancho.
  deUsuario: {
    alignSelf: 'flex-end',
    backgroundColor: colores.primario,
    borderRadius: radio.lg,
    borderBottomRightRadius: radio.sm,
  },
  deAsistente: { alignSelf: 'stretch', gap: espaciado.sm, paddingVertical: espaciado.xs },
  burbujaEscribiendo: { alignSelf: 'flex-start', backgroundColor: colores.superficie },
  cabeceraAsistente: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: espaciado.sm,
  },
  iconoAsistente: {
    width: tamanoIcono.normal + espaciado.xs,
    height: tamanoIcono.normal + espaciado.xs,
    borderRadius: radio.completo,
    backgroundColor: colores.cieloClaro,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pildoraWeb: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.xs,
    paddingHorizontal: espaciado.sm,
    paddingVertical: espaciado.xs / 2,
    borderRadius: radio.completo,
    backgroundColor: colores.superficie,
  },
  filaEscribiendo: { flexDirection: 'row', alignItems: 'center', gap: espaciado.sm },
  columnaMensaje: { gap: espaciado.xs },
  fuentes: { gap: espaciado.sm, alignSelf: 'stretch' },
  // Cada fuente, una tarjeta-píldora tocable (≥ 44 pt) con el título en una línea.
  fuente: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.sm,
    minHeight: tactilMinimo,
    paddingHorizontal: espaciado.md,
    borderRadius: radio.completo,
    borderWidth: grosorBorde.fino,
    borderColor: colores.borde,
    backgroundColor: colores.fondo,
  },
  textoFuente: { flex: 1 },
  // Preguntas para seguir: píldoras azul claro, una por línea, tocables (≥ 44 pt).
  seguimiento: { gap: espaciado.sm, alignSelf: 'stretch', marginTop: espaciado.xs },
  sugerencia: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    maxWidth: '100%',
    gap: espaciado.sm,
    minHeight: tactilMinimo,
    paddingHorizontal: espaciado.md,
    paddingVertical: espaciado.xs,
    borderRadius: radio.completo,
    borderWidth: grosorBorde.fino,
    borderColor: colores.primario,
    backgroundColor: colores.cieloClaro,
  },
  textoSugerencia: { flexShrink: 1 },
  barraWeb: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: espaciado.sm,
    paddingHorizontal: espaciado.lg,
  },
  vista: { flexDirection: 'row', alignItems: 'center', gap: espaciado.sm },
  quitar: { flexShrink: 1 },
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
