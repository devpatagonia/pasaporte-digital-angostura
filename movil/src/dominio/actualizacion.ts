// Logica pura de la actualizacion de contenido desde el servicio central (etapa 5c).
// Sin red ni SQLite: la usan src/actualizacion/actualizadorContenido.ts y sus pruebas.

/** Minimo entre consultas automaticas a version-vigente: 1 hora. */
export const INTERVALO_CONSULTA_MS = 60 * 60 * 1000;

/** Tamano maximo del paquete de contenido (RNF12: <= 80 MB). */
export const TAMANO_MAXIMO_PAQUETE = 80 * 1024 * 1024;

/** Lo que responde GET /api/v1/version-vigente. */
export interface VersionPublicada {
  numero: number;
  tamano_bytes: number;
  /** Hex en minusculas (64 caracteres). */
  sha256: string;
}

const esEntero = (valor: unknown): valor is number =>
  typeof valor === 'number' && Number.isInteger(valor);

/**
 * Valida el cuerpo de version-vigente. Devuelve null si no tiene la forma del contrato
 * (p. ej. un portal cautivo que responde 200 con HTML): nunca se descarga con datos dudosos.
 */
export function interpretarVersionPublicada(cuerpo: unknown): VersionPublicada | null {
  if (typeof cuerpo !== 'object' || cuerpo === null || Array.isArray(cuerpo)) return null;
  const { numero, tamano_bytes: tamano, sha256 } = cuerpo as Record<string, unknown>;
  if (!esEntero(numero) || numero <= 0) return null;
  if (!esEntero(tamano) || tamano <= 0) return null;
  if (typeof sha256 !== 'string' || !/^[0-9a-fA-F]{64}$/.test(sha256)) return null;
  return { numero, tamano_bytes: tamano, sha256: sha256.toLowerCase() };
}

/**
 * Bytes UTF-8 del texto (el servidor declara tamano_bytes sobre el cuerpo exacto). Cuenta por
 * unidades UTF-16: un par sustituto valido son 4 bytes; uno suelto, 3 (como U+FFFD al codificar).
 */
export function bytesUtf8(texto: string): number {
  let total = 0;
  for (let i = 0; i < texto.length; i += 1) {
    const unidad = texto.charCodeAt(i);
    if (unidad < 0x80) {
      total += 1;
    } else if (unidad < 0x800) {
      total += 2;
    } else if (unidad >= 0xd800 && unidad <= 0xdbff && i + 1 < texto.length) {
      const siguiente = texto.charCodeAt(i + 1);
      if (siguiente >= 0xdc00 && siguiente <= 0xdfff) {
        total += 4;
        i += 1;
      } else {
        total += 3;
      }
    } else {
      total += 3;
    }
  }
  return total;
}

/**
 * true si corresponde consultar: nunca se consulto, la hora guardada no se entiende, ya paso el
 * intervalo, o el reloj del dispositivo retrocedio (la ultima consulta quedo "en el futuro";
 * sin esta regla, un reloj corregido hacia atras bloquearia las consultas por mucho tiempo).
 */
export function debeConsultar(
  ultimaConsulta: string | null,
  ahora: string,
  intervaloMs: number = INTERVALO_CONSULTA_MS,
): boolean {
  if (ultimaConsulta === null) return true;
  const ultima = Date.parse(ultimaConsulta);
  const actual = Date.parse(ahora);
  if (Number.isNaN(ultima) || Number.isNaN(actual)) return true;
  if (actual < ultima) return true;
  return actual - ultima >= intervaloMs;
}

/** `version.numero` declarado dentro del paquete, o null si no esta (lo informa el validador). */
export function numeroDeclarado(datos: unknown): number | null {
  if (typeof datos !== 'object' || datos === null) return null;
  const version = (datos as Record<string, unknown>).version;
  if (typeof version !== 'object' || version === null) return null;
  const numero = (version as Record<string, unknown>).numero;
  return esEntero(numero) ? numero : null;
}

/** Clave del paquete ya revisado y descartado por contenido (numero + huella). */
export const clavePaquete = (version: Pick<VersionPublicada, 'numero' | 'sha256'>): string =>
  `${version.numero}:${version.sha256}`;
