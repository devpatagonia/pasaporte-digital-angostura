import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, StyleSheet, View, type HostInstance } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colores, duracion, espaciado, radio, tamanoIcono, tipografia } from '@/tema';
import { BarraProgreso } from './BarraProgreso';
import { Boton } from './Boton';
import { BotonHex } from './BotonHex';
import { AvisoLogros } from './AvisoLogros';
import { EncabezadoQuiz, type TextosEncabezadoQuiz } from './EncabezadoQuiz';
import { HojaRetroalimentacion, TEXTO_VER_EXPLICACION } from './HojaRetroalimentacion';
import { letraOpcion, OpcionDesafio, type EstadoOpcion } from './OpcionDesafio';
import { Pantalla } from './Pantalla';
import { TarjetaPregunta } from './TarjetaPregunta';
import { Texto } from './Texto';
import { Titulo } from './Titulo';
import { useReducirMovimiento } from './useReducirMovimiento';

export const TEXTO_INSTRUCCION_QUIZ = 'Toca la respuesta que creas correcta.';
export const TEXTO_SIGUIENTE_PREGUNTA = 'Siguiente pregunta';
export const TEXTO_VER_RESULTADO = 'Ver resultado';
export const TEXTO_DESCARTADA = 'Descartada con binoculares';

/** «Pregunta 3 de 10». */
export function textoNumeroPregunta(numero: number, total: number): string {
  return `Pregunta ${numero} de ${total}`;
}

export type PropsVistaPreguntaQuiz = {
  /** 1..total. */
  numero: number;
  total: number;
  /** Línea sobre el enunciado (estación de la pregunta). */
  etiqueta: string;
  enunciado: string;
  /** Ya mezcladas; la letra sale de la posición. */
  opciones: readonly string[];
  /** Posición de la correcta en `opciones`. */
  correcta: number;
  /** Posición tocada; null mientras no responde. Una sola respuesta por pregunta. */
  elegida: number | null;
  retroalimentacion: string;
  fuente: string;
  onElegir: (indice: number) => void;
  onSiguiente: () => void;
  onVolver: () => void;
  /** Textos de la banda (título y botón atrás). */
  encabezado?: TextosEncabezadoQuiz;
  /** Insignias ganadas con esta respuesta (desafío de la estación); se muestran en la hoja. */
  insignias?: readonly string[];
  /** Guardando la respuesta (desafío de la estación): las opciones no se pueden tocar. */
  guardando?: boolean;
  /** Error al guardar la respuesta, con texto. */
  error?: string | null;
  /** Bajo la barra de avance, en la banda (p. ej. gotas y corriente de la ronda). */
  marcador?: ReactNode;
  /** En la hoja, bajo la explicación (p. ej. «Perdiste una gota»). */
  efecto?: ReactNode;
  /** Sobre las opciones (p. ej. los comodines de la ronda y la pista). */
  ayuda?: ReactNode;
  /** Opciones descartadas con Binoculares: se muestran tachadas y no se pueden tocar. */
  descartadas?: readonly number[];
  testID?: string;
};

function estadoDeOpcion(indice: number, correcta: number, elegida: number | null): EstadoOpcion {
  if (elegida === null) return 'normal';
  if (indice === correcta) return 'correcta';
  if (indice === elegida) return 'incorrecta';
  return 'normal';
}

/**
 * Quiz · Jugando: banda celeste con «Pregunta 3 de 10» y la barra segmentada; la pregunta en la tarjeta
 * hexagonal del Desafío y sus opciones (`OpcionDesafio`). Al tocar una opción se bloquean todas, se marca
 * la correcta (✓ «Correcta») y la elegida si falló (✕ «Tu respuesta»), y sube la hoja inferior
 * (`HojaRetroalimentacion`) con la explicación y su fuente. «Continuar» (o atrás en Android) la cierra y
 * deja ver lo respondido; «Ver la explicación» la vuelve a abrir. Al pie, «Siguiente pregunta» o, en la
 * última, «Ver resultado». La vista sigue montada entre
 * preguntas (volver a montarla dejaba unos cuadros sin área segura ni forma de la tarjeta): con cada
 * `numero` nuevo el desplazamiento vuelve arriba y el foco del lector va a «Pregunta N de M».
 */
export function VistaPreguntaQuiz({
  numero,
  total,
  etiqueta,
  enunciado,
  opciones,
  correcta,
  elegida,
  retroalimentacion,
  fuente,
  onElegir,
  onSiguiente,
  onVolver,
  encabezado,
  insignias = [],
  guardando = false,
  error = null,
  marcador,
  efecto,
  ayuda,
  descartadas = [],
  testID,
}: PropsVistaPreguntaQuiz) {
  const respondida = elegida !== null;
  const ultima = numero >= total;
  const titulo = useRef<HostInstance>(null);
  // Pregunta cuya hoja se cerró con «Continuar»; con cada pregunta nueva la hoja vuelve a abrirse al responder.
  const [cerradaEn, setCerradaEn] = useState<number | null>(null);
  const hojaAbierta = respondida && cerradaEn !== numero;
  const reducirMovimiento = useReducirMovimiento();
  // Las insignias se celebran solo la primera vez que se abre la hoja de esa pregunta.
  const [celebradoEn, setCelebradoEn] = useState<number | null>(null);

  useEffect(() => {
    const espera = setTimeout(() => {
      if (titulo.current) AccessibilityInfo.sendAccessibilityEvent(titulo.current, 'focus');
    }, duracion.media);
    return () => clearTimeout(espera);
  }, [numero]);

  return (
    <Pantalla
      testID={testID}
      contenidoStyle={estilos.raiz}
      claveDesplazamiento={numero}
      pie={
        respondida ? (
          <BotonHex
            testID="quiz-siguiente"
            titulo={ultima ? TEXTO_VER_RESULTADO : TEXTO_SIGUIENTE_PREGUNTA}
            icono={ultima ? 'flag' : 'arrow-forward'}
            onPress={onSiguiente}
          />
        ) : undefined
      }
    >
      <EncabezadoQuiz onVolver={onVolver} conTarjetaEncima {...encabezado}>
        <View style={estilos.avance}>
          <Titulo ref={titulo} style={tipografia.subtitulo}>
            {textoNumeroPregunta(numero, total)}
          </Titulo>
          <BarraProgreso
            testID="quiz-barra"
            valor={numero}
            total={total}
            accessibilityLabel="Avance del quiz"
            textoValor={textoNumeroPregunta(numero, total)}
          />
          {marcador}
        </View>
      </EncabezadoQuiz>

      <TarjetaPregunta testID="quiz-pregunta" etiqueta={etiqueta} enunciado={enunciado} />

      <View style={estilos.cuerpo}>
        {!respondida ? <Texto tono="suave">{TEXTO_INSTRUCCION_QUIZ}</Texto> : null}

        {ayuda}

        <View testID="quiz-opciones" accessibilityRole="radiogroup" style={estilos.opciones}>
          {opciones.map((texto, indice) =>
            descartadas.includes(indice) ? (
              <View
                key={`${numero}-${indice}-${texto}`}
                testID={`quiz-opcion-${letraOpcion(indice + 1)}-descartada`}
                accessible
                accessibilityLabel={`Opción ${letraOpcion(indice + 1)}: ${texto}. ${TEXTO_DESCARTADA}`}
                style={estilos.descartada}
              >
                <Ionicons
                  name="eye-off-outline"
                  size={tamanoIcono.normal}
                  color={colores.textoSuave}
                  accessible={false}
                />
                <View style={estilos.flexible}>
                  <Texto tono="suave" style={estilos.tachado}>
                    {`${letraOpcion(indice + 1)}. ${texto}`}
                  </Texto>
                  <Texto variante="pequeno" tono="suave">
                    {TEXTO_DESCARTADA}
                  </Texto>
                </View>
              </View>
            ) : (
              <OpcionDesafio
                key={`${numero}-${indice}-${texto}`}
                testID={`quiz-opcion-${letraOpcion(indice + 1)}`}
                letra={letraOpcion(indice + 1)}
                texto={texto}
                estado={estadoDeOpcion(indice, correcta, elegida)}
                bloqueada={respondida || guardando}
                onPress={() => onElegir(indice)}
              />
            ),
          )}
        </View>

        {error !== null ? (
          <View testID="quiz-error" accessible accessibilityRole="alert">
            <Texto tono="error">{error}</Texto>
          </View>
        ) : null}

        {respondida && !hojaAbierta ? (
          <Boton
            testID="quiz-ver-explicacion"
            titulo={TEXTO_VER_EXPLICACION}
            variante="texto"
            icono="document-text-outline"
            accessibilityHint="Vuelve a mostrar si acertaste y la explicación"
            onPress={() => setCerradaEn(null)}
          />
        ) : null}
      </View>

      {respondida ? (
        <HojaRetroalimentacion
          testID="quiz-retroalimentacion"
          visible={hojaAbierta}
          esCorrecta={elegida === correcta}
          opciones={opciones}
          indiceCorrecta={correcta}
          retroalimentacion={retroalimentacion}
          fuente={fuente}
          reducirMovimiento={reducirMovimiento}
          onContinuar={() => {
            setCerradaEn(numero);
            setCelebradoEn(numero);
          }}
        >
          {efecto}
          {insignias.length > 0 ? (
            <AvisoLogros
              testID="desafio-insignias"
              aviso={{ sello: false, insignias: [...insignias] }}
              celebrar={celebradoEn !== numero}
              reducirMovimiento={reducirMovimiento}
            />
          ) : null}
        </HojaRetroalimentacion>
      ) : null}
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  raiz: { paddingHorizontal: 0, paddingVertical: 0 },
  avance: { gap: espaciado.sm },
  cuerpo: { padding: espaciado.md, gap: espaciado.md },
  opciones: { gap: espaciado.sm },
  descartada: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.sm,
    padding: espaciado.md,
    borderRadius: radio.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colores.pendiente,
  },
  tachado: { textDecorationLine: 'line-through' },
  flexible: { flex: 1 },
});
