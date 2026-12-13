import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet } from 'react-native';
import { Redirect, useFocusEffect, useRouter } from 'expo-router';

import {
  useActualizacionContenido,
  type ResultadoActualizacionCentro,
} from '@/actualizacion/useActualizacionContenido';
import { dependenciasPinExpo } from '@/datos/expo/dependenciasPinExpo';
import { useDatos } from '@/datos/expo/ProveedorDatos';
import { consultarEstadoPin, verificarPinLocal, type EstadoConsultaPin } from '@/datos/repoPin';
import {
  resumenPendientesReinicio,
  type ResumenPendientesReinicio,
} from '@/datos/repoSincronizacion';
import { DURACION_BLOQUEO_PIN_MS, esModoEquipoCentro, MAXIMO_INTENTOS_PIN } from '@/dominio/pin';
import { vaciarAvisos } from '@/estado/avisosEstacion';
import { reiniciarSellosVistos } from '@/estado/sellosVistos';
import { useSincronizacion } from '@/sincronizacion/useSincronizacion';
import {
  Cargando,
  LARGO_MAXIMO_PIN_ENTRADA,
  MensajeError,
  Pantalla,
  textoPinIncorrecto,
  useNotificacion,
  VistaReinicioDispositivo,
  type PasoVistaReinicio,
} from '@/ui';

// Confirmaciones (toast, 07 §4). Los errores y avisos de esta pantalla se quedan junto a su botón.
const TEXTO_CONFIG_ACTUALIZADA = 'Configuración del centro actualizada.';
const TEXTO_REGISTROS_ENVIADOS = 'Registros pendientes enviados al servidor.';

type PasoInterno = 'cargando' | 'error_carga' | 'sin_pin' | 'pin' | 'pendientes' | 'confirmacion';

const ESTADO_CONSULTA_VACIO: EstadoConsultaPin = {
  configurado: false,
  bloqueado: false,
  restanteMs: 0,
  bloqueadoHasta: null,
  intentosFallidos: 0,
  intentosRestantes: MAXIMO_INTENTOS_PIN,
};

const RESUMEN_PENDIENTES_VACIO: ResumenPendientesReinicio = {
  totalPendientes: 0,
  pendientesConConsentimiento: 0,
};

/**
 * Reiniciar dispositivo (HU20, CU-12, CP-19, CP-20): pantalla dedicada del stack para equipos del
 * centro (`EXPO_PUBLIC_MODO_EQUIPO_CENTRO === '1'`). Verifica el PIN localmente contra SQLite,
 * aplica bloqueo persistente tras 5 fallos, advierte por eventos pendientes de todas las sesiones,
 * ofrece sincronizar antes solo con consentimiento y URL configurada, y tras confirmar vuelve a
 * Bienvenida unicamente mediante `<Redirect>` (sin `reset` ni `replace`).
 */
export default function ReiniciarDispositivo() {
  const { db, sesion, refrescarSesion } = useDatos();
  const uuidSesion = sesion?.uuid_sesion ?? null;
  const sincronizacion = useSincronizacion();
  const actualizacion = useActualizacionContenido();
  // Referencia estable (useCallback del proveedor): no relanza los efectos de foco.
  const actualizarCentro = actualizacion.actualizarConfiguracionCentro;
  const router = useRouter();
  const { notificar } = useNotificacion();
  const modoEquipoCentro = esModoEquipoCentro(process.env.EXPO_PUBLIC_MODO_EQUIPO_CENTRO);

  const [paso, setPaso] = useState<PasoInterno>('cargando');
  const [estadoPin, setEstadoPin] = useState<EstadoConsultaPin>(ESTADO_CONSULTA_VACIO);
  const [pin, setPin] = useState('');
  const [errorPin, setErrorPin] = useState<string | null>(null);
  const [verificando, setVerificando] = useState(false);
  const [actualizandoConfig, setActualizandoConfig] = useState(false);
  const [resultadoConfig, setResultadoConfig] = useState<ResultadoActualizacionCentro | null>(null);
  const [resumenPendientes, setResumenPendientes] =
    useState<ResumenPendientesReinicio>(RESUMEN_PENDIENTES_VACIO);
  const [sincronizando, setSincronizando] = useState(false);
  const [avisoSincronizacion, setAvisoSincronizacion] = useState<string | null>(null);
  const [huboErrorSincronizacion, setHuboErrorSincronizacion] = useState(false);
  const [reiniciando, setReiniciando] = useState(false);
  const [errorReinicio, setErrorReinicio] = useState<string | null>(null);

  // Seguro independiente por operacion y generacion contra resultados tardios tras salir o segundo plano.
  const validandoRef = useRef(false);
  const sincronizandoRef = useRef(false);
  const reiniciandoRef = useRef(false);
  const actualizandoConfigRef = useRef(false);
  const generacionSeguridad = useRef(0);
  const montado = useRef(true);

  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
      generacionSeguridad.current += 1;
    };
  }, []);

  const limpiarEstadoSensible = useCallback(() => {
    if (reiniciandoRef.current) return;
    generacionSeguridad.current += 1;
    setPin('');
    setErrorPin(null);
    setErrorReinicio(null);
    setAvisoSincronizacion(null);
    setHuboErrorSincronizacion(false);
    setVerificando(false);
    setSincronizando(false);
    setPaso((actual) => (actual === 'pendientes' || actual === 'confirmacion' ? 'pin' : actual));
  }, []);

  const cargarEstadoPin = useCallback(async () => {
    if (!modoEquipoCentro || uuidSesion === null || reiniciandoRef.current) return;
    const gen = generacionSeguridad.current;
    try {
      const consulta = await consultarEstadoPin(db, dependenciasPinExpo.ahora);
      if (!montado.current || generacionSeguridad.current !== gen) return;
      setEstadoPin(consulta);
      setPaso((actual) => {
        if (!consulta.configurado) return 'sin_pin';
        if (actual === 'pendientes' || actual === 'confirmacion') return actual;
        return 'pin';
      });
    } catch {
      if (!montado.current || generacionSeguridad.current !== gen) return;
      setPaso((actual) => (actual === 'cargando' ? 'error_carga' : actual));
    }
  }, [db, modoEquipoCentro, uuidSesion]);

  // Al abrir la pantalla (o volver a primer plano) pregunta en silencio si el centro cambió el PIN, sin
  // esperar el intervalo automático (ETag: si no cambió, no baja nada). Sin conexión queda el guardado.
  const refrescarDesdeServidor = useCallback(async () => {
    if (reiniciandoRef.current) return;
    const gen = generacionSeguridad.current;
    try {
      const resultado = await actualizarCentro({ ignorarIntervalo: true });
      if (resultado.estado === 'actualizado' && generacionSeguridad.current === gen) {
        await cargarEstadoPin();
      }
    } catch {
      // Sin red: se usa el PIN guardado en el equipo.
    }
  }, [actualizarCentro, cargarEstadoPin]);

  useFocusEffect(
    useCallback(() => {
      if (!modoEquipoCentro || uuidSesion === null) return undefined;
      void cargarEstadoPin();
      void refrescarDesdeServidor();
      return () => {
        limpiarEstadoSensible();
      };
    }, [
      cargarEstadoPin,
      limpiarEstadoSensible,
      modoEquipoCentro,
      refrescarDesdeServidor,
      uuidSesion,
    ]),
  );

  useEffect(() => {
    if (!modoEquipoCentro || uuidSesion === null) return undefined;
    const suscripcion = AppState.addEventListener('change', (siguiente) => {
      if (siguiente !== 'active') {
        limpiarEstadoSensible();
      } else if (!reiniciandoRef.current) {
        void cargarEstadoPin();
        void refrescarDesdeServidor();
      }
    });
    return () => suscripcion.remove();
  }, [
    cargarEstadoPin,
    limpiarEstadoSensible,
    modoEquipoCentro,
    refrescarDesdeServidor,
    uuidSesion,
  ]);

  // Al vencer el plazo de bloqueo en primer plano, reconsulta SQLite para habilitar el ingreso.
  useEffect(() => {
    if (!modoEquipoCentro || uuidSesion === null) return undefined;
    if (paso !== 'pin' || !estadoPin.bloqueado || estadoPin.restanteMs <= 0) return undefined;
    const demora = Math.min(estadoPin.restanteMs + 100, DURACION_BLOQUEO_PIN_MS + 1000);
    const id = setTimeout(() => {
      void cargarEstadoPin();
    }, demora);
    return () => clearTimeout(id);
  }, [
    cargarEstadoPin,
    estadoPin.bloqueado,
    estadoPin.restanteMs,
    modoEquipoCentro,
    paso,
    uuidSesion,
  ]);

  // Sin sesion (tambien tras completar el reinicio): vuelve a Bienvenida solo por <Redirect>.
  if (uuidSesion === null) return <Redirect href="/bienvenida" />;
  if (!modoEquipoCentro) return <Redirect href="/ajustes" />;

  if (paso === 'cargando') {
    return (
      <Pantalla testID="pantalla-reiniciar-cargando" contenidoStyle={estilos.centrado}>
        <Cargando texto="Consultando la configuración del equipo…" />
      </Pantalla>
    );
  }

  if (paso === 'error_carga') {
    return (
      <Pantalla testID="pantalla-reiniciar-error-carga" contenidoStyle={estilos.centrado}>
        <MensajeError
          mensaje="No pudimos consultar la configuración del equipo. Intenta de nuevo."
          onReintentar={() => {
            setPaso('cargando');
            void cargarEstadoPin();
          }}
        />
      </Pantalla>
    );
  }

  const volver = () => {
    if (sincronizando || reiniciando || reiniciandoRef.current) return;
    limpiarEstadoSensible();
    if (router.canGoBack()) router.back();
    else router.replace('/ajustes');
  };

  const cambiarPin = (texto: string) => {
    setPin(texto.slice(0, LARGO_MAXIMO_PIN_ENTRADA));
    if (errorPin !== null) setErrorPin(null);
  };

  const actualizarConfiguracion = async () => {
    if (actualizandoConfigRef.current || validandoRef.current || reiniciandoRef.current) return;
    const gen = generacionSeguridad.current;
    actualizandoConfigRef.current = true;
    setActualizandoConfig(true);
    setResultadoConfig(null);
    try {
      const resultado = await actualizacion.actualizarConfiguracionCentro({
        ignorarIntervalo: true,
      });
      if (!montado.current || generacionSeguridad.current !== gen) return;
      // Éxito → toast; el resto (al día, sin PIN, errores) queda en su lugar, junto al botón.
      if (resultado.estado === 'actualizado') {
        setResultadoConfig(null);
        notificar(TEXTO_CONFIG_ACTUALIZADA);
      } else {
        setResultadoConfig(resultado);
      }
      await cargarEstadoPin();
    } catch {
      if (!montado.current || generacionSeguridad.current !== gen) return;
      setResultadoConfig({ estado: 'error', causa: 'interno' });
    } finally {
      actualizandoConfigRef.current = false;
      if (montado.current) setActualizandoConfig(false);
    }
  };

  const validarPin = async () => {
    if (
      validandoRef.current ||
      actualizandoConfigRef.current ||
      reiniciandoRef.current ||
      estadoPin.bloqueado
    ) {
      return;
    }
    if (pin.length === 0) {
      setErrorPin('Ingresa el PIN del centro.');
      return;
    }
    // Borra el PIN del estado de inmediato para no retenerlo tras verificar.
    const pinIngresado = pin;
    setPin('');
    const gen = generacionSeguridad.current;
    validandoRef.current = true;
    setVerificando(true);
    setErrorPin(null);
    try {
      const resultado = await verificarPinLocal(db, pinIngresado, dependenciasPinExpo);
      if (!montado.current || generacionSeguridad.current !== gen) return;
      switch (resultado.estado) {
        case 'sin_pin':
          setEstadoPin(ESTADO_CONSULTA_VACIO);
          setPaso('sin_pin');
          return;
        case 'bloqueado':
          setEstadoPin({
            configurado: true,
            bloqueado: true,
            restanteMs: resultado.restanteMs,
            bloqueadoHasta: resultado.bloqueadoHasta,
            intentosFallidos: MAXIMO_INTENTOS_PIN,
            intentosRestantes: 0,
          });
          setErrorPin(null);
          setPaso('pin');
          return;
        case 'incorrecto':
          setEstadoPin({
            configurado: true,
            bloqueado: false,
            restanteMs: 0,
            bloqueadoHasta: null,
            intentosFallidos: resultado.intentosFallidos,
            intentosRestantes: resultado.intentosRestantes,
          });
          setErrorPin(textoPinIncorrecto(resultado.intentosRestantes));
          setPaso('pin');
          return;
        case 'valido': {
          const resumen = await resumenPendientesReinicio(db);
          if (!montado.current || generacionSeguridad.current !== gen) return;
          setEstadoPin({
            configurado: true,
            bloqueado: false,
            restanteMs: 0,
            bloqueadoHasta: null,
            intentosFallidos: 0,
            intentosRestantes: MAXIMO_INTENTOS_PIN,
          });
          setResumenPendientes(resumen);
          setAvisoSincronizacion(null);
          setHuboErrorSincronizacion(false);
          setErrorReinicio(null);
          setPaso(resumen.totalPendientes > 0 ? 'pendientes' : 'confirmacion');
          return;
        }
      }
    } catch {
      if (!montado.current || generacionSeguridad.current !== gen) return;
      setErrorPin('No pudimos verificar el PIN. Intenta de nuevo.');
    } finally {
      validandoRef.current = false;
      if (montado.current && generacionSeguridad.current === gen) {
        setPin('');
        setVerificando(false);
      }
    }
  };

  const sincronizarAntes = async () => {
    if (sincronizandoRef.current || reiniciandoRef.current) return;
    if (resumenPendientes.pendientesConConsentimiento <= 0 || !sincronizacion.urlConfigurada) {
      return;
    }
    const gen = generacionSeguridad.current;
    sincronizandoRef.current = true;
    setSincronizando(true);
    setHuboErrorSincronizacion(false);
    setAvisoSincronizacion('Enviando registros pendientes al servidor…');
    try {
      await sincronizacion.enviarAhora();
      if (!montado.current || generacionSeguridad.current !== gen) return;
      const resumen = await resumenPendientesReinicio(db);
      if (!montado.current || generacionSeguridad.current !== gen) return;
      setResumenPendientes(resumen);
      if (resumen.totalPendientes === 0) {
        setAvisoSincronizacion(null);
        setHuboErrorSincronizacion(false);
        setPaso('confirmacion');
        notificar(TEXTO_REGISTROS_ENVIADOS);
      } else if (resumen.pendientesConConsentimiento > 0) {
        setHuboErrorSincronizacion(true);
        setAvisoSincronizacion(
          'No se pudieron enviar todos los registros. Puedes intentar de nuevo o reiniciar sin sincronizar.',
        );
      } else {
        setHuboErrorSincronizacion(false);
        setAvisoSincronizacion('Los registros con permiso de envío ya se enviaron al servidor.');
      }
    } catch {
      if (!montado.current || generacionSeguridad.current !== gen) return;
      setHuboErrorSincronizacion(true);
      setAvisoSincronizacion(
        'No se pudieron enviar los registros pendientes. Puedes intentar de nuevo o reiniciar sin sincronizar.',
      );
    } finally {
      sincronizandoRef.current = false;
      if (montado.current && generacionSeguridad.current === gen) {
        setSincronizando(false);
      }
    }
  };

  const continuarConfirmacion = () => {
    if (sincronizando || reiniciandoRef.current) return;
    setErrorReinicio(null);
    setPaso('confirmacion');
  };

  const confirmarReinicio = async () => {
    if (reiniciandoRef.current) return;
    const gen = generacionSeguridad.current;
    reiniciandoRef.current = true;
    setReiniciando(true);
    setErrorReinicio(null);
    try {
      const reiniciado = await sincronizacion.reiniciarDispositivo();
      if (!reiniciado) {
        if (montado.current && generacionSeguridad.current === gen) {
          setErrorReinicio('No pudimos reiniciar el dispositivo. Intenta de nuevo.');
        }
        return;
      }
      vaciarAvisos();
      reiniciarSellosVistos();
      await refrescarSesion();
      // La navegacion a Bienvenida ocurre solo por el <Redirect href="/bienvenida" /> cuando
      // refrescarSesion() actualiza la sesion a null (hallazgo O1 de CP-12, commit b0364f0).
    } catch {
      if (montado.current && generacionSeguridad.current === gen) {
        setErrorReinicio('No pudimos reiniciar el dispositivo. Intenta de nuevo.');
      }
    } finally {
      reiniciandoRef.current = false;
      if (montado.current && generacionSeguridad.current === gen) {
        setReiniciando(false);
      }
    }
  };

  const pasoVista: PasoVistaReinicio = (() => {
    switch (paso) {
      case 'sin_pin':
        return {
          tipo: 'sin_pin',
          actualizando: actualizandoConfig,
          resultadoActualizacion: resultadoConfig,
        };
      case 'pin':
        return {
          tipo: 'pin',
          pin,
          verificando,
          error: errorPin,
          bloqueado: estadoPin.bloqueado,
          restanteMs: estadoPin.restanteMs,
          actualizando: actualizandoConfig,
          resultadoActualizacion: resultadoConfig,
        };
      case 'pendientes':
        return {
          tipo: 'pendientes',
          totalPendientes: resumenPendientes.totalPendientes,
          pendientesConConsentimiento: resumenPendientes.pendientesConConsentimiento,
          puedeSincronizar:
            resumenPendientes.pendientesConConsentimiento > 0 && sincronizacion.urlConfigurada,
          sincronizando,
          avisoSincronizacion,
          huboErrorSincronizacion,
        };
      case 'confirmacion':
        return {
          tipo: 'confirmacion',
          totalPendientes: resumenPendientes.totalPendientes,
          reiniciando,
          errorReinicio,
        };
    }
  })();

  return (
    <VistaReinicioDispositivo
      paso={pasoVista}
      onAtras={volver}
      onCambiarPin={cambiarPin}
      onValidarPin={() => void validarPin()}
      onActualizarConfiguracion={() => void actualizarConfiguracion()}
      onSincronizarAntes={() => void sincronizarAntes()}
      onContinuarConfirmacion={continuarConfirmacion}
      onConfirmarReinicio={() => void confirmarReinicio()}
    />
  );
}

const estilos = StyleSheet.create({
  centrado: { justifyContent: 'center' },
});
