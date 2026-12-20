import { useEffect, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View, type HostInstance } from 'react-native';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { useAvatar } from '@/avatar/useAvatar';
import { useTraduccion } from '@/idiomas/Idioma';
import { anchoMaximoContenido, colores, espaciado, ladoQrRecuperacion, tamanoIcono } from '@/tema';
import {
  Boton,
  Cargando,
  CasillaVerificacion,
  CodigoQr,
  compartirVistaComoImagen,
  MensajeError,
  Pantalla,
  Tarjeta,
  Texto,
  TextoCodigoRecuperacion,
  Titulo,
  useNotificacion,
} from '@/ui';

export const TEXTO_NO_SE_PUDO_GUARDAR =
  'No pudimos preparar la imagen. Sácale una captura de pantalla al código.';
const TITULO_HOJA_GUARDAR = 'Guardar mi código de recuperación';

type Lectura = { tipo: 'cargando' } | { tipo: 'listo'; codigo: string } | { tipo: 'sin_codigo' };

/**
 * Código de recuperación (08_avatar.md): texto grande monoespaciado (se puede seleccionar para copiarlo) y
 * QR, con la instrucción de guardarlo. Recién creado (`?nuevo=1`), «Listo» se habilita solo tras marcar
 * «Ya guardé mi código»; si no, solo «Volver». El código se lee del almacén seguro del teléfono.
 */
export default function CodigoAvatar() {
  const avatar = useAvatar();
  const router = useRouter();
  const traducir = useTraduccion();
  const { nuevo } = useLocalSearchParams<{ nuevo?: string }>();
  const esNuevo = nuevo === '1';
  const { width } = useWindowDimensions();
  const [lectura, setLectura] = useState<Lectura>({ tipo: 'cargando' });
  const [guardado, setGuardado] = useState(false);
  const [preparando, setPreparando] = useState(false);
  const { notificar } = useNotificacion();
  // Código y QR juntos: es lo que se guarda como imagen (sirve para escanear o escribir).
  const vistaCodigo = useRef<HostInstance | null>(null);
  const { activo, leerCodigo } = avatar;

  useEffect(() => {
    if (!activo) return undefined;
    let vigente = true;
    leerCodigo().then(
      (codigo) => {
        if (vigente)
          setLectura(codigo === null ? { tipo: 'sin_codigo' } : { tipo: 'listo', codigo });
      },
      () => {
        if (vigente) setLectura({ tipo: 'sin_codigo' });
      },
    );
    return () => {
      vigente = false;
    };
  }, [activo, leerCodigo]);

  if (!activo) return <Redirect href="/" />;

  const volver = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/pasaporte');
  };

  const guardarImagen = async () => {
    if (preparando) return;
    setPreparando(true);
    try {
      const resultado = await compartirVistaComoImagen(vistaCodigo, {
        titulo: traducir(TITULO_HOJA_GUARDAR),
      });
      if (resultado !== 'compartido') notificar(TEXTO_NO_SE_PUDO_GUARDAR);
    } finally {
      setPreparando(false);
    }
  };

  // El QR se achica en pantallas angostas (deja el margen de la columna y el de la tarjeta).
  const ladoQr = Math.min(
    ladoQrRecuperacion,
    Math.min(width, anchoMaximoContenido) - 4 * espaciado.md,
  );

  return (
    <Pantalla
      testID="pantalla-codigo-avatar"
      desplazarSoloSiDesborda
      pie={
        esNuevo ? (
          <>
            <CasillaVerificacion
              testID="codigo-ya-guardado"
              texto="Ya guardé mi código"
              marcada={guardado}
              deshabilitada={lectura.tipo !== 'listo'}
              onCambiar={setGuardado}
            />
            <Boton
              testID="codigo-listo"
              titulo="Listo"
              icono="checkmark"
              deshabilitado={!guardado}
              accessibilityHint={
                guardado ? 'Vuelve a tu pasaporte' : 'Primero marca que guardaste tu código'
              }
              onPress={volver}
            />
          </>
        ) : (
          <Boton
            testID="codigo-volver"
            titulo="Volver"
            icono="arrow-back"
            variante="secundario"
            onPress={volver}
          />
        )
      }
    >
      <View style={estilos.columna}>
        <Titulo>Tu código de recuperación</Titulo>

        {lectura.tipo === 'cargando' ? <Cargando texto="Buscando tu código…" /> : null}
        {lectura.tipo === 'sin_codigo' ? (
          <MensajeError mensaje="No encontramos el código en este teléfono." />
        ) : null}
        {lectura.tipo === 'listo' ? (
          <>
            <View ref={vistaCodigo} collapsable={false} style={estilos.imagen}>
              <TextoCodigoRecuperacion codigo={lectura.codigo} />
              <Tarjeta style={estilos.qr}>
                <CodigoQr
                  valor={lectura.codigo}
                  tamano={ladoQr}
                  accessibilityLabel={traducir('Código QR de tu código de recuperación')}
                />
              </Tarjeta>
            </View>
            <Boton
              testID="codigo-guardar-imagen"
              titulo="Guardar o enviar la imagen"
              icono="download-outline"
              variante="secundario"
              cargando={preparando}
              accessibilityHint="Guarda el código y su QR como imagen en Fotos, o envíalo por WhatsApp o correo"
              onPress={() => void guardarImagen()}
            />
            <View style={estilos.filaIcono}>
              <Ionicons
                name="cloud-upload-outline"
                size={tamanoIcono.normal}
                color={colores.primario}
                accessible={false}
              />
              <Texto style={estilos.flexible}>
                Guárdalo también fuera de este teléfono (Google Fotos, WhatsApp o correo).
              </Texto>
            </View>
            <View style={estilos.filaIcono}>
              <Ionicons
                name="warning-outline"
                size={tamanoIcono.normal}
                color={colores.error}
                accessible={false}
              />
              <Texto style={estilos.flexible}>
                Es la única forma de recuperar tu pasaporte: si lo pierdes, no hay otra.
              </Texto>
            </View>
          </>
        ) : null}
      </View>
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  columna: { gap: espaciado.md },
  qr: { alignItems: 'center', alignSelf: 'center' },
  imagen: { gap: espaciado.md, padding: espaciado.sm, backgroundColor: colores.fondo },
  filaIcono: { flexDirection: 'row', alignItems: 'flex-start', gap: espaciado.md },
  flexible: { flex: 1 },
});
