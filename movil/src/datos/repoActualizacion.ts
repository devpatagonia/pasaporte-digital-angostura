// Estado persistente de la actualizacion de contenido (etapa 5c), en la tabla `ajuste`.
// Nada del visitante: solo horas de consulta y la huella de un paquete descartado.
import type { Ejecutor } from './baseDatos';
import { versionVigente } from './cargaContenido';

/** Hora (ISO 8601) de la ultima consulta a version-vigente que TERMINO (ver 02_datos_locales.md). */
export const CLAVE_ULTIMA_CONSULTA = 'contenido.ultima_consulta';

/** Hora (ISO 8601) de la ultima consulta a configuracion-centro que TERMINO (HU20). */
export const CLAVE_ULTIMA_CONSULTA_CENTRO = 'centro.ultima_consulta';

/**
 * 'numero:sha256' del ultimo paquete descargado con huella correcta pero contenido invalido.
 * Evita volver a descargarlo en cada consulta automatica mientras el servidor no publique otro.
 */
export const CLAVE_PAQUETE_DESCARTADO = 'contenido.paquete_descartado';

export async function leerAjuste(ejecutor: Ejecutor, clave: string): Promise<string | null> {
  const fila = await ejecutor.primero<{ valor: string }>(
    'SELECT valor FROM ajuste WHERE clave = ?',
    [clave],
  );
  return fila?.valor ?? null;
}

export async function guardarAjuste(
  ejecutor: Ejecutor,
  clave: string,
  valor: string,
): Promise<void> {
  await ejecutor.ejecutar('INSERT OR REPLACE INTO ajuste (clave, valor) VALUES (?, ?)', [
    clave,
    valor,
  ]);
}

export async function borrarAjuste(ejecutor: Ejecutor, clave: string): Promise<void> {
  await ejecutor.ejecutar('DELETE FROM ajuste WHERE clave = ?', [clave]);
}

/**
 * Numero de la version de contenido instalada mas alta (la que usaran las sesiones nuevas),
 * o null si no hay contenido. La sesion en curso puede seguir en una anterior (RN01).
 */
export async function versionContenidoInstalada(ejecutor: Ejecutor): Promise<number | null> {
  return (await versionVigente(ejecutor))?.numero ?? null;
}
