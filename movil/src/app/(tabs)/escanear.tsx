import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Platform, StyleSheet } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Redirect, useIsFocused, useRouter } from 'expo-router';

import { useDatos } from '@/datos/expo/ProveedorDatos';
import {
  abrirEstacionPorCodigo,
  MENSAJE_CODIGO_INVALIDO,
  MENSAJE_FALLO_VISITA,
} from '@/estado/abrirEstacion';
import { VistaEscaner } from '@/ui';

// Un QR se considera «todavía en cuadro» mientras llegue de nuevo antes de este plazo; pasado, salió del cuadro
// (la cámara entrega el mismo código varias veces por segundo) y el visor vuelve a «Buscando código…».
const SALIDA_CUADRO_MS = 2000;

type EstadoLector = 'buscando' | 'reconocido' | 'no_reconocido';

/**
 * Escanear (HU04, CU-04): cámara a pantalla completa sin desplazamiento. El código a mano vive en su propia
 * pantalla (/ingresar-codigo); ambos siguen el mismo camino hasta registrarVisita (abrirEstacionPorCodigo).
 */
export default function Escanear() {
  const { db, dependencias, sesion } = useDatos();
  const router = useRouter();
  const enfocada = useIsFocused();
  const [permiso, pedirPermiso] = useCameraPermissions();

  const [estado, setEstado] = useState<EstadoLector>('buscando');
  const [error, setError] = useState<string | null>(null);
  const [linterna, setLinterna] = useState(false);
  // Seguro de «operación en curso»: una sola visita a la vez.
  const enCurso = useRef(false);
  // Último QR visto y cuándo: el mismo código no se vuelve a procesar mientras siga en cuadro (ni al volver
  // a la pestaña con el panel todavía enfrente). Es el enfriamiento por código.
  const ultimoQr = useRef<{ data: string; visto: number } | null>(null);
  // true mientras el visor muestra «Código no reconocido».
  const visorInvalido = useRef(false);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);

  const limpiarTemporizador = useCallback(() => {
    if (temporizador.current !== null) clearTimeout(temporizador.current);
    temporizador.current = null;
  }, []);

  // Devuelve el visor a «Buscando código…» cuando el QR inválido sale del cuadro (se renueva con cada lectura).
  const armarSalidaDelCuadro = useCallback(() => {
    limpiarTemporizador();
    temporizador.current = setTimeout(() => {
      visorInvalido.current = false;
      setEstado('buscando');
      setError(null);
    }, SALIDA_CUADRO_MS);
  }, [limpiarTemporizador]);

  // Al ganar o perder el foco el lector queda como nuevo (estado ajustado en el render, sin efecto).
  const [enfocadaPrevia, setEnfocadaPrevia] = useState(enfocada);
  if (enfocadaPrevia !== enfocada) {
    setEnfocadaPrevia(enfocada);
    setEstado('buscando');
    setError(null);
    setLinterna(false);
  }
  useEffect(() => {
    limpiarTemporizador();
    enCurso.current = false;
    visorInvalido.current = false;
    // Al volver, el panel que se leyó puede seguir enfrente: cuenta como «visto ahora».
    if (ultimoQr.current !== null) ultimoQr.current.visto = Date.now();
    return limpiarTemporizador;
  }, [enfocada, limpiarTemporizador]);

  const procesar = useCallback(
    async (data: string) => {
      if (enCurso.current) return;
      enCurso.current = true;
      limpiarTemporizador();
      try {
        const resultado = await abrirEstacionPorCodigo(db, dependencias, data, 'qr');
        if (resultado.tipo === 'invalido') {
          enCurso.current = false;
          setEstado('no_reconocido');
          setError(MENSAJE_CODIGO_INVALIDO);
          visorInvalido.current = true;
          armarSalidaDelCuadro();
          return;
        }
        // El seguro sigue puesto hasta que la pestaña pierde el foco (la estación se abre encima).
        setEstado('reconocido');
        setError(null);
        router.push(`/estacion/${resultado.codigo}`);
      } catch {
        enCurso.current = false;
        setEstado('buscando');
        setError(MENSAJE_FALLO_VISITA);
      }
    },
    [db, dependencias, router, limpiarTemporizador, armarSalidaDelCuadro],
  );

  // Lectura de la cámara: el mismo código que sigue en cuadro no se reprocesa ni se vuelve a anunciar.
  const alEscanear = (data: string) => {
    const ahora = Date.now();
    const ultimo = ultimoQr.current;
    if (ultimo !== null && ultimo.data === data && ahora - ultimo.visto < SALIDA_CUADRO_MS) {
      ultimo.visto = ahora;
      if (visorInvalido.current) armarSalidaDelCuadro();
      return;
    }
    ultimoQr.current = { data, visto: ahora };
    void procesar(data);
  };

  if (sesion === null) return <Redirect href="/bienvenida" />;

  const concedido = permiso?.granted === true;
  const estadoPermiso = concedido
    ? 'concedido'
    : // Si el sistema aún deja pedir el permiso (Android tras el primer rechazo) se ofrece antes que los ajustes.
      permiso !== null && permiso.status === 'denied' && !permiso.canAskAgain
      ? 'denegado'
      : 'explicacion';
  // En iPad no hay linterna; en el resto se ofrece (si el equipo no la tiene, no hace nada).
  const hayLinterna = Platform.OS === 'android' || (Platform.OS === 'ios' && !Platform.isPad);

  return (
    <VistaEscaner
      testID="pantalla-escanear"
      estado={estado}
      permiso={estadoPermiso}
      camara={
        // La cámara solo existe con la pestaña enfocada y el permiso concedido.
        enfocada && concedido ? (
          <CameraView
            testID="camara"
            style={StyleSheet.absoluteFill}
            facing="back"
            enableTorch={linterna}
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={({ data }) => alEscanear(data)}
          />
        ) : null
      }
      onPedirPermiso={() => {
        void pedirPermiso();
      }}
      onAbrirAjustes={() => {
        void Linking.openSettings();
      }}
      linterna={
        hayLinterna && concedido
          ? { activa: linterna, onAlternar: () => setLinterna((activa) => !activa) }
          : undefined
      }
      onIngresarCodigo={() => router.push('/ingresar-codigo')}
      error={error}
    />
  );
}
