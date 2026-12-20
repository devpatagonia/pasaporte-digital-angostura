import { useTraduccion } from '@/idiomas/Idioma';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, StyleSheet, TextInput, View } from 'react-native';
import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { useActualizacionContenido } from '@/actualizacion/useActualizacionContenido';
import { dependenciasPinExpo } from '@/datos/expo/dependenciasPinExpo';
import { useDatos } from '@/datos/expo/ProveedorDatos';
import { consultarEstadoPin, verificarPinLocal } from '@/datos/repoPin';
import { esModoEquipoCentro } from '@/dominio/pin';
import { urlPanelAdministracion } from '@/sincronizacion/accesoPanel';
import {
  Boton,
  LARGO_MAXIMO_PIN_ENTRADA,
  Pantalla,
  Tarjeta,
  Texto,
  Titulo,
  textoBloqueoPin,
  textoPinIncorrecto,
} from '@/ui';
import {
  colores,
  espaciado,
  grosorBorde,
  radio,
  tactilMinimo,
  tamanoIcono,
  tipografia,
} from '@/tema';

export const TEXTO_ABRIR_PANEL = 'Abrir el panel en el navegador';
export const TEXTO_SIN_URL_PANEL =
  'Este equipo no tiene configurada la dirección del servidor del centro, así que no puede abrir el panel.';
export const TEXTO_SIN_PIN_PANEL =
  'Este equipo aún no tiene el PIN del centro. Actualiza la configuración desde «Reiniciar dispositivo».';
export const TEXTO_NO_ABRE_PANEL =
  'No pudimos abrir el navegador. Escribe la dirección del panel en el navegador del teléfono.';

type Estado =
  | { tipo: 'pin'; error: string | null; bloqueado: boolean }
  | { tipo: 'sin_pin' }
  | { tipo: 'habilitado' };

/**
 * Acceso del personal (fase 4b, P4): solo en equipos del centro (`EXPO_PUBLIC_MODO_EQUIPO_CENTRO`).
 * Pide el PIN local del centro (HU20, mismo bloqueo tras 5 fallos) y luego ofrece abrir el panel de
 * administración web en el navegador del teléfono, donde el personal inicia sesión con su cuenta. La
 * app no guarda ni envía credenciales; al salir de la pantalla o pasar a segundo plano vuelve a pedir
 * el PIN.
 */
export default function AccesoPersonal() {
  const traducir = useTraduccion();
  const { db, sesion } = useDatos();
  const router = useRouter();
  const modoEquipoCentro = esModoEquipoCentro(process.env.EXPO_PUBLIC_MODO_EQUIPO_CENTRO);
  // Expo reemplaza EXPO_PUBLIC_* al empaquetar; debe leerse con esta forma literal.
  const urlPanel = urlPanelAdministracion(process.env.EXPO_PUBLIC_URL_API);

  const [estado, setEstado] = useState<Estado>({ tipo: 'pin', error: null, bloqueado: false });
  const [pin, setPin] = useState('');
  const [verificando, setVerificando] = useState(false);
  const [errorApertura, setErrorApertura] = useState(false);
  const generacion = useRef(0);
  const { actualizarConfiguracionCentro } = useActualizacionContenido();

  // Consulta si hay PIN y si está bloqueado (sin evaluar ningún intento).
  const consultar = useCallback(async () => {
    const gen = generacion.current;
    try {
      const consulta = await consultarEstadoPin(db, dependenciasPinExpo.ahora);
      if (gen !== generacion.current) return;
      if (!consulta.configurado) setEstado({ tipo: 'sin_pin' });
      else
        setEstado({
          tipo: 'pin',
          bloqueado: consulta.bloqueado,
          error: consulta.bloqueado ? textoBloqueoPin(consulta.restanteMs) : null,
        });
    } catch {
      if (gen === generacion.current)
        setEstado({ tipo: 'pin', bloqueado: false, error: 'No pudimos leer el PIN del equipo.' });
    }
  }, [db]);

  // Al salir o pasar a segundo plano se olvida el PIN y el acceso habilitado.
  const olvidar = useCallback(() => {
    generacion.current += 1;
    setPin('');
    setVerificando(false);
    setErrorApertura(false);
    setEstado({ tipo: 'pin', error: null, bloqueado: false });
  }, []);

  // Muestra de inmediato el PIN guardado y, en paralelo, pregunta al servidor si el centro lo cambió (sin
  // esperar el intervalo automático; con ETag, si no cambió no baja nada). Sin conexión queda el guardado.
  const refrescar = useCallback(async () => {
    const gen = generacion.current;
    void consultar();
    try {
      const resultado = await actualizarConfiguracionCentro({ ignorarIntervalo: true });
      if (resultado.estado === 'actualizado' && gen === generacion.current) await consultar();
    } catch {
      // Sin red o sin servidor: se usa el PIN guardado en el equipo.
    }
  }, [actualizarConfiguracionCentro, consultar]);

  useFocusEffect(
    useCallback(() => {
      void refrescar();
      return olvidar;
    }, [refrescar, olvidar]),
  );

  useEffect(() => {
    const suscripcion = AppState.addEventListener('change', (siguiente) => {
      if (siguiente !== 'active') olvidar();
      else void refrescar();
    });
    return () => suscripcion.remove();
  }, [refrescar, olvidar]);

  if (sesion === null) return <Redirect href="/bienvenida" />;
  if (!modoEquipoCentro) return <Redirect href="/ajustes" />;

  const validar = async () => {
    if (verificando || estado.tipo !== 'pin' || estado.bloqueado) return;
    const gen = generacion.current;
    setVerificando(true);
    try {
      const resultado = await verificarPinLocal(db, pin, dependenciasPinExpo);
      if (gen !== generacion.current) return;
      setPin('');
      switch (resultado.estado) {
        case 'valido':
          // Nueva generación: una consulta al servidor que llegue tarde no vuelve a pedir el PIN.
          setVerificando(false);
          generacion.current += 1;
          setEstado({ tipo: 'habilitado' });
          break;
        case 'sin_pin':
          setEstado({ tipo: 'sin_pin' });
          break;
        case 'incorrecto':
          setEstado({
            tipo: 'pin',
            bloqueado: false,
            error: textoPinIncorrecto(resultado.intentosRestantes),
          });
          break;
        case 'bloqueado':
          setEstado({ tipo: 'pin', bloqueado: true, error: textoBloqueoPin(resultado.restanteMs) });
          break;
      }
    } catch {
      if (gen === generacion.current)
        setEstado({ tipo: 'pin', bloqueado: false, error: 'No pudimos verificar el PIN.' });
    } finally {
      if (gen === generacion.current) setVerificando(false);
    }
  };

  const abrirPanel = async () => {
    if (urlPanel === null) return;
    setErrorApertura(false);
    try {
      await Linking.openURL(urlPanel);
    } catch {
      setErrorApertura(true);
    }
  };

  const volver = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/ajustes');
  };

  return (
    <Pantalla testID="pantalla-acceso-personal" contenidoStyle={estilos.contenido}>
      <Titulo>Acceso del personal</Titulo>
      <Texto>
        Para el personal del Centro de Visitantes. El panel de administración se abre en el
        navegador del teléfono y pide tu usuario y contraseña del panel.
      </Texto>

      {estado.tipo === 'sin_pin' ? (
        <Aviso testID="acceso-sin-pin" icono="information-circle" texto={TEXTO_SIN_PIN_PANEL} />
      ) : null}

      {estado.tipo === 'pin' ? (
        <Tarjeta testID="acceso-formulario-pin" style={estilos.tarjeta}>
          <Texto>Ingresa el PIN del centro.</Texto>
          <View accessibilityLiveRegion="assertive">
            {estado.error !== null ? (
              <Aviso
                testID="acceso-error-pin"
                icono={estado.bloqueado ? 'lock-closed' : 'alert-circle'}
                texto={estado.error}
                error
              />
            ) : null}
          </View>
          <TextInput
            testID="acceso-campo-pin"
            value={pin}
            onChangeText={(texto) => setPin(texto.slice(0, LARGO_MAXIMO_PIN_ENTRADA))}
            onSubmitEditing={() => void validar()}
            editable={!verificando && !estado.bloqueado}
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
              { borderColor: estado.error !== null ? colores.error : colores.textoSuave },
            ]}
          />
          <Boton
            testID="acceso-validar-pin"
            titulo="Validar PIN"
            variante="acento"
            icono="key-outline"
            cargando={verificando}
            deshabilitado={estado.bloqueado}
            onPress={() => void validar()}
          />
        </Tarjeta>
      ) : null}

      {estado.tipo === 'habilitado' ? (
        <Tarjeta testID="acceso-habilitado" style={estilos.tarjeta}>
          {urlPanel === null ? (
            <Aviso
              testID="acceso-sin-url"
              icono="cloud-offline"
              texto={TEXTO_SIN_URL_PANEL}
              error
            />
          ) : (
            <>
              <Aviso testID="acceso-pin-valido" icono="checkmark-circle" texto="PIN correcto." />
              <Texto variante="pequeno" tono="suave">
                {`Dirección del panel: ${urlPanel}`}
              </Texto>
              <Boton
                testID="acceso-abrir-panel"
                titulo={TEXTO_ABRIR_PANEL}
                icono="open-outline"
                accessibilityHint="Abre el panel de administración en el navegador del teléfono"
                onPress={() => void abrirPanel()}
              />
              {errorApertura ? (
                <Aviso
                  testID="acceso-error-apertura"
                  icono="alert-circle"
                  texto={TEXTO_NO_ABRE_PANEL}
                  error
                />
              ) : null}
            </>
          )}
        </Tarjeta>
      ) : null}

      <Boton testID="acceso-volver" titulo="Volver" variante="secundario" onPress={volver} />
    </Pantalla>
  );
}

/** Mensaje con ícono y texto (el estado nunca depende solo del color, RNF06). */
function Aviso({
  icono,
  texto,
  error = false,
  testID,
}: {
  icono: keyof typeof Ionicons.glyphMap;
  texto: string;
  error?: boolean;
  testID: string;
}) {
  const traducir = useTraduccion();
  return (
    <View
      testID={testID}
      accessible
      accessibilityRole={error ? 'alert' : 'text'}
      accessibilityLabel={traducir(texto)}
      style={[estilos.aviso, { borderColor: error ? colores.error : colores.borde }]}
    >
      <Ionicons
        name={icono}
        size={tamanoIcono.normal}
        color={error ? colores.error : colores.primario}
        accessible={false}
      />
      <Texto tono={error ? 'error' : undefined} style={estilos.textoFlexible}>
        {texto}
      </Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  contenido: { gap: espaciado.md },
  tarjeta: { gap: espaciado.md },
  campo: {
    ...tipografia.cuerpo,
    minHeight: tactilMinimo,
    borderWidth: grosorBorde.grueso,
    borderRadius: radio.md,
    paddingHorizontal: espaciado.md,
    color: colores.texto,
    backgroundColor: colores.fondo,
  },
  aviso: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: espaciado.sm,
    padding: espaciado.md,
    borderWidth: grosorBorde.fino,
    borderRadius: radio.md,
  },
  textoFlexible: { flex: 1 },
});
