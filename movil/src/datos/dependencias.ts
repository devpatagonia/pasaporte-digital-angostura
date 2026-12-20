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
  /**
   * Opcional: se llama DESPUES del COMMIT de una visita, ronda o Gran Travesia registradas (haya o no
   * eventos). La app lo usa para el respaldo automatico del avatar (src/avatar). Si lanza, se ignora.
   */
  alRegistrarAvance?: () => void;
}

/** Respuesta HTTP minima que usa el cliente (la de fetch la cumple). */
export interface RespuestaHttp {
  status: number;
  json(): Promise<unknown>;
  headers?: { get(nombre: string): string | null };
}

/** fetch minimo (el global de React Native y de Node lo cumplen; en Jest se inyecta uno falso). */
export type FuncionFetch = (
  url: string,
  opciones: {
    method: 'POST' | 'GET' | 'DELETE';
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
  borrar(clave: string): Promise<void>;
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

/** Respuesta HTTP leida como texto (la de fetch la cumple): el paquete se verifica byte a byte. */
export interface RespuestaHttpTexto {
  status: number;
  text(): Promise<string>;
  headers?: { get(nombre: string): string | null };
}

/** fetch GET minimo para la actualizacion de contenido (global de React Native; falso en Jest). */
export type FuncionFetchGet = (
  url: string,
  opciones: { method: 'GET'; headers: Record<string, string>; signal?: AbortSignal },
) => Promise<RespuestaHttpTexto>;

/** Archivo de imagen descargado a una ubicacion temporal, listo para verificarse y moverse. */
export interface ArchivoImagenDescargado {
  /** Tamano real en bytes del archivo descargado. */
  tamanoBytes: number;
  /** SHA-256 en hex minusculas calculado sobre los bytes binarios del archivo temporal. */
  sha256: string;
  /** Mueve el archivo temporal a documentDirectory/imagenes/<sha256>.<ext>. */
  confirmar: () => Promise<void>;
  /** Elimina el archivo temporal si fallo la verificacion o se cancelo la actualizacion. */
  descartar: () => Promise<void>;
}

export type ResultadoDescargaImagen =
  | { tipo: 'ok'; archivo: ArchivoImagenDescargado }
  | { tipo: 'fallo'; causa: 'red' | 'tiempo' | 'almacenamiento' }
  | { tipo: 'servidor'; estadoHttp: number };

/** Almacen local de imagenes de contenido (expo-file-system en la app; memoria en pruebas). */
export interface AlmacenImagenesLocal {
  /** true si el archivo definitivo ya existe en disco con exactamente `tamanoEsperado` bytes. */
  existeIntegro(
    nombreArchivo: string,
    tamanoEsperado: number,
    sha256Esperado: string,
  ): Promise<boolean>;
  /**
   * Descarga `url` a un archivo temporal (sin token ni datos del visitante), calcula tamano y
   * SHA-256 binario, y devuelve las operaciones para confirmar o descartar.
   */
  descargarATemporal(
    url: string,
    nombreDestino: string,
    tiempoMaximoMs: number,
  ): Promise<ResultadoDescargaImagen>;
  /** Lista los nombres de archivo presentes en el directorio definitivo de imagenes. */
  listarArchivos(): Promise<string[]>;
  /** Elimina un archivo por nombre del directorio definitivo de imagenes. */
  eliminarArchivo(nombreArchivo: string): Promise<void>;
}

/**
 * Dependencias de la actualizacion de contenido (src/actualizacion). No incluye nada del visitante:
 * las peticiones no llevan token, sesion ni datos personales (no requieren consentimiento).
 */
export interface DependenciasActualizacion {
  fetch: FuncionFetchGet;
  /** SHA-256 en hex de los bytes UTF-8 del texto (expo-crypto digestStringAsync / node:crypto). */
  sha256Hex: (texto: string) => Promise<string>;
  /** Almacen local de imagenes descargadas (expo-file-system en la app; memoria en pruebas). */
  almacenImagenes?: AlmacenImagenesLocal;
  /** Hora del dispositivo en ISO 8601 (reloj inyectable para el intervalo entre consultas). */
  ahora: () => string;
  /** Ejecuta `tarea` tras `ms` y devuelve como cancelarla (setTimeout en la app). */
  programar: (tarea: () => void, ms: number) => () => void;
  /** Misma URL base que la sincronizacion; null = sin configurar (no se llama a la red). */
  urlBase: string | null;
  /** true solo si EXPO_PUBLIC_MODO_EQUIPO_CENTRO === '1'; fuera de ese modo nunca se pide el PIN. */
  modoEquipoCentro?: boolean;
  /** Minimo entre consultas automaticas en ms (por omision 1 hora). */
  intervaloMs?: number;
  /** Tiempo maximo de GET version-vigente en ms (por omision 15 000). */
  tiempoMaximoConsultaMs?: number;
  /** Tiempo maximo de la descarga del paquete en ms (por omision 300 000). */
  tiempoMaximoDescargaMs?: number;
}
