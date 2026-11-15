import { useCallback, useState } from 'react';
import { StyleSheet } from 'react-native';
import { Redirect, useFocusEffect, useRouter } from 'expo-router';

import { coleccionSesion, type ColeccionSesion, type EspecieColeccion } from '@/datos/coleccion';
import { useDatos } from '@/datos/expo/ProveedorDatos';
import { Cargando, MensajeError, Pantalla, VistaColeccion, type EspecieVista } from '@/ui';

type Carga =
  { tipo: 'cargando' } | { tipo: 'error' } | { tipo: 'listo'; coleccion: ColeccionSesion };

/**
 * Pasa la colección de la capa de datos a lo que muestra la vista. `numero` (el «Especie N» del lector
 * de pantalla) es la posición desde 1 en la colección completa, en el orden de `coleccionSesion` (primera
 * estación donde aparece y luego id): no depende del id interno de SQLite, que cambia al recargar otra
 * versión, ni del filtro elegido. Una especie por descubrir solo lleva grupo y su primera estación.
 */
function aEspeciesVista(especies: EspecieColeccion[]): EspecieVista[] {
  return especies.map((e, i) =>
    e.descubierta
      ? {
          id: e.id_especie,
          numero: i + 1,
          grupo: e.grupo,
          descubierta: true,
          nombre: e.nombre_comun,
          cientifico: e.nombre_cientifico,
        }
      : {
          id: e.id_especie,
          numero: i + 1,
          grupo: e.grupo,
          descubierta: false,
          estacion: e.estaciones[0]?.orden ?? null,
        },
  );
}

/** Colección de especies (HU06, CU-08, CP-06). */
export default function Coleccion() {
  const { db, sesion } = useDatos();
  const router = useRouter();
  const [carga, setCarga] = useState<Carga>({ tipo: 'cargando' });

  // Lee la colección completa (el filtro se aplica en la vista). Devuelve la limpieza: descarta una
  // lectura que llega tarde.
  const cargar = useCallback(() => {
    if (sesion === null) return undefined;
    let activo = true;
    coleccionSesion(db, sesion).then(
      (coleccion) => {
        if (activo) setCarga({ tipo: 'listo', coleccion });
      },
      () => {
        if (activo) setCarga({ tipo: 'error' });
      },
    );
    return () => {
      activo = false;
    };
  }, [db, sesion]);

  // Las pestañas quedan montadas: se relee al volver a la pestaña para que aparezcan las especies recién
  // descubiertas. Mientras relee se mantiene lo último mostrado (sin parpadeo de «Cargando»).
  useFocusEffect(cargar);

  if (sesion === null) return <Redirect href="/bienvenida" />;

  if (carga.tipo === 'cargando') {
    return (
      <Pantalla testID="pantalla-coleccion" contenidoStyle={estilos.centrado}>
        <Cargando texto="Cargando tu colección…" />
      </Pantalla>
    );
  }
  if (carga.tipo === 'error') {
    return (
      <Pantalla testID="pantalla-coleccion" contenidoStyle={estilos.centrado}>
        <MensajeError
          mensaje="No pudimos mostrar tu colección. Intenta de nuevo."
          onReintentar={() => {
            setCarga({ tipo: 'cargando' });
            cargar();
          }}
        />
      </Pantalla>
    );
  }

  const { especies, conteo, porGrupo } = carga.coleccion;
  return (
    <VistaColeccion
      testID="pantalla-coleccion"
      especies={aEspeciesVista(especies)}
      conteo={conteo}
      porGrupo={porGrupo}
      onEscanear={() => router.push('/escanear')}
    />
  );
}

const estilos = StyleSheet.create({
  centrado: { justifyContent: 'center' },
});
