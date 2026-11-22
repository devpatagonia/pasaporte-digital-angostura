// Cliente HTTP de la actualizacion de contenido (etapa 5c). Contrato del servicio central:
//   GET /api/v1/version-vigente           -> 200 {numero, tamano_bytes, sha256} | 404 sin publicacion
//   GET /api/v1/versiones/{numero}/paquete -> 200 JSON del paquete (mismo esquema que el empaquetado)
// Sin consentimiento y sin datos del visitante: NINGUNA peticion lleva Authorization, token,
// uuid de sesion ni nada del dispositivo; solo Accept. Nunca lanza: devuelve un resultado tipado.
import type { DependenciasActualizacion } from '@/datos/dependencias';
import { interpretarVersionPublicada, type VersionPublicada } from '@/dominio/actualizacion';

export const TIEMPO_MAXIMO_CONSULTA_MS = 15_000;
export const TIEMPO_MAXIMO_DESCARGA_MS = 300_000;

export type FalloRed = { tipo: 'fallo'; causa: 'red' | 'tiempo' };

type ConfiguracionCliente = Pick<DependenciasActualizacion, 'fetch' | 'programar'> & {
  urlBase: string;
};

/**
 * GET con tiempo maximo; lee el cuerpo como texto EXACTO (sin re-serializar), dentro del mismo
 * plazo. Un fallo al leer el cuerpo cuenta como red (descarga cortada).
 */
async function obtener(
  cfg: ConfiguracionCliente,
  ruta: string,
  cabeceras: Record<string, string>,
  tiempoMaximoMs: number,
): Promise<{ tipo: 'respuesta'; estadoHttp: number; texto: string } | FalloRed> {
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
  }, tiempoMaximoMs);
  try {
    const peticion = (async () => {
      const respuesta = await cfg.fetch(`${cfg.urlBase}${ruta}`, {
        method: 'GET',
        headers: cabeceras,
        signal: controlador.signal,
      });
      const texto = await respuesta.text();
      return { estadoHttp: respuesta.status, texto };
    })();
    peticion.catch(() => undefined);
    const ganador = await Promise.race([peticion, vencimiento]);
    if (ganador === 'vencido') return { tipo: 'fallo', causa: 'tiempo' };
    return { tipo: 'respuesta', estadoHttp: ganador.estadoHttp, texto: ganador.texto };
  } catch {
    return { tipo: 'fallo', causa: vencido ? 'tiempo' : 'red' };
  } finally {
    cancelar();
  }
}

export type ResultadoVersionVigente =
  | { tipo: 'ok'; version: VersionPublicada }
  /** 404: el servidor no tiene ninguna version publicada. */
  | { tipo: 'sin_publicacion' }
  | FalloRed
  | { tipo: 'servidor'; estadoHttp: number }
  /** 200 sin la forma del contrato (p. ej. portal cautivo). */
  | { tipo: 'respuesta_invalida' };

export async function consultarVersionVigente(
  cfg: ConfiguracionCliente & Pick<DependenciasActualizacion, 'tiempoMaximoConsultaMs'>,
): Promise<ResultadoVersionVigente> {
  const r = await obtener(
    cfg,
    '/api/v1/version-vigente',
    // no-cache: una respuesta guardada por el sistema ocultaria una publicacion nueva.
    { Accept: 'application/json', 'Cache-Control': 'no-cache' },
    cfg.tiempoMaximoConsultaMs ?? TIEMPO_MAXIMO_CONSULTA_MS,
  );
  if (r.tipo === 'fallo') return r;
  if (r.estadoHttp === 404) return { tipo: 'sin_publicacion' };
  if (r.estadoHttp !== 200) return { tipo: 'servidor', estadoHttp: r.estadoHttp };
  let cuerpo: unknown;
  try {
    cuerpo = JSON.parse(r.texto);
  } catch {
    return { tipo: 'respuesta_invalida' };
  }
  const version = interpretarVersionPublicada(cuerpo);
  return version === null ? { tipo: 'respuesta_invalida' } : { tipo: 'ok', version };
}

export type ResultadoPaquete =
  { tipo: 'ok'; texto: string } | FalloRed | { tipo: 'servidor'; estadoHttp: number };

export async function descargarPaquete(
  cfg: ConfiguracionCliente & Pick<DependenciasActualizacion, 'tiempoMaximoDescargaMs'>,
  numero: number,
): Promise<ResultadoPaquete> {
  const r = await obtener(
    cfg,
    `/api/v1/versiones/${numero}/paquete`,
    // no-cache: el sistema puede guardar el paquete, pero debe revalidarlo (ETag = huella); asi
    // una republicacion nunca se tapa con un cuerpo viejo. La huella se verifica igual.
    { Accept: 'application/json', 'Cache-Control': 'no-cache' },
    cfg.tiempoMaximoDescargaMs ?? TIEMPO_MAXIMO_DESCARGA_MS,
  );
  if (r.tipo === 'fallo') return r;
  if (r.estadoHttp !== 200) return { tipo: 'servidor', estadoHttp: r.estadoHttp };
  return { tipo: 'ok', texto: r.texto };
}
