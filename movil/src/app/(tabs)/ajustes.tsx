import { useRef, useState } from 'react';
import { Alert, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';

import { useDatos } from '@/datos/expo/ProveedorDatos';
import { estadoRecorrido } from '@/datos/consultas';
import { cerrarSesion } from '@/datos/repoSesion';
import { registrarVisita } from '@/datos/repoVisitas';
import { esModoEquipoCentro } from '@/dominio/pin';
import { escalaTextoUnaColumna, espaciado, tipografia } from '@/tema';
import { useSincronizacion } from '@/sincronizacion/useSincronizacion';
import { useActualizacionContenido } from '@/actualizacion/useActualizacionContenido';
import { vaciarAvisos } from '@/estado/avisosEstacion';
import { reiniciarSellosVistos } from '@/estado/sellosVistos';
import {
  BloqueActualizacionContenido,
  Boton,
  MensajeError,
  Pantalla,
  SeccionEnvioDatos,
  Texto,
  Titulo,
} from '@/ui';

// Ajustes del visitante: envío de datos y borrado de la visita. Herramientas solo en __DEV__.
export default function Ajustes() {
  const { db, dependencias, sesion, refrescarSesion, reiniciar } = useDatos();
  const sincronizacion = useSincronizacion();
  // SOLO DESARROLLO (5c): versión de contenido instalada y búsqueda manual de una nueva.
  const actualizacion = useActualizacionContenido();
  const router = useRouter();
  const [hayError, setHayError] = useState(false);
  const [errorBorrado, setErrorBorrado] = useState(false);
  const [borrando, setBorrando] = useState(false);
  const [mensajeSimulacion, setMensajeSimulacion] = useState<string | null>(null);
  const enCurso = useRef(false);
  // SOLO DESARROLLO: escala de letra actual del sistema; se actualiza en vivo al cambiarla.
  const { fontScale } = useWindowDimensions();
  const modoEquipoCentro = esModoEquipoCentro(process.env.EXPO_PUBLIC_MODO_EQUIPO_CENTRO);

  // Sin sesión (tras cerrarla o reiniciar la base) no hay nada que ajustar: vuelve al inicio.
  if (sesion === null) return <Redirect href="/bienvenida" />;
  const uuidSesion = sesion.uuid_sesion;

  const ejecutarBorrado = async () => {
    if (enCurso.current) return;
    enCurso.current = true;
    setBorrando(true);
    setErrorBorrado(false);
    try {
      const borrada = await sincronizacion.borrarVisita(uuidSesion);
      if (!borrada) {
        setErrorBorrado(true);
        return;
      }
      vaciarAvisos();
      reiniciarSellosVistos();
      await refrescarSesion();
      // Tras borrar, la navegación a Bienvenida la hace el <Redirect> al quedar la sesión en null
      // (mismo patrón que bienvenida.tsx).
    } catch {
      setErrorBorrado(true);
    } finally {
      enCurso.current = false;
      setBorrando(false);
    }
  };

  const confirmarBorrado = () =>
    Alert.alert(
      '¿Borrar los datos de esta visita?',
      'Se borrarán tu avance, tus respuestas y tus insignias de este teléfono. Los datos pendientes de envío se perderán. Esta acción no se puede deshacer.\n\nSi ya enviaste datos, también solicitaremos su eliminación del servidor. Si estás sin conexión, vuelve a abrir la app cuando tengas internet.',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Borrar esta visita', style: 'destructive', onPress: () => void ejecutarBorrado() },
      ],
      { cancelable: true },
    );

  const ejecutarCierre = async () => {
    if (enCurso.current) return;
    enCurso.current = true;
    setHayError(false);
    try {
      // Guarda el evento cierre_sesion y cierra la sesión en una sola transacción.
      await cerrarSesion(db, uuidSesion, dependencias);
      await refrescarSesion();
      router.replace('/bienvenida');
    } catch {
      setHayError(true);
    } finally {
      enCurso.current = false;
    }
  };

  // SOLO DESARROLLO: registra la visita de la estación «siguiente» con la misma transacción real
  // (visita + evento + insignias) que usará el lector, sin necesitar un QR.
  const simularVisita = async () => {
    if (enCurso.current) return;
    enCurso.current = true;
    setMensajeSimulacion(null);
    try {
      const { siguiente } = await estadoRecorrido(db, sesion);
      if (siguiente === null) {
        setMensajeSimulacion('[PRUEBA] No quedan estaciones pendientes.');
        return;
      }
      const resultado = await registrarVisita(
        db,
        { entrada: siguiente.codigo, metodo: 'manual' },
        dependencias,
      );
      setMensajeSimulacion(
        resultado.estado === 'registrada'
          ? `[PRUEBA] Visita registrada: ${siguiente.codigo}.`
          : `[PRUEBA] No se registró la visita de ${siguiente.codigo}.`,
      );
    } catch {
      setMensajeSimulacion('[PRUEBA] No se pudo simular la visita.');
    } finally {
      enCurso.current = false;
    }
  };

  const confirmarCierre = () =>
    Alert.alert(
      'Cerrar sesión de prueba',
      'Se cierra la sesión actual y vuelves a la bienvenida. El avance queda guardado en la base.',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Cerrar sesión', style: 'destructive', onPress: () => void ejecutarCierre() },
      ],
    );

  const confirmarReinicio = () =>
    Alert.alert(
      'Borrar base y recargar contenido',
      'Se borra TODO el avance de este teléfono y se vuelve a cargar el contenido de prueba. No se puede deshacer.',
      [
        { text: 'Cancelar', style: 'cancel' },
        // La app queda en «cargando» y, al volver, esta pantalla redirige a la bienvenida (sin sesión).
        { text: 'Borrar todo', style: 'destructive', onPress: () => reiniciar() },
      ],
    );

  return (
    <Pantalla testID="pantalla-ajustes">
      <Titulo display="mediano">AJUSTES</Titulo>

      <SeccionEnvioDatos
        estado={sincronizacion.estado}
        pendientes={sincronizacion.pendientes}
        enviados={sincronizacion.enviados}
        rechazados={sincronizacion.rechazados}
        ultimoEnvioCorrecto={sincronizacion.ultimoEnvioCorrecto}
        causaError={sincronizacion.causaError}
        onEnviarAhora={() => void sincronizacion.enviarAhora()}
      />

      <View style={estilos.seccion}>
        <Titulo style={tipografia.subtitulo}>Privacidad</Titulo>
        <Boton
          titulo="Borrar mis datos de este teléfono"
          icono="trash-outline"
          variante="secundario"
          cargando={borrando}
          onPress={confirmarBorrado}
        />
        {errorBorrado ? (
          <MensajeError mensaje="No pudimos completar el borrado. Intenta de nuevo." />
        ) : null}
      </View>

      {/* Aviso único del contenido (decisión de la Fase 1): fuentes públicas, sin validar aún. */}
      <View testID="seccion-acerca" style={estilos.seccion}>
        <Titulo style={tipografia.subtitulo}>Acerca del contenido</Titulo>
        <Texto variante="pequeno" tono="suave">
          Contenido basado en fuentes públicas, pendiente de validación del Centro de Visitantes.
        </Texto>
      </View>

      {modoEquipoCentro ? (
        <View testID="seccion-equipo-centro" style={estilos.seccion}>
          <Titulo style={tipografia.subtitulo}>Equipo del centro</Titulo>
          <Boton
            testID="boton-reiniciar-dispositivo"
            titulo="Reiniciar dispositivo"
            icono="refresh-outline"
            variante="secundario"
            accessibilityHint="Abre la pantalla para reiniciar el equipo con el PIN del centro"
            onPress={() => router.push('/reiniciar-dispositivo')}
          />
        </View>
      ) : null}

      {__DEV__ ? (
        <View testID="seccion-desarrollo" style={estilos.seccion}>
          <Titulo style={tipografia.subtitulo}>Desarrollo</Titulo>
          <Texto variante="pequeno" tono="suave">
            [PRUEBA] Solo se ve en modo desarrollo.
          </Texto>
          <View
            testID="escala-letra"
            accessible
            accessibilityLabel={`Escala de letra: ${fontScale.toFixed(4)}`}
          >
            <Texto variante="pequeno">
              {`[PRUEBA] Escala de letra: ${fontScale.toFixed(4)} (Colección usa 1 columna desde ${escalaTextoUnaColumna.toFixed(2)})`}
            </Texto>
          </View>
          <BloqueActualizacionContenido
            versionInstalada={actualizacion.versionInstalada}
            buscando={actualizacion.buscando}
            ultimoResultado={actualizacion.ultimoResultado}
            onBuscar={() => void actualizacion.buscarContenidoNuevo({ ignorarIntervalo: true })}
          />
          {hayError ? (
            <MensajeError mensaje="No pudimos cerrar la sesión. Intenta de nuevo." />
          ) : null}
          <Boton
            titulo="Simular visita a la siguiente estación"
            variante="secundario"
            onPress={() => void simularVisita()}
            testID="boton-simular-visita"
          />
          {mensajeSimulacion !== null ? (
            <View testID="mensaje-simulacion" accessibilityLiveRegion="polite">
              <Texto variante="pequeno">{mensajeSimulacion}</Texto>
            </View>
          ) : null}
          <Boton
            titulo="Cerrar sesión de prueba"
            variante="secundario"
            onPress={confirmarCierre}
            testID="boton-cerrar-sesion"
          />
          <Boton
            titulo="Borrar base y recargar contenido"
            variante="secundario"
            onPress={confirmarReinicio}
            testID="boton-reiniciar-base"
          />
        </View>
      ) : null}
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  seccion: { gap: espaciado.md, marginTop: espaciado.lg },
});
