import { useTraduccion } from '@/idiomas/Idioma';
import { useEffect, useRef } from 'react';
import { AccessibilityInfo, StyleSheet, View, type HostInstance } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colores, duracion, espaciado, tamanoIcono } from '@/tema';
import { Boton } from './Boton';
import { BotonHex } from './BotonHex';
import { EncabezadoQuiz, type TextosEncabezadoQuiz } from './EncabezadoQuiz';
import { Hexagono } from './Hexagono';
import { Pantalla } from './Pantalla';
import { Tarjeta } from './Tarjeta';
import { Texto } from './Texto';
import { Titulo } from './Titulo';
import { TEXTO_SOLO_PRACTICA } from './VistaConfigurarQuiz';

export const TEXTO_JUGAR_OTRA_VEZ = 'Jugar otra vez';
export const TEXTO_CAMBIAR_OPCIONES = 'Cambiar opciones';
export const TEXTO_VOLVER_PASAPORTE = 'Volver al pasaporte';

/** Mensaje breve según la proporción de aciertos; siempre positivo y sin comparar con nadie (RN07). */
export function mensajePuntaje(correctas: number, total: number): string {
  const proporcion = total > 0 ? correctas / total : 0;
  if (proporcion >= 1) return '¡Perfecto! Respondiste todo bien.';
  if (proporcion >= 0.7) return '¡Muy bien! Aprendiste mucho en el recorrido.';
  if (proporcion >= 0.4) return '¡Buen intento! Repasa las estaciones y vuelve a jugar.';
  return 'Sigue practicando: cada intento te ayuda a aprender.';
}

export type PropsVistaResultadoQuiz = {
  /** «7 de 10 correctas» (textoPuntaje del dominio). */
  puntaje: string;
  correctas: number;
  total: number;
  /** Lo que se jugó: «Todo el recorrido · Fácil». */
  resumen: string;
  onJugarOtraVez: () => void;
  onCambiarOpciones: () => void;
  onVolverPasaporte: () => void;
  /** Textos de la banda (título y botón atrás). */
  encabezado?: TextosEncabezadoQuiz;
  /** Nota bajo el resultado; por omisión TEXTO_SOLO_PRACTICA. */
  nota?: string;
  /** Texto del botón de salida; por omisión «Volver al pasaporte». */
  textoVolver?: string;
  testID?: string;
};

/**
 * Quiz · Resultado: el puntaje destacado (Oswald) en una tarjeta con hexágono celeste, un mensaje según el
 * puntaje, lo que se jugó y el recordatorio de que es solo práctica. «Jugar otra vez» es la acción
 * principal (al pie); «Cambiar opciones» y «Volver al pasaporte» son secundarias. Sin rankings.
 */
export function VistaResultadoQuiz({
  puntaje,
  correctas,
  total,
  resumen,
  onJugarOtraVez,
  onCambiarOpciones,
  onVolverPasaporte,
  encabezado,
  nota = TEXTO_SOLO_PRACTICA,
  textoVolver = TEXTO_VOLVER_PASAPORTE,
  testID,
}: PropsVistaResultadoQuiz) {
  const traducir = useTraduccion();
  const mensaje = mensajePuntaje(correctas, total);
  const resultado = useRef<HostInstance>(null);

  useEffect(() => {
    const espera = setTimeout(() => {
      if (resultado.current) AccessibilityInfo.sendAccessibilityEvent(resultado.current, 'focus');
    }, duracion.media);
    return () => clearTimeout(espera);
  }, []);

  return (
    <Pantalla
      testID={testID}
      fondoSuave
      contenidoStyle={estilos.raiz}
      pie={
        <BotonHex
          testID="quiz-jugar-otra-vez"
          titulo={TEXTO_JUGAR_OTRA_VEZ}
          icono="refresh"
          accessibilityHint="Mismas opciones, preguntas nuevas"
          onPress={onJugarOtraVez}
        />
      }
    >
      <EncabezadoQuiz onVolver={onVolverPasaporte} {...encabezado} />

      <View style={estilos.cuerpo}>
        <Tarjeta testID="quiz-resultado" style={estilos.tarjeta}>
          <Hexagono tamano="mediano" relleno="agua">
            <Ionicons
              name="ribbon-outline"
              size={tamanoIcono.grande}
              color={colores.texto}
              accessible={false}
            />
          </Hexagono>
          <View
            ref={resultado}
            testID="quiz-puntaje"
            accessible
            accessibilityRole="header"
            accessibilityLabel={traducir(`Resultado: ${puntaje}. ${mensaje}`)}
            style={estilos.textos}
          >
            <Titulo display="grande" encabezado={false} centrado>
              {puntaje}
            </Titulo>
            <Texto variante="subtitulo" centrado>
              {mensaje}
            </Texto>
          </View>
          <Texto tono="suave" centrado>
            {resumen}
          </Texto>
        </Tarjeta>

        <Texto tono="suave">{nota}</Texto>

        <Boton
          testID="quiz-cambiar-opciones"
          titulo={TEXTO_CAMBIAR_OPCIONES}
          variante="secundario"
          icono="options-outline"
          onPress={onCambiarOpciones}
        />
        <Boton
          testID="quiz-volver-pasaporte"
          titulo={textoVolver}
          variante="texto"
          icono="arrow-back"
          onPress={onVolverPasaporte}
        />
      </View>
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  raiz: { paddingHorizontal: 0, paddingVertical: 0 },
  cuerpo: { padding: espaciado.md, gap: espaciado.md },
  tarjeta: { alignItems: 'center', gap: espaciado.md, paddingVertical: espaciado.lg },
  textos: { alignSelf: 'stretch', gap: espaciado.sm },
});
