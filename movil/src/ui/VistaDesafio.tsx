import { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  Platform,
  StyleSheet,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Polygon } from 'react-native-svg';
import {
  colores,
  espaciado,
  grosorBorde,
  radio,
  sombraForma,
  tamanoIcono,
  tipografia,
} from '@/tema';
import { AvisoLogros } from './AvisoLogros';
import { Boton } from './Boton';
import { BotonCircular } from './BotonCircular';
import { BotonHex } from './BotonHex';
import { Hexagono } from './Hexagono';
import { letraOpcion, OpcionDesafio, type EstadoOpcion } from './OpcionDesafio';
import { Pantalla } from './Pantalla';
import { Texto } from './Texto';
import { Titulo } from './Titulo';

export type OpcionVista = { id: number; texto: string };

/** Resultado de la respuesta recién confirmada (ya guardada en SQLite). */
export type ResultadoVista = {
  idElegida: number;
  idCorrecta: number;
  esCorrecta: boolean;
  /** Explicación del contenido; se muestra siempre, acierte o no (HU08). */
  retroalimentacion: string;
  /** Nombres de las insignias ganadas con esta respuesta. */
  insignias: string[];
};

export type PropsVistaDesafio = {
  /** Orden de la estación (1..8) → «DESAFÍO · ESTACIÓN 03». */
  numero: number;
  /** Nombre de la estación, sobre la pregunta. */
  nombreEstacion: string;
  enunciado: string;
  /** En el orden del contenido; la letra sale de la posición (A, B, C…). */
  opciones: OpcionVista[];
  /** Opción marcada antes de confirmar (null = ninguna: «Confirmar» deshabilitado). */
  elegida: number | null;
  onElegir: (id: number) => void;
  /** null mientras no se confirma. */
  resultado: ResultadoVista | null;
  /** El desafío ya se había respondido: esta vez es práctica (RN05). */
  practica: boolean;
  /** Guardando la respuesta: «Confirmar» muestra que trabaja y no se puede repetir. */
  guardando: boolean;
  /** Mensaje si no se pudo guardar (qué pasó y qué hacer); null si no hay. */
  error: string | null;
  onConfirmar: () => void;
  onIntentarDeNuevo: () => void;
  onVolver: () => void;
  testID?: string;
};

export const TEXTO_PRACTICA = 'Práctica: solo cuenta tu primer intento';
export const TEXTO_CORRECTO = '¡Correcto!';
export const TEXTO_INCORRECTO = 'No era esa';

/** «DESAFÍO · ESTACIÓN 03». */
export function tituloDesafio(numero: number): string {
  // Espacios sin corte: el «·» viaja con «ESTACIÓN» y el número con ella; nunca queda «DESAFÍO ·» ni el número solo.
  return `DESAFÍO · ESTACIÓN ${String(numero).padStart(2, '0')}`;
}

function estadoDeOpcion(
  id: number,
  elegida: number | null,
  resultado: ResultadoVista | null,
): EstadoOpcion {
  if (resultado === null) return id === elegida ? 'elegida' : 'normal';
  if (id === resultado.idCorrecta) return 'correcta';
  if (id === resultado.idElegida) return 'incorrecta';
  return 'normal';
}

// Alto de las puntas superior e inferior de la tarjeta hexagonal de la pregunta.
const PUNTA_TARJETA = espaciado.lg;

/** Hexágono ancho (puntas arriba y abajo) que ocupa `ancho` × `alto`, bajado `desplazamientoY`. */
function puntosTarjeta(ancho: number, alto: number, desplazamientoY = 0) {
  return [
    [0, PUNTA_TARJETA],
    [ancho / 2, 0],
    [ancho, PUNTA_TARJETA],
    [ancho, alto - PUNTA_TARJETA],
    [ancho / 2, alto],
    [0, alto - PUNTA_TARJETA],
  ]
    .map(([x, y]) => `${x},${y + desplazamientoY}`)
    .join(' ');
}

/**
 * Pregunta en una tarjeta hexagonal blanca que crece con el texto: la forma se dibuja detrás, a la medida
 * del contenido, con borde fino y sombra de forma (como `Hexagono`).
 */
function TarjetaPregunta({
  nombreEstacion,
  enunciado,
}: {
  nombreEstacion: string;
  enunciado: string;
}) {
  const [medida, setMedida] = useState({ ancho: 0, alto: 0 });
  const alMedir = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setMedida({ ancho: width, alto: height });
  };
  const altoForma = medida.alto - sombraForma.desplazamiento;
  const dibujable = medida.ancho > 0 && altoForma > 2 * PUNTA_TARJETA;
  return (
    <View testID="desafio-pregunta" onLayout={alMedir} style={estilos.tarjeta}>
      {dibujable ? (
        <Svg
          width={medida.ancho}
          height={medida.alto}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        >
          <Polygon
            points={puntosTarjeta(medida.ancho, altoForma, sombraForma.desplazamiento)}
            fill={colores.sombra}
            fillOpacity={sombraForma.opacidad}
          />
          <Polygon
            testID="desafio-pregunta-forma"
            points={puntosTarjeta(medida.ancho, altoForma)}
            fill={colores.fondo}
            stroke={colores.borde}
            strokeWidth={grosorBorde.fino}
            strokeLinejoin="round"
          />
        </Svg>
      ) : null}
      <Texto variante="etiqueta" tono="suave" centrado>
        {nombreEstacion}
      </Texto>
      <Titulo centrado style={tipografia.subtitulo}>
        {enunciado}
      </Titulo>
    </View>
  );
}

/** Retroalimentación tras confirmar: ícono + titular, la correcta (si falló) y la explicación. */
function Retroalimentacion({
  resultado,
  opciones,
}: {
  resultado: ResultadoVista;
  opciones: OpcionVista[];
}) {
  const indiceCorrecta = opciones.findIndex((o) => o.id === resultado.idCorrecta);
  const titular = resultado.esCorrecta ? TEXTO_CORRECTO : TEXTO_INCORRECTO;
  const correcta =
    !resultado.esCorrecta && indiceCorrecta >= 0
      ? `La respuesta correcta es la ${letraOpcion(indiceCorrecta + 1)}: ${opciones[indiceCorrecta].texto}.`
      : null;
  const anuncio = [titular, correcta, resultado.retroalimentacion].filter(Boolean).join(' ');

  // Android lo lee por la región viva; iOS no la tiene, así que solo ahí se anuncia explícitamente (si no,
  // TalkBack lo leería dos veces).
  useEffect(() => {
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(anuncio);
  }, [anuncio]);

  return (
    <View
      testID="desafio-resultado"
      accessible
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      accessibilityLabel={anuncio}
      style={[
        estilos.resultado,
        { borderColor: resultado.esCorrecta ? colores.completada : colores.error },
      ]}
    >
      <View style={estilos.filaResultado}>
        <Hexagono tamano="pequeno" relleno={resultado.esCorrecta ? 'completada' : 'error'}>
          <Ionicons
            name={resultado.esCorrecta ? 'checkmark' : 'close'}
            size={tamanoIcono.normal}
            color={resultado.esCorrecta ? colores.texto : colores.primarioTexto}
            accessible={false}
          />
        </Hexagono>
        <Titulo display="pequeno" encabezado={false} style={estilos.flexible}>
          {titular}
        </Titulo>
      </View>
      {correcta !== null ? <Texto variante="subtitulo">{correcta}</Texto> : null}
      <Texto>{resultado.retroalimentacion}</Texto>
    </View>
  );
}

/**
 * Desafío (09): encabezado naranja con texto oscuro, pregunta en tarjeta hexagonal, opciones con letra en
 * hexágono y «Confirmar» al pie. Tras confirmar marca la correcta y la elegida, muestra «¡Correcto!» o «No
 * era esa» con la explicación y deja practicar otra vez; nunca bloquea el avance (RN03).
 */
export function VistaDesafio({
  numero,
  nombreEstacion,
  enunciado,
  opciones,
  elegida,
  onElegir,
  resultado,
  practica,
  guardando,
  error,
  onConfirmar,
  onIntentarDeNuevo,
  onVolver,
  testID,
}: PropsVistaDesafio) {
  const confirmado = resultado !== null;

  const pie = confirmado ? (
    <BotonHex
      testID="desafio-volver"
      titulo="Volver a la estación"
      icono="arrow-back"
      onPress={onVolver}
    />
  ) : (
    <BotonHex
      testID="desafio-confirmar"
      titulo="Confirmar"
      icono="checkmark"
      deshabilitado={elegida === null}
      cargando={guardando}
      accessibilityHint={elegida === null ? 'Primero elige una respuesta' : undefined}
      onPress={onConfirmar}
    />
  );

  return (
    <Pantalla testID={testID} contenidoStyle={estilos.raiz} pie={pie}>
      <View testID="desafio-encabezado" style={estilos.encabezado}>
        <BotonCircular icono="arrow-back" etiqueta="Volver a la estación" onPress={onVolver} />
        <Titulo
          display="pequeno"
          accessibilityLabel={`Desafío, estación ${numero}`}
          style={estilos.flexible}
        >
          {tituloDesafio(numero)}
        </Titulo>
      </View>

      <TarjetaPregunta nombreEstacion={nombreEstacion} enunciado={enunciado} />

      <View style={estilos.cuerpo}>
        {practica ? (
          <View testID="desafio-practica" accessible style={estilos.practica}>
            <Ionicons
              name="refresh"
              size={tamanoIcono.normal}
              color={colores.primario}
              accessible={false}
            />
            <Texto style={estilos.flexible}>{TEXTO_PRACTICA}</Texto>
          </View>
        ) : null}

        {!confirmado ? <Texto tono="suave">Elige una respuesta y toca «Confirmar».</Texto> : null}

        <View testID="desafio-opciones" accessibilityRole="radiogroup" style={estilos.opciones}>
          {opciones.map((opcion, indice) => (
            <OpcionDesafio
              key={opcion.id}
              testID={`opcion-${letraOpcion(indice + 1)}`}
              letra={letraOpcion(indice + 1)}
              texto={opcion.texto}
              estado={estadoDeOpcion(opcion.id, elegida, resultado)}
              bloqueada={confirmado || guardando}
              onPress={() => onElegir(opcion.id)}
            />
          ))}
        </View>

        {error !== null ? (
          <View
            testID="desafio-error"
            accessible
            accessibilityRole="alert"
            accessibilityLiveRegion="assertive"
            style={estilos.error}
          >
            <Ionicons
              name="alert-circle"
              size={tamanoIcono.normal}
              color={colores.error}
              accessible={false}
            />
            <Texto tono="error" style={estilos.flexible}>
              {error}
            </Texto>
          </View>
        ) : null}

        {resultado !== null ? (
          <>
            <Retroalimentacion resultado={resultado} opciones={opciones} />
            <AvisoLogros
              testID="desafio-insignias"
              aviso={{ sello: false, insignias: resultado.insignias }}
            />
            <Boton
              testID="desafio-reintentar"
              titulo="Intentar de nuevo"
              variante="secundario"
              icono="refresh"
              accessibilityHint="Practica otra vez; solo cuenta tu primer intento"
              onPress={onIntentarDeNuevo}
            />
          </>
        ) : null}
      </View>
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  raiz: { paddingHorizontal: 0, paddingVertical: 0 },
  // Banda naranja con texto OSCURO (7,37:1); nunca blanco sobre naranja. El espacio de abajo lo cubre en
  // parte la tarjeta de la pregunta, que sube sobre la banda.
  encabezado: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.md,
    paddingHorizontal: espaciado.md,
    paddingTop: espaciado.md,
    paddingBottom: espaciado.xxl,
    backgroundColor: colores.acento,
  },
  tarjeta: {
    marginTop: -espaciado.xl,
    marginHorizontal: espaciado.md,
    gap: espaciado.sm,
    paddingHorizontal: espaciado.lg,
    paddingTop: PUNTA_TARJETA + espaciado.sm,
    paddingBottom: PUNTA_TARJETA + espaciado.sm + sombraForma.desplazamiento,
  },
  cuerpo: { padding: espaciado.md, gap: espaciado.md },
  practica: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.sm,
    padding: espaciado.md,
    borderRadius: radio.md,
    borderWidth: grosorBorde.fino,
    borderColor: colores.primario,
    backgroundColor: colores.superficie,
  },
  opciones: { gap: espaciado.sm },
  error: { flexDirection: 'row', alignItems: 'center', gap: espaciado.sm },
  resultado: {
    gap: espaciado.sm,
    padding: espaciado.md,
    borderRadius: radio.lg,
    borderWidth: grosorBorde.grueso,
    backgroundColor: colores.fondo,
  },
  filaResultado: { flexDirection: 'row', alignItems: 'center', gap: espaciado.md },
  flexible: { flex: 1 },
});
