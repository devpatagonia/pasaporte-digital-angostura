import { useCallback, useState } from 'react';
import { StyleSheet } from 'react-native';
import { Redirect, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';

import { fichaEspecie, type FichaEspecie as DatosFicha } from '@/datos/coleccion';
import { useDatos } from '@/datos/expo/ProveedorDatos';
import { resolverImagenLocal } from '@/datos/resolverImagen';
import { espaciado } from '@/tema';
import {
  Boton,
  Cargando,
  EstadoVacio,
  MensajeError,
  Pantalla,
  VistaFichaEspecie,
  type DatosImagenVista,
  type FichaVista,
} from '@/ui';

type Carga =
  | { tipo: 'cargando' }
  | { tipo: 'error' }
  // Id no numérico, inexistente o de otra versión del recorrido (RN01).
  | { tipo: 'inexistente' }
  | { tipo: 'listo'; ficha: FichaVista };

/** Id de la ruta como entero positivo; cualquier otra cosa («abc», «3.5», «») no es una especie. */
function leerId(id: string | string[] | undefined): number | null {
  if (typeof id !== 'string' || !/^\d+$/.test(id)) return null;
  const numero = Number(id);
  return Number.isSafeInteger(numero) ? numero : null;
}

/**
 * Pasa la ficha de la capa de datos a lo que muestra la vista. Una especie por descubrir solo lleva su
 * primera estación: ni nombre ni grupo.
 */
function aFichaVista(ficha: DatosFicha): FichaVista {
  if (!ficha.descubierta) {
    return { tipo: 'por_descubrir', estacion: ficha.estaciones[0]?.orden ?? null };
  }
  let imagen: DatosImagenVista | null = null;
  if (ficha.imagen_sha256 !== null) {
    const resuelta = resolverImagenLocal(ficha.imagen_sha256, ficha.tipo_mime);
    imagen = {
      fuente: resuelta.tipo === 'respaldo' ? null : resuelta.source,
      textoAlternativo: ficha.texto_alternativo ?? '',
      origen: ficha.origen_imagen ?? '',
      licencia: ficha.licencia_imagen ?? '',
    };
  }
  return {
    tipo: 'descubierta',
    grupo: ficha.grupo,
    nombre: ficha.nombre_comun,
    cientifico: ficha.nombre_cientifico,
    descripcion: ficha.descripcion,
    estadoConservacion: ficha.estado_conservacion,
    habitat: ficha.lugar_observacion,
    estaciones: ficha.estaciones.map(({ orden, nombre }) => ({ orden, nombre })),
    imagen,
  };
}

/** Ficha de especie (HU07). Se abre desde la Colección o desde una Estación. */
export default function Especie() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { db, sesion } = useDatos();
  const router = useRouter();
  const [carga, setCarga] = useState<Carga>({ tipo: 'cargando' });
  const idEspecie = leerId(id);

  // Se relee al volver (p. ej. de Escanear, si la especie estaba por descubrir). Mientras relee se
  // mantiene lo último mostrado (sin parpadeo de «Cargando»).
  const cargar = useCallback(() => {
    if (sesion === null) return undefined;
    if (idEspecie === null) {
      setCarga({ tipo: 'inexistente' });
      return undefined;
    }
    let activo = true;
    fichaEspecie(db, sesion, idEspecie).then(
      (ficha) => {
        if (!activo) return;
        setCarga(
          ficha === null ? { tipo: 'inexistente' } : { tipo: 'listo', ficha: aFichaVista(ficha) },
        );
      },
      () => {
        if (activo) setCarga({ tipo: 'error' });
      },
    );
    return () => {
      activo = false;
    };
  }, [db, sesion, idEspecie]);
  useFocusEffect(cargar);

  if (sesion === null) return <Redirect href="/bienvenida" />;

  // Vuelve a la pantalla de origen (Colección o Estación); si se entró directo, a la Colección.
  const volver = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/coleccion');
  };

  if (carga.tipo === 'cargando') {
    return (
      <Pantalla testID="pantalla-especie" contenidoStyle={estilos.centrado}>
        <Cargando texto="Abriendo la ficha…" />
      </Pantalla>
    );
  }
  if (carga.tipo === 'error') {
    return (
      <Pantalla testID="pantalla-especie" contenidoStyle={estilos.centrado}>
        <MensajeError
          mensaje="No pudimos abrir la ficha. Intenta de nuevo."
          onReintentar={() => {
            setCarga({ tipo: 'cargando' });
            cargar();
          }}
        />
        <Boton titulo="Volver" variante="texto" icono="arrow-back" onPress={volver} />
      </Pantalla>
    );
  }
  if (carga.tipo === 'inexistente') {
    return (
      <Pantalla testID="pantalla-especie" contenidoStyle={estilos.centrado}>
        <EstadoVacio
          testID="especie-inexistente"
          icono="search-outline"
          titulo="No encontramos esa especie"
          mensaje="Puede que el enlace no corresponda a este recorrido."
          accion={{ titulo: 'Volver', icono: 'arrow-back', onPress: volver }}
        />
      </Pantalla>
    );
  }

  return (
    <VistaFichaEspecie
      testID="pantalla-especie"
      ficha={carga.ficha}
      onAtras={volver}
      onEscanear={() => router.push('/escanear')}
    />
  );
}

const estilos = StyleSheet.create({
  centrado: { justifyContent: 'center', gap: espaciado.md },
});
