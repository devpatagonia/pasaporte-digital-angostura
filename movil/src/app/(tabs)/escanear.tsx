import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Platform, StyleSheet } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Redirect, useIsFocused, useRouter } from 'expo-router';

import { registrarVisita } from '@/datos/repoVisitas';
import { useDatos } from '@/datos/expo/ProveedorDatos';
import { guardarAviso, marcarLectura } from '@/estado/avisosEstacion';
import { VistaEscaner } from '@/ui';

const MENSAJE_INVALIDO = 'Ese código no corresponde a una estación del recorrido';
const MENSAJE_FALLO = 'No pudimos registrar la visita. Intenta de nuevo.';
// Un QR se considera «todavía en cuadro» mientras llegue de nuevo antes de este plazo; pasado, salió del cuadro
// (la cámara entrega el mismo código varias veces por segundo) y el visor vuelve a «Buscando código…».
const SALIDA_CUADRO_MS = 2000;

type EstadoLector = 'buscando' | 'reconocido' | 'no_reconocido';

/** Escanear (HU04, CU-04, CP-02 a CP-04): QR y código manual siguen el mismo camino hasta registrarVisita. */
export default function Escanear() {
  const { db, dependencias, sesion } = useDatos();
  const router = useRouter();
  const enfocada = useIsFocused();
  const [permiso, pedirPermiso] = useCameraPermissions();

  const [estado, setEstado] = useState<EstadoLector>('buscando');
  const [valor, setValor] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [linterna, setLinterna] = useState(false);
  // Seguro de «operación en curso»: una sola visita a la vez, para el QR y para el código manual.
  const enCurso = useRef(false);
  // Último QR visto y cuándo: el mismo código no se vuelve a procesar mientras siga en cuadro (ni al volver
  // a la pestaña con el panel todavía enfrente). Es el enfriamiento por código, solo de la cámara.
  const ultimoQr = useRef<{ data: string; visto: number } | null>(null);
  // true mientras el visor muestra «Código no reconocido» por un QR (no por el campo manual).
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
    setOcupado(false);
    setLinterna(false);
    setValor('');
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
    async (entrada: string, metodo: 'qr' | 'manual') => {
      if (enCurso.current) return;
      enCurso.current = true;
      limpiarTemporizador();
      // Escribir a mano toma el mando: si el visor mostraba un QR inválido, vuelve a «Buscando código…».
      if (metodo === 'manual' && visorInvalido.current) {
        visorInvalido.current = false;
        setEstado('buscando');
      }
      const inicio = Date.now();
      setOcupado(true);
      setError(null);
      try {
        const resultado = await registrarVisita(db, { entrada, metodo }, dependencias);
        if (resultado.estado === 'codigo_invalido') {
          setError(MENSAJE_INVALIDO);
          setOcupado(false);
          enCurso.current = false;
          // El visor solo cambia por lo que lee la cámara, no por lo que se escribe.
          if (metodo === 'qr') {
            setEstado('no_reconocido');
            visorInvalido.current = true;
            armarSalidaDelCuadro();
          }
          return;
        }
        const codigo = resultado.estacion.codigo;
        if (resultado.estado === 'registrada') {
          guardarAviso(codigo, {
            sello: true,
            insignias: resultado.insigniasNuevas.map((insignia) => insignia.nombre),
          });
        }
        marcarLectura(codigo, inicio);
        if (metodo === 'qr') setEstado('reconocido');
        setOcupado(false);
        // QR: el seguro sigue puesto hasta que la pestaña pierde el foco. Manual: se libera (acción deliberada).
        if (metodo === 'manual') enCurso.current = false;
        router.push(`/estacion/${codigo}`);
      } catch {
        enCurso.current = false;
        if (metodo === 'qr') setEstado('buscando');
        setError(MENSAJE_FALLO);
        setOcupado(false);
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
    void procesar(data, 'qr');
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
      valor={valor}
      onCambiarValor={(texto) => {
        setValor(texto);
        if (error !== null) setError(null);
      }}
      onAbrir={() => {
        void procesar(valor, 'manual');
      }}
      error={error}
      ocupado={ocupado}
    />
  );
}
