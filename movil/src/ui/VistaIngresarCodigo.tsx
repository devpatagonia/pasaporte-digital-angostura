import { useTraduccion } from '@/idiomas/Idioma';
import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type ScrollViewInstance,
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
import { Texto } from './Texto';
import { Titulo } from './Titulo';

// Botón «Volver» circular de 48 × 48 (≥ tactilMinimo), igual que en EncabezadoIlustrado.
const LADO_BOTON_ATRAS = tactilMinimo + espaciado.xs;

export type PropsVistaIngresarCodigo = {
  valor: string;
  onCambiarValor: (texto: string) => void;
  onAbrir: () => void;
  /** Mensaje bajo el campo (rol alert), p. ej. «Ese código no corresponde a una estación del recorrido». */
  error: string | null;
  /** Mientras se registra la visita: «Abrir» muestra que carga y no vuelve a disparar. */
  ocupado: boolean;
  onAtras: () => void;
  testID?: string;
};

/**
 * Ingresar código (desde Escanear, CP-04): formulario de fondo claro para escribir el código del panel
 * (`EST-04` o `4`). El teclado nunca tapa el campo, el error ni «Abrir»: la vista se acomoda y se desplaza.
 */
export function VistaIngresarCodigo({
  valor,
  onCambiarValor,
  onAbrir,
  error,
  ocupado,
  onAtras,
  testID,
}: PropsVistaIngresarCodigo) {
  const traducir = useTraduccion();
  const desplazador = useRef<ScrollViewInstance>(null);
  const [enfocado, setEnfocado] = useState(false);

  // Al abrirse el teclado (o al aparecer un error) se lleva el final del formulario a la vista: el campo,
  // el error y «Abrir» van juntos al pie. Salto directo, sin animación (no depende de Reanimated).
  useEffect(() => {
    const suscripcion = Keyboard.addListener('keyboardDidShow', () => {
      desplazador.current?.scrollToEnd({ animated: false });
    });
    return () => suscripcion.remove();
  }, []);

  useEffect(() => {
    if (error !== null) {
      desplazador.current?.scrollToEnd({ animated: false });
      AccessibilityInfo.announceForAccessibility(traducir(error));
    }
  }, [traducir, error]);

  const abrir = () => {
    if (!ocupado) onAbrir();
  };

  const colorBorde =
    error !== null ? colores.error : enfocado ? colores.primario : colores.textoSuave;

  return (
    <SafeAreaView testID={testID} style={estilos.raiz}>
      <KeyboardAvoidingView
        style={estilos.raiz}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          ref={desplazador}
          testID="ingresar-desplazable"
          contentContainerStyle={estilos.scroll}
          keyboardShouldPersistTaps="handled"
        >
          <View style={estilos.columna}>
            <Pressable
              testID="ingresar-atras"
              accessibilityRole="button"
              accessibilityLabel={traducir('Volver')}
              onPress={onAtras}
              style={({ pressed }) => [
                estilos.botonAtras,
                pressed && { opacity: opacidad.presionado },
              ]}
            >
              <Ionicons
                name="arrow-back"
                size={tamanoIcono.normal}
                color={colores.texto}
                accessible={false}
              />
            </Pressable>

            <View style={estilos.textos}>
              <Titulo display="mediano">INGRESAR CÓDIGO</Titulo>
              <Texto tono="suave">Escribe el código del panel, por ejemplo EST-04 o 4</Texto>
            </View>

            <View style={estilos.formulario}>
              <TextInput
                testID="ingresar-campo"
                value={valor}
                onChangeText={onCambiarValor}
                onSubmitEditing={abrir}
                onFocus={() => setEnfocado(true)}
                onBlur={() => setEnfocado(false)}
                autoFocus
                placeholder={traducir('Ej.: EST-04 o 4')}
                placeholderTextColor={colores.textoSuave}
                accessibilityLabel={traducir('Código de la estación')}
                accessibilityHint={traducir('Escribe, por ejemplo, EST-04 o 4')}
                autoCapitalize="characters"
                autoCorrect={false}
                autoComplete="off"
                spellCheck={false}
                importantForAutofill="no"
                returnKeyType="go"
                // El teclado sigue abierto tras «Ir»: si hay error, se corrige sin volver a tocar el campo.
                submitBehavior="submit"
                style={[estilos.campo, { borderColor: colorBorde }]}
              />
              {error !== null ? (
                <View
                  testID="ingresar-error"
                  accessible
                  accessibilityRole="alert"
                  style={estilos.filaError}
                >
                  <Ionicons
                    name="alert-circle"
                    size={tamanoIcono.normal}
                    color={colores.error}
                    accessible={false}
                  />
                  <Texto tono="error" style={estilos.textoFlexible}>
                    {error}
                  </Texto>
                </View>
              ) : null}
              <Boton
                testID="ingresar-abrir"
                titulo="Abrir"
                variante="acento"
                icono="arrow-forward"
                cargando={ocupado}
                accessibilityHint="Abre la estación del código ingresado"
                onPress={abrir}
              />
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1, backgroundColor: colores.fondo },
  scroll: { flexGrow: 1, alignItems: 'center' },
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
    borderColor: colores.borde,
    backgroundColor: colores.fondo,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textos: { gap: espaciado.sm },
  formulario: { gap: espaciado.md },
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
  filaError: { flexDirection: 'row', alignItems: 'flex-start', gap: espaciado.sm },
  textoFlexible: { flexShrink: 1 },
});
