// Hook de la interfaz para la actualizacion de contenido (etapa 5c). Lo provee
// ProveedorActualizacion, que ProveedorDatos ya monta alrededor de toda la app.
//
// Uso (p. ej. en Ajustes):
//   const { versionInstalada, buscando, ultimoResultado, buscarContenidoNuevo } =
//     useActualizacionContenido();
//   await buscarContenidoNuevo({ ignorarIntervalo: true }); // boton «Buscar contenido nuevo»
//
// Campos:
//   versionInstalada: numero de la version de contenido mas alta instalada (la de las sesiones
//     nuevas), o null mientras se lee. La sesion en curso puede seguir en una anterior (RN01):
//     su numero sale de su propio id_version.
//   buscando: hay una busqueda en curso (automatica o manual).
//   ultimoResultado: ResultadoActualizacion de la ultima busqueda terminada, o null.
//   buscarContenidoNuevo(opciones?): consulta e instala si hay una version mayor. Nunca rechaza:
//     devuelve { estado: 'instalada' | 'sin_novedad' | 'error', ... }. Si ya hay una en curso
//     sobre la misma base (de cualquier disparo o montaje), devuelve esa: candado de modulo en
//     actualizadorContenido, sin descargas ni instalaciones duplicadas.
// Disparos automaticos (sin hacer nada en las pantallas): al abrir la app y al volver a primer
// plano, como mucho una consulta por hora.
import { createContext, useContext } from 'react';

import type { OpcionesBusquedaCentro, ResultadoActualizacionCentro } from './actualizadorCentro';
import type { OpcionesBusqueda, ResultadoActualizacion } from './actualizadorContenido';

export type {
  CausaErrorConfiguracionCentro,
  OpcionesBusquedaCentro,
  ResultadoActualizacionCentro,
} from './actualizadorCentro';
export type {
  CausaErrorActualizacion,
  OpcionesBusqueda,
  ResultadoActualizacion,
} from './actualizadorContenido';

export interface ValorActualizacion {
  versionInstalada: number | null;
  buscando: boolean;
  ultimoResultado: ResultadoActualizacion | null;
  buscarContenidoNuevo: (opciones?: OpcionesBusqueda) => Promise<ResultadoActualizacion>;
  modoEquipoCentro: boolean;
  actualizarConfiguracionCentro: (
    opciones?: OpcionesBusquedaCentro,
  ) => Promise<ResultadoActualizacionCentro>;
}

/** Valor neutro para mocks en pruebas de pantallas. */
export const VALOR_SIN_ACTUALIZADOR: ValorActualizacion = {
  versionInstalada: null,
  buscando: false,
  ultimoResultado: null,
  buscarContenidoNuevo: () => Promise.resolve({ estado: 'error', causa: 'sin_configurar' }),
  modoEquipoCentro: false,
  actualizarConfiguracionCentro: () => Promise.resolve({ estado: 'desactivado' }),
};

export const ContextoActualizacion = createContext<ValorActualizacion | null>(null);

/** Estado de la actualizacion de contenido. Debe usarse dentro de ProveedorDatos. */
export function useActualizacionContenido(): ValorActualizacion {
  const valor = useContext(ContextoActualizacion);
  if (valor === null) {
    throw new Error('useActualizacionContenido debe usarse dentro de ProveedorDatos');
  }
  return valor;
}
