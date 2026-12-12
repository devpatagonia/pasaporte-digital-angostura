import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colores, espaciado, tamanoIcono, tipografia } from '@/tema';
import { Boton } from './Boton';
import { Hexagono } from './Hexagono';
import { Tarjeta } from './Tarjeta';
import { Texto } from './Texto';
import { Titulo } from './Titulo';

export const TITULO_TARJETA_QUIZ = 'Pon a prueba lo que aprendiste';
export const TEXTO_TARJETA_QUIZ =
  'Responde preguntas del recorrido. Es solo práctica: no cambia tus sellos.';
export const TEXTO_JUGAR_QUIZ = 'Jugar quiz';

export type PropsTarjetaQuiz = {
  onJugar: () => void;
  testID?: string;
};

/**
 * Entrada al Quiz desde el Pasaporte: hexágono celeste con ícono oscuro (el color del Quiz), título, una
 * línea y «Jugar quiz». La tarjeta no es tocable entera: la acción es el botón (un solo objetivo claro).
 */
export function TarjetaQuiz({ onJugar, testID = 'tarjeta-quiz' }: PropsTarjetaQuiz) {
  return (
    <Tarjeta testID={testID} style={estilos.tarjeta}>
      <View style={estilos.fila}>
        <Hexagono tamano="pequeno" relleno="agua">
          <Ionicons
            name="help"
            size={tamanoIcono.normal}
            color={colores.texto}
            accessible={false}
          />
        </Hexagono>
        <View style={estilos.textos}>
          <Titulo style={tipografia.subtitulo}>{TITULO_TARJETA_QUIZ}</Titulo>
          <Texto tono="suave">{TEXTO_TARJETA_QUIZ}</Texto>
        </View>
      </View>
      <Boton
        testID="tarjeta-quiz-jugar"
        titulo={TEXTO_JUGAR_QUIZ}
        icono="play"
        accessibilityHint="Abre el quiz de práctica"
        onPress={onJugar}
      />
    </Tarjeta>
  );
}

const estilos = StyleSheet.create({
  tarjeta: { gap: espaciado.md },
  fila: { flexDirection: 'row', alignItems: 'flex-start', gap: espaciado.md },
  textos: { flex: 1, gap: espaciado.xs },
});
