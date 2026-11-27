import type { BaseDatos } from '@/datos/baseDatos';
import type { DependenciasSincronizacion } from '@/datos/dependencias';
import {
  borradosPendientes,
  marcarEvidenciaEnvio,
  prepararLimpiezaToken,
  terminarLimpiezaToken,
} from '@/datos/repoBorrado';

import { solicitarBorrado } from './clienteApi';
import { claveToken, esTokenValido } from './token';

/** null si no hace falta un reintento programado. Cada fase se puede repetir tras un cierre. */
export async function procesarBorradosPendientes(
  db: BaseDatos,
  deps: DependenciasSincronizacion,
  detenido: () => boolean,
  envioEnCurso: (uuid: string) => boolean,
): Promise<number | null> {
  const { almacenTokens, urlBase, plataforma } = deps;
  let espera: number | null = null;
  for (const borrado of await borradosPendientes(db)) {
    if (detenido()) break;
    const uuid = borrado.uuid_sesion;
    if (envioEnCurso(uuid)) continue;
    const clave = claveToken(uuid);
    try {
      if (borrado.fase === 'pendiente') {
        const token = await almacenTokens.leer(clave);
        if (!esTokenValido(token)) {
          const hayEvidencia = borrado.evidencia_envio === 1 || token !== null;
          await prepararLimpiezaToken(db, uuid, hayEvidencia ? 'fallido' : null);
        } else {
          // Un 201 perdido, o un 401 posterior, puede dejar registrada_en en NULL.
          if (!borrado.evidencia_envio) await marcarEvidenciaEnvio(db, uuid);
          if (detenido() || urlBase === null || plataforma === null) continue;
          const resultado = await solicitarBorrado({ ...deps, urlBase }, uuid, token);
          if (resultado.estado === 'reintentar') {
            espera = Math.max(espera ?? 0, resultado.esperaMinimaMs);
            break;
          }
          await prepararLimpiezaToken(db, uuid, resultado.estado);
        }
      }
      await almacenTokens.borrar(clave);
      await terminarLimpiezaToken(db, uuid);
    } catch {
      // No se propaga el error de red o del almacén, que podría incluir la clave o el token.
      espera ??= 0;
    }
  }
  return espera;
}
