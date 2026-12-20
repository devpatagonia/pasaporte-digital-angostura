import { useTraduccion } from '@/idiomas/Idioma';
import { useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import Constants from 'expo-constants';
import { Image } from 'expo-image';

import { useDatos } from '@/datos/expo/ProveedorDatos';
import { estadoEstaciones, estadoRecorrido } from '@/datos/consultas';
import { SelectorIdioma } from '@/ui/SelectorIdioma';
import { registrarRonda } from '@/datos/repoRondas';
import { cerrarSesion, iniciarSesion } from '@/datos/repoSesion';
import { registrarVisita } from '@/datos/repoVisitas';
import { esModoEquipoCentro } from '@/dominio/pin';
import { altoLogo, anchoLogo, escalaTextoUnaColumna, espaciado, tipografia } from '@/tema';
import { useSincronizacion } from '@/sincronizacion/useSincronizacion';
import { useActualizacionContenido } from '@/actualizacion/useActualizacionContenido';
import { vaciarAvisos } from '@/estado/avisosEstacion';
import { reiniciarSellosVistos } from '@/estado/sellosVistos';
import {
  BloqueActualizacionContenido,
  Boton,
  MensajeError,
  Pantalla,
  SeccionAvatarAjustes,
  SeccionEnvioDatos,
  Tarjeta,
  textoDecisionEnvio,
  Texto,
  Titulo,
  useNotificacion,
} from '@/ui';

/** Confirmación (toast) tras borrar la visita: se ve ya en Bienvenida. */
const TEXTO_VISITA_BORRADA = 'Borramos los datos de esta visita de este teléfono.';
/** Confirmación (toast) cuando «Enviar ahora» termina sin pendientes. */
const TEXTO_ENVIO_TERMINADO = 'Envío terminado: no quedan datos por enviar.';

// Ajustes del visitante: envío de datos (estado, decisión y cambio, HU12), borrado de la visita (HU14) y
// Acerca de. Herramientas solo en __DEV__.

export default function Ajustes() {
  const traducir = useTraduccion();
  const { db, dependencias, sesion, refrescarSesion, reiniciar } = useDatos();
  const sincronizacion = useSincronizacion();
  // Versión de contenido instalada (Acerca de) y, solo en desarrollo, búsqueda manual de una nueva (5c).
  const actualizacion = useActualizacionContenido();
  const router = useRouter();
  const { notificar } = useNotificacion();
  const [hayError, setHayError] = useState(false);
  const [errorBorrado, setErrorBorrado] = useState(false);
  const [borrando, setBorrando] = useState(false);
  const [mensajeSimulacion, setMensajeSimulacion] = useState<string | null>(null);
  const enCurso = useRef(false);
  // SOLO DESARROLLO: escala de letra actual del sistema; se actualiza en vivo al cambiarla.
  const { fontScale } = useWindowDimensions();
  const modoEquipoCentro = esModoEquipoCentro(process.env.EXPO_PUBLIC_MODO_EQUIPO_CENTRO);

  // «Enviar ahora» (HU13): cuando termina el envío que pidió el visitante y el estado quedó al día, se
  // confirma con un toast. Se decide en el render siguiente al fin del envío (con el estado ya final),
  // así no depende de alcanzar a ver «enviando». Los envíos automáticos no notifican; si termina sin
  // conexión o con error, el estado de la tarjeta lo dice en su lugar.
  const [envioTerminado, setEnvioTerminado] = useState(0);
  const estadoEnvio = sincronizacion.estado;
  useEffect(() => {
    if (envioTerminado > 0 && estadoEnvio === 'al_dia') notificar(TEXTO_ENVIO_TERMINADO);
    // Solo al terminar un envío pedido, no en cada cambio del estado.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [envioTerminado]);

  const enviarAhora = async () => {
    await sincronizacion.enviarAhora();
    setEnvioTerminado((n) => n + 1);
  };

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
      // La confirmación vive en la capa de notificaciones del layout raíz: sigue visible en Bienvenida.
      notificar(TEXTO_VISITA_BORRADA);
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
      traducir('¿Borrar los datos de esta visita?'),
      traducir(
        'Se borrarán tu avance, tus respuestas y tus insignias de este teléfono. Los datos pendientes de envío se perderán. Esta acción no se puede deshacer.\n\nSi ya enviaste datos, también solicitaremos su eliminación del servidor. Si estás sin conexión, vuelve a abrir la app cuando tengas internet.',
      ),
      [
        { text: traducir('Cancelar'), style: 'cancel' },
        {
          text: traducir('Borrar esta visita'),
          style: 'destructive',
          onPress: () => void ejecutarBorrado(),
        },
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
        setMensajeSimulacion('No quedan estaciones pendientes.');
        return;
      }
      const resultado = await registrarVisita(
        db,
        { entrada: siguiente.codigo, metodo: 'manual' },
        dependencias,
      );
      // Confirmación → toast; si no se registró, el aviso queda en su lugar, bajo el botón.
      if (resultado.estado === 'registrada') {
        notificar(`Visita registrada: ${siguiente.codigo}.`);
      } else {
        setMensajeSimulacion(`No se registró la visita de ${siguiente.codigo}.`);
      }
    } catch {
      setMensajeSimulacion('No se pudo simular la visita.');
    } finally {
      enCurso.current = false;
    }
  };

  // SOLO DESARROLLO: cierra la visita y empieza otra al tiro, con el contenido instalado más nuevo (una sesión
  // queda en su versión hasta cerrarse, RN01). Mismas transacciones reales que «Cerrar sesión» y Bienvenida.
  const nuevaVisita = async () => {
    if (enCurso.current) return;
    enCurso.current = true;
    setMensajeSimulacion(null);
    try {
      await cerrarSesion(db, uuidSesion, dependencias);
      await iniciarSesion(db, dependencias);
      await refrescarSesion();
      notificar(
        actualizacion.versionInstalada !== null
          ? `Nueva visita con el contenido ${actualizacion.versionInstalada}.`
          : 'Nueva visita iniciada.',
      );
    } catch {
      setMensajeSimulacion('No se pudo iniciar una visita nueva.');
    } finally {
      enCurso.current = false;
    }
  };

  // SOLO DESARROLLO: visita cada estación con desafío que falte y registra una ronda superada con 1 pluma
  // (Explorador, 5 preguntas) con las transacciones reales (visita + evento, ronda + insignias). Deja la
  // Gran Travesía desbloqueada sin jugar las 7 rondas a mano; las plumas quedan por mejorar.
  const prepararGranTravesia = async () => {
    if (enCurso.current) return;
    enCurso.current = true;
    setMensajeSimulacion(null);
    try {
      const estaciones = await estadoEstaciones(db, sesion);
      let superadas = 0;
      for (const estacion of estaciones.filter((e) => e.tiene_desafio)) {
        if (!estacion.visitada) {
          await registrarVisita(db, { entrada: estacion.codigo, metodo: 'manual' }, dependencias);
        }
        if (estacion.plumas === 0) {
          const resultado = await registrarRonda(
            db,
            {
              codigo_estacion: estacion.codigo,
              modo: 'explorador',
              cantidad: 5,
              aciertos: 3,
              errores: 2,
              gotas_restantes: 3,
              plumas: 1,
              superada: true,
              mejor_racha: 2,
              falladas: [],
            },
            dependencias,
          );
          if (resultado.estado !== 'registrada') throw new Error(resultado.estado);
        }
        superadas += 1;
      }
      notificar(`Gran Travesía desbloqueada: ${superadas} estaciones con ronda superada.`);
    } catch {
      setMensajeSimulacion('No se pudo preparar la Gran Travesía.');
    } finally {
      enCurso.current = false;
    }
  };

  const confirmarCierre = () =>
    Alert.alert(
      traducir('Cerrar sesión (desarrollo)'),
      traducir(
        'Se cierra la sesión actual y vuelves a la bienvenida. El avance queda guardado en la base.',
      ),
      [
        { text: traducir('Cancelar'), style: 'cancel' },
        {
          text: traducir('Cerrar sesión'),
          style: 'destructive',
          onPress: () => void ejecutarCierre(),
        },
      ],
    );

  const confirmarReinicio = () =>
    Alert.alert(
      traducir('Borrar base y recargar contenido'),
      traducir(
        'Se borra TODO el avance de este teléfono y se vuelve a cargar el contenido de la app. No se puede deshacer.',
      ),
      [
        { text: traducir('Cancelar'), style: 'cancel' },
        // La app queda en «cargando» y, al volver, esta pantalla redirige a la bienvenida (sin sesión).
        { text: traducir('Borrar todo'), style: 'destructive', onPress: () => reiniciar() },
      ],
    );

  return (
    <Pantalla testID="pantalla-ajustes">
      <Titulo display="mediano">AJUSTES</Titulo>
      <SelectorIdioma />

      <SeccionEnvioDatos
        estado={sincronizacion.estado}
        pendientes={sincronizacion.pendientes}
        enviados={sincronizacion.enviados}
        rechazados={sincronizacion.rechazados}
        ultimoEnvioCorrecto={sincronizacion.ultimoEnvioCorrecto}
        causaError={sincronizacion.causaError}
        onEnviarAhora={() => void enviarAhora()}
      />

      <View testID="seccion-decision" style={estilos.seccion}>
        <Texto>{textoDecisionEnvio(sesion.consentimiento)}</Texto>
        <Boton
          testID="boton-cambiar-decision"
          titulo="Cambiar mi decisión"
          icono="swap-horizontal-outline"
          variante="secundario"
          accessibilityHint="Abre el aviso de datos para elegir de nuevo si envías datos anónimos"
          onPress={() => router.push({ pathname: '/aviso-datos', params: { desde: 'ajustes' } })}
        />
      </View>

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

      {/* Avatar del pasaporte (08_avatar.md): solo con EXPO_PUBLIC_AVATAR_ACTIVO=1 y un avatar creado. */}
      <SeccionAvatarAjustes />

      {/* Acerca de (01_pantallas, 04_marca): logo de Colbún sobre blanco, versiones y el aviso único del
          contenido (decisión de la Fase 1): fuentes públicas, sin validar aún. */}
      <View testID="seccion-acerca" style={estilos.seccion}>
        <Titulo style={tipografia.subtitulo}>Acerca de</Titulo>
        <Tarjeta style={estilos.acerca}>
          <Image
            source={require('../../../assets/marca/logo.png')}
            accessible
            accessibilityRole="image"
            accessibilityLabel="Colbún"
            contentFit="contain"
            style={estilos.logo}
          />
          <Texto>{`Versión de la app: ${Constants.expoConfig?.version ?? 'sin dato'}`}</Texto>
          <Texto>
            {actualizacion.versionInstalada === null
              ? 'Contenido: sin dato de versión'
              : `Contenido: versión ${actualizacion.versionInstalada}`}
          </Texto>
          <Texto variante="pequeno" tono="suave">
            Contenido basado en fuentes públicas, pendiente de validación del Centro de Visitantes.
          </Texto>
          <Texto variante="pequeno" tono="suave">
            Pasaporte Digital Visitante Angostura · Proyecto de Título · INACAP Los Ángeles · 2026
          </Texto>
        </Tarjeta>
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
          <Boton
            testID="boton-acceso-personal"
            titulo="Acceso del personal"
            icono="briefcase-outline"
            variante="secundario"
            accessibilityHint="Pide el PIN del centro y abre el panel de administración en el navegador"
            onPress={() => router.push('/acceso-personal')}
          />
        </View>
      ) : null}

      {__DEV__ ? (
        <View testID="seccion-desarrollo" style={estilos.seccion}>
          <Titulo style={tipografia.subtitulo}>Desarrollo</Titulo>
          <Texto variante="pequeno" tono="suave">
            Solo se ve en modo desarrollo.
          </Texto>
          <View
            testID="escala-letra"
            accessible
            accessibilityLabel={traducir(`Escala de letra: ${fontScale.toFixed(4)}`)}
          >
            <Texto variante="pequeno">
              {`Escala de letra: ${fontScale.toFixed(4)} (Colección usa 1 columna desde ${escalaTextoUnaColumna.toFixed(2)})`}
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
            titulo="Nueva visita con el contenido vigente"
            variante="secundario"
            accessibilityHint="Cierra esta visita y empieza otra con la versión de contenido más nueva"
            onPress={() => void nuevaVisita()}
            testID="boton-nueva-visita"
          />
          <Boton
            titulo="Desbloquear la Gran Travesía"
            variante="secundario"
            accessibilityHint="Visita y supera con 1 pluma las estaciones con desafío que falten"
            onPress={() => void prepararGranTravesia()}
            testID="boton-preparar-gran-travesia"
          />
          <Boton
            titulo="Cerrar sesión (desarrollo)"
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
  acerca: { gap: espaciado.sm },
  logo: { width: anchoLogo, height: altoLogo, marginBottom: espaciado.sm },
});
