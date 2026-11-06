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
// Tras un código no reconocido se vuelve a leer a los 2 s (evita repetir el mensaje en cada fotograma).
const ESPERA_REINTENTO_MS = 2000;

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
  // Seguro: un solo código en proceso a la vez (la cámara entrega el mismo QR muchas veces por segundo).
  const bloqueo = useRef(false);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);

  const limpiarTemporizador = () => {
    if (temporizador.current !== null) clearTimeout(temporizador.current);
    temporizador.current = null;
  };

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
    bloqueo.current = false;
    return limpiarTemporizador;
  }, [enfocada]);

  const procesar = useCallback(
    async (entrada: string, metodo: 'qr' | 'manual') => {
      if (bloqueo.current) return;
      bloqueo.current = true;
      const inicio = Date.now();
      setOcupado(true);
      setError(null);
      try {
        const resultado = await registrarVisita(db, { entrada, metodo }, dependencias);
        if (resultado.estado === 'codigo_invalido') {
          setEstado('no_reconocido');
          setError(MENSAJE_INVALIDO);
          setOcupado(false);
          // Se libera el seguro más tarde; el campo manual puede reintentarse de inmediato.
          limpiarTemporizador();
          temporizador.current = setTimeout(() => {
            bloqueo.current = false;
            setEstado('buscando');
          }, ESPERA_REINTENTO_MS);
          if (metodo === 'manual') bloqueo.current = false;
          return;
        }
        limpiarTemporizador();
        const codigo = resultado.estacion.codigo;
        if (resultado.estado === 'registrada') {
          guardarAviso(codigo, {
            sello: true,
            insignias: resultado.insigniasNuevas.map((insignia) => insignia.nombre),
          });
        }
        marcarLectura(codigo, inicio);
        setEstado('reconocido');
        setOcupado(false);
        // QR: el seguro sigue puesto hasta que la pestaña pierde el foco. Manual: se libera (es una acción deliberada).
        if (metodo === 'manual') bloqueo.current = false;
        router.push(`/estacion/${codigo}`);
      } catch {
        bloqueo.current = false;
        setEstado('buscando');
        setError(MENSAJE_FALLO);
        setOcupado(false);
      }
    },
    [db, dependencias, router],
  );

  if (sesion === null) return <Redirect href="/bienvenida" />;

  const concedido = permiso?.granted === true;
  const estadoPermiso = concedido
    ? 'concedido'
    : permiso !== null && permiso.status === 'denied'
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
            onBarcodeScanned={({ data }) => {
              void procesar(data, 'qr');
            }}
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
