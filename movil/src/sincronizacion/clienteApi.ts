// Cliente HTTP del servicio central (contrato real: api/openapi.json, parte 5a).
//   POST /api/v1/sesiones  registro de la sesion con el token que genera la app.
//   POST /api/v1/eventos   lote de 1 a 200 eventos con `Authorization: Bearer <token>`.
// Clasifica cada respuesta en ok / transitorio (se reintenta con espera creciente) / permanente
// (no se reintenta en bucle). NINGUN resultado, error ni mensaje incluye el token.
import type { DependenciasSincronizacion, Plataforma } from '@/datos/dependencias';
import type { FilaEvento } from '@/datos/eventos';

export const TIEMPO_MAXIMO_MS = 15_000;
const LARGO_DETALLE = 200;

export type CausaTransitoria = 'red' | 'tiempo' | 'servidor' | 'respuesta_invalida';

export type ResultadoPeticion<T> =
  | { tipo: 'ok'; estadoHttp: number; cuerpo: T }
  | { tipo: 'transitorio'; causa: CausaTransitoria; estadoHttp: number | null }
  /** 4xx definitivos (401, 409, 413, 422...): `detalle` es el mensaje del servidor, sin token. */
  | { tipo: 'permanente'; estadoHttp: number; detalle: string | null };

type ConfiguracionCliente = Pick<
  DependenciasSincronizacion,
  'fetch' | 'programar' | 'tiempoMaximoMs'
> & { urlBase: string };

export interface RegistroSesion {
  uuid_sesion: string;
  numero_version: number;
  plataforma: Plataforma;
  version_app: string;
  version_aviso: string;
  token: string;
}

/** Evento tal como lo recibe POST /eventos (02_datos_locales.md, 05_api.md). */
export interface EventoEnvio {
  uuid_evento: string;
  uuid_sesion: string;
  tipo: string;
  carga: unknown;
  ocurrido_en: string;
}

export interface RespuestaLote {
  aceptados: string[];
  rechazados: { uuid: string | null; motivo: string }[];
}

/** Arma el evento a enviar desde la fila de la cola; null si la carga guardada no es JSON. */
export function eventoParaEnvio(fila: FilaEvento): EventoEnvio | null {
  let carga: unknown;
  try {
    carga = JSON.parse(fila.carga);
  } catch {
    return null;
  }
  if (typeof carga !== 'object' || carga === null || Array.isArray(carga)) return null;
  return {
    uuid_evento: fila.uuid_evento,
    uuid_sesion: fila.uuid_sesion,
    tipo: fila.tipo,
    carga,
    ocurrido_en: fila.ocurrido_en,
  };
}

function esRespuestaLote(valor: unknown): valor is RespuestaLote {
  if (typeof valor !== 'object' || valor === null) return false;
  const { aceptados, rechazados } = valor as Record<string, unknown>;
  return (
    Array.isArray(aceptados) &&
    aceptados.every((uuid) => typeof uuid === 'string') &&
    Array.isArray(rechazados) &&
    rechazados.every(
      (r) =>
        typeof r === 'object' &&
        r !== null &&
        typeof (r as Record<string, unknown>).motivo === 'string' &&
        ((r as Record<string, unknown>).uuid === null ||
          typeof (r as Record<string, unknown>).uuid === 'string'),
    )
  );
}

/** 408 y 429 son transitorios; el resto de 4xx, permanentes; 5xx, transitorios. */
function esPermanente(estadoHttp: number): boolean {
  return estadoHttp >= 400 && estadoHttp < 500 && estadoHttp !== 408 && estadoHttp !== 429;
}

/** Quita el token de un texto (defensa: el servidor nunca lo devuelve). */
function sinToken(texto: string, token: string | null): string {
  return token === null || token.length === 0 ? texto : texto.split(token).join('[oculto]');
}

function detalleDe(cuerpo: unknown, token: string | null): string | null {
  if (typeof cuerpo !== 'object' || cuerpo === null) return null;
  const detalle = (cuerpo as Record<string, unknown>).detalle;
  return typeof detalle === 'string' ? sinToken(detalle, token).slice(0, LARGO_DETALLE) : null;
}

/**
 * Peticion con tiempo maximo. El AbortController corta la peticion; ademas una carrera con el
 * temporizador garantiza que nunca se espera mas de `tiempoMaximoMs` aunque fetch ignore la senal.
 */
async function enviar(
  cfg: ConfiguracionCliente,
  ruta: string,
  cuerpo: unknown,
  token: string | null,
  metodo: 'POST' | 'DELETE' = 'POST',
): Promise<
  | {
      tipo: 'respuesta';
      estadoHttp: number;
      cuerpo: unknown;
      cuerpoLegible: boolean;
      retryAfter: string | null;
    }
  | { tipo: 'fallo'; causa: 'red' | 'tiempo' }
> {
  const controlador = new AbortController();
  let vencido = false;
  let alVencer: () => void = () => undefined;
  const vencimiento = new Promise<'vencido'>((resolver) => {
    alVencer = () => resolver('vencido');
  });
  const cancelar = cfg.programar(() => {
    vencido = true;
    controlador.abort();
    alVencer();
  }, cfg.tiempoMaximoMs ?? TIEMPO_MAXIMO_MS);

  const cabeceras: Record<string, string> = {
    Accept: 'application/json',
  };
  if (metodo === 'POST') cabeceras['Content-Type'] = 'application/json';
  if (token !== null) cabeceras.Authorization = `Bearer ${token}`;

  try {
    const peticion = (async () => {
      const respuesta = await cfg.fetch(`${cfg.urlBase}${ruta}`, {
        method: metodo,
        headers: cabeceras,
        body: JSON.stringify(cuerpo),
        signal: controlador.signal,
      });
      let leido: unknown = null;
      let legible = true;
      if (metodo === 'POST') {
        try {
          leido = await respuesta.json();
        } catch {
          legible = false;
        }
      }
      return {
        estadoHttp: respuesta.status,
        cuerpo: leido,
        legible,
        retryAfter: respuesta.headers?.get('Retry-After') ?? null,
      };
    })();
    // Evita un rechazo no manejado si la peticion falla despues de vencer el plazo.
    peticion.catch(() => undefined);
    const ganador = await Promise.race([peticion, vencimiento]);
    if (ganador === 'vencido') return { tipo: 'fallo', causa: 'tiempo' };
    return {
      tipo: 'respuesta',
      estadoHttp: ganador.estadoHttp,
      cuerpo: ganador.cuerpo,
      cuerpoLegible: ganador.legible,
      retryAfter: ganador.retryAfter,
    };
  } catch {
    // Nunca se propaga el error original: podria describir la peticion (y su cabecera).
    return { tipo: 'fallo', causa: vencido ? 'tiempo' : 'red' };
  } finally {
    cancelar();
  }
}

/** DELETE de una visita. Solo el 204 acredita que la sesión está ausente del servidor. */
export async function solicitarBorrado(
  cfg: ConfiguracionCliente,
  uuidSesion: string,
  token: string,
): Promise<
  { estado: 'confirmado' | 'fallido' } | { estado: 'reintentar'; esperaMinimaMs: number }
> {
  const resultado = await enviar(
    cfg,
    `/api/v1/sesiones/${encodeURIComponent(uuidSesion)}`,
    undefined,
    token,
    'DELETE',
  );
  if (resultado.tipo === 'fallo') return { estado: 'reintentar', esperaMinimaMs: 0 };
  if (resultado.estadoHttp === 204) return { estado: 'confirmado' };
  if (esPermanente(resultado.estadoHttp)) return { estado: 'fallido' };
  const segundos = resultado.estadoHttp === 429 ? Number(resultado.retryAfter) : 0;
  const esperaMinimaMs = Number.isSafeInteger(segundos)
    ? Math.max(0, Math.min(300, segundos)) * 1_000
    : 0;
  return { estado: 'reintentar', esperaMinimaMs };
}

/** POST /api/v1/sesiones. 201 (nueva) y 200 (ya registrada con el mismo token) son exito. */
export async function registrarSesion(
  cfg: ConfiguracionCliente,
  registro: RegistroSesion,
): Promise<ResultadoPeticion<null>> {
  const r = await enviar(cfg, '/api/v1/sesiones', registro, null);
  if (r.tipo === 'fallo') return { tipo: 'transitorio', causa: r.causa, estadoHttp: null };
  if (r.estadoHttp === 200 || r.estadoHttp === 201) {
    return { tipo: 'ok', estadoHttp: r.estadoHttp, cuerpo: null };
  }
  if (esPermanente(r.estadoHttp)) {
    return {
      tipo: 'permanente',
      estadoHttp: r.estadoHttp,
      detalle: detalleDe(r.cuerpo, registro.token),
    };
  }
  return { tipo: 'transitorio', causa: 'servidor', estadoHttp: r.estadoHttp };
}

/** POST /api/v1/eventos con el token de la sesion. 200 con {aceptados, rechazados} es exito. */
export async function enviarLote(
  cfg: ConfiguracionCliente,
  token: string,
  eventos: readonly EventoEnvio[],
): Promise<ResultadoPeticion<RespuestaLote>> {
  const r = await enviar(cfg, '/api/v1/eventos', { eventos }, token);
  if (r.tipo === 'fallo') return { tipo: 'transitorio', causa: r.causa, estadoHttp: null };
  if (r.estadoHttp === 200) {
    // Un 200 sin el cuerpo esperado (p. ej. un portal cautivo) no confirma nada: se reintenta.
    return r.cuerpoLegible && esRespuestaLote(r.cuerpo)
      ? { tipo: 'ok', estadoHttp: 200, cuerpo: r.cuerpo }
      : { tipo: 'transitorio', causa: 'respuesta_invalida', estadoHttp: 200 };
  }
  if (esPermanente(r.estadoHttp)) {
    return { tipo: 'permanente', estadoHttp: r.estadoHttp, detalle: detalleDe(r.cuerpo, token) };
  }
  return { tipo: 'transitorio', causa: 'servidor', estadoHttp: r.estadoHttp };
}
