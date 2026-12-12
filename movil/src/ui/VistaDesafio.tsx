import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colores, espaciado, grosorBorde, radio, tamanoIcono } from '@/tema';
import { AvisoLogros } from './AvisoLogros';
import { Boton } from './Boton';
import { BotonCircular } from './BotonCircular';
import { BotonHex } from './BotonHex';
import { letraOpcion, OpcionDesafio, type EstadoOpcion } from './OpcionDesafio';
import { HojaRetroalimentacion, TEXTO_VER_EXPLICACION } from './HojaRetroalimentacion';
import { Pantalla } from './Pantalla';
import { TarjetaPregunta } from './TarjetaPregunta';
import { Texto } from './Texto';
import { Titulo } from './Titulo';
import { useReducirMovimiento } from './useReducirMovimiento';

export { TEXTO_CORRECTO, TEXTO_INCORRECTO } from './RetroalimentacionRespuesta';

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
export const TEXTO_INTENTAR_DE_NUEVO = 'Intentar de nuevo';
export const PISTA_INTENTAR_DE_NUEVO = 'Practica otra vez; solo cuenta tu primer intento';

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

/**
 * Desafío (09): encabezado naranja con texto oscuro, pregunta en tarjeta hexagonal, opciones con letra en
 * hexágono y «Confirmar» al pie. Tras confirmar marca la correcta y la elegida y sube la hoja inferior
 * (`HojaRetroalimentacion`) con «¡Correcto!» o «No es la correcta», la explicación y las insignias
 * ganadas; se cierra solo con «Continuar» (o atrás en Android) o «Intentar de nuevo». Cerrada, las
 * opciones siguen marcadas y «Ver la explicación» la vuelve a abrir. Nunca bloquea el avance (RN03): «Volver
 * a la estación» queda al pie. La respuesta ya se guardó antes de mostrar la hoja (la guarda la pantalla).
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
  // La hoja se abre con cada resultado nuevo y se cierra con «Continuar»: se recuerda qué resultado se
  // cerró (un reintento trae un objeto nuevo y la vuelve a abrir).
  const [cerradoEn, setCerradoEn] = useState<ResultadoVista | null>(null);
  const hojaAbierta = resultado !== null && cerradoEn !== resultado;
  // Las insignias ganadas se celebran solo la primera vez que se abre la hoja de ese resultado: «Ver la
  // explicación» la reabre sin repetir el confeti ni la vibración.
  const [celebradoEn, setCelebradoEn] = useState<ResultadoVista | null>(null);
  const reducirMovimiento = useReducirMovimiento();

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

      <TarjetaPregunta etiqueta={nombreEstacion} enunciado={enunciado} />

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

        {resultado !== null && !hojaAbierta ? (
          <View style={estilos.acciones}>
            <Boton
              testID="desafio-ver-explicacion"
              titulo={TEXTO_VER_EXPLICACION}
              variante="texto"
              icono="document-text-outline"
              accessibilityHint="Vuelve a mostrar si acertaste y la explicación"
              onPress={() => setCerradoEn(null)}
            />
            <Boton
              testID="desafio-reintentar"
              titulo={TEXTO_INTENTAR_DE_NUEVO}
              variante="secundario"
              icono="refresh"
              accessibilityHint={PISTA_INTENTAR_DE_NUEVO}
              onPress={onIntentarDeNuevo}
            />
          </View>
        ) : null}
      </View>

      {resultado !== null ? (
        <HojaRetroalimentacion
          visible={hojaAbierta}
          esCorrecta={resultado.esCorrecta}
          opciones={opciones.map((o) => o.texto)}
          indiceCorrecta={opciones.findIndex((o) => o.id === resultado.idCorrecta)}
          retroalimentacion={resultado.retroalimentacion}
          reducirMovimiento={reducirMovimiento}
          onContinuar={() => {
            setCerradoEn(resultado);
            setCelebradoEn(resultado);
          }}
          accionSecundaria={{
            testID: 'desafio-hoja-reintentar',
            titulo: TEXTO_INTENTAR_DE_NUEVO,
            icono: 'refresh',
            accessibilityHint: PISTA_INTENTAR_DE_NUEVO,
            onPress: onIntentarDeNuevo,
          }}
        >
          {resultado.insignias.length > 0 ? (
            <AvisoLogros
              testID="desafio-insignias"
              aviso={{ sello: false, insignias: resultado.insignias }}
              celebrar={celebradoEn !== resultado}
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
  acciones: { gap: espaciado.sm },
  error: { flexDirection: 'row', alignItems: 'center', gap: espaciado.sm },
  flexible: { flex: 1 },
});
