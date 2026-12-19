import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';

import {
  desafioDeEstacion,
  detalleEstacion,
  estadoEstaciones,
  type DesafioEstacion,
  type DetalleEstacion,
} from '@/datos/consultas';
import { useDatos } from '@/datos/expo/ProveedorDatos';
import { normalizarCodigo } from '@/dominio/codigos';
import {
  armarQuiz,
  DIFICULTADES,
  NOMBRE_DIFICULTAD,
  preguntasDisponibles,
  textoPuntaje,
  type BancoPreguntas,
  type Dificultad,
  type PreguntaQuiz,
} from '@/dominio/quiz';
import { responderDesafio } from '@/datos/repoDesafios';
import { cargarBancoQuiz } from '@/quiz/bancoEmpaquetado';
import {
  ajustarCantidadDesafio,
  CANTIDADES_DESAFIO,
  CANTIDAD_INICIAL_DESAFIO,
  textoEstacionQuiz,
  totalDesafio,
} from '@/quiz/configuracion';
import { recientesParaQuiz, registrarPreguntasVistas } from '@/quiz/historial';
import { espaciado } from '@/tema';
import {
  Boton,
  Cargando,
  MensajeError,
  Pantalla,
  vibrar,
  VistaConfigurarQuiz,
  VistaPreguntaQuiz,
  VistaResultadoQuiz,
  type OpcionSelector,
} from '@/ui';

export const MENSAJE_FALLO_GUARDAR = 'No pudimos guardar tu respuesta. Intenta de nuevo.';
const MENSAJE_NO_REGISTRADA =
  'No pudimos registrar tu respuesta. Vuelve a la estación y abre el desafío otra vez.';
const MENSAJE_SIN_DESAFIO = 'Esta estación no tiene un desafío disponible.';
const MENSAJE_SIN_VISITA = 'Visita esta estación para responder su desafío.';
const TEXTO_VOLVER_ESTACION = 'Volver a la estación';
/** Código interno de la pregunta oficial dentro de la ronda (las del banco son PRG-xxx). */
const CODIGO_DESAFIO = 'DESAFIO';

export const NOTA_DESAFIO_NUEVO =
  'La primera pregunta es el desafío de la estación: al responderla, la estación queda completada. ' +
  'Acertar no es requisito.';
export const NOTA_DESAFIO_PRACTICA =
  'Ya respondiste el desafío de esta estación: lo que respondas ahora es práctica y no cambia tu avance.';
export const NOTA_RESULTADO_DESAFIO =
  'Del desafío de la estación cuenta solo tu primera respuesta; las demás preguntas son práctica.';

type Carga =
  | { tipo: 'cargando' }
  | { tipo: 'error' }
  // Código inexistente o estación sin desafío (EST-08).
  | { tipo: 'inexistente' }
  // Estación que existe pero aún no se visita (RN02): no se puede responder su desafío.
  | { tipo: 'sin_visita' }
  | {
      tipo: 'listo';
      desafio: DesafioEstacion;
      estacion: DetalleEstacion;
      /** null si el banco empaquetado no es válido: se juega solo el desafío oficial. */
      banco: BancoPreguntas | null;
    };

type Fase =
  | { tipo: 'configurar' }
  | {
      tipo: 'jugando';
      ronda: number;
      preguntas: PreguntaQuiz[];
      indice: number;
      elegida: number | null;
      correctas: number;
      insignias: string[];
    }
  | { tipo: 'resultado'; correctas: number; total: number };

/** «DESAFÍO · ESTACIÓN 03». */
export function tituloDesafio(orden: number): string {
  return `DESAFÍO · ESTACIÓN ${String(orden).padStart(2, '0')}`;
}

/** El desafío oficial como pregunta del quiz; sus opciones conservan el orden del contenido. */
function preguntaOficial(desafio: DesafioEstacion, estacion: DetalleEstacion): PreguntaQuiz {
  return {
    codigo: CODIGO_DESAFIO,
    estacion: desafio.codigo_estacion,
    enunciado: desafio.enunciado,
    opciones: desafio.opciones.map((o) => o.texto),
    correcta: desafio.opciones.findIndex((o) => o.id_opcion === desafio.id_opcion_correcta),
    retroalimentacion: desafio.retroalimentacion,
    fuente: `Contenido de la estación ${estacion.orden}`,
  };
}

/**
 * Desafío de la estación (HU08, CU-07, CP-07), unificado con el quiz (19/12/2026): el visitante elige la
 * dificultad y cuántas preguntas responder. La primera pregunta es siempre el desafío oficial de la estación:
 * se guarda con su evento (responderDesafio), completa la estación (RN03) y solo su primera respuesta cuenta
 * (RN05; «Jugar otra vez» la repite como práctica). Las demás salen del banco de esa estación y dificultad:
 * son práctica, no escriben en SQLite ni generan eventos. Acertar nunca es requisito para avanzar.
 */
export default function Desafio() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { db, sesion, dependencias } = useDatos();
  const router = useRouter();
  const [carga, setCarga] = useState<Carga>({ tipo: 'cargando' });
  const [dificultad, setDificultad] = useState<Dificultad>('facil');
  const [cantidadElegida, setCantidadElegida] = useState<number>(CANTIDAD_INICIAL_DESAFIO);
  const [fase, setFase] = useState<Fase>({ tipo: 'configurar' });
  const [yaRespondido, setYaRespondido] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rondas = useRef(0);
  // Evita una segunda respuesta si una opción se toca dos veces antes de volver a dibujar.
  const enCurso = useRef(false);

  const cargar = useCallback(() => {
    if (sesion === null || !id) return undefined;
    let activo = true;
    const resolver = async (): Promise<Carga> => {
      const [desafio, estacion] = await Promise.all([
        desafioDeEstacion(db, sesion, id),
        detalleEstacion(db, sesion, id),
      ]);
      if (desafio !== null && estacion !== null) {
        // Se valida el banco completo; luego se filtra por la estación.
        const resultado = cargarBancoQuiz();
        return {
          tipo: 'listo',
          desafio,
          estacion,
          banco: resultado.valido ? resultado.banco : null,
        };
      }
      // ¿Es una estación real sin sello? Entonces el mensaje es «Visita esta estación…».
      const codigo = normalizarCodigo(id);
      const estados = await estadoEstaciones(db, sesion);
      const sinSello = estados.some((e) => e.codigo === codigo && e.estado === 'pendiente');
      return { tipo: sinSello ? 'sin_visita' : 'inexistente' };
    };
    resolver().then(
      (nueva) => {
        if (!activo) return;
        if (nueva.tipo === 'listo') setYaRespondido(nueva.desafio.respondido);
        setCarga(nueva);
      },
      () => {
        if (activo) setCarga({ tipo: 'error' });
      },
    );
    return () => {
      activo = false;
    };
  }, [db, sesion, id]);

  useEffect(cargar, [cargar]);

  if (sesion === null) return <Redirect href="/bienvenida" />;

  const volver = () => {
    if (router.canGoBack()) router.back();
    else if (id) router.replace(`/estacion/${id}`);
    else router.replace('/mapa');
  };

  if (carga.tipo === 'cargando') {
    return (
      <Pantalla testID="pantalla-desafio" contenidoStyle={estilos.centrado}>
        <Cargando texto="Abriendo el desafío…" />
      </Pantalla>
    );
  }
  if (carga.tipo === 'error' || carga.tipo === 'inexistente' || carga.tipo === 'sin_visita') {
    const inexistente = carga.tipo !== 'error';
    return (
      <Pantalla testID="pantalla-desafio" contenidoStyle={estilos.centrado}>
        <MensajeError
          mensaje={
            carga.tipo === 'sin_visita'
              ? MENSAJE_SIN_VISITA
              : inexistente
                ? MENSAJE_SIN_DESAFIO
                : 'No pudimos abrir el desafío. Intenta de nuevo.'
          }
          onReintentar={
            inexistente
              ? undefined
              : () => {
                  setCarga({ tipo: 'cargando' });
                  cargar();
                }
          }
        />
        <Boton
          titulo={TEXTO_VOLVER_ESTACION}
          variante="texto"
          icono="arrow-back"
          onPress={volver}
        />
      </Pantalla>
    );
  }

  const { desafio, estacion, banco } = carga;
  const encabezado = {
    titulo: tituloDesafio(estacion.orden),
    etiquetaVolver: TEXTO_VOLVER_ESTACION,
  };
  const delBanco = (d: Dificultad) =>
    banco === null ? [] : preguntasDisponibles(banco, desafio.codigo_estacion, d);
  const disponibles = totalDesafio(delBanco(dificultad).length);
  const cantidad = ajustarCantidadDesafio(cantidadElegida, disponibles);
  const estacionQuiz = {
    codigo: desafio.codigo_estacion,
    orden: estacion.orden,
    nombre: estacion.nombre,
  };

  const comenzar = () => {
    const candidatas = delBanco(dificultad);
    const extras = armarQuiz(candidatas, cantidad - 1, {
      recientes: recientesParaQuiz(candidatas, cantidad - 1),
    });
    rondas.current += 1;
    setError(null);
    setFase({
      tipo: 'jugando',
      ronda: rondas.current,
      preguntas: [preguntaOficial(desafio, estacion), ...extras],
      indice: 0,
      elegida: null,
      correctas: 0,
      insignias: [],
    });
  };

  if (fase.tipo === 'jugando') {
    const pregunta = fase.preguntas[fase.indice];
    const esOficial = pregunta.codigo === CODIGO_DESAFIO;

    const elegirOficial = (indice: number) => {
      if (fase.elegida !== null || enCurso.current) return;
      enCurso.current = true;
      setGuardando(true);
      setError(null);
      const idOpcion = desafio.opciones[indice].id_opcion;
      responderDesafio(db, { id_desafio: desafio.id_desafio, id_opcion: idOpcion }, dependencias)
        .then(
          (respuesta) => {
            if (respuesta.estado !== 'registrada') {
              setError(MENSAJE_NO_REGISTRADA);
              return;
            }
            // Ya guardada: vibración distinta para acierto y error (la hoja también lo dice con texto).
            vibrar(respuesta.es_correcta ? 'acierto' : 'error');
            setYaRespondido(true);
            setFase((actual) =>
              actual.tipo !== 'jugando' || actual.elegida !== null
                ? actual
                : {
                    ...actual,
                    elegida: indice,
                    correctas: actual.correctas + (respuesta.es_correcta ? 1 : 0),
                    insignias: respuesta.insigniasNuevas.map((i) => i.nombre),
                  },
            );
          },
          () => setError(MENSAJE_FALLO_GUARDAR),
        )
        .finally(() => {
          enCurso.current = false;
          setGuardando(false);
        });
    };

    return (
      <VistaPreguntaQuiz
        // Una vista por ronda: entre preguntas sigue montada (ver VistaPreguntaQuiz).
        key={fase.ronda}
        testID="pantalla-desafio"
        encabezado={encabezado}
        numero={fase.indice + 1}
        total={fase.preguntas.length}
        etiqueta={
          esOficial
            ? fase.ronda > 1 || yaRespondido
              ? 'Desafío de la estación · Práctica'
              : 'Desafío de la estación'
            : textoEstacionQuiz(estacionQuiz)
        }
        enunciado={pregunta.enunciado}
        opciones={pregunta.opciones}
        correcta={pregunta.correcta}
        elegida={fase.elegida}
        retroalimentacion={pregunta.retroalimentacion}
        fuente={pregunta.fuente}
        insignias={esOficial ? fase.insignias : []}
        guardando={esOficial && guardando}
        error={esOficial ? error : null}
        onElegir={(indice) => {
          if (esOficial) {
            elegirOficial(indice);
            return;
          }
          // Pregunta del banco: práctica, sin guardar nada. Una sola respuesta por pregunta.
          setFase((actual) =>
            actual.tipo !== 'jugando' || actual.elegida !== null
              ? actual
              : {
                  ...actual,
                  elegida: indice,
                  correctas:
                    actual.correctas +
                    (indice === actual.preguntas[actual.indice].correcta ? 1 : 0),
                },
          );
        }}
        onSiguiente={() => {
          if (fase.indice + 1 < fase.preguntas.length) {
            setFase({ ...fase, indice: fase.indice + 1, elegida: null, insignias: [] });
            return;
          }
          registrarPreguntasVistas(
            fase.preguntas.filter((p) => p.codigo !== CODIGO_DESAFIO).map((p) => p.codigo),
          );
          setFase({ tipo: 'resultado', correctas: fase.correctas, total: fase.preguntas.length });
        }}
        onVolver={volver}
      />
    );
  }

  if (fase.tipo === 'resultado') {
    return (
      <VistaResultadoQuiz
        testID="pantalla-desafio"
        encabezado={encabezado}
        puntaje={textoPuntaje(fase.correctas, fase.total)}
        correctas={fase.correctas}
        total={fase.total}
        resumen={`${textoEstacionQuiz(estacionQuiz)} · ${NOMBRE_DIFICULTAD[dificultad]}`}
        nota={NOTA_RESULTADO_DESAFIO}
        textoVolver={TEXTO_VOLVER_ESTACION}
        onJugarOtraVez={comenzar}
        onCambiarOpciones={() => setFase({ tipo: 'configurar' })}
        onVolverPasaporte={volver}
      />
    );
  }

  const dificultades: OpcionSelector<string>[] = DIFICULTADES.map((d) => ({
    valor: d,
    texto: NOMBRE_DIFICULTAD[d],
  }));
  const cantidades: OpcionSelector<number>[] = CANTIDADES_DESAFIO.map((c) => ({
    valor: c,
    texto: String(c),
    deshabilitada: c > disponibles,
  }));

  return (
    <VistaConfigurarQuiz
      testID="pantalla-desafio"
      encabezado={encabezado}
      intro={`${textoEstacionQuiz(estacionQuiz)}. Elige la dificultad y cuántas preguntas responder.`}
      nota={yaRespondido ? NOTA_DESAFIO_PRACTICA : NOTA_DESAFIO_NUEVO}
      alcance={desafio.codigo_estacion}
      onAlcance={() => undefined}
      dificultades={dificultades}
      dificultad={dificultad}
      onDificultad={(valor) => {
        const nueva = valor as Dificultad;
        setDificultad(nueva);
        setCantidadElegida(ajustarCantidadDesafio(cantidad, totalDesafio(delBanco(nueva).length)));
      }}
      cantidades={cantidades}
      cantidad={cantidad}
      onCantidad={setCantidadElegida}
      disponibles={disponibles}
      minimo={1}
      onComenzar={comenzar}
      onVolver={volver}
    />
  );
}

const estilos = StyleSheet.create({
  centrado: { justifyContent: 'center', gap: espaciado.md },
});
