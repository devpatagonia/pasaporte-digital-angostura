import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, type HostInstance } from 'react-native';
import { Redirect, useRouter } from 'expo-router';

import { coleccionSesion } from '@/datos/coleccion';
import { aciertosPrimerIntento, pasaporteSesion } from '@/datos/consultas';
import { useDatos } from '@/datos/expo/ProveedorDatos';
import { insigniasSesion } from '@/datos/insignias';
import {
  Cargando,
  compartirVistaComoImagen,
  MensajeError,
  Pantalla,
  TITULO_HOJA_COMPARTIR,
  useReducirMovimiento,
  VistaDiploma,
  type DiplomaVista,
  type EstadoCompartirVista,
} from '@/ui';

type Carga = { tipo: 'cargando' } | { tipo: 'error' } | { tipo: 'listo'; diploma: DiplomaVista };

/**
 * Diploma del recorrido (Fase 4b, M2): se abre desde el Pasaporte cuando todas las estaciones están
 * completadas. Solo lee (no escribe en SQLite ni genera eventos) y no usa la red. Sin datos personales
 * (RNF09): no hay nombre ni campo para escribirlo. «Compartir» captura la tarjeta como imagen y abre la
 * hoja de compartir del sistema.
 */
export default function Diploma() {
  const { db, sesion } = useDatos();
  const router = useRouter();
  const reducirMovimiento = useReducirMovimiento();
  const [carga, setCarga] = useState<Carga>({ tipo: 'cargando' });
  const [estadoCompartir, setEstadoCompartir] = useState<EstadoCompartirVista>('libre');
  const tarjeta = useRef<HostInstance>(null);

  const cargar = useCallback(() => {
    if (sesion === null) return undefined;
    let activo = true;
    Promise.all([
      pasaporteSesion(db, sesion),
      insigniasSesion(db, sesion),
      coleccionSesion(db, sesion),
      aciertosPrimerIntento(db, sesion),
    ]).then(
      ([pasaporte, insignias, coleccion, aciertos]) => {
        if (!activo) return;
        setCarga({
          tipo: 'listo',
          diploma: {
            fechaVisita: sesion.creada_en,
            sellos: pasaporte.sellos.map((s) => ({
              numero: s.orden,
              codigo: s.codigo,
              nombre: s.nombre,
              estado: s.estado,
            })),
            insignias: {
              obtenidas: insignias.insignias.filter((i) => i.obtenida).map((i) => i.nombre),
              total: insignias.total,
            },
            especies: coleccion.conteo,
            // Aciertos al primer intento sobre desafíos respondidos (RN05: los reintentos son práctica).
            desafios: { respondidos: aciertos.respondidos, aciertos: aciertos.correctas },
            // Gran Travesía superada (Fase B): diploma con honores.
            conHonores: aciertos.conHonores,
          },
        });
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

  if (carga.tipo === 'cargando') {
    return (
      <Pantalla testID="pantalla-diploma" contenidoStyle={estilos.centrado}>
        <Cargando texto="Preparando tu diploma…" />
      </Pantalla>
    );
  }
  if (carga.tipo === 'error') {
    return (
      <Pantalla testID="pantalla-diploma" contenidoStyle={estilos.centrado}>
        <MensajeError
          mensaje="No pudimos mostrar tu diploma. Intenta de nuevo."
          onReintentar={() => {
            setCarga({ tipo: 'cargando' });
            cargar();
          }}
        />
      </Pantalla>
    );
  }

  const compartir = () => {
    if (estadoCompartir === 'compartiendo') return;
    setEstadoCompartir('compartiendo');
    compartirVistaComoImagen(tarjeta, { titulo: TITULO_HOJA_COMPARTIR }).then((resultado) => {
      setEstadoCompartir(resultado === 'compartido' ? 'libre' : resultado);
    });
  };

  return (
    <VistaDiploma
      testID="pantalla-diploma"
      diploma={carga.diploma}
      estadoCompartir={estadoCompartir}
      onCompartir={compartir}
      onVolver={volver}
      onIrAlPasaporte={() => router.replace('/pasaporte')}
      reducirMovimiento={reducirMovimiento}
      refTarjeta={tarjeta}
    />
  );
}

const estilos = StyleSheet.create({
  centrado: { justifyContent: 'center' },
});
