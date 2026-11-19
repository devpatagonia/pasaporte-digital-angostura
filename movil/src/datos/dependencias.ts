// Dependencias inyectables. En la app se usan las de src/datos/expo/dependenciasExpo.ts y
// src/sincronizacion/expo/dependenciasSincronizacionExpo.ts (expo-crypto, expo-secure-store, fetch);
// en Jest y en el script extremo a extremo, las de prueba (node:crypto, reloj controlado, fetch falso).

/** Dependencias de los repositorios: UUID y hora del dispositivo. */
export interface Dependencias {
  /** UUID v4 generado en el dispositivo (clave de idempotencia). */
  generarUuid: () => string;
  /** Hora del dispositivo en ISO 8601. */
  ahora: () => string;
  /**
   * Opcional: se llama DESPUES de confirmar (COMMIT) una transaccion que agrego eventos a la cola
   * (visita, respuesta, insignias, cierre). Nunca dentro de la transaccion (regla de oro): la app
   * lo usa para programar el envio unos segundos despues. Si lanza, el error se ignora.
   */
  alRegistrarEvento?: () => void;
}

/** Respuesta HTTP minima que usa el cliente (la de fetch la cumple). */
export interface RespuestaHttp {
  status: number;
  json(): Promise<unknown>;
}

/** fetch minimo (el global de React Native y de Node lo cumplen; en Jest se inyecta uno falso). */
export type FuncionFetch = (
  url: string,
  opciones: {
    method: 'POST' | 'GET';
    headers: Record<string, string>;
    body?: string;
    signal?: AbortSignal;
  },
) => Promise<RespuestaHttp>;

/**
 * Almacen seguro del token de cada sesion (expo-secure-store en la app; memoria en pruebas).
 * Las claves solo usan [A-Za-z0-9._-] (restriccion de SecureStore).
 */
export interface AlmacenTokens {
  leer(clave: string): Promise<string | null>;
  guardar(clave: string, valor: string): Promise<void>;
}

export type Plataforma = 'android' | 'ios';

/** Dependencias del cliente de sincronizacion (src/sincronizacion). */
export interface DependenciasSincronizacion {
  fetch: FuncionFetch;
  almacenTokens: AlmacenTokens;
  /** Bytes aleatorios criptograficos (expo-crypto getRandomBytes / node:crypto randomBytes). */
  bytesAleatorios: (cantidad: number) => Uint8Array;
  /** Hora del dispositivo en ISO 8601. */
  ahora: () => string;
  /** Reloj/espera: ejecuta `tarea` tras `ms` y devuelve como cancelarla (setTimeout en la app). */
  programar: (tarea: () => void, ms: number) => () => void;
  /**
   * URL base del servicio central, sin barra final (p. ej. 'http://127.0.0.1:8000').
   * null = sin configurar: se trata como sin conexion y nunca se llama a la red.
   */
  urlBase: string | null;
  /** Version de la app (app.json), 1 a 20 caracteres. Viaja una sola vez, al registrar la sesion. */
  versionApp: string;
  /** null en plataformas no soportadas (web): se trata como sin configurar. */
  plataforma: Plataforma | null;
  /** Tiempo maximo de cada peticion en ms (por omision 15 000). */
  tiempoMaximoMs?: number;
}
