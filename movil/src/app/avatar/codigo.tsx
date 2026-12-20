import { useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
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
  MensajeError,
  Pantalla,
  Tarjeta,
  Texto,
  TextoCodigoRecuperacion,
  Titulo,
} from '@/ui';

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

  // El QR se achica en pantallas angostas (deja el margen de la columna y el de la tarjeta).
  const ladoQr = Math.min(
    ladoQrRecuperacion,
    Math.min(width, anchoMaximoContenido) - 4 * espaciado.md,
  );

  return (
    <Pantalla
      testID="pantalla-codigo-avatar"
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
            <TextoCodigoRecuperacion codigo={lectura.codigo} />
            <Tarjeta style={estilos.qr}>
              <CodigoQr
                valor={lectura.codigo}
                tamano={ladoQr}
                accessibilityLabel={traducir('Código QR de tu código de recuperación')}
              />
            </Tarjeta>
            <View style={estilos.filaIcono}>
              <Ionicons
                name="camera-outline"
                size={tamanoIcono.normal}
                color={colores.primario}
                accessible={false}
              />
              <Texto style={estilos.flexible}>
                Sácale una captura de pantalla o anótalo en un lugar seguro.
              </Texto>
            </View>
            <View style={estilos.filaIcono}>
              <Ionicons
                name="copy-outline"
                size={tamanoIcono.normal}
                color={colores.primario}
                accessible={false}
              />
              <Texto style={estilos.flexible}>Mantén presionado el código para copiarlo.</Texto>
            </View>
            <View style={estilos.filaIcono}>
              <Ionicons
                name="warning-outline"
                size={tamanoIcono.normal}
                color={colores.error}
                accessible={false}
              />
              <Texto style={estilos.flexible}>
                Es la única forma de recuperar tu pasaporte. Si lo pierdes, no se puede recuperar.
              </Texto>
            </View>
          </>
        ) : null}
      </View>
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  columna: { gap: espaciado.lg },
  qr: { alignItems: 'center', alignSelf: 'center' },
  filaIcono: { flexDirection: 'row', alignItems: 'flex-start', gap: espaciado.md },
  flexible: { flex: 1 },
});
