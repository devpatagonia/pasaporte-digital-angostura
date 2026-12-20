import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { useAvatar } from '@/avatar/useAvatar';
import type { IconoAvatar } from '@/dominio/avatar';
import { colores, espaciado, tamanoIcono } from '@/tema';
import {
  Boton,
  BotonCircular,
  CasillaVerificacion,
  MensajeError,
  mensajeFalloAvatar,
  Pantalla,
  SelectorAvatar,
  Tarjeta,
  Texto,
  TEXTO_ERROR_AVATAR,
  Titulo,
} from '@/ui';

const AVISOS: { icono: 'shield-checkmark-outline' | 'key-outline'; texto: string }[] = [
  {
    icono: 'shield-checkmark-outline',
    texto:
      'Solo se guarda el avance del juego (sellos, respuestas, insignias, rondas y plumas). Ningún dato personal.',
  },
  {
    icono: 'key-outline',
    texto:
      'Te daremos un código: es la única forma de recuperar tu pasaporte. Si lo pierdes, no se puede recuperar.',
  },
];

/**
 * Crear avatar (08_avatar.md): elegir una de las 6 aves, apodo generado con «Otro nombre», qué se guarda y
 * el aviso del código, y una casilla de aceptación propia (RN09) que habilita «Crear mi avatar». Al crearlo
 * reemplaza esta pantalla por la del código (que se muestra una sola vez).
 */
export default function CrearAvatar() {
  const avatar = useAvatar();
  const router = useRouter();
  const [icono, setIcono] = useState<IconoAvatar | null>(null);
  const [apodo, setApodo] = useState<string | null>(null);
  const [acepta, setAcepta] = useState(false);
  const [creando, setCreando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const enCurso = useRef(false);

  if (!avatar.activo) return <Redirect href="/" />;

  const volver = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/pasaporte');
  };

  const elegir = (nuevo: IconoAvatar) => {
    setError(null);
    if (nuevo === icono) return;
    setIcono(nuevo);
    // El apodo lleva el nombre del ave: cambia con ella.
    setApodo(avatar.generarApodo(nuevo));
  };

  const crear = async () => {
    if (enCurso.current || icono === null || apodo === null || !acepta) return;
    enCurso.current = true;
    setCreando(true);
    setError(null);
    try {
      const resultado = await avatar.crear(icono, apodo);
      switch (resultado.tipo) {
        case 'ok':
          router.replace('/avatar/codigo?nuevo=1');
          return;
        case 'ya_tiene_avatar':
          router.replace('/avatar/codigo');
          return;
        case 'sin_sesion':
          setError(TEXTO_ERROR_AVATAR);
          return;
        default:
          setError(mensajeFalloAvatar(resultado, 'crear'));
      }
    } finally {
      enCurso.current = false;
      setCreando(false);
    }
  };

  const listo = icono !== null && apodo !== null && acepta;

  return (
    <Pantalla
      testID="pantalla-crear-avatar"
      pie={
        <>
          {error !== null ? <MensajeError mensaje={error} /> : null}
          <Boton
            testID="crear-avatar-boton"
            titulo="Crear mi avatar"
            icono="cloud-upload-outline"
            deshabilitado={!listo}
            cargando={creando}
            accessibilityHint={
              listo ? 'Crea tu avatar y te muestra tu código' : 'Elige un ave y marca la casilla'
            }
            onPress={() => void crear()}
          />
        </>
      }
    >
      <View style={estilos.columna}>
        <BotonCircular icono="arrow-back" etiqueta="Volver" onPress={volver} testID="crear-atras" />
        <View style={estilos.bloque}>
          <Titulo display="mediano">CREA TU AVATAR</Titulo>
          <Texto tono="suave">Elige un ave del embalse. Será la cara de tu pasaporte.</Texto>
        </View>

        <SelectorAvatar elegido={icono} onElegir={elegir} />

        <Tarjeta testID="crear-apodo" style={estilos.bloque}>
          <Texto variante="etiqueta" tono="suave">
            Tu apodo
          </Texto>
          {apodo !== null ? (
            <>
              {/* Nombre propio que genera la app (sin texto libre, RNF09): no se traduce. */}
              <Texto variante="subtitulo" literal>
                {apodo}
              </Texto>
              <Boton
                testID="crear-otro-nombre"
                titulo="Otro nombre"
                icono="shuffle-outline"
                variante="secundario"
                accessibilityHint="Cambia el número de tu apodo"
                onPress={() => {
                  if (icono !== null) setApodo(avatar.generarApodo(icono));
                }}
              />
            </>
          ) : (
            <Texto>Elige un ave para ver tu apodo.</Texto>
          )}
        </Tarjeta>

        <View style={estilos.bloque}>
          {AVISOS.map((aviso) => (
            <View key={aviso.icono} style={estilos.filaIcono}>
              <Ionicons
                name={aviso.icono}
                size={tamanoIcono.normal}
                color={colores.primario}
                accessible={false}
              />
              <Texto style={estilos.flexible}>{aviso.texto}</Texto>
            </View>
          ))}
        </View>

        <CasillaVerificacion
          testID="crear-acepto"
          texto="Entiendo y quiero guardar mi avance en la nube."
          marcada={acepta}
          onCambiar={(valor) => {
            setAcepta(valor);
            setError(null);
          }}
        />
      </View>
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  columna: { gap: espaciado.lg },
  bloque: { gap: espaciado.sm },
  filaIcono: { flexDirection: 'row', alignItems: 'flex-start', gap: espaciado.md },
  flexible: { flex: 1 },
});
