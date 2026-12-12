import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Redirect, useFocusEffect, useRouter } from 'expo-router';

import { estadoRecorrido, type EstadoEstacion, type EstadoRecorrido } from '@/datos/consultas';
import { useDatos } from '@/datos/expo/ProveedorDatos';
import { colores, espaciado, tamanoIcono } from '@/tema';
import {
  AvisoEstacionPendiente,
  BarraProgreso,
  Boton,
  Cargando,
  estadoEnMapa,
  FilaEstacion,
  LeyendaRecorrido,
  MensajeError,
  Pantalla,
  pistaEstacion,
  PlanoRecorrido,
  SelectorVistaRecorrido,
  Tarjeta,
  Texto,
  Titulo,
  type EstacionPlano,
  type VistaRecorrido,
} from '@/ui';

type Carga =
  { tipo: 'cargando' } | { tipo: 'error' } | { tipo: 'listo'; recorrido: EstadoRecorrido };

/** Mapa del recorrido (HU03, CU-03, CP-05): plano ilustrado + lista accesible con el estado en texto. */
export default function Mapa() {
  const { db, sesion } = useDatos();
  const router = useRouter();
  const [vista, setVista] = useState<VistaRecorrido>('Mapa');
  const [carga, setCarga] = useState<Carga>({ tipo: 'cargando' });
  // Estación sin sello que se tocó: muestra el aviso «Escanea el código de esta estación».
  const [pendiente, setPendiente] = useState<EstadoEstacion | null>(null);

  // Lee el estado del recorrido. Devuelve la limpieza: descarta una lectura que llega tarde y cierra el
  // aviso (al salir de la pestaña ya no aplica).
  const cargar = useCallback(() => {
    if (sesion === null) return undefined;
    let activo = true;
    estadoRecorrido(db, sesion).then(
      (recorrido) => {
        if (activo) setCarga({ tipo: 'listo', recorrido });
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
      <Pantalla testID="pantalla-mapa" contenidoStyle={estilos.centrado}>
        <Cargando texto="Cargando el mapa…" />
      </Pantalla>
    );
  }
  if (carga.tipo === 'error') {
    return (
      <Pantalla testID="pantalla-mapa" contenidoStyle={estilos.centrado}>
        <MensajeError
          mensaje="No pudimos mostrar el mapa. Intenta de nuevo."
          onReintentar={() => {
            setCarga({ tipo: 'cargando' });
            cargar();
          }}
        />
      </Pantalla>
    );
  }

  const { estaciones, siguiente, conteo } = carga.recorrido;
  const avance = `${conteo.visitadas} de ${conteo.total} sellos`;
  const enMapa: EstacionPlano[] = estaciones.map((e) => ({
    codigo: e.codigo,
    numero: e.orden,
    nombre: e.nombre,
    pos_x: e.pos_x,
    pos_y: e.pos_y,
    estado: estadoEnMapa(e.estado, e.id_estacion === siguiente?.id_estacion),
    guiada: !e.autoguiada,
  }));

  // «Completada» se cruza por código (no por posición en la lista).
  const completadas = new Set(estaciones.filter((e) => e.completada).map((e) => e.codigo));

  const alTocar = (codigo: string) => {
    const estacion = estaciones.find((e) => e.codigo === codigo);
    if (!estacion) return;
    if (estacion.estado === 'pendiente') {
      // Una estación sin sello no se abre (RN02): se explica cómo obtenerlo.
      setPendiente(estacion);
      return;
    }
    setPendiente(null);
    router.push(`/estacion/${estacion.codigo}`);
  };

  return (
    <Pantalla
      testID="pantalla-mapa"
      contenidoStyle={estilos.contenido}
      velo={pendiente !== null}
      pie={
        pendiente ? (
          <AvisoEstacionPendiente
            testID="aviso-pendiente"
            numero={pendiente.orden}
            nombre={pendiente.nombre}
            onEscanear={() => {
              setPendiente(null);
              router.push('/escanear');
            }}
            onCerrar={() => setPendiente(null)}
          />
        ) : undefined
      }
    >
      <View style={estilos.encabezado}>
        <View style={estilos.fila}>
          <Ionicons
            name="map-outline"
            size={tamanoIcono.normal}
            color={colores.primario}
            accessible={false}
          />
          <Titulo display="mediano" style={estilos.flexible}>
            Pasaporte Digital Angostura
          </Titulo>
        </View>
        <View style={estilos.fila}>
          <Ionicons
            name="cloud-offline-outline"
            size={tamanoIcono.normal}
            color={colores.textoSuave}
            accessible={false}
          />
          <Texto variante="pequeno" tono="suave" style={estilos.flexible}>
            Funciona sin internet
          </Texto>
        </View>
      </View>

      <Tarjeta testID="mapa-resumen" style={estilos.tarjeta}>
        <Texto variante="subtitulo">{avance}</Texto>
        <BarraProgreso
          valor={conteo.visitadas}
          total={conteo.total}
          accessibilityLabel="Avance del recorrido"
          textoValor={avance}
        />
        {!siguiente && <Texto>¡Tienes todos los sellos del recorrido!</Texto>}
      </Tarjeta>

      <SelectorVistaRecorrido
        vista={vista}
        onSeleccionar={(nuevaVista) => {
          setPendiente(null);
          setVista(nuevaVista);
        }}
      />
      {vista === 'Mapa' ? (
        <>
          <LeyendaRecorrido testID="mapa-leyenda" />

          <PlanoRecorrido testID="mapa-plano" estaciones={enMapa} onPressEstacion={alTocar} />

          {siguiente && (
            <Tarjeta testID="mapa-siguiente" style={estilos.tarjeta}>
              <Texto variante="subtitulo">Siguiente estación</Texto>
              <Texto>
                {`Te sugerimos seguir con la estación ${siguiente.orden}, ${siguiente.nombre}. Puedes ir en el orden que quieras.`}
              </Texto>
              <Boton
                titulo="Ver estación"
                variante="acento"
                icono="chevron-forward"
                accessibilityHint={pistaEstacion('siguiente')}
                onPress={() => alTocar(siguiente.codigo)}
              />
            </Tarjeta>
          )}
        </>
      ) : (
        <View testID="mapa-lista" style={estilos.lista}>
          {enMapa.map((e) => (
            <FilaEstacion
              key={e.codigo}
              testID={`fila-${e.codigo}`}
              numero={e.numero}
              nombre={e.nombre}
              estado={e.estado}
              completada={completadas.has(e.codigo)}
              guiada={e.guiada}
              onPress={() => alTocar(e.codigo)}
            />
          ))}
        </View>
      )}
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  centrado: { justifyContent: 'center' },
  contenido: { gap: espaciado.md },
  encabezado: { gap: espaciado.xs },
  fila: { flexDirection: 'row', alignItems: 'center', gap: espaciado.sm },
  tarjeta: { gap: espaciado.sm },
  flexible: { flexShrink: 1 },
  // Filas compactas (FilaEstacion): poco espacio entre tarjetas para ver más estaciones a la vez.
  lista: { gap: espaciado.xs },
});
