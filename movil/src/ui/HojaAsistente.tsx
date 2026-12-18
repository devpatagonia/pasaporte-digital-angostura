import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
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
import { MAXIMO_PREGUNTA, type MensajeAsistente } from '@/asistente/clienteAsistente';
import { Boton } from './Boton';
import { Chip } from './Chip';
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
] as const;

export type PropsHojaAsistente = {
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
  mensajes,
  escribiendo,
  aviso,
  onCerrar,
  onAceptar,
  onReintentar,
  onEnviar,
  testID,
}: PropsHojaAsistente) {
  const titulo = useRef<HostInstance>(null);
  const lista = useRef<ScrollViewInstance>(null);
  const reducir = useReducirMovimiento();
  const [texto, setTexto] = useState('');

  useEffect(() => {
    if (!abierta) return undefined;
    const espera = setTimeout(() => {
      if (titulo.current) AccessibilityInfo.sendAccessibilityEvent(titulo.current, 'focus');
    }, duracion.media);
    return () => clearTimeout(espera);
  }, [abierta]);

  const enviar = (contenido: string) => {
    const limpio = contenido.trim();
    if (limpio === '' || escribiendo) return;
    setTexto('');
    onEnviar(limpio);
  };

  return (
    <Modal
      testID={testID}
      visible={abierta}
      transparent
      animationType={reducir === false ? 'slide' : 'none'}
      onRequestClose={onCerrar}
      statusBarTranslucent
    >
      <KeyboardAvoidingView behavior="padding" style={estilos.fondo}>
        <Pressable
          testID="asistente-velo"
          accessible={false}
          importantForAccessibility="no"
          onPress={onCerrar}
          style={[StyleSheet.absoluteFill, estilos.velo]}
        />
        <SafeAreaView
          testID="asistente-hoja"
          edges={['bottom']}
          accessibilityViewIsModal
          style={estilos.hoja}
        >
          <View style={estilos.cabecera}>
            <Titulo ref={titulo} style={estilos.tituloCabecera}>
              Asistente del Centro
            </Titulo>
            <Pressable
              testID="asistente-cerrar"
              accessibilityRole="button"
              accessibilityLabel="Cerrar el asistente"
              onPress={onCerrar}
              style={({ pressed }) => [estilos.cerrar, pressed && { opacity: opacidad.presionado }]}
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
                El asistente usa inteligencia artificial para responder preguntas sobre el Centro de
                Visitantes, el recorrido y el destino. Lo que escribas se envía por internet a
                nuestro servidor y a un servicio de inteligencia artificial de Google para generar
                la respuesta.
              </Texto>
              <Texto>
                No escribas datos personales (nombre, RUT, correo ni ubicación). Nosotros no
                guardamos tus preguntas; el servicio de inteligencia artificial puede tratarlas
                según sus propias condiciones.
              </Texto>
              <Texto tono="suave">
                Las respuestas pueden tener errores. Para confirmar un dato importante, llama al
                Centro de Visitantes: 43 2524767.
              </Texto>
              <Boton testID="asistente-aceptar" titulo="Aceptar y continuar" onPress={onAceptar} />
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
                {mensajes.length === 0 ? (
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
                  <View
                    key={`${i}-${m.rol}`}
                    testID={`asistente-mensaje-${m.rol}`}
                    accessible
                    accessibilityLabel={`${m.rol === 'usuario' ? 'Tú' : 'Asistente'}: ${m.texto}`}
                    style={[
                      estilos.mensaje,
                      m.rol === 'usuario' ? estilos.deUsuario : estilos.deAsistente,
                    ]}
                  >
                    <Texto tono={m.rol === 'usuario' ? 'sobrePrimario' : 'normal'}>{m.texto}</Texto>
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

              <View style={estilos.entrada}>
                <TextInput
                  testID="asistente-campo"
                  value={texto}
                  onChangeText={setTexto}
                  placeholder="Escribe tu pregunta"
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
                    (texto.trim() === '' || escribiendo) && estilos.enviarInactivo,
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
    paddingTop: espaciado.md,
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
  enviarInactivo: { opacity: opacidad.deshabilitado },
});
