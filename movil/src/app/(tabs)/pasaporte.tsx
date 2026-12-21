import { useCallback, useState } from 'react';
import { StyleSheet } from 'react-native';
import { Redirect, useFocusEffect, useRouter } from 'expo-router';

import { pasaporteSesion, type PasaporteSesion } from '@/datos/consultas';
import { useDatos } from '@/datos/expo/ProveedorDatos';
import { fondoPasaporte } from '@/datos/fondosEstacion';
import { insigniasSesion, type InsigniasSesion } from '@/datos/insignias';
import { estadoGranTravesiaSesion, type EstadoGranTravesia } from '@/datos/repoGranTravesia';
import { sellosPorEstampar } from '@/estado/sellosVistos';
import {
  Cargando,
  familiaInsignia,
  ordenarInsignias,
  MensajeError,
  Pantalla,
  recorridoCompleto,
  TarjetaAvatarPasaporte,
  tieneSello,
  useReducirMovimiento,
  VistaPasaporte,
  type InsigniaTarjetaVista,
  type PlumasEstacionVista,
  type SelloVista,
} from '@/ui';

type Carga =
  | { tipo: 'cargando' }
  | { tipo: 'error' }
  | {
      tipo: 'listo';
      pasaporte: PasaporteSesion;
      insignias: InsigniaTarjetaVista[];
      /** Gran Travesía (Fase B): bloqueada, desbloqueada o superada. */
      granTravesia: EstadoGranTravesia;
      /** Sellos obtenidos que el visitante aún no veía: hacen el «estampado» una vez. */
      estampar: string[];
    };

/** Pasa los sellos de la capa de datos a lo que muestra la vista. */
function aSellosVista(pasaporte: PasaporteSesion): SelloVista[] {
  return pasaporte.sellos.map((s) => ({
    numero: s.orden,
    codigo: s.codigo,
    nombre: s.nombre,
    estado: s.estado,
  }));
}

/** Plumas de la Travesía: la mejor marca de cada estación con ronda (la guiada no tiene desafío). */
function aPlumasVista(pasaporte: PasaporteSesion): PlumasEstacionVista[] {
  return pasaporte.sellos
    .filter((s) => s.tiene_desafio)
    .map((s) => ({ numero: s.orden, nombre: s.nombre, plumas: s.plumas }));
}

/** Pasa las insignias de la capa de datos a lo que muestra la vista. */
function aInsigniasVista({ insignias }: InsigniasSesion): InsigniaTarjetaVista[] {
  const vista = insignias.map((i) => ({
    id: i.id_insignia,
    nombre: i.nombre,
    descripcion: i.descripcion,
    condicion: i.condicion,
    progreso: i.progreso,
    umbral: i.umbral,
    obtenida: i.obtenida,
    obtenidaEn: i.obtenida_en,
    familia: familiaInsignia(i.tipo_regla),
  }));
  return ordenarInsignias(vista);
}

/** Pasaporte (HU09, HU10, CU-09): avance, sellos e insignias de la sesión. */
export default function Pasaporte() {
  const { db, sesion } = useDatos();
  const router = useRouter();
  const [carga, setCarga] = useState<Carga>({ tipo: 'cargando' });
  const reducirMovimiento = useReducirMovimiento();
  // Sello sin obtener que se tocó: muestra el aviso «Escanea el código de esta estación».
  const [pendiente, setPendiente] = useState<SelloVista | null>(null);

  // Lee el pasaporte. Devuelve la limpieza: descarta una lectura que llega tarde y cierra el aviso (al
  // salir de la pestaña ya no aplica).
  const cargar = useCallback(() => {
    if (sesion === null) return undefined;
    let activo = true;
    Promise.all([
      pasaporteSesion(db, sesion),
      insigniasSesion(db, sesion),
      estadoGranTravesiaSesion(db, sesion),
    ]).then(
      ([pasaporte, insignias, granTravesia]) => {
        if (!activo) return;
        // Solo una lectura que se va a mostrar marca sus sellos como vistos.
        const conSello = pasaporte.sellos.filter((s) => tieneSello(s.estado)).map((s) => s.codigo);
        setCarga({
          tipo: 'listo',
          pasaporte,
          insignias: aInsigniasVista(insignias),
          granTravesia,
          estampar: sellosPorEstampar(sesion.uuid_sesion, conSello),
        });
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

  const sellos = aSellosVista(carga.pasaporte);
  return (
    <VistaPasaporte
      testID="pantalla-pasaporte"
      fondo={fondoPasaporte()}
      sellos={sellos}
      plumas={aPlumasVista(carga.pasaporte)}
      granTravesia={carga.granTravesia}
      onAbrirGranTravesia={() => router.push('/gran-travesia')}
      // Avatar del pasaporte (08_avatar.md): no dibuja nada sin la bandera.
      tarjetaAvatar={<TarjetaAvatarPasaporte testID="pasaporte-avatar" />}
      avance={carga.pasaporte.avance}
      insignias={carga.insignias}
      // Con «reducir movimiento» (o mientras se consulta) el sello aparece directo, sin animación.
      estampar={reducirMovimiento === false ? carga.estampar : []}
      pendiente={pendiente}
      onTocarSello={alTocar}
      onEscanear={() => {
        setPendiente(null);
        router.push('/escanear');
      }}
      onCerrarAviso={() => setPendiente(null)}
      // Con todas las estaciones completadas (RN03) se ofrece el diploma (Fase 4b, M2).
      onVerDiploma={
        recorridoCompleto(sellos)
          ? () => {
              setPendiente(null);
              router.push('/diploma');
            }
          : undefined
      }
    />
  );
}

const estilos = StyleSheet.create({
  centrado: { justifyContent: 'center' },
});
