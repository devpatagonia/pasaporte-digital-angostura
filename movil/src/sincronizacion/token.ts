// Credencial de la sesion (05_api.md, decision C6): la genera la app, 32 bytes aleatorios en
// base64url sin relleno (43 caracteres). Se guarda SOLO en el almacen seguro (expo-secure-store),
// con una clave por uuid_sesion; nunca en SQLite (la columna sesion.token queda en desuso), ni en
// logs, errores, pantallas o estados. El servidor guarda solo su SHA-256.
import type { AlmacenTokens } from '@/datos/dependencias';
import { esUuidV4 } from '@/dominio/uuid';

export const BYTES_TOKEN = 32;
export const LARGO_TOKEN = 43;
const PREFIJO_CLAVE = 'pasaporte.token.';
const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const PATRON_TOKEN = /^[A-Za-z0-9_-]{43}$/;

/** base64url sin relleno (RFC 4648 §5). Sin Buffer ni btoa: funciona igual en Hermes y Node. */
export function codificarBase64Url(bytes: Uint8Array): string {
  let salida = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const triple = (a << 16) | (b << 8) | c;
    salida += ALFABETO[(triple >> 18) & 63] + ALFABETO[(triple >> 12) & 63];
    if (i + 1 < bytes.length) salida += ALFABETO[(triple >> 6) & 63];
    if (i + 2 < bytes.length) salida += ALFABETO[triple & 63];
  }
  return salida;
}

/**
 * true si es un token canonico de 32 bytes: 43 caracteres base64url y los 2 bits sobrantes del
 * ultimo caracter en cero (el servidor exige la forma canonica).
 */
export function esTokenValido(valor: unknown): valor is string {
  if (typeof valor !== 'string' || !PATRON_TOKEN.test(valor)) return false;
  return (ALFABETO.indexOf(valor[LARGO_TOKEN - 1]) & 3) === 0;
}

/** Token nuevo a partir de 32 bytes aleatorios criptograficos. */
export function generarToken(bytesAleatorios: (cantidad: number) => Uint8Array): string {
  const bytes = bytesAleatorios(BYTES_TOKEN);
  if (bytes.length !== BYTES_TOKEN) {
    throw new Error('El generador de bytes aleatorios no entrego 32 bytes');
  }
  return codificarBase64Url(bytes);
}

/** Clave del almacen seguro para la sesion: solo [A-Za-z0-9._-] (restriccion de SecureStore). */
export function claveToken(uuidSesion: string): string {
  if (!esUuidV4(uuidSesion)) {
    throw new Error('La sesion no tiene un UUID v4 valido');
  }
  return PREFIJO_CLAVE + uuidSesion.toLowerCase();
}

/**
 * Devuelve el token de la sesion; si no existe (o lo guardado no es valido), genera uno y lo
 * guarda. Quien llama debe haber verificado el consentimiento: sin consentimiento no se genera
 * token (RN09). Ningun error que lance incluye el token.
 */
export async function obtenerOCrearToken(
  almacen: AlmacenTokens,
  uuidSesion: string,
  bytesAleatorios: (cantidad: number) => Uint8Array,
): Promise<string> {
  const clave = claveToken(uuidSesion);
  const guardado = await almacen.leer(clave);
  if (esTokenValido(guardado)) {
    return guardado;
  }
  const nuevo = generarToken(bytesAleatorios);
  await almacen.guardar(clave, nuevo);
  return nuevo;
}

/** Almacen en memoria para pruebas y para el script extremo a extremo. */
export function crearAlmacenTokensMemoria(): AlmacenTokens & { claves(): string[] } {
  const datos = new Map<string, string>();
  return {
    leer: async (clave) => datos.get(clave) ?? null,
    guardar: async (clave, valor) => {
      datos.set(clave, valor);
    },
    borrar: async (clave) => {
      datos.delete(clave);
    },
    claves: () => [...datos.keys()],
  };
}
