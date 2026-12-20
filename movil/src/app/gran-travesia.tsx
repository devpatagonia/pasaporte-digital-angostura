import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import { Redirect, useRouter } from 'expo-router';

import { estadoEstaciones, type EstadoEstacion } from '@/datos/consultas';
import { useDatos } from '@/datos/expo/ProveedorDatos';
import {
  estadoGranTravesiaSesion,
  preguntasFalladasSesion,
  registrarGranTravesia,
  type EstadoGranTravesia,
} from '@/datos/repoGranTravesia';
import { NOMBRE_DIFICULTAD, type PreguntaBanco } from '@/dominio/quiz';
import {
  agendarRepaso,
  CANTIDAD_GRAN_TRAVESIA,
  codigosFallados,
  CONFIG_MODOS,
  iniciarGranTravesia,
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
  Cargando,
  EfectoRonda,
  MarcadorRonda,
  MensajeError,
  Pantalla,
  vibrar,
  VistaConfigurarQuiz,
  VistaFinRonda,
  VistaPreguntaQuiz,
  type OpcionSelector,
} from '@/ui';

export const TITULO_GRAN_TRAVESIA = 'GRAN TRAVESÍA';
export const TEXTO_LOGRO_GRAN_TRAVESIA = 'Gran Travesía superada: diploma con honores';
export const MENSAJE_FALLO_GRAN_TRAVESIA =
  'No pudimos guardar el resultado de la Gran Travesía. Vuelve a jugarla.';
export const NOTA_GRAN_TRAVESIA =
  `${CANTIDAD_GRAN_TRAVESIA} preguntas de todo el recorrido; primero vuelven las que fallaste antes. ` +
  'Supérala sin quedarte sin gotas para ganar el diploma con honores.';
const TEXTO_VOLVER = 'Volver al Pasaporte';

/** «Supera la ronda de las 7 estaciones para desbloquearla (llevas 4 de 7).» */
export function textoBloqueoGranTravesia(estado: EstadoGranTravesia): string {
  return (
    `Supera la ronda de las ${estado.totalEstaciones} estaciones con desafío para desbloquearla ` +
    `(llevas ${estado.estacionesSuperadas} de ${estado.totalEstaciones}).`
  );
}

type Carga =
  | { tipo: 'cargando' }
  | { tipo: 'error' }
  | {
      tipo: 'listo';
      estado: EstadoGranTravesia;
      estaciones: EstadoEstacion[];
      banco: PreguntaBanco[];
      falladas: ReadonlySet<string>;
    };

type Fase =
  | { tipo: 'configurar' }
  | {
      tipo: 'jugando';
      vuelta: number;
      ronda: EstadoRonda;
      elegida: number | null;
      efecto: EfectoRespuesta | null;
    }
  | {
      tipo: 'fin';
      ronda: EstadoRonda;
      clase: 'superada' | 'sin_gotas' | 'practica';
      plumas: Plumas;
      plumasAntes: number;
      superadaAhora: boolean;
      insignias: string[];
      error: string | null;
    };

/**
 * Gran Travesía (Fase B, 19/12/2026): la ronda final del recorrido. Se desbloquea al superar la ronda de cada
 * estación con desafío. 20 preguntas del banco de todas esas estaciones, repartidas entre ellas y con las
 * falladas antes primero; mismas gotas, curva, corriente, repaso y comodines que la ronda de una estación.
 * Superarla da «Guardián del Biobío» (si la versión la trae) y el diploma con honores. Solo local.
 */
export default function GranTravesia() {
  const { db, sesion, dependencias } = useDatos();
  const router = useRouter();
  const [carga, setCarga] = useState<Carga>({ tipo: 'cargando' });
  const [modo, setModo] = useState<ModoRonda>('explorador');
  const [fase, setFase] = useState<Fase>({ tipo: 'configurar' });
  const vueltas = useRef(0);

  const cargar = useCallback(() => {
    if (sesion === null) return undefined;
    let activo = true;
    const resolver = async (): Promise<Carga> => {
      const [estado, estaciones, falladas] = await Promise.all([
        estadoGranTravesiaSesion(db, sesion),
        estadoEstaciones(db, sesion),
        preguntasFalladasSesion(db, sesion),
      ]);
      const conDesafio = new Set(estaciones.filter((e) => e.tiene_desafio).map((e) => e.codigo));
      const resultado = cargarBancoQuiz();
      const banco = resultado.valido
        ? resultado.banco.preguntas.filter((p) => conDesafio.has(p.estacion))
        : [];
      return { tipo: 'listo', estado, estaciones, banco, falladas: new Set(falladas.keys()) };
    };
    resolver().then(
      (nueva) => {
        if (activo) setCarga(nueva);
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

  const volver = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/pasaporte');
  };
  const encabezado = { titulo: TITULO_GRAN_TRAVESIA, etiquetaVolver: TEXTO_VOLVER };

  if (carga.tipo === 'cargando') {
    return (
      <Pantalla testID="pantalla-gran-travesia" contenidoStyle={estilos.centrado}>
        <Cargando texto="Abriendo la Gran Travesía…" />
      </Pantalla>
    );
  }
  if (carga.tipo === 'error') {
    return (
      <Pantalla testID="pantalla-gran-travesia" contenidoStyle={estilos.centrado}>
        <MensajeError
          mensaje="No pudimos abrir la Gran Travesía. Intenta de nuevo."
          onReintentar={() => {
            setCarga({ tipo: 'cargando' });
            cargar();
          }}
        />
        <Boton titulo={TEXTO_VOLVER} variante="texto" icono="arrow-back" onPress={volver} />
      </Pantalla>
    );
  }

  const { estado, estaciones, banco, falladas } = carga;
  if (!estado.desbloqueada || banco.length === 0) {
    return (
      <Pantalla testID="pantalla-gran-travesia" contenidoStyle={estilos.centrado}>
        <MensajeError mensaje={textoBloqueoGranTravesia(estado)} />
        <Boton titulo={TEXTO_VOLVER} variante="texto" icono="arrow-back" onPress={volver} />
      </Pantalla>
    );
  }

  const recientes = recientesParaQuiz(banco, CANTIDAD_GRAN_TRAVESIA);
  const opcionesEleccion = { recientes, prioridad: falladas, equilibrarEstaciones: true };
  const resumen = `${CONFIG_MODOS[modo].nombre} · Gran Travesía`;

  const comenzar = () => {
    const ronda = iniciarGranTravesia(banco, modo, opcionesEleccion);
    if (ronda === null) return;
    vueltas.current += 1;
    setFase({ tipo: 'jugando', vuelta: vueltas.current, ronda, elegida: null, efecto: null });
  };

  const terminar = (ronda: EstadoRonda) => {
    registrarPreguntasVistas(ronda.usadas);
    const r = resumirRonda(ronda);
    const plumasAntes = estado.mejoresPlumas;
    if (ronda.practica) {
      setFase({
        tipo: 'fin',
        ronda,
        clase: 'practica',
        plumas: 0,
        plumasAntes,
        superadaAhora: false,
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
      plumasAntes,
    };
    registrarGranTravesia(
      db,
      {
        modo: ronda.modo,
        aciertos: r.aciertos,
        errores: r.errores,
        gotas_restantes: r.gotasRestantes,
        mejor_racha: r.mejorRacha,
        plumas: r.plumas,
        superada: r.superada,
        falladas: codigosFallados(ronda),
      },
      dependencias,
    ).then(
      (resultado) => {
        if (resultado.estado !== 'registrada') {
          setFase({
            ...base,
            superadaAhora: false,
            insignias: [],
            error: MENSAJE_FALLO_GRAN_TRAVESIA,
          });
          return;
        }
        if (r.superada) vibrar('insignia');
        setCarga({
          ...carga,
          estado: {
            ...estado,
            superada: estado.superada || r.superada,
            mejoresPlumas: resultado.mejoresPlumas,
          },
        });
        setFase({
          ...base,
          superadaAhora: resultado.superadaAhora,
          insignias: resultado.insigniasNuevas.map((i) => i.nombre),
          error: null,
        });
      },
      () =>
        setFase({
          ...base,
          superadaAhora: false,
          insignias: [],
          error: MENSAJE_FALLO_GRAN_TRAVESIA,
        }),
    );
  };

  if (fase.tipo === 'jugando') {
    const { ronda } = fase;
    const pregunta = ronda.pregunta;
    const respondida = fase.elegida !== null;
    const pista = pregunta.pista.trim().length > 0 ? pregunta.pista : null;
    const estacion = estaciones.find((e) => e.codigo === pregunta.estacion);

    const usarComodin = (cambio: (r: EstadoRonda) => EstadoRonda) =>
      setFase((actual) =>
        actual.tipo === 'jugando' && actual.elegida === null
          ? { ...actual, ronda: cambio(actual.ronda) }
          : actual,
      );

    const elegir = (indice: number) => {
      if (respondida || ronda.descartadas.includes(indice)) return;
      const { efecto: previsto } = responderRonda(ronda, indice);
      vibrar(previsto.gotaPorCorriente ? 'corriente' : previsto.correcta ? 'acierto' : 'error');
      setFase((actual) => {
        if (actual.tipo !== 'jugando' || actual.elegida !== null) return actual;
        const { estado: nuevo, efecto } = responderRonda(actual.ronda, indice);
        const original = banco.find((p) => p.codigo === actual.ronda.pregunta.codigo) ?? null;
        return {
          ...actual,
          ronda: efecto.correcta ? nuevo : agendarRepaso(nuevo, original),
          elegida: indice,
          efecto,
        };
      });
    };

    const etiqueta = `${pregunta.repaso ? 'Repaso · ' : ''}${
      estacion ? textoEstacionQuiz(estacion) : pregunta.estacion
    }${pregunta.nivel ? ` · ${NOMBRE_DIFICULTAD[pregunta.nivel]}` : ''}`;

    return (
      <VistaPreguntaQuiz
        key={fase.vuelta}
        testID="pantalla-gran-travesia"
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
        onElegir={elegir}
        onSiguiente={() => {
          if (ronda.final !== null) {
            terminar(ronda);
            return;
          }
          const siguiente = siguientePregunta(ronda, banco, opcionesEleccion);
          if (siguiente === null) {
            terminar(ronda.practica ? ronda : { ...ronda, final: 'superada' });
            return;
          }
          setFase({ ...fase, ronda: siguiente, elegida: null, efecto: null });
        }}
        onVolver={volver}
      />
    );
  }

  if (fase.tipo === 'fin') {
    const { ronda } = fase;
    return (
      <VistaFinRonda
        testID="pantalla-gran-travesia"
        encabezado={encabezado}
        tipo={fase.clase}
        plumas={fase.plumas}
        mejoresPlumasAntes={fase.plumasAntes}
        aciertos={ronda.aciertos}
        total={ronda.aciertos + ronda.errores}
        mejorRacha={ronda.mejorRacha}
        resumen={resumen}
        completadaAhora={fase.superadaAhora}
        textoLogro={TEXTO_LOGRO_GRAN_TRAVESIA}
        textoVolver={TEXTO_VOLVER}
        insignias={fase.insignias}
        aprendido={ronda.falladas.map((p) => ({
          enunciado: p.enunciado,
          correcta: p.opciones[p.correcta],
        }))}
        error={fase.error}
        onVerDiploma={
          fase.clase === 'superada' && fase.error === null
            ? () => router.push('/diploma')
            : undefined
        }
        onJugarOtraVez={comenzar}
        onSeguirPractica={() => {
          const enPractica = seguirComoPractica(ronda);
          const siguiente = siguientePregunta(enPractica, banco, opcionesEleccion);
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
  const cantidad = Math.min(CANTIDAD_GRAN_TRAVESIA, banco.length);

  return (
    <VistaConfigurarQuiz
      testID="pantalla-gran-travesia"
      encabezado={encabezado}
      intro={`La ronda final del recorrido. Elige tu modo.${
        estado.mejoresPlumas > 0 ? ` Tu mejor marca: ${estado.mejoresPlumas} de 3 plumas.` : ''
      }`}
      nota={NOTA_GRAN_TRAVESIA}
      alcance="todas"
      onAlcance={() => undefined}
      tituloDificultad="Modo"
      disposicionDificultad="lista"
      dificultades={modos}
      dificultad={modo}
      onDificultad={(valor) => setModo(valor as ModoRonda)}
      cantidades={[{ valor: cantidad, texto: String(cantidad) }]}
      cantidad={cantidad}
      onCantidad={() => undefined}
      disponibles={banco.length}
      minimo={1}
      onComenzar={comenzar}
      onVolver={volver}
    />
  );
}

const estilos = StyleSheet.create({
  centrado: { justifyContent: 'center', gap: espaciado.md },
});
