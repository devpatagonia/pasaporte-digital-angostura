// Dependencias reales del cliente del avatar: mismo fetch, SecureStore y URL base que la sincronizacion.
import { dependenciasSincronizacionExpo } from '@/sincronizacion/expo/dependenciasSincronizacionExpo';

import type { DependenciasAvatar } from '../clienteAvatar';

export function dependenciasAvatarExpo(): DependenciasAvatar {
  const sincronizacion = dependenciasSincronizacionExpo();
  return {
    fetch: (url, opciones) => fetch(url, opciones),
    almacen: sincronizacion.almacenTokens,
    urlBase: sincronizacion.urlBase,
    ahora: () => new Date().toISOString(),
    programar: sincronizacion.programar,
  };
}
