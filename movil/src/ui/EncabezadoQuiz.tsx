import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { colores, espaciado } from '@/tema';
import { BotonCircular } from './BotonCircular';
import { Titulo } from './Titulo';

export const TITULO_QUIZ = 'QUIZ DE PRÁCTICA';
export const ETIQUETA_SALIR_QUIZ = 'Salir del quiz';

/** Textos de la banda: el Desafío de la estación usa el mismo quiz con su propio título. */
export type TextosEncabezadoQuiz = {
  /** Por omisión «QUIZ DE PRÁCTICA». */
  titulo?: string;
  /** Nombre accesible del botón atrás; por omisión «Salir del quiz». */
  etiquetaVolver?: string;
};

export type PropsEncabezadoQuiz = TextosEncabezadoQuiz & {
  onVolver: () => void;
  /** Contenido bajo el título, sobre la banda (p. ej. «Pregunta 3 de 10» y la barra). */
  children?: ReactNode;
  /** Deja espacio abajo para que la tarjeta de la pregunta suba sobre la banda (como en el Desafío). */
  conTarjetaEncima?: boolean;
  /** Ronda del juego: menos separación, para que la pregunta y sus opciones quepan sin desplazarse. */
  compacto?: boolean;
  testID?: string;
};

/**
 * Banda celeste del Quiz con botón atrás y «QUIZ DE PRÁCTICA» en texto OSCURO (6,72:1; nunca blanco sobre
 * celeste). El celeste lo distingue a simple vista del Desafío de la estación, que es naranja: el quiz es
 * otro modo, sin sellos ni insignias.
 */
export function EncabezadoQuiz({
  onVolver,
  titulo,
  etiquetaVolver = ETIQUETA_SALIR_QUIZ,
  children,
  conTarjetaEncima = false,
  compacto = false,
  testID = 'quiz-encabezado',
}: PropsEncabezadoQuiz) {
  return (
    <View
      testID={testID}
      style={[
        estilos.banda,
        conTarjetaEncima ? estilos.conTarjeta : estilos.sinTarjeta,
        compacto && estilos.compacto,
        compacto && conTarjetaEncima && estilos.conTarjetaCompacto,
      ]}
    >
      <View style={estilos.fila}>
        <BotonCircular icono="arrow-back" etiqueta={etiquetaVolver} onPress={onVolver} />
        <Titulo
          display="pequeno"
          accessibilityLabel={titulo === undefined ? 'Quiz de práctica' : undefined}
          style={estilos.flexible}
        >
          {titulo ?? TITULO_QUIZ}
        </Titulo>
      </View>
      {children}
    </View>
  );
}

const estilos = StyleSheet.create({
  banda: {
    gap: espaciado.md,
    paddingHorizontal: espaciado.md,
    paddingTop: espaciado.md,
    backgroundColor: colores.agua,
  },
  conTarjeta: { paddingBottom: espaciado.xxl },
  sinTarjeta: { paddingBottom: espaciado.lg },
  compacto: { gap: espaciado.sm, paddingTop: espaciado.sm },
  conTarjetaCompacto: { paddingBottom: espaciado.xl + espaciado.sm },
  fila: { flexDirection: 'row', alignItems: 'center', gap: espaciado.md },
  flexible: { flex: 1 },
});
