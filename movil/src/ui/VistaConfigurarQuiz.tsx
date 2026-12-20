import { useTraduccion } from '@/idiomas/Idioma';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colores, espaciado, grosorBorde, radio, tamanoIcono } from '@/tema';
import { BotonHex } from './BotonHex';
import { EncabezadoQuiz, type TextosEncabezadoQuiz } from './EncabezadoQuiz';
import { Pantalla } from './Pantalla';
import { SelectorOpciones, type OpcionSelector } from './SelectorOpciones';
import { Texto } from './Texto';

export const TEXTO_INTRO_QUIZ = 'Elige qué quieres practicar y cuántas preguntas responder.';
export const TEXTO_SOLO_PRACTICA = 'Es solo práctica: no cambia tus sellos ni tus insignias.';
export const TEXTO_COMENZAR_QUIZ = 'Comenzar';

/** «Hay 7 preguntas para esta elección.» */
export function textoDisponibles(total: number): string {
  if (total === 0) return 'No hay preguntas para esta elección.';
  return total === 1
    ? 'Hay 1 pregunta para esta elección.'
    : `Hay ${total} preguntas para esta elección.`;
}

/** Por qué no se puede comenzar: qué pasó y qué hacer. */
export function textoFaltanPreguntas(minimo: number): string {
  return `Se necesitan al menos ${minimo} para jugar. Elige otra estación u otra dificultad.`;
}

export type PropsVistaConfigurarQuiz = {
  /** «Todo el recorrido» y una opción por estación; sin él (Desafío de una estación) no se muestra el grupo. */
  alcances?: readonly OpcionSelector<string>[];
  alcance: string;
  onAlcance: (valor: string) => void;
  dificultades: readonly OpcionSelector<string>[];
  dificultad: string;
  onDificultad: (valor: string) => void;
  /** 5, 10, 15 y 20; las que superan las disponibles vienen `deshabilitada`. */
  cantidades: readonly OpcionSelector<number>[];
  cantidad: number;
  onCantidad: (valor: number) => void;
  /** Preguntas del banco para el alcance y la dificultad elegidos. */
  disponibles: number;
  /** Mínimo para poder jugar (la cantidad más chica). */
  minimo: number;
  onComenzar: () => void;
  onVolver: () => void;
  /** Textos de la banda (título y botón atrás). */
  encabezado?: TextosEncabezadoQuiz;
  /** Texto de arriba; por omisión TEXTO_INTRO_QUIZ. */
  intro?: string;
  /** Nota con ícono; por omisión TEXTO_SOLO_PRACTICA. */
  nota?: string;
  /** Título del grupo de dificultad (p. ej. «Modo»); por omisión «Dificultad». */
  tituloDificultad?: string;
  /** `lista` para opciones con detalle (modos); por omisión `chips`. */
  disposicionDificultad?: 'chips' | 'lista';
  testID?: string;
};

/**
 * Quiz · Configurar: banda celeste, aviso de que es solo práctica, y tres grupos de una sola elección
 * (estaciones, dificultad, cantidad). Debajo, cuántas preguntas hay para lo elegido; si no alcanzan,
 * el motivo escrito y «Comenzar» deshabilitado (con el motivo también como pista accesible).
 */
export function VistaConfigurarQuiz({
  alcances,
  alcance,
  onAlcance,
  dificultades,
  dificultad,
  onDificultad,
  cantidades,
  cantidad,
  onCantidad,
  disponibles,
  minimo,
  onComenzar,
  onVolver,
  encabezado,
  intro = TEXTO_INTRO_QUIZ,
  nota = TEXTO_SOLO_PRACTICA,
  tituloDificultad = 'Dificultad',
  disposicionDificultad = 'chips',
  testID,
}: PropsVistaConfigurarQuiz) {
  const traducir = useTraduccion();
  const alcanza = disponibles >= minimo;
  const aviso = alcanza
    ? textoDisponibles(disponibles)
    : `${textoDisponibles(disponibles)} ${textoFaltanPreguntas(minimo)}`;

  return (
    <Pantalla
      testID={testID}
      contenidoStyle={estilos.raiz}
      pie={
        <BotonHex
          testID="quiz-comenzar"
          titulo={TEXTO_COMENZAR_QUIZ}
          icono="play"
          deshabilitado={!alcanza}
          accessibilityHint={alcanza ? undefined : textoFaltanPreguntas(minimo)}
          onPress={onComenzar}
        />
      }
    >
      <EncabezadoQuiz onVolver={onVolver} {...encabezado} />

      <View style={estilos.cuerpo}>
        <Texto>{intro}</Texto>
        <View testID="quiz-solo-practica" accessible style={estilos.nota}>
          <Ionicons
            name="information-circle-outline"
            size={tamanoIcono.normal}
            color={colores.primario}
            accessible={false}
          />
          <Texto style={estilos.flexible}>{nota}</Texto>
        </View>

        {alcances !== undefined ? (
          <SelectorOpciones
            testID="quiz-alcance"
            titulo="Estaciones"
            disposicion="lista"
            opciones={alcances}
            seleccionado={alcance}
            onElegir={onAlcance}
          />
        ) : null}
        <SelectorOpciones
          testID="quiz-dificultad"
          titulo={tituloDificultad}
          disposicion={disposicionDificultad}
          opciones={dificultades}
          seleccionado={dificultad}
          onElegir={onDificultad}
        />
        <SelectorOpciones
          testID="quiz-cantidad"
          titulo="Cantidad de preguntas"
          opciones={cantidades}
          seleccionado={cantidad}
          onElegir={onCantidad}
        />

        <View
          testID="quiz-disponibles"
          accessible
          accessibilityLiveRegion="polite"
          accessibilityLabel={traducir(aviso)}
          style={[estilos.disponibles, !alcanza && estilos.disponiblesInsuficientes]}
        >
          <Ionicons
            name={alcanza ? 'checkmark-circle-outline' : 'alert-circle'}
            size={tamanoIcono.normal}
            color={alcanza ? colores.completada : colores.error}
            accessible={false}
          />
          <View style={estilos.flexible}>
            <Texto variante="subtitulo">{textoDisponibles(disponibles)}</Texto>
            {!alcanza ? <Texto>{textoFaltanPreguntas(minimo)}</Texto> : null}
          </View>
        </View>
      </View>
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  raiz: { paddingHorizontal: 0, paddingVertical: 0 },
  cuerpo: { padding: espaciado.md, gap: espaciado.lg },
  nota: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.sm,
    padding: espaciado.md,
    borderRadius: radio.md,
    borderWidth: grosorBorde.fino,
    borderColor: colores.primario,
    backgroundColor: colores.superficie,
  },
  disponibles: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: espaciado.sm,
    padding: espaciado.md,
    borderRadius: radio.md,
    borderWidth: grosorBorde.fino,
    borderColor: colores.pendiente,
    backgroundColor: colores.fondo,
  },
  disponiblesInsuficientes: { borderColor: colores.error, borderWidth: grosorBorde.grueso },
  flexible: { flex: 1 },
});
