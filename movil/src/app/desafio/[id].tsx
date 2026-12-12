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
import { responderDesafio } from '@/datos/repoDesafios';
import { espaciado } from '@/tema';
import {
  Boton,
  Cargando,
  MensajeError,
  Pantalla,
  vibrar,
  VistaDesafio,
  type ResultadoVista,
} from '@/ui';

const MENSAJE_FALLO_GUARDAR = 'No pudimos guardar tu respuesta. Intenta de nuevo.';
const MENSAJE_NO_REGISTRADA =
  'No pudimos registrar tu respuesta. Vuelve a la estación y abre el desafío otra vez.';
const MENSAJE_SIN_DESAFIO = 'Esta estación no tiene un desafío disponible.';
const MENSAJE_SIN_VISITA = 'Visita esta estación para responder su desafío.';

type Carga =
  | { tipo: 'cargando' }
  | { tipo: 'error' }
  // Código inexistente o estación sin desafío (EST-08).
  | { tipo: 'inexistente' }
  // Estación que existe pero aún no se visita (RN02): no se puede responder su desafío.
  | { tipo: 'sin_visita' }
  | { tipo: 'listo'; desafio: DesafioEstacion; estacion: DetalleEstacion };

/**
 * Desafío (HU08, CU-07, CP-07): el `id` de la ruta es el código de la estación (EST-03). Cada respuesta,
 * también las de práctica, se guarda con su evento (responderDesafio); solo la primera cuenta (RN05).
 * Acertar no es requisito para avanzar (RN03).
 */
export default function Desafio() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { db, sesion, dependencias } = useDatos();
  const router = useRouter();
  const [carga, setCarga] = useState<Carga>({ tipo: 'cargando' });
  const [elegida, setElegida] = useState<number | null>(null);
  const [resultado, setResultado] = useState<ResultadoVista | null>(null);
  const [practica, setPractica] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Evita una segunda respuesta si «Confirmar» se toca dos veces antes de volver a renderizar.
  const enCurso = useRef(false);

  const cargar = useCallback(() => {
    if (sesion === null || !id) return undefined;
    let activo = true;
    const resolver = async (): Promise<Carga> => {
      const [desafio, estacion] = await Promise.all([
        desafioDeEstacion(db, sesion, id),
        detalleEstacion(db, sesion, id),
      ]);
      if (desafio !== null && estacion !== null) return { tipo: 'listo', desafio, estacion };
      // ¿Es una estación real sin sello? Entonces el mensaje es «Visita esta estación…».
      const codigo = normalizarCodigo(id);
      const estados = await estadoEstaciones(db, sesion);
      const sinSello = estados.some((e) => e.codigo === codigo && e.estado === 'pendiente');
      return { tipo: sinSello ? 'sin_visita' : 'inexistente' };
    };
    resolver().then(
      (nueva) => {
        if (!activo) return;
        // Ya respondido en esta sesión: lo que sigue es práctica.
        if (nueva.tipo === 'listo') setPractica(nueva.desafio.respondido);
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
        <Boton titulo="Volver a la estación" variante="texto" icono="arrow-back" onPress={volver} />
      </Pantalla>
    );
  }

  const { desafio, estacion } = carga;

  const confirmar = () => {
    if (elegida === null || enCurso.current) return;
    enCurso.current = true;
    setGuardando(true);
    setError(null);
    responderDesafio(db, { id_desafio: desafio.id_desafio, id_opcion: elegida }, dependencias)
      .then(
        (respuesta) => {
          if (respuesta.estado !== 'registrada') {
            setError(MENSAJE_NO_REGISTRADA);
            return;
          }
          // Ya guardada: vibración distinta para acierto y error (no es la única señal: la hoja lo dice).
          vibrar(respuesta.es_correcta ? 'acierto' : 'error');
          // La etiqueta «Práctica» sale del dato guardado (RN05), no del estado de la pantalla.
          setPractica(!respuesta.es_primer_intento);
          setResultado({
            idElegida: elegida,
            idCorrecta: desafio.id_opcion_correcta,
            esCorrecta: respuesta.es_correcta,
            retroalimentacion: respuesta.retroalimentacion,
            insignias: respuesta.insigniasNuevas.map((insignia) => insignia.nombre),
          });
        },
        () => setError(MENSAJE_FALLO_GUARDAR),
      )
      .finally(() => {
        enCurso.current = false;
        setGuardando(false);
      });
  };

  const intentarDeNuevo = () => {
    // Desde aquí cada respuesta es práctica: solo contó el primer intento (RN05).
    setPractica(true);
    setResultado(null);
    setElegida(null);
    setError(null);
  };

  return (
    <VistaDesafio
      testID="pantalla-desafio"
      numero={estacion.orden}
      nombreEstacion={estacion.nombre}
      enunciado={desafio.enunciado}
      opciones={desafio.opciones.map((o) => ({ id: o.id_opcion, texto: o.texto }))}
      elegida={elegida}
      onElegir={(idOpcion) => {
        setElegida(idOpcion);
        setError(null);
      }}
      resultado={resultado}
      practica={practica}
      guardando={guardando}
      error={error}
      onConfirmar={confirmar}
      onIntentarDeNuevo={intentarDeNuevo}
      onVolver={volver}
    />
  );
}

const estilos = StyleSheet.create({
  centrado: { justifyContent: 'center', gap: espaciado.md },
});
