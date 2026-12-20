import { useTraduccion } from '@/idiomas/Idioma';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Modal,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type HostInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  altoMaximoHoja,
  anchoMaximoContenido,
  colores,
  duracion,
  elevacion,
  espaciado,
  opacidad,
  radio,
  tamanoIcono,
} from '@/tema';
import { Boton } from './Boton';
import {
  anuncioRetroalimentacion,
  TEXTO_CORRECTO,
  TEXTO_INCORRECTO,
  textoFuente,
  textoRespuestaCorrecta,
} from './RetroalimentacionRespuesta';
import { Hexagono } from './Hexagono';
import { Texto } from './Texto';
import { Titulo } from './Titulo';
import { useReducirMovimiento } from './useReducirMovimiento';

export const TEXTO_CONTINUAR = 'Continuar';
export const PISTA_CONTINUAR = 'Cierra la explicación y deja ver tus respuestas marcadas';
/** En la pantalla, con la hoja cerrada: la vuelve a abrir. */
export const TEXTO_VER_EXPLICACION = 'Ver la explicación';

export type AccionHoja = {
  titulo: string;
  icono?: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  accessibilityHint?: string;
  testID?: string;
};

export type PropsHojaRetroalimentacion = {
  /** Abierta o cerrada. Cerrada no ocupa nada (la pantalla de abajo sigue igual). */
  visible: boolean;
  esCorrecta: boolean;
  /** Opciones en el orden en que se muestran (la letra sale de la posición). */
  opciones: readonly string[];
  /** Posición (0..n-1) de la opción correcta en `opciones`. */
  indiceCorrecta: number;
  /** Explicación del contenido; se muestra siempre, acierte o no (HU08). */
  retroalimentacion: string;
  /** Origen del dato (Quiz); se muestra pequeño al final. */
  fuente?: string;
  /** Contenido bajo la explicación (p. ej. las insignias ganadas con la respuesta). */
  children?: ReactNode;
  /** Botón principal «Continuar»: cierra la hoja. El botón atrás de Android hace lo mismo. */
  onContinuar: () => void;
  /** Segundo botón, de borde (p. ej. «Intentar de nuevo» en el Desafío). */
  accionSecundaria?: AccionHoja;
  /** «Reducir movimiento» ya consultado por la pantalla (recién montada la hoja aún no se sabe). */
  reducirMovimiento?: boolean | null;
  /** testID del bloque del resultado (rol alert). */
  testID?: string;
};

/**
 * Hoja inferior con la retroalimentación de una respuesta (Desafío y Quiz). Sube desde abajo al
 * responder; arriba una banda con el veredicto: **verde complementario** con ✓ y «¡Correcto!» o
 * **naranja** con ✕ y «No es la correcta», siempre en texto oscuro (nunca blanco sobre verde o
 * naranja). Debajo, la correcta si falló, la explicación completa y la fuente; si no cabe (letra al
 * 200 %), el cuerpo se desplaza y los botones quedan fijos al pie.
 *
 * Solo se cierra con un botón explícito: tocar fuera no hace nada y el botón atrás de Android equivale a
 * «Continuar». Al abrirse, el foco del lector va al resultado, que se lee completo una sola vez (sin
 * anuncio aparte: se leería dos veces). Modal de React Native: el lector queda dentro de la hoja.
 */
export function HojaRetroalimentacion({
  visible,
  esCorrecta,
  opciones,
  indiceCorrecta,
  retroalimentacion,
  fuente,
  children,
  onContinuar,
  accionSecundaria,
  reducirMovimiento,
  testID = 'desafio-resultado',
}: PropsHojaRetroalimentacion) {
  const traducir = useTraduccion();
  const reducirPropio = useReducirMovimiento();
  const reducir = reducirMovimiento !== undefined ? reducirMovimiento : reducirPropio;
  const { height: altoVentana } = useWindowDimensions();
  // En el estado, no en una ref (no se puede leer al dibujar), como en `SelloPasaporte`.
  const [avance] = useState(() => new Animated.Value(1));
  const resultado = useRef<HostInstance>(null);

  // Entrada: sube desde abajo y el velo aparece; con «reducir movimiento» (o sin saberlo) aparece directa.
  useEffect(() => {
    if (!visible) return;
    if (reducir !== false) {
      avance.setValue(1);
      return;
    }
    avance.setValue(0);
    Animated.timing(avance, {
      toValue: 1,
      duration: duracion.media,
      useNativeDriver: true,
    }).start();
    // Solo al abrirse: un cambio del ajuste con la hoja abierta no repite la entrada.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  // Foco del lector al resultado cuando la hoja ya está en pantalla (como el detalle de una insignia).
  useEffect(() => {
    if (!visible) return undefined;
    const espera = setTimeout(() => {
      if (resultado.current) AccessibilityInfo.sendAccessibilityEvent(resultado.current, 'focus');
    }, duracion.media);
    return () => clearTimeout(espera);
  }, [visible]);

  const titular = esCorrecta ? TEXTO_CORRECTO : TEXTO_INCORRECTO;
  const correcta = textoRespuestaCorrecta(esCorrecta, opciones, indiceCorrecta);
  const lineaFuente = fuente ? textoFuente(fuente) : null;
  const anuncio = anuncioRetroalimentacion(
    esCorrecta,
    opciones,
    indiceCorrecta,
    retroalimentacion,
    fuente,
    traducir,
  );

  const velo = avance.interpolate({ inputRange: [0, 1], outputRange: [0, opacidad.veloPanel] });
  const subida = avance.interpolate({ inputRange: [0, 1], outputRange: [altoVentana, 0] });

  return (
    <Modal
      testID={`${testID}-hoja`}
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onContinuar}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <View style={estilos.fondo}>
        {/* Velo: oscurece lo de atrás, no se toca (tocar fuera NO cierra) y no lo lee el lector. */}
        <Animated.View
          testID={`${testID}-velo`}
          pointerEvents="none"
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          style={[StyleSheet.absoluteFill, estilos.velo, { opacity: velo }]}
        />
        <Animated.View
          testID={`${testID}-tarjeta`}
          accessibilityViewIsModal
          style={[estilos.tarjeta, { transform: [{ translateY: subida }] }]}
        >
          <ScrollView testID={`${testID}-desplazable`} style={estilos.desplazable}>
            {/* Banda del veredicto + explicación: un solo elemento para el lector, que lo lee completo. */}
            <View
              ref={resultado}
              testID={testID}
              accessible
              accessibilityRole="alert"
              accessibilityLabel={anuncio}
            >
              <View
                testID={`${testID}-banda`}
                style={[
                  estilos.banda,
                  { backgroundColor: esCorrecta ? colores.completada : colores.acento },
                ]}
              >
                <Hexagono tamano="pequeno" relleno="fondo">
                  <Ionicons
                    testID={`${testID}-icono`}
                    name={esCorrecta ? 'checkmark' : 'close'}
                    size={tamanoIcono.normal}
                    color={colores.texto}
                    accessible={false}
                  />
                </Hexagono>
                <Titulo display="pequeno" encabezado={false} style={estilos.flexible}>
                  {titular}
                </Titulo>
              </View>
              <View style={estilos.cuerpo}>
                {correcta !== null ? <Texto variante="subtitulo">{correcta}</Texto> : null}
                <Texto>{retroalimentacion}</Texto>
                {lineaFuente !== null ? (
                  <Texto variante="pequeno" tono="suave">
                    {lineaFuente}
                  </Texto>
                ) : null}
              </View>
            </View>
            {children ? <View style={estilos.extra}>{children}</View> : null}
          </ScrollView>
          <SafeAreaView edges={['bottom']} style={estilos.pie}>
            <Boton
              testID={`${testID}-continuar`}
              titulo={TEXTO_CONTINUAR}
              icono="checkmark"
              accessibilityHint={PISTA_CONTINUAR}
              onPress={onContinuar}
            />
            {accionSecundaria ? (
              <Boton
                testID={accionSecundaria.testID}
                titulo={accionSecundaria.titulo}
                icono={accionSecundaria.icono}
                variante="secundario"
                accessibilityHint={accionSecundaria.accessibilityHint}
                onPress={accionSecundaria.onPress}
              />
            ) : null}
          </SafeAreaView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const estilos = StyleSheet.create({
  fondo: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  velo: { backgroundColor: colores.texto },
  // Sin alto fijo: crece con el contenido hasta `altoMaximoHoja`; si no cabe, el cuerpo se desplaza.
  tarjeta: {
    width: '100%',
    maxWidth: anchoMaximoContenido,
    maxHeight: altoMaximoHoja,
    backgroundColor: colores.fondo,
    borderTopLeftRadius: radio.lg,
    borderTopRightRadius: radio.lg,
    overflow: 'hidden',
    ...elevacion.flotante,
  },
  banda: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.md,
    paddingHorizontal: espaciado.lg,
    paddingVertical: espaciado.md,
  },
  desplazable: { flexShrink: 1 },
  cuerpo: { gap: espaciado.sm, paddingHorizontal: espaciado.lg, paddingTop: espaciado.md },
  extra: { paddingHorizontal: espaciado.lg, paddingTop: espaciado.md },
  pie: { gap: espaciado.sm, padding: espaciado.lg, paddingTop: espaciado.md },
  flexible: { flex: 1 },
});
