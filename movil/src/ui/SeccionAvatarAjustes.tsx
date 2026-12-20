import { useRef, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTraduccion } from '@/idiomas/Idioma';
import { fotoAvatar } from '@/avatar/fotosAvatar';
import { useAvatar } from '@/avatar/useAvatar';
import { anchoMinimoNombreFila, espaciado, tamanoFotoAvatar, tipografia } from '@/tema';
import { Boton } from './Boton';
import { FotoAvatar } from './FotoAvatar';
import { MensajeError } from './MensajeError';
import { useNotificacion } from './ProveedorNotificaciones';
import { Texto } from './Texto';
import { Titulo } from './Titulo';
import { esCodigoRechazado, mensajeFalloAvatar } from './textosAvatar';

export const TEXTO_AVATAR_BORRADO =
  'Borramos tu avatar de la nube. Tu avance sigue en este teléfono.';

/**
 * Ajustes → «Tu avatar» (solo con la bandera y con avatar): «Ver mi código» y «Borrar mi avatar de la
 * nube», con confirmación que explica que se borra el respaldo del servidor y no se puede deshacer. Sin
 * conexión lo dice y no borra nada.
 */
export function SeccionAvatarAjustes() {
  const traducir = useTraduccion();
  const avatar = useAvatar();
  const router = useRouter();
  const { notificar } = useNotificacion();
  const [borrando, setBorrando] = useState(false);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const enCurso = useRef(false);

  if (!avatar.activo || avatar.estado.tipo !== 'con_avatar') return null;
  const { apodo, icono, tieneCodigo } = avatar.estado;

  const borrar = async () => {
    if (enCurso.current) return;
    enCurso.current = true;
    setBorrando(true);
    setMensaje(null);
    try {
      const resultado = await avatar.borrar();
      if (resultado.tipo === 'ok' || resultado.tipo === 'sin_avatar') {
        notificar(TEXTO_AVATAR_BORRADO);
        return;
      }
      if (esCodigoRechazado(resultado)) await avatar.olvidarEnEsteTelefono();
      setMensaje(mensajeFalloAvatar(resultado, 'borrar'));
    } finally {
      enCurso.current = false;
      setBorrando(false);
    }
  };

  const confirmar = () =>
    Alert.alert(
      traducir('¿Borrar tu avatar de la nube?'),
      traducir(
        'Se borrará el respaldo de tu pasaporte guardado en el servidor y tu código dejará de servir. Tu avance sigue en este teléfono. Esta acción no se puede deshacer.',
      ),
      [
        { text: traducir('Cancelar'), style: 'cancel' },
        {
          text: traducir('Borrar de la nube'),
          style: 'destructive',
          onPress: () => void borrar(),
        },
      ],
      { cancelable: true },
    );

  return (
    <View testID="seccion-avatar" style={estilos.seccion}>
      <Titulo style={tipografia.subtitulo}>Tu avatar</Titulo>
      <View style={estilos.fila}>
        <FotoAvatar fuente={fotoAvatar(icono)} tamano={tamanoFotoAvatar.pequeno} />
        <View style={estilos.datos}>
          {/* El apodo es un nombre propio: no se traduce. */}
          <Texto literal>{apodo}</Texto>
        </View>
      </View>
      {tieneCodigo ? (
        <>
          <Boton
            testID="boton-ver-codigo"
            titulo="Ver mi código"
            icono="key-outline"
            variante="secundario"
            accessibilityHint="Muestra tu código de recuperación"
            onPress={() => router.push('/avatar/codigo')}
          />
          <Boton
            testID="boton-borrar-avatar"
            titulo="Borrar mi avatar de la nube"
            icono="cloud-offline-outline"
            variante="secundario"
            cargando={borrando}
            accessibilityHint="Pide confirmación antes de borrar el respaldo del servidor"
            onPress={confirmar}
          />
        </>
      ) : (
        <Texto variante="pequeno" tono="suave">
          Este teléfono no tiene el código de tu avatar, así que no puede verlo ni borrarlo.
        </Texto>
      )}
      {mensaje !== null ? <MensajeError mensaje={mensaje} /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  // Igual que las demás secciones de Ajustes.
  seccion: { gap: espaciado.md, marginTop: espaciado.lg },
  fila: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaciado.md },
  datos: { flexGrow: 1, flexShrink: 1, flexBasis: anchoMinimoNombreFila },
});
