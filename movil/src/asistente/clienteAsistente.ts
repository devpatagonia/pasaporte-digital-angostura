// Cliente del asistente del Centro (chat con conexion). Funcion exclusiva con internet: sin conexion no se llama
// a nadie y la app muestra que no esta disponible. No toca SQLite ni la cola de eventos: nada de esto se guarda.
import { normalizarUrlBase } from '@/sincronizacion/configuracion';
import type { Idioma } from '@/idiomas/traduccion';

/** Página web consultada por el asistente (solo con «Buscar en la web»). */
export type FuenteAsistente = { titulo: string; url: string };
export type ImagenAsistente = { tipo: 'image/jpeg'; datos: string };

export type MensajeAsistente = {
  rol: 'usuario' | 'asistente';
  texto: string;
  /** Solo en memoria, para mostrar lo que envió el visitante. */
  miniatura?: string;
  /** Solo respuestas del asistente: la pregunta se hizo con la búsqueda en la web encendida. */
  web?: boolean;
  fuentes?: readonly FuenteAsistente[];
  /** Solo respuestas del asistente: preguntas cortas para seguir conversando (se tocan para enviarlas). */
  sugerencias?: readonly string[];
};

export type ResultadoAsistente =
  | { tipo: 'ok'; respuesta: string; fuentes: FuenteAsistente[]; sugerencias: string[] }
  | { tipo: 'sin_conexion' }
  | { tipo: 'limite'; esperaSegundos: number | null }
  | { tipo: 'no_disponible' }
  | { tipo: 'imagen_no_disponible' }
  /** Se pidió buscar en la web y el servidor no pudo (apagada o sin proveedor). */
  | { tipo: 'web_no_disponible' };

/** Contrato del servidor (docs/especificacion/05_api.md): pregunta de hasta 500 caracteres, 12 mensajes. */
export const MAXIMO_PREGUNTA = 500;
export const MAXIMO_MENSAJES_ENVIADOS = 12;

const TIEMPO_SALUD_MS = 5000;
// El servidor puede intentar con dos proveedores antes de responder.
const TIEMPO_PREGUNTA_MS = 45000;

export type DependenciasAsistente = {
  /** EXPO_PUBLIC_URL_API; null si no esta configurada. */
  urlBase: string | null;
  fetch: typeof fetch;
  /** UUID v4 del chat, generado en el dispositivo; solo limita el uso y no se relaciona con la sesion. */
  idCliente: string;
};

/** Activa la funcion: EXPO_PUBLIC_CHAT_ACTIVO=1 al iniciar Metro o construir el APK. */
export function asistenteActivo(
  valor: string | undefined = process.env.EXPO_PUBLIC_CHAT_ACTIVO,
): boolean {
  return valor?.trim() === '1';
}

export function urlBaseAsistente(
  valor: string | undefined = process.env.EXPO_PUBLIC_URL_API,
): string | null {
  return normalizarUrlBase(valor);
}

async function conTiempo<T>(
  tiempoMs: number,
  tarea: (senal: AbortSignal) => Promise<T>,
): Promise<T | 'vencido'> {
  const controlador = new AbortController();
  let temporizador: ReturnType<typeof setTimeout> | undefined;
  const vencimiento = new Promise<'vencido'>((resolver) => {
    temporizador = setTimeout(() => {
      controlador.abort();
      resolver('vencido');
    }, tiempoMs);
  });
  try {
    return await Promise.race([tarea(controlador.signal), vencimiento]);
  } finally {
    if (temporizador !== undefined) clearTimeout(temporizador);
  }
}

/** ¿Se llega al servidor? Una consulta corta a /salud; cualquier fallo de red o tiempo cuenta como «sin conexion». */
export async function servidorAlcanzable(deps: DependenciasAsistente): Promise<boolean> {
  if (deps.urlBase === null) return false;
  try {
    const resultado = await conTiempo(TIEMPO_SALUD_MS, (senal) =>
      deps.fetch(`${deps.urlBase}/api/v1/salud`, { method: 'GET', signal: senal }),
    );
    return resultado !== 'vencido' && resultado.status < 500;
  } catch {
    return false;
  }
}

/** Ultimos mensajes que caben en el contrato; el ultimo siempre es la pregunta del visitante. */
export function recortarConversacion(mensajes: readonly MensajeAsistente[]): MensajeAsistente[] {
  // Solo rol y texto. Las miniaturas, fuentes y marcas de web quedan en el teléfono.
  const recientes = mensajes
    .slice(-MAXIMO_MENSAJES_ENVIADOS)
    .map((m): MensajeAsistente => ({ rol: m.rol, texto: m.texto }));
  // La conversacion enviada empieza con un mensaje del usuario (el proveedor lo exige).
  const primero = recientes.findIndex((m) => m.rol === 'usuario');
  return primero <= 0 ? recientes : recientes.slice(primero);
}

export async function preguntar(
  deps: DependenciasAsistente,
  mensajes: readonly MensajeAsistente[],
  busquedaWeb = false,
  imagen?: ImagenAsistente,
  idioma: Idioma = 'es',
): Promise<ResultadoAsistente> {
  if (deps.urlBase === null) return { tipo: 'sin_conexion' };
  const cuerpo = JSON.stringify({
    cliente: deps.idCliente,
    mensajes: recortarConversacion(mensajes),
    ...(idioma === 'en' ? { idioma } : {}),
    // Solo se envía cuando el visitante la encendió para esta pregunta.
    ...(busquedaWeb ? { busqueda_web: true } : {}),
    ...(imagen ? { imagen: { tipo: imagen.tipo, datos: imagen.datos } } : {}),
  });
  let respuesta: Response | 'vencido';
  try {
    respuesta = await conTiempo(TIEMPO_PREGUNTA_MS, (senal) =>
      deps.fetch(`${deps.urlBase}/api/v1/chat`, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: cuerpo,
        signal: senal,
      }),
    );
  } catch {
    return { tipo: 'sin_conexion' };
  }
  if (respuesta === 'vencido') return { tipo: 'sin_conexion' };
  if (respuesta.status === 429) {
    const espera = Number(respuesta.headers?.get('Retry-After'));
    return {
      tipo: 'limite',
      esperaSegundos: Number.isFinite(espera) && espera > 0 ? espera : null,
    };
  }
  if (!respuesta.ok) {
    if (respuesta.status === 503 && imagen) return { tipo: 'imagen_no_disponible' };
    return respuesta.status === 503 && busquedaWeb
      ? { tipo: 'web_no_disponible' }
      : { tipo: 'no_disponible' };
  }
  try {
    const datos: unknown = await respuesta.json();
    const cuerpoJson = datos as {
      respuesta?: unknown;
      fuentes?: unknown;
      sugerencias?: unknown;
    } | null;
    const texto = cuerpoJson?.respuesta;
    if (typeof texto !== 'string' || texto.trim() === '') return { tipo: 'no_disponible' };
    return {
      tipo: 'ok',
      respuesta: texto.trim(),
      fuentes: leerFuentes(cuerpoJson?.fuentes),
      sugerencias: leerSugerencias(cuerpoJson?.sugerencias),
    };
  } catch {
    return { tipo: 'no_disponible' };
  }
}

/** Hasta 3 textos cortos, sin repetir; lo demás se descarta. */
function leerSugerencias(valor: unknown): string[] {
  if (!Array.isArray(valor)) return [];
  const sugerencias: string[] = [];
  for (const item of valor) {
    if (typeof item !== 'string') continue;
    const texto = item.trim();
    if (texto && texto.length <= 80 && !sugerencias.includes(texto)) sugerencias.push(texto);
  }
  return sugerencias.slice(0, 3);
}

/** Solo enlaces https con título; lo demás se descarta (lo que viene de la web no es de fiar). */
function leerFuentes(valor: unknown): FuenteAsistente[] {
  if (!Array.isArray(valor)) return [];
  const fuentes: FuenteAsistente[] = [];
  for (const item of valor) {
    const { titulo, url } = (item ?? {}) as { titulo?: unknown; url?: unknown };
    if (typeof url === 'string' && url.startsWith('https://')) {
      const nombre = typeof titulo === 'string' && titulo.trim() !== '' ? titulo.trim() : url;
      fuentes.push({ titulo: nombre, url });
    }
  }
  return fuentes.slice(0, 5);
}
