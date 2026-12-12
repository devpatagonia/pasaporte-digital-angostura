import { useEffect } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colores, espaciado, grosorBorde, radio, tamanoIcono } from '@/tema';
import { Hexagono } from './Hexagono';
import { letraOpcion } from './OpcionDesafio';
import { Texto } from './Texto';
import { Titulo } from './Titulo';

export const TEXTO_CORRECTO = '¡Correcto!';
export const TEXTO_INCORRECTO = 'No era esa';

/** «Fuente: Ministerio del Medio Ambiente». */
export function textoFuente(fuente: string): string {
  return `Fuente: ${fuente}`;
}

export type PropsRetroalimentacionRespuesta = {
  esCorrecta: boolean;
  /** Opciones en el orden en que se muestran (la letra sale de la posición). */
  opciones: readonly string[];
  /** Posición (0..n-1) de la opción correcta en `opciones`. */
  indiceCorrecta: number;
  /** Explicación del contenido; se muestra siempre, acierte o no (HU08). */
  retroalimentacion: string;
  /** Origen del dato (Quiz); se muestra pequeño al final. */
  fuente?: string;
  testID?: string;
};

/**
 * Retroalimentación tras responder: ícono en hexágono + titular («¡Correcto!» / «No era esa»), la correcta
 * si falló, la explicación y, si la hay, la fuente. Se anuncia al lector de pantalla (región viva en
 * Android; anuncio explícito en iOS). El estado va con ícono y texto, nunca solo con el color del borde.
 */
export function RetroalimentacionRespuesta({
  esCorrecta,
  opciones,
  indiceCorrecta,
  retroalimentacion,
  fuente,
  testID = 'desafio-resultado',
}: PropsRetroalimentacionRespuesta) {
  const titular = esCorrecta ? TEXTO_CORRECTO : TEXTO_INCORRECTO;
  const correcta =
    !esCorrecta && indiceCorrecta >= 0 && indiceCorrecta < opciones.length
      ? `La respuesta correcta es la ${letraOpcion(indiceCorrecta + 1)}: ${opciones[indiceCorrecta]}.`
      : null;
  const lineaFuente = fuente ? textoFuente(fuente) : null;
  const anuncio = [titular, correcta, retroalimentacion, lineaFuente].filter(Boolean).join(' ');

  // Android lo lee por la región viva; iOS no la tiene, así que solo ahí se anuncia explícitamente (si no,
  // TalkBack lo leería dos veces).
  useEffect(() => {
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(anuncio);
  }, [anuncio]);

  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      accessibilityLabel={anuncio}
      style={[estilos.resultado, { borderColor: esCorrecta ? colores.completada : colores.error }]}
    >
      <View style={estilos.fila}>
        <Hexagono tamano="pequeno" relleno={esCorrecta ? 'completada' : 'error'}>
          <Ionicons
            name={esCorrecta ? 'checkmark' : 'close'}
            size={tamanoIcono.normal}
            color={esCorrecta ? colores.texto : colores.primarioTexto}
            accessible={false}
          />
        </Hexagono>
        <Titulo display="pequeno" encabezado={false} style={estilos.flexible}>
          {titular}
        </Titulo>
      </View>
      {correcta !== null ? <Texto variante="subtitulo">{correcta}</Texto> : null}
      <Texto>{retroalimentacion}</Texto>
      {lineaFuente !== null ? (
        <Texto variante="pequeno" tono="suave">
          {lineaFuente}
        </Texto>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  resultado: {
    gap: espaciado.sm,
    padding: espaciado.md,
    borderRadius: radio.lg,
    borderWidth: grosorBorde.grueso,
    backgroundColor: colores.fondo,
  },
  fila: { flexDirection: 'row', alignItems: 'center', gap: espaciado.md },
  flexible: { flex: 1 },
});
