// Codigo de recuperacion del avatar en el almacen seguro (expo-secure-store en la app; memoria en pruebas).
// NUNCA se guarda en SQLite, ni va a logs, errores o estados (08_avatar.md). Se guarda junto con el
// id_avatar al que pertenece: asi un codigo que quedo de un avatar anterior (o de una creacion que se
// corto a mitad) nunca se confunde con el del avatar actual.
import type { AlmacenTokens } from '@/datos/dependencias';
import { esCodigoRecuperacion } from '@/dominio/avatar';

/** Clave propia en SecureStore (solo [A-Za-z0-9._-]). */
export const CLAVE_CODIGO_AVATAR = 'pasaporte.avatar.codigo';

interface CodigoGuardado {
  id_avatar: string;
  codigo: string;
}

export async function guardarCodigoAvatar(
  almacen: AlmacenTokens,
  idAvatar: string,
  codigo: string,
): Promise<void> {
  const valor: CodigoGuardado = { id_avatar: idAvatar, codigo };
  await almacen.guardar(CLAVE_CODIGO_AVATAR, JSON.stringify(valor));
}

/** Codigo guardado y su avatar, o null si no hay o lo guardado no es valido. Nunca lanza. */
export async function leerCodigoGuardado(almacen: AlmacenTokens): Promise<CodigoGuardado | null> {
  try {
    const texto = await almacen.leer(CLAVE_CODIGO_AVATAR);
    if (texto === null) return null;
    const valor = JSON.parse(texto) as Partial<CodigoGuardado> | null;
    if (
      valor === null ||
      typeof valor.id_avatar !== 'string' ||
      valor.id_avatar.length === 0 ||
      !esCodigoRecuperacion(valor.codigo)
    ) {
      return null;
    }
    return { id_avatar: valor.id_avatar, codigo: valor.codigo };
  } catch {
    return null;
  }
}

/** Codigo del avatar `idAvatar`, o null si el guardado es de otro avatar o no hay. */
export async function leerCodigoAvatar(
  almacen: AlmacenTokens,
  idAvatar: string,
): Promise<string | null> {
  const guardado = await leerCodigoGuardado(almacen);
  return guardado !== null && guardado.id_avatar === idAvatar ? guardado.codigo : null;
}

/** Borra el codigo del telefono. Nunca lanza (HU14 no debe fallar por esto). */
export async function borrarCodigoAvatar(almacen: AlmacenTokens): Promise<void> {
  try {
    await almacen.borrar(CLAVE_CODIGO_AVATAR);
  } catch {
    // Se reintenta en la proxima lectura del estado (limpieza de codigos huerfanos).
  }
}
