import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import { Redirect, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';

import { detalleEstacion, type DetalleEstacion } from '@/datos/consultas';
import { useDatos } from '@/datos/expo/ProveedorDatos';
import { fondoDeEstacion } from '@/datos/fondosEstacion';
import { resolverImagenLocal } from '@/datos/resolverImagen';
import { consumirAviso, consumirMsDesdeLectura, type AvisoEstacion } from '@/estado/avisosEstacion';
import {
  formatearMarcadorRnf02,
  medicionRnf02Habilitada,
  normalizarEtiquetaSerieRnf02,
} from '@/estado/medicionRnf02';
import { espaciado } from '@/tema';
import { guiasDeEstacion } from '@/dominio/guias/todas';
import {
  Cargando,
  MensajeError,
  Pantalla,
  useReducirMovimiento,
  VistaEstacion,
  type DatosImagenVista,
  type DesafioEnEstacion,
} from '@/ui';

function imagenDeEstacion(detalle: DetalleEstacion): DatosImagenVista | null {
  if (detalle.imagen_sha256 === null) return null;
  const resuelta = resolverImagenLocal(detalle.imagen_sha256, detalle.tipo_mime);
  return {
    fuente: resuelta.tipo === 'respaldo' ? null : resuelta.source,
    textoAlternativo: detalle.texto_alternativo ?? '',
    origen: detalle.origen_imagen ?? '',
    licencia: detalle.licencia_imagen ?? '',
  };
}

type Carga =
  | { tipo: 'cargando' }
  | { tipo: 'error' }
  // Pendiente o código inexistente: una estación sin sello no se abre (RN02).
  | { tipo: 'no_disponible' }
  | { tipo: 'listo'; detalle: DetalleEstacion; aviso: AvisoEstacion | null };

/** Estación (HU05, CU-06): contenido de una estación con sello. Una pendiente redirige al Mapa. */
export default function Estacion() {
  const { codigo } = useLocalSearchParams<{ codigo: string }>();
  const { db, sesion } = useDatos();
  const router = useRouter();
  const [carga, setCarga] = useState<Carga>({ tipo: 'cargando' });
  // Se consulta mientras se lee la estación, para que el aviso sepa al montarse si puede animar.
  const reducirMovimiento = useReducirMovimiento();
  // El aviso se consume una sola vez por apertura; el ref lo conserva entre renders y reejecuciones del efecto.
  const aviso = useRef<{ codigo: string; valor: AvisoEstacion | null } | null>(null);

  // Se relee al volver a la pantalla (p. ej. desde el Desafío): así aparece «★ Completada» y «Desafío
  // respondido». Mientras relee se mantiene lo último mostrado (sin parpadeo de «Cargando»).
  const cargar = useCallback(() => {
    if (sesion === null || !codigo) return undefined;
    let activo = true;
    detalleEstacion(db, sesion, codigo).then(
      (detalle) => {
        if (!activo) return;
        if (detalle === null) {
          setCarga({ tipo: 'no_disponible' });
          return;
        }
        if (aviso.current?.codigo !== codigo) {
          aviso.current = { codigo, valor: consumirAviso(codigo) };
        }
        const avisoActual = aviso.current.valor;
        setCarga({ tipo: 'listo', detalle, aviso: avisoActual });
      },
      () => {
        if (activo) setCarga({ tipo: 'error' });
      },
    );
    return () => {
      activo = false;
    };
  }, [db, sesion, codigo]);
  useFocusEffect(cargar);

  // El aviso («¡Sello obtenido!», insignias) vale solo mientras la pantalla está a la vista: al salir (p. ej.
  // al Desafío) se descarta, y al volver ya no se muestra.
  const descartarAviso = useCallback(() => {
    if (aviso.current !== null) aviso.current = { ...aviso.current, valor: null };
    setCarga((actual) => (actual.tipo === 'listo' ? { ...actual, aviso: null } : actual));
  }, []);
  useFocusEffect(useCallback(() => descartarAviso, [descartarAviso]));

  // RNF02: ms entre la lectura del código y la estación ya visible (__DEV__ o EXPO_PUBLIC_MEDIR_RNF02=1).
  // Expo reemplaza EXPO_PUBLIC_* al empaquetar; debe leerse con esta forma literal.
  const visible = carga.tipo === 'listo';
  useEffect(() => {
    if (
      !medicionRnf02Habilitada(__DEV__, process.env.EXPO_PUBLIC_MEDIR_RNF02) ||
      !visible ||
      !codigo
    ) {
      return;
    }
    const ms = consumirMsDesdeLectura(codigo, Date.now());
    if (ms !== null) {
      const serie = normalizarEtiquetaSerieRnf02(process.env.EXPO_PUBLIC_SERIE_RNF02);
      console.log(formatearMarcadorRnf02(codigo, ms, serie));
    }
  }, [visible, codigo]);

  if (sesion === null) return <Redirect href="/bienvenida" />;
  if (carga.tipo === 'no_disponible') return <Redirect href="/mapa" />;

  // Botón visible para volver aunque se haya entrado directo (07_diseno_ui.md §7).
  const volver = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/mapa');
  };

  if (carga.tipo === 'cargando') {
    return (
      <Pantalla testID="pantalla-estacion" contenidoStyle={estilos.centrado}>
        <Cargando texto="Abriendo la estación…" />
      </Pantalla>
    );
  }
  if (carga.tipo === 'error') {
    return (
      <Pantalla testID="pantalla-estacion" contenidoStyle={estilos.centrado}>
        <MensajeError
          mensaje="No pudimos abrir la estación. Intenta de nuevo."
          onReintentar={() => {
            setCarga({ tipo: 'cargando' });
            cargar();
          }}
        />
      </Pantalla>
    );
  }

  const { detalle } = carga;
  const desafio: DesafioEnEstacion = !detalle.tiene_desafio
    ? 'sin_desafio'
    : // Completada = ronda superada (19/12/2026): entonces el botón invita a jugar de nuevo.
      detalle.estado === 'completada'
      ? 'respondido'
      : 'por_responder';
  return (
    <VistaEstacion
      testID="pantalla-estacion"
      numero={detalle.orden}
      nombre={detalle.nombre}
      tema={detalle.tema}
      estado={detalle.estado}
      guiada={!detalle.autoguiada}
      texto={detalle.texto}
      fuente={detalle.fuente}
      imagen={imagenDeEstacion(detalle)}
      fondo={fondoDeEstacion(detalle.codigo)}
      especies={detalle.especies.map((e) => ({
        id: e.id_especie,
        nombre: e.nombre_comun,
        cientifico: e.nombre_cientifico,
        grupo: e.grupo,
      }))}
      onAbrirEspecie={(id) => router.push(`/especie/${id}`)}
      desafio={desafio}
      onAbrirDesafio={() => router.push(`/desafio/${detalle.codigo}`)}
      guias={guiasDeLaEstacion(detalle.codigo, router)}
      aviso={carga.aviso}
      onCerrarAviso={descartarAviso}
      reducirMovimiento={reducirMovimiento}
      onAtras={volver}
    />
  );
}

type GuiaEnEstacion = { id: string; titulo: string; indicacion: string; onAbrir: () => void };

/**
 * Guías de consulta que se abren desde una estación: las propias (`dominio/guias/`) y las dos que ya existían, la de
 * aves del embalse (estación 3, fauna local) y la de servicios (estación 7, destino turístico).
 */
function guiasDeLaEstacion(codigo: string, router: ReturnType<typeof useRouter>): GuiaEnEstacion[] {
  const propias = guiasDeEstacion(codigo).map((g) => ({
    id: g.id,
    titulo: g.boton,
    indicacion: g.indicacion,
    onAbrir: () => router.push({ pathname: '/guia-estacion/[id]', params: { id: g.id } }),
  }));
  if (codigo === 'EST-03') {
    return [
      {
        id: 'aves',
        titulo: 'Guía de aves del embalse',
        indicacion: 'Abre la guía con las 100 aves del embalse Angostura, con foto y ficha',
        onAbrir: () => router.push('/guia-aves'),
      },
      ...propias,
    ];
  }
  if (codigo === 'EST-07') {
    return [
      ...propias,
      {
        id: 'servicios',
        titulo: 'Guía de servicios',
        indicacion:
          'Abre la lista de alojamientos, restaurantes, guías y transporte con su teléfono',
        onAbrir: () => router.push('/guia-servicios'),
      },
    ];
  }
  return propias;
}

const estilos = StyleSheet.create({
  centrado: { justifyContent: 'center', gap: espaciado.md },
});
