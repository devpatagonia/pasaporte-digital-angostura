import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, TextInput, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';

import { useAvatar, type AvatarRecuperado } from '@/avatar/useAvatar';
import { normalizarCodigoRecuperacion } from '@/dominio/avatar';
import { useTraduccion } from '@/idiomas/Idioma';
import { altoBoton, colores, espaciado, grosorBorde, radio, tipografia } from '@/tema';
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
  const enCurso = useRef(false);

  if (!avatar.activo) return <Redirect href="/" />;

  const volver = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const buscar = async () => {
    if (enCurso.current) return;
    const codigo = normalizarCodigoRecuperacion(valor);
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
              Escribe el código de recuperación que guardaste al crear tu avatar. Necesitas
              internet.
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
