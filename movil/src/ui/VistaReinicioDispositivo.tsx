import { useTraduccion } from '@/idiomas/Idioma';
import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import {
  altoBoton,
  anchoMaximoContenido,
  colores,
  espaciado,
  grosorBorde,
  opacidad,
  radio,
  tactilMinimo,
  tamanoIcono,
  tipografia,
} from '@/tema';

import { Boton } from './Boton';
import { Tarjeta } from './Tarjeta';
import { Texto } from './Texto';
import { Titulo } from './Titulo';

const LADO_BOTON_ATRAS = tactilMinimo + espaciado.xs;
export const LARGO_MAXIMO_PIN_ENTRADA = 8;

/**
 * Causa y resultado de actualizar la configuracion del centro (compatible con
 * `ResultadoActualizacionCentro`, repetido aqui para mantener `src/ui` independiente).
 */
export type CausaErrorConfigCentroVista =
  | 'sin_configurar'
  | 'red'
  | 'tiempo'
  | 'servidor'
  | 'respuesta_invalida'
  | 'almacenamiento'
  | 'interno';

export type ResultadoConfigCentroVista =
  | { estado: 'desactivado' }
  | { estado: 'actualizado'; cambiado: boolean; bloqueoConservado: boolean }
  | { estado: 'sin_cambios' }
  | { estado: 'sin_pin' }
  | { estado: 'consultado_hace_poco' }
  | { estado: 'error'; causa: CausaErrorConfigCentroVista; estado_http?: number };

export type PasoVistaReinicio =
  | {
      tipo: 'sin_pin';
      actualizando: boolean;
      resultadoActualizacion: ResultadoConfigCentroVista | null;
    }
  | {
      tipo: 'pin';
      pin: string;
      verificando: boolean;
      error: string | null;
      bloqueado: boolean;
      restanteMs: number;
      actualizando: boolean;
      resultadoActualizacion: ResultadoConfigCentroVista | null;
    }
  | {
      tipo: 'pendientes';
      totalPendientes: number;
      pendientesConConsentimiento: number;
      puedeSincronizar: boolean;
      sincronizando: boolean;
      avisoSincronizacion: string | null;
      huboErrorSincronizacion: boolean;
    }
  | {
      tipo: 'confirmacion';
      totalPendientes: number;
      reiniciando: boolean;
      errorReinicio: string | null;
    };

export type PropsVistaReinicioDispositivo = {
  paso: PasoVistaReinicio;
  onAtras: () => void;
  onCambiarPin: (texto: string) => void;
  onValidarPin: () => void;
  onActualizarConfiguracion: () => void;
  onSincronizarAntes: () => void;
  onContinuarConfirmacion: () => void;
  onConfirmarReinicio: () => void;
  testID?: string;
};

export const TEXTO_SIN_PIN =
  'Este equipo aún no tiene el PIN del centro. Conéctalo a la red del centro para actualizar la configuración.';
export const TEXTO_ACTUALIZAR_CONFIG = 'Actualizar configuración ahora';
export const TEXTO_VALIDAR_PIN = 'Validar PIN';
export const TEXTO_SINCRONIZAR_ANTES = 'Sincronizar antes de reiniciar';
export const TEXTO_REINICIAR_SIN_SINCRONIZAR = 'Reiniciar sin sincronizar';
export const TEXTO_CONTINUAR_REINICIO = 'Continuar al reinicio';
export const TEXTO_CONFIRMAR_REINICIO = 'Confirmar reinicio';
export const TEXTO_CANCELAR = 'Cancelar';

/** Texto legible del tiempo restante de bloqueo del PIN. */
export function textoTiempoRestanteBloqueo(restanteMs: number): string {
  const totalSegundos = Math.max(1, Math.ceil(restanteMs / 1000));
  const minutos = Math.floor(totalSegundos / 60);
  const segundos = totalSegundos % 60;
  if (minutos > 0 && segundos === 0) {
    return minutos === 1 ? '1 minuto' : `${minutos} minutos`;
  }
  if (minutos > 0) {
    const parteMin = minutos === 1 ? '1 minuto' : `${minutos} minutos`;
    const parteSeg = segundos === 1 ? '1 segundo' : `${segundos} segundos`;
    return `${parteMin} y ${parteSeg}`;
  }
  return segundos === 1 ? '1 segundo' : `${segundos} segundos`;
}

/** Mensaje de bloqueo del reinicio con el tiempo restante (CP-19). */
export function textoBloqueoPin(restanteMs: number): string {
  return `Reinicio bloqueado. Intenta de nuevo en ${textoTiempoRestanteBloqueo(restanteMs)}.`;
}

/** Mensaje de PIN incorrecto con los intentos restantes (CU-12 4a). */
export function textoPinIncorrecto(intentosRestantes: number): string {
  return intentosRestantes === 1
    ? 'PIN incorrecto. Te queda 1 intento antes del bloqueo.'
    : `PIN incorrecto. Te quedan ${intentosRestantes} intentos antes del bloqueo.`;
}

/** Advertencia de registros pendientes segun consentimiento y configuracion de red (CU-12 5/5a). */
export function textoAdvertenciaPendientes(
  totalPendientes: number,
  puedeSincronizar: boolean,
  tieneConsentimiento: boolean,
): string {
  if (puedeSincronizar) {
    return totalPendientes === 1
      ? 'Hay 1 registro sin enviar al servidor. Si reinicias ahora, se perderá.'
      : `Hay ${totalPendientes} registros sin enviar al servidor. Si reinicias ahora, se perderán.`;
  }
  if (!tieneConsentimiento) {
    return totalPendientes === 1
      ? 'Hay 1 registro local sin enviar. Como no se aceptó el envío de datos, no se enviará al servidor y se perderá al reiniciar.'
      : `Hay ${totalPendientes} registros locales sin enviar. Como no se aceptó el envío de datos, no se enviarán al servidor y se perderán al reiniciar.`;
  }
  return totalPendientes === 1
    ? 'Hay 1 registro sin enviar y este equipo no tiene servidor configurado. Si reinicias ahora, se perderá.'
    : `Hay ${totalPendientes} registros sin enviar y este equipo no tiene servidor configurado. Si reinicias ahora, se perderán.`;
}

/** Mensaje legible y sin datos tecnicos del resultado de actualizar la configuracion del centro. */
export function textoResultadoConfigCentro(
  resultado: ResultadoConfigCentroVista | null,
): { tipo: 'exito' | 'info' | 'error'; texto: string } | null {
  if (resultado === null) return null;
  switch (resultado.estado) {
    case 'actualizado':
      return { tipo: 'exito', texto: 'Configuración del centro actualizada.' };
    case 'sin_cambios':
      return { tipo: 'info', texto: 'La configuración del centro ya está al día.' };
    case 'sin_pin':
      return { tipo: 'error', texto: 'El centro aún no ha definido un PIN de reinicio.' };
    case 'consultado_hace_poco':
      return { tipo: 'info', texto: 'La configuración del centro se consultó hace poco.' };
    case 'desactivado':
      return { tipo: 'error', texto: 'Esta función solo está disponible en equipos del centro.' };
    case 'error':
      switch (resultado.causa) {
        case 'sin_configurar':
          return { tipo: 'error', texto: 'Falta configurar la dirección del servidor.' };
        case 'red':
          return {
            tipo: 'error',
            texto:
              'No hay conexión con el servidor. Conéctate a la red del centro e intenta de nuevo.',
          };
        case 'tiempo':
          return {
            tipo: 'error',
            texto: 'El servidor tardó demasiado en responder. Intenta de nuevo.',
          };
        default:
          return {
            tipo: 'error',
            texto: 'No pudimos actualizar la configuración ahora. Intenta de nuevo.',
          };
      }
  }
}

function textoPendientesEnConfirmacion(totalPendientes: number): string {
  return totalPendientes === 1
    ? 'También se eliminará 1 registro pendiente de envío.'
    : `También se eliminarán ${totalPendientes} registros pendientes de envío.`;
}

function iconoResultadoConfig(tipo: 'exito' | 'info' | 'error'): {
  nombre: keyof typeof Ionicons.glyphMap;
  color: string;
} {
  if (tipo === 'exito') return { nombre: 'checkmark-circle', color: colores.completada };
  if (tipo === 'info') return { nombre: 'information-circle', color: colores.primario };
  return { nombre: 'alert-circle', color: colores.error };
}

/**
 * Pantalla presentacional para reiniciar un equipo del centro con PIN (HU20, CU-12, CP-19, CP-20).
 * Cumple RNF06: solo tokens de `src/tema`, contraste >= 4,5:1, tactiles >= 44 pt, texto al 200 %,
 * estados siempre con icono y texto, y cero exposicion de hash, sal o PIN.
 */
export function VistaReinicioDispositivo({
  paso,
  onAtras,
  onCambiarPin,
  onValidarPin,
  onActualizarConfiguracion,
  onSincronizarAntes,
  onContinuarConfirmacion,
  onConfirmarReinicio,
  testID = 'pantalla-reiniciar-dispositivo',
}: PropsVistaReinicioDispositivo) {
  const traducir = useTraduccion();
  const [enfocado, setEnfocado] = useState(false);

  const resultadoConfig =
    paso.tipo === 'sin_pin' || paso.tipo === 'pin'
      ? textoResultadoConfigCentro(paso.actualizando ? null : paso.resultadoActualizacion)
      : null;

  const alertaPin =
    paso.tipo === 'pin' ? (paso.bloqueado ? textoBloqueoPin(paso.restanteMs) : paso.error) : null;

  const alertaActiva =
    alertaPin ??
    (paso.tipo === 'confirmacion' ? paso.errorReinicio : null) ??
    (paso.tipo === 'pendientes' ? paso.avisoSincronizacion : null);

  const textoResultadoConfig = resultadoConfig?.texto ?? null;

  const ultimaAlerta = useRef<string | null>(null);
  useEffect(() => {
    if (alertaActiva === ultimaAlerta.current) return;
    ultimaAlerta.current = alertaActiva;
    if (alertaActiva !== null && Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibility(traducir(alertaActiva));
    }
  }, [traducir, alertaActiva]);

  const ultimoResultadoConfig = useRef<string | null>(null);
  useEffect(() => {
    if (textoResultadoConfig === ultimoResultadoConfig.current) return;
    ultimoResultadoConfig.current = textoResultadoConfig;
    if (textoResultadoConfig !== null && Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibility(traducir(textoResultadoConfig));
    }
  }, [traducir, textoResultadoConfig]);

  const bloquearVolver =
    (paso.tipo === 'pendientes' && paso.sincronizando) ||
    (paso.tipo === 'confirmacion' && paso.reiniciando);

  return (
    <SafeAreaView testID={testID} style={estilos.raiz}>
      <KeyboardAvoidingView
        style={estilos.raiz}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          testID="reinicio-desplazable"
          contentContainerStyle={estilos.scroll}
          keyboardShouldPersistTaps="handled"
        >
          <View style={estilos.columna}>
            <Pressable
              testID="reinicio-atras"
              accessibilityRole="button"
              accessibilityLabel={traducir('Volver')}
              accessibilityState={{ disabled: bloquearVolver }}
              disabled={bloquearVolver}
              onPress={onAtras}
              style={({ pressed }) => [
                estilos.botonAtras,
                bloquearVolver && { opacity: opacidad.deshabilitado },
                pressed && !bloquearVolver && { opacity: opacidad.presionado },
              ]}
            >
              <Ionicons
                name="arrow-back"
                size={tamanoIcono.normal}
                color={colores.texto}
                accessible={false}
              />
            </Pressable>

            <View style={estilos.encabezado}>
              <Titulo display="mediano">REINICIAR DISPOSITIVO</Titulo>
              <Texto tono="suave">Uso exclusivo del equipo del centro.</Texto>
            </View>

            {paso.tipo === 'sin_pin' ? (
              <Tarjeta testID="reinicio-sin-pin" style={estilos.tarjeta}>
                <View
                  accessible
                  accessibilityRole="alert"
                  accessibilityLiveRegion="polite"
                  style={estilos.filaAviso}
                >
                  <Ionicons
                    testID="reinicio-sin-pin-icono"
                    name="lock-closed"
                    size={tamanoIcono.normal}
                    color={colores.pendiente}
                    accessible={false}
                  />
                  <Texto style={estilos.textoFlexible}>{TEXTO_SIN_PIN}</Texto>
                </View>

                <Boton
                  testID="boton-actualizar-config-centro"
                  titulo={TEXTO_ACTUALIZAR_CONFIG}
                  icono="cloud-download-outline"
                  variante="primario"
                  cargando={paso.actualizando}
                  accessibilityHint="Consulta al servidor la configuración del centro ahora"
                  onPress={onActualizarConfiguracion}
                />

                <View testID="region-resultado-config-centro" accessibilityLiveRegion="polite">
                  {resultadoConfig !== null ? (
                    <View
                      testID="resultado-config-centro"
                      accessible
                      accessibilityRole={resultadoConfig.tipo === 'error' ? 'alert' : undefined}
                      accessibilityLabel={traducir(resultadoConfig.texto)}
                      style={estilos.filaAviso}
                    >
                      <Ionicons
                        name={iconoResultadoConfig(resultadoConfig.tipo).nombre}
                        size={tamanoIcono.normal}
                        color={iconoResultadoConfig(resultadoConfig.tipo).color}
                        accessible={false}
                      />
                      <Texto
                        tono={resultadoConfig.tipo === 'error' ? 'error' : 'normal'}
                        style={estilos.textoFlexible}
                      >
                        {resultadoConfig.texto}
                      </Texto>
                    </View>
                  ) : null}
                </View>
              </Tarjeta>
            ) : null}

            {paso.tipo === 'pin' ? (
              <View style={estilos.bloque}>
                <Tarjeta testID="reinicio-formulario-pin" style={estilos.tarjeta}>
                  <Texto>
                    Ingresa el PIN del centro para preparar este equipo para el próximo visitante.
                  </Texto>

                  <View testID="region-alerta-pin" accessibilityLiveRegion="assertive">
                    {alertaPin !== null ? (
                      <View
                        testID={paso.bloqueado ? 'reinicio-bloqueo' : 'reinicio-error-pin'}
                        accessible
                        accessibilityRole="alert"
                        accessibilityLabel={traducir(alertaPin)}
                        style={[estilos.recuadroAlerta, estilos.bordeError]}
                      >
                        <Ionicons
                          testID="reinicio-alerta-pin-icono"
                          name={paso.bloqueado ? 'lock-closed' : 'alert-circle'}
                          size={tamanoIcono.normal}
                          color={colores.error}
                          accessible={false}
                        />
                        <Texto tono="error" style={estilos.textoFlexible}>
                          {alertaPin}
                        </Texto>
                      </View>
                    ) : null}
                  </View>

                  <TextInput
                    testID="reinicio-campo-pin"
                    value={paso.pin}
                    onChangeText={onCambiarPin}
                    onSubmitEditing={() => {
                      if (!paso.verificando && !paso.bloqueado && !paso.actualizando) {
                        onValidarPin();
                      }
                    }}
                    onFocus={() => setEnfocado(true)}
                    onBlur={() => setEnfocado(false)}
                    editable={!paso.verificando && !paso.bloqueado && !paso.actualizando}
                    secureTextEntry
                    keyboardType="number-pad"
                    maxLength={LARGO_MAXIMO_PIN_ENTRADA}
                    autoComplete="off"
                    autoCorrect={false}
                    spellCheck={false}
                    importantForAutofill="no"
                    textContentType="none"
                    returnKeyType="done"
                    placeholder={traducir('PIN de 6 a 8 dígitos')}
                    placeholderTextColor={colores.textoSuave}
                    accessibilityLabel={traducir('PIN del centro')}
                    accessibilityHint={traducir('Ingresa el PIN numérico de 6 a 8 dígitos')}
                    style={[
                      estilos.campo,
                      {
                        borderColor:
                          alertaPin !== null
                            ? colores.error
                            : enfocado
                              ? colores.primario
                              : colores.textoSuave,
                      },
                      (paso.bloqueado || paso.actualizando) && { opacity: opacidad.deshabilitado },
                    ]}
                  />

                  <Boton
                    testID="boton-validar-pin"
                    titulo={TEXTO_VALIDAR_PIN}
                    variante="acento"
                    icono="key-outline"
                    cargando={paso.verificando}
                    deshabilitado={paso.bloqueado || paso.actualizando}
                    accessibilityHint={
                      paso.bloqueado
                        ? 'El reinicio está temporalmente bloqueado'
                        : 'Verifica el PIN ingresado en este dispositivo'
                    }
                    onPress={onValidarPin}
                  />
                </Tarjeta>

                <Boton
                  testID="boton-refrescar-config-centro"
                  titulo="Actualizar configuración del centro"
                  icono="cloud-download-outline"
                  variante="secundario"
                  cargando={paso.actualizando}
                  deshabilitado={paso.verificando}
                  accessibilityHint="Consulta si el centro cambió el PIN de reinicio"
                  onPress={onActualizarConfiguracion}
                />

                <View testID="region-resultado-config-centro" accessibilityLiveRegion="polite">
                  {resultadoConfig !== null ? (
                    <View
                      testID="resultado-config-centro"
                      accessible
                      accessibilityRole={resultadoConfig.tipo === 'error' ? 'alert' : undefined}
                      accessibilityLabel={traducir(resultadoConfig.texto)}
                      style={estilos.filaAviso}
                    >
                      <Ionicons
                        name={iconoResultadoConfig(resultadoConfig.tipo).nombre}
                        size={tamanoIcono.normal}
                        color={iconoResultadoConfig(resultadoConfig.tipo).color}
                        accessible={false}
                      />
                      <Texto
                        tono={resultadoConfig.tipo === 'error' ? 'error' : 'normal'}
                        style={estilos.textoFlexible}
                      >
                        {resultadoConfig.texto}
                      </Texto>
                    </View>
                  ) : null}
                </View>
              </View>
            ) : null}

            {paso.tipo === 'pendientes' ? (
              <Tarjeta testID="reinicio-pendientes" style={estilos.tarjeta}>
                <Titulo style={tipografia.subtitulo}>Registros pendientes</Titulo>

                <View
                  testID="reinicio-aviso-pendientes"
                  accessible
                  accessibilityRole="alert"
                  style={[estilos.recuadroAlerta, estilos.bordePendiente]}
                >
                  <Ionicons
                    testID="reinicio-pendientes-icono"
                    name="alert-circle"
                    size={tamanoIcono.normal}
                    color={colores.primario}
                    accessible={false}
                  />
                  <Texto style={estilos.textoFlexible}>
                    {textoAdvertenciaPendientes(
                      paso.totalPendientes,
                      paso.puedeSincronizar,
                      paso.pendientesConConsentimiento > 0,
                    )}
                  </Texto>
                </View>

                {paso.puedeSincronizar &&
                paso.pendientesConConsentimiento < paso.totalPendientes ? (
                  <Texto variante="pequeno" tono="suave">
                    Solo se enviarán los registros de visitas que aceptaron el envío de datos (
                    {paso.pendientesConConsentimiento} de {paso.totalPendientes}).
                  </Texto>
                ) : null}

                <View
                  testID="region-estado-sincronizacion-reinicio"
                  accessibilityLiveRegion={paso.huboErrorSincronizacion ? 'assertive' : 'polite'}
                >
                  {paso.avisoSincronizacion !== null ? (
                    <View
                      testID="reinicio-estado-sincronizacion"
                      accessible
                      accessibilityRole={paso.huboErrorSincronizacion ? 'alert' : undefined}
                      accessibilityLabel={traducir(paso.avisoSincronizacion)}
                      style={estilos.filaAviso}
                    >
                      <Ionicons
                        name={
                          paso.huboErrorSincronizacion
                            ? 'alert-circle'
                            : paso.sincronizando
                              ? 'cloud-upload'
                              : 'information-circle'
                        }
                        size={tamanoIcono.normal}
                        color={paso.huboErrorSincronizacion ? colores.error : colores.primario}
                        accessible={false}
                      />
                      <Texto
                        tono={paso.huboErrorSincronizacion ? 'error' : 'normal'}
                        style={estilos.textoFlexible}
                      >
                        {paso.avisoSincronizacion}
                      </Texto>
                    </View>
                  ) : null}
                </View>

                {paso.puedeSincronizar ? (
                  <>
                    <Boton
                      testID="boton-sincronizar-antes"
                      titulo={TEXTO_SINCRONIZAR_ANTES}
                      icono="cloud-upload-outline"
                      variante="primario"
                      cargando={paso.sincronizando}
                      accessibilityHint="Envía al servidor los registros pendientes con consentimiento"
                      onPress={onSincronizarAntes}
                    />
                    <Boton
                      testID="boton-reiniciar-sin-sincronizar"
                      titulo={TEXTO_REINICIAR_SIN_SINCRONIZAR}
                      variante="secundario"
                      deshabilitado={paso.sincronizando}
                      accessibilityHint="Continúa a la confirmación final sin enviar los registros pendientes"
                      onPress={onContinuarConfirmacion}
                    />
                  </>
                ) : (
                  <>
                    <Boton
                      testID="boton-continuar-confirmacion"
                      titulo={TEXTO_CONTINUAR_REINICIO}
                      variante="acento"
                      icono="arrow-forward"
                      accessibilityHint="Pasa a la confirmación final del reinicio"
                      onPress={onContinuarConfirmacion}
                    />
                    <Boton
                      testID="boton-cancelar-pendientes"
                      titulo={TEXTO_CANCELAR}
                      variante="secundario"
                      accessibilityHint="Cancela el reinicio y vuelve a Ajustes"
                      onPress={onAtras}
                    />
                  </>
                )}
              </Tarjeta>
            ) : null}

            {paso.tipo === 'confirmacion' ? (
              <Tarjeta testID="reinicio-confirmacion" style={estilos.tarjeta}>
                <Titulo style={tipografia.subtitulo}>Confirmar reinicio del equipo</Titulo>

                <View style={estilos.listaResumen}>
                  <View style={estilos.filaAviso}>
                    <Ionicons
                      name="trash-outline"
                      size={tamanoIcono.normal}
                      color={colores.error}
                      accessible={false}
                    />
                    <Texto style={estilos.textoFlexible}>
                      Se borrarán la sesión actual, todo el avance local y la cola de eventos de
                      este dispositivo.
                    </Texto>
                  </View>

                  <View style={estilos.filaAviso}>
                    <Ionicons
                      name="checkmark-circle"
                      size={tamanoIcono.normal}
                      color={colores.completada}
                      accessible={false}
                    />
                    <Texto style={estilos.textoFlexible}>
                      El contenido del recorrido se conservará intacto.
                    </Texto>
                  </View>

                  {paso.totalPendientes > 0 ? (
                    <View style={estilos.filaAviso}>
                      <Ionicons
                        name="alert-circle"
                        size={tamanoIcono.normal}
                        color={colores.pendiente}
                        accessible={false}
                      />
                      <Texto style={estilos.textoFlexible}>
                        {textoPendientesEnConfirmacion(paso.totalPendientes)}
                      </Texto>
                    </View>
                  ) : null}
                </View>

                <Texto variante="pequeno" tono="suave">
                  Esta acción no se puede deshacer.
                </Texto>

                <View testID="region-error-reinicio" accessibilityLiveRegion="assertive">
                  {paso.errorReinicio !== null ? (
                    <View
                      testID="reinicio-error"
                      accessible
                      accessibilityRole="alert"
                      accessibilityLabel={traducir(paso.errorReinicio)}
                      style={[estilos.recuadroAlerta, estilos.bordeError]}
                    >
                      <Ionicons
                        name="alert-circle"
                        size={tamanoIcono.normal}
                        color={colores.error}
                        accessible={false}
                      />
                      <Texto tono="error" style={estilos.textoFlexible}>
                        {paso.errorReinicio}
                      </Texto>
                    </View>
                  ) : null}
                </View>

                <Boton
                  testID="boton-confirmar-reinicio"
                  titulo={TEXTO_CONFIRMAR_REINICIO}
                  icono="refresh-outline"
                  variante="acento"
                  cargando={paso.reiniciando}
                  accessibilityHint="Elimina los datos de la visita local y vuelve a la bienvenida"
                  onPress={onConfirmarReinicio}
                />

                <Boton
                  testID="boton-cancelar-reinicio"
                  titulo={TEXTO_CANCELAR}
                  variante="secundario"
                  deshabilitado={paso.reiniciando}
                  accessibilityHint="Cancela el reinicio y vuelve a Ajustes"
                  onPress={onAtras}
                />
              </Tarjeta>
            ) : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1, backgroundColor: colores.fondo },
  scroll: { flexGrow: 1, alignItems: 'center', paddingBottom: espaciado.xl },
  columna: {
    width: '100%',
    maxWidth: anchoMaximoContenido,
    padding: espaciado.md,
    gap: espaciado.lg,
  },
  botonAtras: {
    width: LADO_BOTON_ATRAS,
    height: LADO_BOTON_ATRAS,
    borderRadius: radio.completo,
    borderWidth: grosorBorde.fino,
    borderColor: colores.pendiente,
    backgroundColor: colores.fondo,
    alignItems: 'center',
    justifyContent: 'center',
  },
  encabezado: { gap: espaciado.xs },
  bloque: { gap: espaciado.md },
  tarjeta: { gap: espaciado.md },
  filaAviso: { flexDirection: 'row', alignItems: 'flex-start', gap: espaciado.sm },
  listaResumen: { gap: espaciado.sm },
  textoFlexible: { flex: 1, flexShrink: 1 },
  recuadroAlerta: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: espaciado.sm,
    padding: espaciado.md,
    borderRadius: radio.md,
    backgroundColor: colores.fondo,
  },
  bordeError: {
    borderWidth: grosorBorde.grueso,
    borderColor: colores.error,
  },
  bordePendiente: {
    borderWidth: grosorBorde.grueso,
    borderColor: colores.primario,
  },
  campo: {
    ...tipografia.subtitulo,
    color: colores.texto,
    minHeight: altoBoton,
    paddingHorizontal: espaciado.md,
    paddingVertical: espaciado.sm,
    borderWidth: grosorBorde.grueso,
    borderRadius: radio.md,
    backgroundColor: colores.fondo,
  },
});
