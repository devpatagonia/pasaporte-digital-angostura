// Crea el actualizador de contenido sobre la base abierta y conecta los disparadores:
//   - al abrir la app (montaje);
//   - al volver a primer plano (AppState 'active');
//   - el boton de la interfaz (buscarContenidoNuevo del hook, con ignorarIntervalo).
// Las consultas automaticas respetan el minimo de 1 hora. Todo es asincrono, nunca bloquea ni
// rompe la interfaz (el actualizador no lanza). No envia nada del visitante.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { AppState } from 'react-native';

import type { BaseDatos } from '@/datos/baseDatos';
import type { DependenciasActualizacion } from '@/datos/dependencias';
import { versionContenidoInstalada } from '@/datos/repoActualizacion';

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

export function ProveedorActualizacion({
  db,
  children,
  dependencias,
}: PropsProveedorActualizacion) {
  // Funcion que busca y refresca el estado; cambia con cada montaje (ver efecto).
  const buscarRef = useRef<(opciones?: OpcionesBusqueda) => Promise<ResultadoActualizacion>>(() =>
    Promise.resolve(SIN_ACTUALIZADOR),
  );
  const [versionInstalada, setVersionInstalada] = useState<number | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [ultimoResultado, setUltimoResultado] = useState<ResultadoActualizacion | null>(null);

  useEffect(() => {
    let activo = true;
    const a = crearActualizadorContenido(db, dependencias ?? dependenciasActualizacionExpo());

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
      if (__DEV__ && resultado.estado !== 'sin_novedad') {
        console.info(
          resultado.estado === 'instalada'
            ? `Contenido v${resultado.numero} instalado desde el servidor`
            : `Actualizacion de contenido: ${resultado.causa}`,
        );
      }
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
  const valor = useMemo<ValorActualizacion>(
    () => ({ versionInstalada, buscando, ultimoResultado, buscarContenidoNuevo }),
    [versionInstalada, buscando, ultimoResultado, buscarContenidoNuevo],
  );

  return <ContextoActualizacion.Provider value={valor}>{children}</ContextoActualizacion.Provider>;
}
