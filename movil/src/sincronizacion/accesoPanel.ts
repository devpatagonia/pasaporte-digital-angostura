// Acceso del personal al panel de administracion web (fase 4b, P4). Logica pura.
//
// La app no guarda ni envia credenciales: tras validar el PIN local del centro (HU20) solo abre la
// direccion del panel en el navegador del telefono, donde el personal inicia sesion como siempre.
import { normalizarUrlBase } from './configuracion';

/** Ruta del panel SQLAdmin dentro del servidor central. */
export const RUTA_PANEL = '/admin/';

/**
 * Direccion del panel a partir de la URL base del servidor (EXPO_PUBLIC_URL_API), o null si no esta
 * configurada o no es valida (entonces la app explica que falta y no abre nada).
 */
export function urlPanelAdministracion(urlBase: string | null | undefined): string | null {
  const base = normalizarUrlBase(urlBase);
  return base === null ? null : `${base}${RUTA_PANEL}`;
}
