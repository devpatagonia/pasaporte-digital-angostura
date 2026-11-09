import { useRef, useState } from 'react';
import { Redirect, useRouter } from 'expo-router';

import { useDatos } from '@/datos/expo/ProveedorDatos';
import {
  abrirEstacionPorCodigo,
  MENSAJE_CODIGO_INVALIDO,
  MENSAJE_FALLO_VISITA,
} from '@/estado/abrirEstacion';
import { VistaIngresarCodigo } from '@/ui';

/**
 * Ingresar código (HU04, CU-05, CP-03, CP-04): pantalla dedicada, a un toque desde Escanear. Mismo camino que
 * el QR: parser → registrarVisita → estación. Al abrir la estación reemplaza esta pantalla, para que «atrás»
 * vuelva a Escanear.
 */
export default function IngresarCodigo() {
  const { db, dependencias, sesion } = useDatos();
  const router = useRouter();
  const [valor, setValor] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  // Seguro contra doble toque mientras se registra.
  const enCurso = useRef(false);

  if (sesion === null) return <Redirect href="/bienvenida" />;

  const abrir = async () => {
    if (enCurso.current) return;
    enCurso.current = true;
    setOcupado(true);
    setError(null);
    try {
      const resultado = await abrirEstacionPorCodigo(db, dependencias, valor, 'manual');
      if (resultado.tipo === 'invalido') {
        setError(MENSAJE_CODIGO_INVALIDO);
        return;
      }
      router.replace(`/estacion/${resultado.codigo}`);
    } catch {
      setError(MENSAJE_FALLO_VISITA);
    } finally {
      enCurso.current = false;
      setOcupado(false);
    }
  };

  const volver = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/escanear');
  };

  return (
    <VistaIngresarCodigo
      testID="pantalla-ingresar-codigo"
      valor={valor}
      onCambiarValor={(texto) => {
        setValor(texto);
        if (error !== null) setError(null);
      }}
      onAbrir={() => {
        void abrir();
      }}
      error={error}
      ocupado={ocupado}
      onAtras={volver}
    />
  );
}
