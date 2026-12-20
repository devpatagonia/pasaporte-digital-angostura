import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { fotoAvatar } from '@/avatar/fotosAvatar';
import { useAvatar } from '@/avatar/useAvatar';
import { anchoMinimoNombreFila, colores, espaciado, tamanoFotoAvatar, tamanoIcono } from '@/tema';
import { Boton } from './Boton';
import { FotoAvatar } from './FotoAvatar';
import { useNotificacion } from './ProveedorNotificaciones';
import { Tarjeta } from './Tarjeta';
import { Texto } from './Texto';
import { Titulo } from './Titulo';
import {
  esCodigoRechazado,
  mensajeFalloAvatar,
  TEXTO_RESPALDANDO,
  textoUltimoRespaldo,
} from './textosAvatar';

export const TEXTO_RESPALDO_LISTO = 'Listo: tu pasaporte quedó respaldado.';
export const TEXTO_RESPALDO_RECIENTE = 'Tu pasaporte se respaldó hace un momento.';

export type AvatarTarjetaVista = {
  apodo: string;
  icono: string;
  respaldado_en: string | null;
  tieneCodigo: boolean;
  respaldando: boolean;
  /** Otro teléfono guardó un respaldo más reciente: este dejó de respaldar (control de versión). */
  desplazado?: boolean;
};

export type PropsTarjetaAvatar = {
  /** null = la sesión aún no tiene avatar. */
  avatar: AvatarTarjetaVista | null;
  onCrear: () => void;
  onRespaldar: () => void;
  onVerCodigo: () => void;
  /** Solo con avatar desplazado: lo quita de este teléfono (el avance local sigue). */
  onOlvidar?: () => void;
  /** Error del último intento (rol alert), con ícono y texto. */
  mensaje?: string | null;
  /** Para «hoy a las …» (inyectable en pruebas). */
  ahora?: Date;
  testID?: string;
};

/**
 * Tarjeta «Tu avatar» del Pasaporte (08_avatar.md). Sin avatar: para qué sirve y «Crear mi avatar». Con
 * avatar: foto del ave, apodo, estado del respaldo con ícono y texto («Último respaldo: …», «Aún sin
 * respaldo», «Respaldando…»), «Respaldar ahora» y «Ver mi código». Todo crece con el texto.
 */
export function TarjetaAvatar({
  avatar,
  onCrear,
  onRespaldar,
  onVerCodigo,
  onOlvidar,
  mensaje = null,
  ahora,
  testID = 'tarjeta-avatar',
}: PropsTarjetaAvatar) {
  const error =
    mensaje !== null ? (
      <View
        testID={`${testID}-error`}
        accessible
        accessibilityRole="alert"
        accessibilityLiveRegion="assertive"
        style={estilos.filaIcono}
      >
        <Ionicons
          name="alert-circle"
          size={tamanoIcono.normal}
          color={colores.error}
          accessible={false}
        />
        <Texto tono="error" style={estilos.flexible}>
          {mensaje}
        </Texto>
      </View>
    ) : null;

  if (avatar === null) {
    return (
      <Tarjeta testID={testID} style={estilos.tarjeta}>
        <Titulo>Tu avatar</Titulo>
        <View style={estilos.filaIcono}>
          <Ionicons
            name="cloud-upload-outline"
            size={tamanoIcono.normal}
            color={colores.primario}
            accessible={false}
          />
          <Texto style={estilos.flexible}>
            Guarda tu pasaporte en la nube para recuperarlo si cambias de teléfono.
          </Texto>
        </View>
        <Texto variante="pequeno" tono="suave">
          Es opcional y necesitas internet. No te pide datos personales.
        </Texto>
        {error}
        <Boton
          testID={`${testID}-crear`}
          titulo="Crear mi avatar"
          icono="person-add-outline"
          accessibilityHint="Abre la pantalla para elegir tu ave y tu apodo"
          onPress={onCrear}
        />
      </Tarjeta>
    );
  }

  if (avatar.desplazado === true) {
    return (
      <Tarjeta testID={testID} style={estilos.tarjeta}>
        <Titulo>Tu avatar</Titulo>
        <View style={estilos.fila}>
          <FotoAvatar
            fuente={fotoAvatar(avatar.icono)}
            tamano={tamanoFotoAvatar.mediano}
            testID={`${testID}-foto`}
          />
          <View style={estilos.datos}>
            <Texto variante="subtitulo" literal>
              {avatar.apodo}
            </Texto>
          </View>
        </View>
        <View
          testID={`${testID}-desplazado`}
          accessible
          accessibilityRole="alert"
          style={estilos.filaIcono}
        >
          <Ionicons
            name="phone-portrait-outline"
            size={tamanoIcono.normal}
            color={colores.error}
            accessible={false}
          />
          <Texto style={estilos.flexible}>
            Tu pasaporte se abrió en otro teléfono, así que este ya no lo respalda.
          </Texto>
        </View>
        <Texto variante="pequeno" tono="suave">
          Tu avance sigue guardado aquí. Para seguir con el del otro teléfono, recupéralo con tu
          código.
        </Texto>
        {error}
        {onOlvidar !== undefined ? (
          <Boton
            testID={`${testID}-olvidar`}
            titulo="Quitar el avatar de este teléfono"
            icono="close-circle-outline"
            variante="secundario"
            accessibilityHint="Este teléfono deja de usar el avatar; tu avance se mantiene"
            onPress={onOlvidar}
          />
        ) : null}
      </Tarjeta>
    );
  }

  const estado = avatar.respaldando
    ? { icono: 'sync-outline' as const, color: colores.primario, texto: TEXTO_RESPALDANDO }
    : avatar.respaldado_en !== null
      ? {
          icono: 'cloud-done-outline' as const,
          color: colores.completada,
          texto: textoUltimoRespaldo(avatar.respaldado_en, ahora),
        }
      : {
          icono: 'cloud-outline' as const,
          color: colores.textoSuave,
          texto: textoUltimoRespaldo(null),
        };

  return (
    <Tarjeta testID={testID} style={estilos.tarjeta}>
      <Titulo>Tu avatar</Titulo>
      <View style={estilos.fila}>
        <FotoAvatar
          fuente={fotoAvatar(avatar.icono)}
          tamano={tamanoFotoAvatar.mediano}
          testID={`${testID}-foto`}
        />
        <View style={estilos.datos}>
          {/* El apodo es un nombre propio: no se traduce. */}
          <Texto variante="subtitulo" literal>
            {avatar.apodo}
          </Texto>
          <View testID={`${testID}-estado`} style={estilos.filaIcono} accessible>
            <Ionicons
              name={estado.icono}
              size={tamanoIcono.normal}
              color={estado.color}
              accessible={false}
            />
            <Texto variante="pequeno" style={estilos.flexible}>
              {estado.texto}
            </Texto>
          </View>
        </View>
      </View>
      {error}
      {avatar.tieneCodigo ? (
        <>
          <Boton
            testID={`${testID}-respaldar`}
            titulo="Respaldar ahora"
            icono="cloud-upload-outline"
            variante="secundario"
            cargando={avatar.respaldando}
            accessibilityHint="Sube tu avance a la nube"
            onPress={onRespaldar}
          />
          <Boton
            testID={`${testID}-ver-codigo`}
            titulo="Ver mi código"
            icono="key-outline"
            variante="texto"
            accessibilityHint="Muestra tu código de recuperación"
            onPress={onVerCodigo}
          />
        </>
      ) : (
        <Texto variante="pequeno" tono="suave">
          Este teléfono no tiene el código de tu avatar, así que no puede respaldarlo.
        </Texto>
      )}
    </Tarjeta>
  );
}

/** La tarjeta conectada al avatar: no se dibuja sin la bandera ni mientras carga. */
export function TarjetaAvatarPasaporte({ testID }: { testID?: string }) {
  const avatar = useAvatar();
  const router = useRouter();
  const { notificar } = useNotificacion();
  const [mensaje, setMensaje] = useState<string | null>(null);

  if (!avatar.activo) return null;
  const { estado } = avatar;
  if (estado.tipo !== 'sin_avatar' && estado.tipo !== 'con_avatar') return null;

  const respaldar = async () => {
    setMensaje(null);
    const resultado = await avatar.respaldarAhora();
    switch (resultado.tipo) {
      case 'ok':
        notificar(TEXTO_RESPALDO_LISTO);
        return;
      case 'frenado':
        notificar(TEXTO_RESPALDO_RECIENTE);
        return;
      case 'sin_avatar':
      // Otro telefono tomo el pasaporte: el aviso lo muestra la tarjeta con estado.desplazado.
      case 'desplazado':
        return;
      default:
        // La nube ya no reconoce el código: se olvida el avatar en este teléfono (el avance sigue).
        if (esCodigoRechazado(resultado)) await avatar.olvidarEnEsteTelefono();
        setMensaje(mensajeFalloAvatar(resultado, 'respaldar'));
    }
  };

  return (
    <TarjetaAvatar
      testID={testID}
      avatar={
        estado.tipo === 'con_avatar'
          ? {
              apodo: estado.apodo,
              icono: estado.icono,
              respaldado_en: estado.respaldado_en,
              tieneCodigo: estado.tieneCodigo,
              respaldando: estado.respaldando,
              desplazado: estado.desplazado,
            }
          : null
      }
      onOlvidar={() => void avatar.olvidarEnEsteTelefono()}
      mensaje={mensaje}
      onCrear={() => {
        setMensaje(null);
        router.push('/avatar/crear');
      }}
      onRespaldar={() => void respaldar()}
      onVerCodigo={() => router.push('/avatar/codigo')}
    />
  );
}

const estilos = StyleSheet.create({
  tarjeta: { gap: espaciado.md },
  fila: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaciado.md },
  datos: { flexGrow: 1, flexShrink: 1, flexBasis: anchoMinimoNombreFila, gap: espaciado.xs },
  filaIcono: { flexDirection: 'row', alignItems: 'center', gap: espaciado.sm },
  flexible: { flexShrink: 1 },
});
