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
import { responderDesafio } from '@/datos/repoDesafios';
import { registrarRonda } from '@/datos/repoRondas';
import { normalizarCodigo } from '@/dominio/codigos';
import {
  NOMBRE_DIFICULTAD,
  pistaDesafio,
  type PreguntaBanco,
  type PreguntaQuiz,
} from '@/dominio/quiz';
import {
  agendarRepaso,
  ajustarCantidadRonda,
  CANTIDADES_RONDA,
  CODIGO_DESAFIO_OFICIAL,
  codigosFallados,
  CONFIG_MODOS,
  iniciarRonda,
  maximoPreguntasRonda,
  MODOS_RONDA,
  puedeUsarBinoculares,
  puedeUsarPista,
  responderRonda,
  resumirRonda,
  seguirComoPractica,
  siguientePregunta,
  usarBinoculares,
  usarPista,
  type EfectoRespuesta,
  type EstadoRonda,
  type ModoRonda,
  type Plumas,
} from '@/dominio/ronda';
import { cargarBancoQuiz } from '@/quiz/bancoEmpaquetado';
import { textoEstacionQuiz } from '@/quiz/configuracion';
import { recientesParaQuiz, registrarPreguntasVistas } from '@/quiz/historial';
import { espaciado } from '@/tema';
import {
  BarraComodines,
  ContadorComodines,
  Boton,
  EfectoRonda,
  Cargando,
  MarcadorRonda,
  MensajeError,
  Pantalla,
  vibrar,
  VistaConfigurarQuiz,
  VistaFinRonda,
  VistaPreguntaQuiz,
  type OpcionSelector,
} from '@/ui';

export const MENSAJE_FALLO_GUARDAR = 'No pudimos guardar tu respuesta. Intenta de nuevo.';
export const MENSAJE_FALLO_RONDA =
  'No pudimos guardar el resultado de la ronda. Vuelve a jugarla para completar la estación.';
const MENSAJE_NO_REGISTRADA =
  'No pudimos registrar tu respuesta. Vuelve a la estación y abre el desafío otra vez.';
const MENSAJE_SIN_DESAFIO = 'Esta estación no tiene un desafío disponible.';
const MENSAJE_SIN_VISITA = 'Visita esta estación para responder su desafío.';
const TEXTO_VOLVER_ESTACION = 'Volver a la estación';

export const NOTA_RONDA_NUEVA =
  'Supera la ronda sin quedarte sin gotas para completar la estación y ganar plumas. Responder mal ' +
  'resta una gota; tres aciertos seguidos (corriente) te devuelven una.';
export const NOTA_RONDA_SUPERADA =
  'Ya superaste esta estación. Vuelve a jugar para ganar más plumas: no cambia lo que ya completaste.';

type Carga =
  | { tipo: 'cargando' }
  | { tipo: 'error' }
  // Código inexistente o estación sin desafío (EST-08).
  | { tipo: 'inexistente' }
  // Estación que existe pero aún no se visita (RN02).
  | { tipo: 'sin_visita' }
  | {
      tipo: 'listo';
      desafio: DesafioEstacion;
      estacion: DetalleEstacion;
      /** Preguntas del banco de esta estación (vacío si el banco empaquetado no es válido). */
      banco: PreguntaBanco[];
    };

type Fase =
  | { tipo: 'configurar' }
  | {
      tipo: 'jugando';
      vuelta: number;
      ronda: EstadoRonda;
      elegida: number | null;
      efecto: EfectoRespuesta | null;
      /** Insignias ganadas con la respuesta al desafío oficial. */
      insignias: string[];
    }
  | {
      tipo: 'fin';
      ronda: EstadoRonda;
      clase: 'superada' | 'sin_gotas' | 'practica';
      plumas: Plumas;
      plumasAntes: number;
      completadaAhora: boolean;
      insignias: string[];
      error: string | null;
    };

/** Pista del guía de la pregunta: la del desafío oficial de la estación o la de la pregunta del banco. */
function pistaDePregunta(pregunta: PreguntaQuiz, codigoEstacion: string): string | null {
  if (pregunta.codigo === CODIGO_DESAFIO_OFICIAL) return pistaDesafio(codigoEstacion);
  return pregunta.pista.trim().length > 0 ? pregunta.pista : null;
}

/** «DESAFÍO · ESTACIÓN 03». */
export function tituloDesafio(orden: number): string {
  return `DESAFÍO · ESTACIÓN ${String(orden).padStart(2, '0')}`;
}

function preguntaOficial(desafio: DesafioEstacion, estacion: DetalleEstacion): PreguntaQuiz {
  return {
    codigo: CODIGO_DESAFIO_OFICIAL,
    estacion: desafio.codigo_estacion,
    enunciado: desafio.enunciado,
    opciones: desafio.opciones.map((o) => o.texto),
    correcta: desafio.opciones.findIndex((o) => o.id_opcion === desafio.id_opcion_correcta),
    retroalimentacion: desafio.retroalimentacion,
    fuente: `Contenido de la estación ${estacion.orden}`,
    pista: pistaDesafio(desafio.codigo_estacion) ?? '',
  };
}

/**
 * Desafío de la estación como ronda de juego («Travesía del Biobío», 19/12/2026; HU08, CU-07). El visitante
 * elige modo (gotas y nivel de partida) y cantidad (5–20). La pregunta 1 es el desafío oficial: se guarda con
 * su evento (responderDesafio, RN05). Las demás salen del banco de la estación con curva adaptativa. La
 * estación queda completada solo al SUPERAR una ronda (decisión del usuario del 19/12/2026, que reemplaza a
 * RN03): el resultado se guarda con registrarRonda, que otorga las insignias que correspondan.
 */
export default function Desafio() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { db, sesion, dependencias } = useDatos();
  const router = useRouter();
  const [carga, setCarga] = useState<Carga>({ tipo: 'cargando' });
  const [modo, setModo] = useState<ModoRonda>('explorador');
  const [cantidadElegida, setCantidadElegida] = useState<number>(CANTIDADES_RONDA[0]);
  const [fase, setFase] = useState<Fase>({ tipo: 'configurar' });
  const [superada, setSuperada] = useState(false);
  const [mejoresPlumas, setMejoresPlumas] = useState(0);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const vueltas = useRef(0);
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
        const banco = resultado.valido
          ? resultado.banco.preguntas.filter((p) => p.estacion === desafio.codigo_estacion)
          : [];
        return { tipo: 'listo', desafio, estacion, banco };
      }
      const codigo = normalizarCodigo(id);
      const estados = await estadoEstaciones(db, sesion);
      const sinSello = estados.some((e) => e.codigo === codigo && e.estado === 'pendiente');
      return { tipo: sinSello ? 'sin_visita' : 'inexistente' };
    };
    resolver().then(
      (nueva) => {
        if (!activo) return;
        if (nueva.tipo === 'listo') {
          setSuperada(nueva.desafio.ronda_superada);
          setMejoresPlumas(nueva.desafio.plumas);
        }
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
  const estacionQuiz = {
    codigo: desafio.codigo_estacion,
    orden: estacion.orden,
    nombre: estacion.nombre,
  };
  const maximo = maximoPreguntasRonda(banco);
  const cantidad = ajustarCantidadRonda(cantidadElegida, maximo);
  const resumen = `${CONFIG_MODOS[modo].nombre} · ${cantidad} preguntas`;
  const recientes = recientesParaQuiz(banco, cantidad);

  const comenzar = () => {
    vueltas.current += 1;
    setError(null);
    setFase({
      tipo: 'jugando',
      vuelta: vueltas.current,
      ronda: iniciarRonda(preguntaOficial(desafio, estacion), modo, cantidad),
      elegida: null,
      efecto: null,
      insignias: [],
    });
  };

  /** Guarda el resultado (superada o sin gotas) y muestra el final. */
  const terminar = (ronda: EstadoRonda) => {
    registrarPreguntasVistas(ronda.usadas);
    const r = resumirRonda(ronda);
    if (ronda.practica) {
      setFase({
        tipo: 'fin',
        ronda,
        clase: 'practica',
        plumas: 0,
        plumasAntes: mejoresPlumas,
        completadaAhora: false,
        insignias: [],
        error: null,
      });
      return;
    }
    const base = {
      tipo: 'fin' as const,
      ronda,
      clase: r.superada ? ('superada' as const) : ('sin_gotas' as const),
      plumas: r.plumas,
      plumasAntes: mejoresPlumas,
    };
    registrarRonda(
      db,
      {
        codigo_estacion: desafio.codigo_estacion,
        modo: ronda.modo,
        cantidad,
        aciertos: r.aciertos,
        errores: r.errores,
        gotas_restantes: r.gotasRestantes,
        plumas: r.plumas,
        superada: r.superada,
        mejor_racha: r.mejorRacha,
        falladas: codigosFallados(ronda),
      },
      dependencias,
    ).then(
      (resultado) => {
        if (resultado.estado !== 'registrada') {
          setFase({ ...base, completadaAhora: false, insignias: [], error: MENSAJE_FALLO_RONDA });
          return;
        }
        if (r.superada) {
          setSuperada(true);
          vibrar('acierto');
        }
        setMejoresPlumas(resultado.mejoresPlumas);
        setFase({
          ...base,
          completadaAhora: resultado.completadaAhora,
          insignias: resultado.insigniasNuevas.map((i) => i.nombre),
          error: null,
        });
      },
      () => setFase({ ...base, completadaAhora: false, insignias: [], error: MENSAJE_FALLO_RONDA }),
    );
  };

  if (fase.tipo === 'jugando') {
    const { ronda } = fase;
    const pregunta = ronda.pregunta;
    const esOficial = pregunta.codigo === CODIGO_DESAFIO_OFICIAL;

    /**
     * Vibración de la respuesta: la «ola» si la corriente devuelve una gota; si no, acierto o error.
     * `responderRonda` es pura, así que se puede consultar aquí sin cambiar el estado.
     */
    const vibrarRespuesta = (indice: number) => {
      const { efecto } = responderRonda(fase.ronda, indice);
      vibrar(efecto.gotaPorCorriente ? 'corriente' : efecto.correcta ? 'acierto' : 'error');
    };

    const aplicar = (indice: number, insignias: string[]) => {
      setFase((actual) => {
        if (actual.tipo !== 'jugando' || actual.elegida !== null) return actual;
        const { estado, efecto } = responderRonda(actual.ronda, indice);
        const original = banco.find((p) => p.codigo === actual.ronda.pregunta.codigo) ?? null;
        const conRepaso = efecto.correcta ? estado : agendarRepaso(estado, original);
        return { ...actual, ronda: conRepaso, elegida: indice, efecto, insignias };
      });
    };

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
            vibrarRespuesta(indice);
            aplicar(
              indice,
              respuesta.insigniasNuevas.map((i) => i.nombre),
            );
          },
          () => setError(MENSAJE_FALLO_GUARDAR),
        )
        .finally(() => {
          enCurso.current = false;
          setGuardando(false);
        });
    };

    /** Aplica un comodín a la pregunta actual (solo antes de responder). */
    const usarComodin = (cambio: (r: EstadoRonda) => EstadoRonda) =>
      setFase((actual) =>
        actual.tipo === 'jugando' && actual.elegida === null
          ? { ...actual, ronda: cambio(actual.ronda) }
          : actual,
      );
    const pista = pistaDePregunta(pregunta, desafio.codigo_estacion);
    const respondida = fase.elegida !== null;

    const etiqueta = esOficial
      ? 'Desafío de la estación'
      : `${pregunta.repaso ? 'Repaso · ' : ''}${textoEstacionQuiz(estacionQuiz)}${
          pregunta.nivel ? ` · ${NOMBRE_DIFICULTAD[pregunta.nivel]}` : ''
        }`;

    return (
      <VistaPreguntaQuiz
        // Una vista por vuelta: entre preguntas sigue montada (ver VistaPreguntaQuiz).
        key={fase.vuelta}
        testID="pantalla-desafio"
        encabezado={encabezado}
        numero={ronda.numero}
        total={ronda.cantidad}
        etiqueta={etiqueta}
        enunciado={pregunta.enunciado}
        opciones={pregunta.opciones}
        correcta={pregunta.correcta}
        elegida={fase.elegida}
        retroalimentacion={pregunta.retroalimentacion}
        fuente={pregunta.fuente}
        insignias={fase.insignias}
        guardando={esOficial && guardando}
        error={esOficial ? error : null}
        marcador={
          <MarcadorRonda
            medias={ronda.medias}
            mediasMaximas={ronda.mediasMaximas}
            racha={ronda.racha}
            practica={ronda.practica}
          />
        }
        efecto={fase.efecto ? <EfectoRonda efecto={fase.efecto} ronda={ronda} /> : null}
        descartadas={ronda.descartadas}
        compacta
        contador={
          CONFIG_MODOS[ronda.modo].comodines > 0 && !ronda.practica ? (
            <ContadorComodines comodines={ronda.comodines} />
          ) : undefined
        }
        ayuda={
          <BarraComodines
            comodines={ronda.comodines}
            conComodines={CONFIG_MODOS[ronda.modo].comodines > 0 && !ronda.practica}
            puedeBinoculares={!respondida && puedeUsarBinoculares(ronda)}
            puedePista={!respondida && puedeUsarPista(ronda, pista)}
            pista={ronda.pistaVisible ? pista : null}
            respondida={respondida}
            onBinoculares={() => usarComodin((r) => usarBinoculares(r))}
            onPista={() => usarComodin((r) => usarPista(r, pista))}
          />
        }
        onElegir={(indice) => {
          if (ronda.descartadas.includes(indice)) return;
          if (esOficial) elegirOficial(indice);
          else {
            // Pregunta del banco: no se guarda; solo cuenta para la ronda.
            vibrarRespuesta(indice);
            aplicar(indice, []);
          }
        }}
        onSiguiente={() => {
          if (ronda.final !== null) {
            terminar(ronda);
            return;
          }
          const siguiente = siguientePregunta(ronda, banco, { recientes });
          if (siguiente === null) {
            // Fin de las preguntas: con gotas se supera; en práctica, termina la práctica.
            terminar(ronda.practica ? ronda : { ...ronda, final: 'superada' });
            return;
          }
          setFase({ ...fase, ronda: siguiente, elegida: null, efecto: null, insignias: [] });
        }}
        onVolver={volver}
      />
    );
  }

  if (fase.tipo === 'fin') {
    const { ronda } = fase;
    return (
      <VistaFinRonda
        testID="pantalla-desafio"
        encabezado={encabezado}
        tipo={fase.clase}
        plumas={fase.plumas}
        mejoresPlumasAntes={fase.plumasAntes}
        aciertos={ronda.aciertos}
        total={ronda.aciertos + ronda.errores}
        mejorRacha={ronda.mejorRacha}
        resumen={resumen}
        completadaAhora={fase.completadaAhora}
        insignias={fase.insignias}
        aprendido={ronda.falladas.map((p) => ({
          enunciado: p.enunciado,
          correcta: p.opciones[p.correcta],
        }))}
        error={fase.error}
        onJugarOtraVez={comenzar}
        onSeguirPractica={() => {
          const enPractica = seguirComoPractica(ronda);
          const siguiente = siguientePregunta(enPractica, banco, { recientes });
          if (siguiente === null) {
            terminar(enPractica);
            return;
          }
          vueltas.current += 1;
          setFase({
            tipo: 'jugando',
            vuelta: vueltas.current,
            ronda: siguiente,
            elegida: null,
            efecto: null,
            insignias: [],
          });
        }}
        onCambiarOpciones={() => setFase({ tipo: 'configurar' })}
        onVolver={volver}
      />
    );
  }

  const modos: OpcionSelector<string>[] = MODOS_RONDA.map((m) => ({
    valor: m,
    texto: CONFIG_MODOS[m].nombre,
    detalle: CONFIG_MODOS[m].descripcion,
  }));
  const cantidades: OpcionSelector<number>[] = CANTIDADES_RONDA.map((c) => ({
    valor: c,
    texto: String(c),
    deshabilitada: c > maximo,
  }));

  return (
    <VistaConfigurarQuiz
      testID="pantalla-desafio"
      encabezado={encabezado}
      intro={`${textoEstacionQuiz(estacionQuiz)}. Elige tu modo y cuántas preguntas responder.${
        mejoresPlumas > 0 ? ` Tu mejor marca: ${mejoresPlumas} de 3 plumas.` : ''
      }`}
      nota={superada ? NOTA_RONDA_SUPERADA : NOTA_RONDA_NUEVA}
      alcance={desafio.codigo_estacion}
      onAlcance={() => undefined}
      tituloDificultad="Modo"
      disposicionDificultad="lista"
      dificultades={modos}
      dificultad={modo}
      onDificultad={(valor) => setModo(valor as ModoRonda)}
      cantidades={cantidades}
      cantidad={cantidad}
      onCantidad={setCantidadElegida}
      disponibles={maximo}
      minimo={1}
      onComenzar={comenzar}
      onVolver={volver}
    />
  );
}

const estilos = StyleSheet.create({
  centrado: { justifyContent: 'center', gap: espaciado.md },
});
