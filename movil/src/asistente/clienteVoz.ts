import type { Idioma } from '@/idiomas/traduccion';
import {
  MAXIMO_MENSAJES_ENVIADOS,
  type DependenciasAsistente,
  type MensajeAsistente,
  type FuenteAsistente,
  type ResultadoAsistente,
} from './clienteAsistente';

type AudioVoz = { formato: 'm4a' | 'aac' | 'wav'; datos: string };
type ResultadoVoz =
  | Extract<ResultadoAsistente, { tipo: 'limite' | 'sin_conexion' | 'no_disponible' }>
  | { tipo: 'no_te_escuche' }
  | {
      tipo: 'ok';
      transcripcion: string;
      respuesta: string;
      idioma: Idioma;
      fuentes: FuenteAsistente[];
      /** Voz natural (WAV en base64) si el servidor la generó; null para leer con la voz del teléfono. */
      audio: string | null;
    };

/** Tope de la voz natural aceptada (unos 30 s de WAV a 24 kHz); más grande se ignora. */
const MAXIMO_AUDIO_RESPUESTA = 2_000_000;

function leerAudio(valor: unknown): string | null {
  const { formato, datos } = (valor ?? {}) as Record<string, unknown>;
  if (formato !== 'wav' || typeof datos !== 'string') return null;
  if (!datos || datos.length > MAXIMO_AUDIO_RESPUESTA || !/^[A-Za-z0-9+/]+=*$/.test(datos))
    return null;
  return datos;
}

function historial(mensajes: readonly MensajeAsistente[]) {
  const fin = mensajes.map((m) => m.rol).lastIndexOf('asistente') + 1;
  const recientes = mensajes.slice(Math.max(0, fin - MAXIMO_MENSAJES_ENVIADOS + 1), fin);
  const inicio = recientes.findIndex((m) => m.rol === 'usuario');
  return inicio < 0 ? [] : recientes.slice(inicio).map(({ rol, texto }) => ({ rol, texto }));
}

function interpretar(datos: unknown): ResultadoVoz {
  const { escuchado, transcripcion, respuesta, idioma, fuentes, audio } = (datos ?? {}) as Record<
    string,
    unknown
  >;
  if (escuchado === false) return { tipo: 'no_te_escuche' };
  if (
    escuchado !== true ||
    typeof transcripcion !== 'string' ||
    !transcripcion.trim() ||
    typeof respuesta !== 'string' ||
    !respuesta.trim() ||
    (idioma !== 'en' && idioma !== 'es')
  )
    return { tipo: 'no_disponible' };
  const enlaces: FuenteAsistente[] = [];
  if (Array.isArray(fuentes)) {
    for (const fuente of fuentes) {
      const { url, titulo } = fuente ?? {};
      if (typeof url === 'string' && url.startsWith('https://'))
        enlaces.push({
          url,
          titulo: typeof titulo === 'string' && titulo.trim() ? titulo.trim() : url,
        });
      if (enlaces.length === 5) break;
    }
  }
  return {
    tipo: 'ok',
    transcripcion: transcripcion.trim(),
    respuesta: respuesta.trim(),
    idioma,
    fuentes: enlaces,
    audio: leerAudio(audio),
  };
}

export async function preguntarPorVoz(
  deps: DependenciasAsistente,
  audio: AudioVoz,
  mensajes: readonly MensajeAsistente[] = [],
  idioma: Idioma = 'es',
  senal?: AbortSignal,
  /** Voz natural elegida o 'telefono' (el servidor no genera audio). Sin valor, la del servidor. */
  voz?: string,
): Promise<ResultadoVoz> {
  if (!deps.urlBase || senal?.aborted) return { tipo: 'sin_conexion' };
  if (!audio.datos || audio.datos.length > 400000) return { tipo: 'no_disponible' };
  const controlador = new AbortController();
  async function consultar(): Promise<ResultadoVoz> {
    const respuesta = await deps.fetch(`${deps.urlBase}/api/v1/chat/voz`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cliente: deps.idCliente,
        mensajes: historial(mensajes),
        idioma,
        audio: { formato: audio.formato, datos: audio.datos },
        ...(voz ? { voz } : {}),
      }),
      signal: controlador.signal,
    });
    if (respuesta.status === 429) {
      const espera = Number(respuesta.headers?.get('Retry-After'));
      return {
        tipo: 'limite',
        esperaSegundos: Number.isFinite(espera) && espera > 0 ? espera : null,
      };
    }
    if (!respuesta.ok) return { tipo: 'no_disponible' };
    try {
      return interpretar(await respuesta.json());
    } catch {
      return { tipo: 'no_disponible' };
    }
  }
  const cancelar = () => controlador.abort();
  const plazo = setTimeout(cancelar, 45000);
  senal?.addEventListener('abort', cancelar);
  try {
    const cancelada = new Promise<ResultadoVoz>((resolver) =>
      controlador.signal.addEventListener('abort', () => resolver({ tipo: 'sin_conexion' })),
    );
    return await Promise.race([consultar(), cancelada]);
  } catch {
    return { tipo: 'sin_conexion' };
  } finally {
    clearTimeout(plazo);
    senal?.removeEventListener('abort', cancelar);
  }
}
