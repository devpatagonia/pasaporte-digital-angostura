import type { BaseDatos } from '@/datos/baseDatos';
import type { DependenciasSincronizacion } from '@/datos/dependencias';
import {
  borradosPendientes,
  leerRegistroPorBorrar,
  marcarEvidenciaEnvio,
  prepararLimpiezaToken,
  programarReconfirmacion,
  terminarLimpiezaToken,
} from '@/datos/repoBorrado';

import { solicitarBorrado } from './clienteApi';
import { claveToken, esTokenValido } from './token';

const PLAZO_RECONFIRMACION_MS = 5 * 60_000;

/** Los plazos de reconfirmación quedan en SQLite y se respetan incluso tras reabrir. */
export async function procesarBorradosPendientes(
  db: BaseDatos,
  deps: DependenciasSincronizacion,
  detenido: () => boolean,
  envioEnCurso: (uuid: string) => boolean,
  alCambiarEstado?: () => void | Promise<void>,
): Promise<{ reintentarEnMs: number | null; reconfirmarEnMs: number | null }> {
  const { almacenTokens, urlBase, plataforma } = deps;
  let reintentarEnMs: number | null = null;
  let reconfirmarEnMs: number | null = null;
  let redNoDisponible = false;
  const recordarReconfirmacion = (demora: number) => {
    reconfirmarEnMs = Math.min(reconfirmarEnMs ?? demora, demora);
  };
  const notificarCambioEstado = async () => {
    if (!alCambiarEstado || detenido()) return;
    try {
      await alCambiarEstado();
    } catch {
      // Un fallo al publicar el estado no debe interrumpir ni reintentar el borrado.
    }
  };
  for (const borrado of await borradosPendientes(db)) {
    if (detenido()) break;
    const uuid = borrado.uuid_sesion;
    if (envioEnCurso(uuid)) continue;
    const clave = claveToken(uuid);
    try {
      if (borrado.fase !== 'limpiar') {
        const registro = await leerRegistroPorBorrar(db, uuid);
        if (detenido()) break;
        if (registro === null) continue;
        if (registro.reconfirmar_en !== null) {
          const ahoraMs = Date.parse(deps.ahora());
          const demora = Date.parse(registro.reconfirmar_en) - ahoraMs;
          if (!Number.isFinite(demora) || demora > PLAZO_RECONFIRMACION_MS) {
            // Fecha ilegible o reloj atrasado: el plazo completo vuelve a contar desde ahora, de modo
            // que el segundo DELETE nunca se adelanta ni queda en espera indefinida.
            const cuando = new Date(ahoraMs + PLAZO_RECONFIRMACION_MS);
            if (Number.isFinite(cuando.getTime())) {
              await programarReconfirmacion(db, uuid, cuando.toISOString());
            }
            recordarReconfirmacion(PLAZO_RECONFIRMACION_MS);
            continue;
          }
          if (demora > 0) {
            recordarReconfirmacion(demora);
            continue;
          }
        }
        const token = await almacenTokens.leer(clave);
        if (detenido()) break;
        const debeAvisar = registro.avisar === 1;
        if (!esTokenValido(token)) {
          const hayEvidencia = borrado.evidencia_envio === 1 || token !== null;
          await prepararLimpiezaToken(db, uuid, hayEvidencia && debeAvisar ? 'fallido' : null);
          if (hayEvidencia && debeAvisar) await notificarCambioEstado();
        } else {
          // En instalaciones anteriores a la 007, el token puede ser la única evidencia.
          if (!borrado.evidencia_envio) {
            await marcarEvidenciaEnvio(db, uuid);
            registro.registro_posiblemente_despachado = 1;
            if (debeAvisar) await notificarCambioEstado();
            if (detenido()) break;
          }
          if (detenido() || urlBase === null || plataforma === null || redNoDisponible) continue;
          const resultado = await solicitarBorrado({ ...deps, urlBase }, uuid, token);
          if (detenido()) break;
          if (resultado.estado === 'reintentar') {
            reintentarEnMs = Math.max(reintentarEnMs ?? 0, resultado.esperaMinimaMs);
            redNoDisponible = true;
            continue;
          }
          if (
            resultado.estado === 'confirmado' &&
            borrado.fase === 'pendiente' &&
            registro.registro_posiblemente_despachado === 1 &&
            registro.registrada_en === null
          ) {
            const cuando = new Date(Date.parse(deps.ahora()) + PLAZO_RECONFIRMACION_MS);
            if (Number.isFinite(cuando.getTime())) {
              await programarReconfirmacion(db, uuid, cuando.toISOString());
            }
            recordarReconfirmacion(PLAZO_RECONFIRMACION_MS);
            continue;
          }
          await prepararLimpiezaToken(db, uuid, debeAvisar ? resultado.estado : null);
          if (debeAvisar) await notificarCambioEstado();
        }
      }
      if (detenido()) break;
      await almacenTokens.borrar(clave);
      await terminarLimpiezaToken(db, uuid);
    } catch {
      // No se propaga el error de red o del almacén, que podría incluir la clave o el token.
      reintentarEnMs ??= 0;
    }
  }
  return { reintentarEnMs, reconfirmarEnMs };
}
