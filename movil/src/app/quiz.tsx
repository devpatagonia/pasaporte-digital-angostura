import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import { Redirect, useRouter } from 'expo-router';

import { estadoRecorrido } from '@/datos/consultas';
import { useDatos } from '@/datos/expo/ProveedorDatos';
import {
  ALCANCE_TODAS,
  armarQuiz,
  CANTIDADES_QUIZ,
  DIFICULTADES,
  NOMBRE_DIFICULTAD,
  preguntasDisponibles,
  textoPuntaje,
  type BancoPreguntas,
  type Dificultad,
  type PreguntaQuiz,
} from '@/dominio/quiz';
import { cargarBancoQuiz } from '@/quiz/bancoEmpaquetado';
import {
  ajustarCantidad,
  CANTIDAD_INICIAL,
  MENSAJE_BANCO_INVALIDO,
  MINIMO_PREGUNTAS,
  TEXTO_TODO_EL_RECORRIDO,
  textoEstacionQuiz,
  textoPreguntasAlcance,
  type EstacionQuiz,
} from '@/quiz/configuracion';
import { recientesParaQuiz, registrarPreguntasVistas } from '@/quiz/historial';
import { espaciado } from '@/tema';
import {
  Boton,
  Cargando,
  MensajeError,
  Pantalla,
  VistaConfigurarQuiz,
  VistaPreguntaQuiz,
  VistaResultadoQuiz,
  type OpcionSelector,
} from '@/ui';

const MENSAJE_FALLO_ESTACIONES = 'No pudimos abrir el quiz. Intenta de nuevo.';

type Carga =
  | { tipo: 'cargando' }
  | { tipo: 'error' }
  | { tipo: 'banco_invalido' }
  | { tipo: 'listo'; estaciones: EstacionQuiz[]; banco: BancoPreguntas };

type Fase =
  | { tipo: 'configurar' }
  | {
      tipo: 'jugando';
      /** Distingue cada quiz, para montar una vista nueva por pregunta (desplazamiento y foco al inicio). */
      ronda: number;
      preguntas: PreguntaQuiz[];
      indice: number;
      elegida: number | null;
      correctas: number;
    }
  | { tipo: 'resultado'; correctas: number; total: number };

/**
 * Quiz de práctica (ampliación del 12/12/2026): modo aparte del desafío de cada estación. No da sellos, no
 * cuenta para «Completada» (RN03) ni es primer intento de nada (RN05), no otorga insignias, no escribe en
 * SQLite ni genera eventos, y funciona sin conexión. Solo lee las estaciones de la versión de la sesión
 * (para el selector) y el banco empaquetado. Las preguntas vistas quedan en un historial en memoria.
 * Al salir y volver empieza de nuevo en Configurar.
 */
export default function Quiz() {
  const { db, sesion } = useDatos();
  const router = useRouter();
  const [carga, setCarga] = useState<Carga>({ tipo: 'cargando' });
  const [alcance, setAlcance] = useState<string>(ALCANCE_TODAS);
  const [dificultad, setDificultad] = useState<Dificultad>('facil');
  const [cantidadElegida, setCantidadElegida] = useState<number>(CANTIDAD_INICIAL);
  const [fase, setFase] = useState<Fase>({ tipo: 'configurar' });
  const rondas = useRef(0);

  const cargar = useCallback(() => {
    if (sesion === null) return undefined;
    let activo = true;
    estadoRecorrido(db, sesion).then(
      ({ estaciones }) => {
        if (!activo) return;
        const lista = estaciones.map((e) => ({
          codigo: e.codigo,
          orden: e.orden,
          nombre: e.nombre,
        }));
        const resultado = cargarBancoQuiz(lista.map((e) => e.codigo));
        setCarga(
          resultado.valido
            ? { tipo: 'listo', estaciones: lista, banco: resultado.banco }
            : { tipo: 'banco_invalido' },
        );
      },
      () => {
        if (activo) setCarga({ tipo: 'error' });
      },
    );
    return () => {
      activo = false;
    };
  }, [db, sesion]);

  useEffect(cargar, [cargar]);

  if (sesion === null) return <Redirect href="/bienvenida" />;

  const volverPasaporte = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/pasaporte');
  };

  if (carga.tipo === 'cargando') {
    return (
      <Pantalla testID="pantalla-quiz" contenidoStyle={estilos.centrado}>
        <Cargando texto="Preparando el quiz…" />
      </Pantalla>
    );
  }
  if (carga.tipo === 'error' || carga.tipo === 'banco_invalido') {
    const invalido = carga.tipo === 'banco_invalido';
    return (
      <Pantalla testID="pantalla-quiz" contenidoStyle={estilos.centrado}>
        <MensajeError
          mensaje={invalido ? MENSAJE_BANCO_INVALIDO : MENSAJE_FALLO_ESTACIONES}
          onReintentar={
            invalido
              ? undefined
              : () => {
                  setCarga({ tipo: 'cargando' });
                  cargar();
                }
          }
        />
        <Boton
          testID="quiz-error-volver"
          titulo="Volver al pasaporte"
          variante="texto"
          icono="arrow-back"
          onPress={volverPasaporte}
        />
      </Pantalla>
    );
  }

  const { estaciones, banco } = carga;
  const totalDe = (a: string, d: Dificultad) => preguntasDisponibles(banco, a, d).length;
  const disponibles = totalDe(alcance, dificultad);
  const cantidad = ajustarCantidad(cantidadElegida, disponibles);
  const estacionPorCodigo = new Map(estaciones.map((e) => [e.codigo, e]));
  const nombreAlcance =
    alcance === ALCANCE_TODAS
      ? TEXTO_TODO_EL_RECORRIDO
      : (() => {
          const estacion = estacionPorCodigo.get(alcance);
          return estacion ? textoEstacionQuiz(estacion) : alcance;
        })();

  const comenzar = () => {
    const candidatas = preguntasDisponibles(banco, alcance, dificultad);
    if (candidatas.length < MINIMO_PREGUNTAS) return;
    const preguntas = armarQuiz(candidatas, cantidad, {
      recientes: recientesParaQuiz(candidatas, cantidad),
    });
    rondas.current += 1;
    setFase({
      tipo: 'jugando',
      ronda: rondas.current,
      preguntas,
      indice: 0,
      elegida: null,
      correctas: 0,
    });
  };

  if (fase.tipo === 'jugando') {
    const pregunta = fase.preguntas[fase.indice];
    const estacion = estacionPorCodigo.get(pregunta.estacion);
    return (
      <VistaPreguntaQuiz
        // Una vista por ronda: entre preguntas sigue montada (ver VistaPreguntaQuiz).
        key={fase.ronda}
        testID="pantalla-quiz"
        numero={fase.indice + 1}
        total={fase.preguntas.length}
        etiqueta={estacion ? textoEstacionQuiz(estacion) : pregunta.estacion}
        enunciado={pregunta.enunciado}
        opciones={pregunta.opciones}
        correcta={pregunta.correcta}
        elegida={fase.elegida}
        retroalimentacion={pregunta.retroalimentacion}
        fuente={pregunta.fuente}
        onElegir={(indice) =>
          // Una sola respuesta por pregunta, aunque se toque dos veces antes de volver a dibujar.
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
          )
        }
        onSiguiente={() => {
          if (fase.indice + 1 < fase.preguntas.length) {
            setFase({ ...fase, indice: fase.indice + 1, elegida: null });
            return;
          }
          registrarPreguntasVistas(fase.preguntas.map((p) => p.codigo));
          setFase({
            tipo: 'resultado',
            correctas: fase.correctas,
            total: fase.preguntas.length,
          });
        }}
        onVolver={volverPasaporte}
      />
    );
  }

  if (fase.tipo === 'resultado') {
    return (
      <VistaResultadoQuiz
        testID="pantalla-quiz"
        puntaje={textoPuntaje(fase.correctas, fase.total)}
        correctas={fase.correctas}
        total={fase.total}
        resumen={`${nombreAlcance} · ${NOMBRE_DIFICULTAD[dificultad]}`}
        onJugarOtraVez={comenzar}
        onCambiarOpciones={() => setFase({ tipo: 'configurar' })}
        onVolverPasaporte={volverPasaporte}
      />
    );
  }

  const alcances: OpcionSelector<string>[] = [
    {
      valor: ALCANCE_TODAS,
      texto: TEXTO_TODO_EL_RECORRIDO,
      detalle: textoPreguntasAlcance(totalDe(ALCANCE_TODAS, dificultad)),
    },
    ...estaciones.map((e) => ({
      valor: e.codigo,
      texto: textoEstacionQuiz(e),
      detalle: textoPreguntasAlcance(totalDe(e.codigo, dificultad)),
    })),
  ];
  const dificultades: OpcionSelector<string>[] = DIFICULTADES.map((d) => ({
    valor: d,
    texto: NOMBRE_DIFICULTAD[d],
  }));
  const cantidades: OpcionSelector<number>[] = CANTIDADES_QUIZ.map((c) => ({
    valor: c,
    texto: String(c),
    deshabilitada: c > disponibles,
  }));

  return (
    <VistaConfigurarQuiz
      testID="pantalla-quiz"
      alcances={alcances}
      alcance={alcance}
      onAlcance={(valor) => {
        setAlcance(valor);
        setCantidadElegida(ajustarCantidad(cantidad, totalDe(valor, dificultad)));
      }}
      dificultades={dificultades}
      dificultad={dificultad}
      onDificultad={(valor) => {
        const nueva = valor as Dificultad;
        setDificultad(nueva);
        setCantidadElegida(ajustarCantidad(cantidad, totalDe(alcance, nueva)));
      }}
      cantidades={cantidades}
      cantidad={cantidad}
      onCantidad={setCantidadElegida}
      disponibles={disponibles}
      minimo={MINIMO_PREGUNTAS}
      onComenzar={comenzar}
      onVolver={volverPasaporte}
    />
  );
}

const estilos = StyleSheet.create({
  centrado: { justifyContent: 'center', gap: espaciado.md },
});
