import { useCallback, useState } from 'react';
import { StyleSheet } from 'react-native';
import { Redirect, useFocusEffect, useRouter } from 'expo-router';

import { pasaporteSesion, type PasaporteSesion } from '@/datos/consultas';
import { useDatos } from '@/datos/expo/ProveedorDatos';
import {
  Cargando,
  MensajeError,
  Pantalla,
  tieneSello,
  VistaPasaporte,
  type SelloVista,
} from '@/ui';

type Carga =
  { tipo: 'cargando' } | { tipo: 'error' } | { tipo: 'listo'; pasaporte: PasaporteSesion };

/** Pasa los sellos de la capa de datos a lo que muestra la vista. */
function aSellosVista(pasaporte: PasaporteSesion): SelloVista[] {
  return pasaporte.sellos.map((s) => ({
    numero: s.orden,
    codigo: s.codigo,
    nombre: s.nombre,
    estado: s.estado,
  }));
}

/** Pasaporte (HU09, CU-09): avance y sellos de la sesión. */
export default function Pasaporte() {
  const { db, sesion } = useDatos();
  const router = useRouter();
  const [carga, setCarga] = useState<Carga>({ tipo: 'cargando' });
  // Sello sin obtener que se tocó: muestra el aviso «Escanea el código de esta estación».
  const [pendiente, setPendiente] = useState<SelloVista | null>(null);

  // Lee el pasaporte. Devuelve la limpieza: descarta una lectura que llega tarde y cierra el aviso (al
  // salir de la pestaña ya no aplica).
  const cargar = useCallback(() => {
    if (sesion === null) return undefined;
    let activo = true;
    pasaporteSesion(db, sesion).then(
      (pasaporte) => {
        if (activo) setCarga({ tipo: 'listo', pasaporte });
      },
      () => {
        if (activo) setCarga({ tipo: 'error' });
      },
    );
    return () => {
      activo = false;
      setPendiente(null);
    };
  }, [db, sesion]);

  // Las pestañas quedan montadas: se relee al volver a la pestaña para que aparezca un sello nuevo. Mientras
  // relee se mantiene lo último mostrado (sin parpadeo de «Cargando»).
  useFocusEffect(cargar);

  if (sesion === null) return <Redirect href="/bienvenida" />;

  if (carga.tipo === 'cargando') {
    return (
      <Pantalla testID="pantalla-pasaporte" contenidoStyle={estilos.centrado}>
        <Cargando texto="Cargando tu pasaporte…" />
      </Pantalla>
    );
  }
  if (carga.tipo === 'error') {
    return (
      <Pantalla testID="pantalla-pasaporte" contenidoStyle={estilos.centrado}>
        <MensajeError
          mensaje="No pudimos mostrar tu pasaporte. Intenta de nuevo."
          onReintentar={() => {
            setCarga({ tipo: 'cargando' });
            cargar();
          }}
        />
      </Pantalla>
    );
  }

  const alTocar = (sello: SelloVista) => {
    if (!tieneSello(sello.estado)) {
      // Una estación sin sello no se abre (RN02): se explica cómo obtenerlo, como en el mapa.
      setPendiente(sello);
      return;
    }
    setPendiente(null);
    router.push(`/estacion/${sello.codigo}`);
  };

  return (
    <VistaPasaporte
      testID="pantalla-pasaporte"
      sellos={aSellosVista(carga.pasaporte)}
      avance={carga.pasaporte.avance}
      pendiente={pendiente}
      onTocarSello={alTocar}
      onEscanear={() => {
        setPendiente(null);
        router.push('/escanear');
      }}
      onCerrarAviso={() => setPendiente(null)}
    />
  );
}

const estilos = StyleSheet.create({
  centrado: { justifyContent: 'center' },
});
