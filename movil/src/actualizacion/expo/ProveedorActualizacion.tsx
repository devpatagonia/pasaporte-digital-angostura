// Crea el actualizador de contenido sobre la base abierta y conecta los disparadores:
//   - al abrir la app (montaje);
//   - al volver a primer plano (AppState 'active');
//   - el boton de la interfaz (buscarContenidoNuevo del hook, con ignorarIntervalo).
// Las consultas automaticas respetan el minimo de 1 hora. Todo es asincrono, nunca bloquea ni
// rompe la interfaz (el actualizador no lanza). No envia nada del visitante.
// Disparos que coinciden (apertura + 'active', doble montaje de StrictMode, boton) se unen a la
// busqueda en curso por el candado de modulo del actualizador: una consulta, una descarga.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { AppState } from 'react-native';

import type { BaseDatos } from '@/datos/baseDatos';
import type { DependenciasActualizacion } from '@/datos/dependencias';
import { versionContenidoInstalada } from '@/datos/repoActualizacion';
import { esModoEquipoCentro } from '@/dominio/pin';

import type { OpcionesBusquedaCentro, ResultadoActualizacionCentro } from '../actualizadorCentro';
import {
  crearActualizadorContenido,
  type OpcionesBusqueda,
  type ResultadoActualizacion,
} from '../actualizadorContenido';
import { ContextoActualizacion, type ValorActualizacion } from '../useActualizacionContenido';
import { dependenciasActualizacionExpo } from './dependenciasActualizacionExpo';

export interface PropsProveedorActualizacion {
  db: BaseDatos;
  children: ReactNode;
  /** Solo pruebas: dependencias inyectadas (por omision, las reales de expo). */
  dependencias?: DependenciasActualizacion;
}

const SIN_ACTUALIZADOR: ResultadoActualizacion = { estado: 'error', causa: 'interno' };
const CENTRO_DESACTIVADO: ResultadoActualizacionCentro = { estado: 'desactivado' };

// Resultados ya anunciados en la consola de Metro. Causa del aviso doble visto en el emulador
// (captura 11d): al recargar, la apertura y el 'active' de Android (onHostResume emite 'active'
// aunque ya lo estuviera) llamaban a `buscar` mientras corria la primera busqueda; ambas se unian
// a la MISMA descarga e instalacion, pero cada llamador imprimia el resultado. Todas las llamadas
// unidas a una busqueda (de este u otro montaje) reciben el mismo objeto: se anuncia una sola vez.
const anunciados = new WeakSet<ResultadoActualizacion>();

function anunciar(resultado: ResultadoActualizacion): void {
  if (!__DEV__ || resultado.estado === 'sin_novedad' || anunciados.has(resultado)) return;
  anunciados.add(resultado);
  console.info(
    resultado.estado === 'instalada'
      ? `Contenido v${resultado.numero} instalado desde el servidor`
      : `Actualizacion de contenido: ${resultado.causa}`,
  );
}

export function ProveedorActualizacion({
  db,
  children,
  dependencias,
}: PropsProveedorActualizacion) {
  // Funcion que busca y refresca el estado; cambia con cada montaje (ver efecto).
  const buscarRef = useRef<(opciones?: OpcionesBusqueda) => Promise<ResultadoActualizacion>>(() =>
    Promise.resolve(SIN_ACTUALIZADOR),
  );
  const actualizarCentroRef = useRef<
    (opciones?: OpcionesBusquedaCentro) => Promise<ResultadoActualizacionCentro>
  >(() => Promise.resolve(CENTRO_DESACTIVADO));
  const modoEquipoCentro =
    dependencias !== undefined
      ? dependencias.modoEquipoCentro === true
      : esModoEquipoCentro(process.env.EXPO_PUBLIC_MODO_EQUIPO_CENTRO);
  const [versionInstalada, setVersionInstalada] = useState<number | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [ultimoResultado, setUltimoResultado] = useState<ResultadoActualizacion | null>(null);

  useEffect(() => {
    let activo = true;
    const deps = dependencias ?? dependenciasActualizacionExpo();
    const a = crearActualizadorContenido(db, deps);
    actualizarCentroRef.current = (opciones?: OpcionesBusquedaCentro) =>
      a.actualizarConfiguracionCentro(opciones);

    const leerVersion = async () => {
      try {
        const numero = await versionContenidoInstalada(db);
        if (activo) setVersionInstalada(numero);
      } catch {
        // Base cerrada o reiniciandose: se conserva lo mostrado.
      }
    };

    // Contador: un pedido manual puede encadenarse a uno automatico; «buscando» se apaga al
    // terminar el ultimo.
    let enCurso = 0;
    const buscar = async (opciones?: OpcionesBusqueda): Promise<ResultadoActualizacion> => {
      enCurso += 1;
      if (activo) setBuscando(true);
      const resultado = await a.buscarContenidoNuevo(opciones);
      enCurso -= 1;
      if (activo) {
        setUltimoResultado(resultado);
        setBuscando(enCurso > 0);
      }
      anunciar(resultado);
      await leerVersion();
      return resultado;
    };
    buscarRef.current = buscar;

    void leerVersion();
    void buscar();
    const suscripcion = AppState.addEventListener('change', (siguiente) => {
      if (siguiente === 'active') void buscar();
    });
    return () => {
      activo = false;
      suscripcion.remove();
    };
  }, [db, dependencias]);

  const buscarContenidoNuevo = useCallback(
    (opciones?: OpcionesBusqueda) => buscarRef.current(opciones),
    [],
  );
  const actualizarConfiguracionCentro = useCallback(
    (opciones?: OpcionesBusquedaCentro) => actualizarCentroRef.current(opciones),
    [],
  );
  const valor = useMemo<ValorActualizacion>(
    () => ({
      versionInstalada,
      buscando,
      ultimoResultado,
      buscarContenidoNuevo,
      modoEquipoCentro,
      actualizarConfiguracionCentro,
    }),
    [
      versionInstalada,
      buscando,
      ultimoResultado,
      buscarContenidoNuevo,
      modoEquipoCentro,
      actualizarConfiguracionCentro,
    ],
  );

  return <ContextoActualizacion.Provider value={valor}>{children}</ContextoActualizacion.Provider>;
}
