import { useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Linking,
  Platform,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { CameraView, scanFromURLAsync, useCameraPermissions } from 'expo-camera';
import * as SelectorImagen from 'expo-image-picker';
import { Redirect, useRouter } from 'expo-router';

import { useAvatar, type AvatarRecuperado } from '@/avatar/useAvatar';
import { normalizarCodigoRecuperacion } from '@/dominio/avatar';
import { useTraduccion } from '@/idiomas/Idioma';
import {
  altoBoton,
  anchoMaximoContenido,
  colores,
  espaciado,
  grosorBorde,
  radio,
  tipografia,
} from '@/tema';
import {
  Boton,
  BotonCircular,
  MensajeError,
  mensajeFalloAvatar,
  Pantalla,
  TarjetaAvatarRecuperado,
  Texto,
  TEXTO_ERROR_AVATAR,
  TEXTO_FORMATO_CODIGO,
  Titulo,
  useNotificacion,
} from '@/ui';

const TEXTO_RECUPERADO = 'Recuperamos tu pasaporte.';
const TEXTO_RECUPERADO_PARCIAL =
  'Recuperamos tu pasaporte. Algunas partes no existen en esta versión del recorrido.';
/** Ejemplo del formato (no se traduce: son letras del código). */
const EJEMPLO_CODIGO = 'ABCD-EFGH-JKMN-PQRS';
const TEXTO_HAY_SESION =
  'Ya hay un recorrido en este teléfono. Bórralo en Ajustes antes de recuperar otro pasaporte.';
const TEXTO_RESPALDO_INVALIDO = 'No pudimos leer el avance guardado de ese pasaporte.';
const TEXTO_SIN_CONTENIDO =
  'Falta el contenido del recorrido en este teléfono. Cierra y vuelve a abrir la app.';
export const TEXTO_QR_AJENO = 'Este QR no es un código de recuperación.';
export const TEXTO_FOTO_SIN_CODIGO =
  'No encontramos un código de recuperación en esa imagen. Prueba con otra o escríbelo.';
/** Lado máximo del visor de la cámara al escanear el código. */
const LADO_MAXIMO_VISOR = 280;

/**
 * Recuperar pasaporte (08_avatar.md), desde Bienvenida → «Ya tengo un pasaporte». Escribir el código
 * (acepta minúsculas, espacios y guiones; se valida el formato antes de llamar al servidor), buscarlo,
 * confirmar «¿Este es tu pasaporte?» con su resumen e importarlo en una sesión nueva. La sesión importada
 * no tiene decisión de datos: al volver a Bienvenida, esta redirige sola al Aviso de datos.
 */
export default function RecuperarAvatar() {
  const avatar = useAvatar();
  const router = useRouter();
  const traducir = useTraduccion();
  const { notificar } = useNotificacion();
  const [valor, setValor] = useState('');
  const [enfocado, setEnfocado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [encontrado, setEncontrado] = useState<AvatarRecuperado | null>(null);
  const [escaneando, setEscaneando] = useState(false);
  const [errorEscaner, setErrorEscaner] = useState<string | null>(null);
  const [permiso, pedirPermiso] = useCameraPermissions();
  const { width } = useWindowDimensions();
  const enCurso = useRef(false);
  // Último QR leído: la cámara entrega el mismo varias veces por segundo; no se reprocesa.
  const ultimoQr = useRef<string | null>(null);

  if (!avatar.activo) return <Redirect href="/" />;

  const volver = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const buscar = async (texto: string = valor) => {
    if (enCurso.current) return;
    const codigo = normalizarCodigoRecuperacion(texto);
    if (codigo === null) {
      setError(TEXTO_FORMATO_CODIGO);
      return;
    }
    enCurso.current = true;
    setOcupado(true);
    setError(null);
    try {
      const resultado = await avatar.recuperar(codigo);
      if (resultado.tipo === 'ok') setEncontrado(resultado.avatar);
      else setError(mensajeFalloAvatar(resultado, 'buscar'));
    } finally {
      enCurso.current = false;
      setOcupado(false);
    }
  };

  const importar = async () => {
    if (enCurso.current || encontrado === null) return;
    enCurso.current = true;
    setOcupado(true);
    setError(null);
    try {
      const resultado = await avatar.importar(encontrado);
      switch (resultado.tipo) {
        case 'ok':
          notificar(resultado.omitidos > 0 ? TEXTO_RECUPERADO_PARCIAL : TEXTO_RECUPERADO);
          // La sesión ya está refrescada: Bienvenida (debajo) redirige al Aviso de datos al enfocarse.
          if (router.canDismiss()) router.dismissAll();
          else router.replace('/');
          return;
        case 'hay_sesion_activa':
          setError(TEXTO_HAY_SESION);
          return;
        case 'respaldo_invalido':
          setError(TEXTO_RESPALDO_INVALIDO);
          return;
        case 'sin_contenido':
          setError(TEXTO_SIN_CONTENIDO);
          return;
        default:
          setError(TEXTO_ERROR_AVATAR);
      }
    } finally {
      enCurso.current = false;
      setOcupado(false);
    }
  };

  const errorVista = error !== null ? <MensajeError mensaje={error} /> : null;

  // Lee el QR desde una imagen de la galería (p. ej. la captura sincronizada en Google Fotos).
  const leerDesdeFoto = async () => {
    if (enCurso.current) return;
    setError(null);
    try {
      const eleccion = await SelectorImagen.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: false,
        exif: false,
        quality: 1,
      });
      if (eleccion.canceled) return;
      const lecturas = await scanFromURLAsync(eleccion.assets[0].uri, ['qr']);
      const codigo =
        lecturas
          .map((l) => normalizarCodigoRecuperacion(l.data))
          .find((c): c is string => c !== null) ?? null;
      if (codigo === null) {
        setError(TEXTO_FOTO_SIN_CODIGO);
        return;
      }
      setValor(codigo);
      await buscar(codigo);
    } catch {
      setError(TEXTO_FOTO_SIN_CODIGO);
    }
  };

  const abrirEscaner = () => {
    ultimoQr.current = null;
    setErrorEscaner(null);
    setError(null);
    setEscaneando(true);
    if (permiso !== null && !permiso.granted && permiso.canAskAgain) void pedirPermiso();
  };

  // Lectura del QR: si es un código de recuperación, se llena el campo y se busca al tiro.
  const alEscanear = (data: string) => {
    if (ultimoQr.current === data || enCurso.current) return;
    ultimoQr.current = data;
    const codigo = normalizarCodigoRecuperacion(data);
    if (codigo === null) {
      setErrorEscaner(TEXTO_QR_AJENO);
      return;
    }
    setEscaneando(false);
    setValor(codigo);
    void buscar(codigo);
  };

  if (escaneando && encontrado === null) {
    const concedido = permiso?.granted === true;
    const bloqueado = permiso !== null && !permiso.granted && !permiso.canAskAgain;
    const lado = Math.min(
      LADO_MAXIMO_VISOR,
      Math.min(width, anchoMaximoContenido) - 2 * espaciado.md,
    );
    return (
      <Pantalla
        testID="pantalla-escanear-codigo-avatar"
        pie={
          <Boton
            testID="recuperar-escribir"
            titulo="Escribir el código"
            icono="create-outline"
            variante="secundario"
            accessibilityHint="Cierra la cámara para escribir el código"
            onPress={() => setEscaneando(false)}
          />
        }
      >
        <View style={estilos.columna}>
          <View style={estilos.bloque}>
            <Titulo display="mediano">ESCANEA TU CÓDIGO</Titulo>
            <Texto tono="suave">
              Apunta la cámara al QR de tu código de recuperación, por ejemplo en la captura que
              guardaste.
            </Texto>
          </View>
          {concedido ? (
            <View
              style={[estilos.visor, { width: lado, height: lado }]}
              accessible
              accessibilityLabel={traducir('Cámara para leer el QR de tu código')}
            >
              <CameraView
                testID="recuperar-camara"
                style={StyleSheet.absoluteFill}
                facing="back"
                barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                onBarcodeScanned={({ data }) => alEscanear(data)}
              />
            </View>
          ) : bloqueado ? (
            <View style={estilos.bloque}>
              <Texto>
                La cámara está bloqueada para esta app. Puedes escribir el código o permitirla en
                los ajustes del teléfono.
              </Texto>
              <Boton
                testID="recuperar-abrir-ajustes"
                titulo="Abrir ajustes del teléfono"
                icono="settings-outline"
                variante="secundario"
                onPress={() => void Linking.openSettings()}
              />
            </View>
          ) : (
            <View style={estilos.bloque}>
              <Texto>Para leer el QR, la app necesita usar la cámara. No guarda fotos.</Texto>
              <Boton
                testID="recuperar-permitir-camara"
                titulo="Permitir la cámara"
                icono="camera-outline"
                onPress={() => void pedirPermiso()}
              />
            </View>
          )}
          {errorEscaner !== null ? <MensajeError mensaje={errorEscaner} /> : null}
        </View>
      </Pantalla>
    );
  }

  if (encontrado !== null) {
    return (
      <Pantalla
        testID="pantalla-recuperar-avatar"
        pie={
          <>
            {errorVista}
            <Boton
              testID="recuperar-si"
              titulo="Sí, es mi pasaporte"
              icono="checkmark"
              cargando={ocupado}
              accessibilityHint="Copia el avance de ese pasaporte a este teléfono"
              onPress={() => void importar()}
            />
            <Boton
              testID="recuperar-no"
              titulo="No es el mío"
              variante="secundario"
              deshabilitado={ocupado}
              accessibilityHint="Vuelve a escribir el código"
              onPress={() => {
                setEncontrado(null);
                setError(null);
              }}
            />
          </>
        }
      >
        <View style={estilos.columna}>
          <Titulo display="mediano">¿ES TU PASAPORTE?</Titulo>
          <TarjetaAvatarRecuperado
            apodo={encontrado.apodo}
            icono={encontrado.icono}
            descripcion={encontrado.descripcion}
            respaldadoEn={encontrado.actualizado_en ?? encontrado.descripcion.exportadoEn}
          />
        </View>
      </Pantalla>
    );
  }

  return (
    <KeyboardAvoidingView
      style={estilos.raiz}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Pantalla testID="pantalla-recuperar-avatar">
        <View style={estilos.columna}>
          <BotonCircular
            icono="arrow-back"
            etiqueta="Volver"
            onPress={volver}
            testID="recuperar-atras"
          />
          <View style={estilos.bloque}>
            <Titulo display="mediano">RECUPERA TU PASAPORTE</Titulo>
            <Texto tono="suave">
              Escribe, escanea o elige la foto del código de recuperación que guardaste al crear tu
              avatar. Necesitas internet.
            </Texto>
          </View>
          <View style={estilos.bloque}>
            <TextInput
              testID="recuperar-campo"
              value={valor}
              onChangeText={(texto) => {
                setValor(texto);
                if (error !== null) setError(null);
              }}
              onSubmitEditing={() => void buscar()}
              onFocus={() => setEnfocado(true)}
              onBlur={() => setEnfocado(false)}
              placeholder={EJEMPLO_CODIGO}
              placeholderTextColor={colores.textoSuave}
              accessibilityLabel={traducir('Código de recuperación')}
              accessibilityHint={traducir('16 letras y números, con o sin guiones')}
              autoCapitalize="characters"
              autoCorrect={false}
              autoComplete="off"
              spellCheck={false}
              importantForAutofill="no"
              maxLength={40}
              returnKeyType="search"
              submitBehavior="submit"
              style={[
                estilos.campo,
                {
                  borderColor:
                    error !== null
                      ? colores.error
                      : enfocado
                        ? colores.primario
                        : colores.textoSuave,
                },
              ]}
            />
            {errorVista}
            <Boton
              testID="recuperar-buscar"
              titulo="Buscar mi pasaporte"
              icono="search"
              cargando={ocupado}
              accessibilityHint="Busca en la nube el pasaporte de ese código"
              onPress={() => void buscar()}
            />
            <Boton
              testID="recuperar-escanear"
              titulo="Escanear mi código"
              icono="qr-code-outline"
              variante="secundario"
              deshabilitado={ocupado}
              accessibilityHint="Abre la cámara para leer el QR de tu código de recuperación"
              onPress={abrirEscaner}
            />
            <Boton
              testID="recuperar-desde-foto"
              titulo="Leer desde una foto"
              icono="image-outline"
              variante="secundario"
              deshabilitado={ocupado}
              accessibilityHint="Elige la imagen de tu código en la galería"
              onPress={() => void leerDesdeFoto()}
            />
          </View>
        </View>
      </Pantalla>
    </KeyboardAvoidingView>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1, backgroundColor: colores.fondo },
  columna: { gap: espaciado.lg },
  bloque: { gap: espaciado.md },
  visor: {
    alignSelf: 'center',
    overflow: 'hidden',
    borderRadius: radio.md,
    borderWidth: grosorBorde.grueso,
    borderColor: colores.primario,
    backgroundColor: colores.texto,
  },
  campo: {
    ...tipografia.codigo,
    color: colores.texto,
    minHeight: altoBoton,
    paddingHorizontal: espaciado.md,
    paddingVertical: espaciado.sm,
    borderWidth: grosorBorde.grueso,
    borderRadius: radio.md,
    backgroundColor: colores.fondo,
  },
});
