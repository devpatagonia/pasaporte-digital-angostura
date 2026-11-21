// SOLO PRUEBAS: fetch GET falso que imita el contrato de contenido del servicio central:
//   GET /api/v1/version-vigente            -> {numero, tamano_bytes, sha256} | 404
//   GET /api/v1/versiones/{numero}/paquete -> texto exacto del paquete
// tamano_bytes y sha256 se calculan sobre los bytes UTF-8 del texto publicado (como el servidor).
import { createHash } from 'node:crypto';

import type { FuncionFetchGet, RespuestaHttpTexto } from '@/datos/dependencias';

export interface LlamadaGet {
  url: string;
  ruta: string;
  cabeceras: Record<string, string>;
}

/** Respuesta forzada para la siguiente llamada. */
export type ForzadaGet =
  | 'normal'
  | 'red'
  /** No responde nunca (hasta que se aborte). */
  | 'colgar'
  /** Responde 200 pero la lectura del cuerpo falla (descarga cortada). */
  | 'cortar_cuerpo'
  | { estadoHttp: number; texto: string };

export interface Anuncio {
  numero: number;
  tamano_bytes: number;
  sha256: string;
}

export const sha256Node = (texto: string): string =>
  createHash('sha256').update(texto, 'utf8').digest('hex');

export function anuncioDe(numero: number, texto: string): Anuncio {
  return { numero, tamano_bytes: Buffer.byteLength(texto, 'utf8'), sha256: sha256Node(texto) };
}

export interface ServidorContenidoFalso {
  fetch: FuncionFetchGet;
  llamadas: LlamadaGet[];
  /** Publica una version: el paquete es `texto` y version-vigente la anuncia. */
  publicar(numero: number, texto: string, anuncio?: Partial<Anuncio>): void;
  /** Deja el servidor sin version publicada (version-vigente -> 404). */
  retirar(): void;
  forzar(...respuestas: ForzadaGet[]): void;
  llamadasA(tipo: 'version' | 'paquete'): LlamadaGet[];
}

const respuesta = (status: number, texto: string, fallarCuerpo = false): RespuestaHttpTexto => ({
  status,
  text: async () => {
    if (fallarCuerpo) throw new TypeError('Network request failed');
    return texto;
  },
});

export function crearServidorContenidoFalso(): ServidorContenidoFalso {
  const llamadas: LlamadaGet[] = [];
  const paquetes = new Map<number, string>();
  let anuncio: Anuncio | null = null;
  const forzadas: ForzadaGet[] = [];

  function procesar(ruta: string): RespuestaHttpTexto {
    if (ruta === '/api/v1/version-vigente') {
      return anuncio === null
        ? respuesta(404, JSON.stringify({ detalle: 'No hay version publicada.', errores: null }))
        : respuesta(200, JSON.stringify(anuncio));
    }
    const coincide = /^\/api\/v1\/versiones\/(\d+)\/paquete$/.exec(ruta);
    const texto = coincide === null ? undefined : paquetes.get(Number(coincide[1]));
    return texto === undefined
      ? respuesta(404, JSON.stringify({ detalle: 'No encontrado.', errores: null }))
      : respuesta(200, texto);
  }

  return {
    llamadas,
    publicar(numero, texto, parcial = {}) {
      paquetes.set(numero, texto);
      anuncio = { ...anuncioDe(numero, texto), ...parcial };
    },
    retirar() {
      anuncio = null;
    },
    forzar(...respuestas) {
      forzadas.push(...respuestas);
    },
    llamadasA: (tipo) =>
      llamadas.filter((l) =>
        tipo === 'version' ? l.ruta === '/api/v1/version-vigente' : l.ruta.endsWith('/paquete'),
      ),
    fetch: async (url, opciones) => {
      const ruta = new URL(url).pathname;
      llamadas.push({ url, ruta, cabeceras: { ...opciones.headers } });
      const forzada = forzadas.shift();
      if (forzada === 'red') throw new TypeError('Network request failed');
      if (forzada === 'colgar') {
        return new Promise<RespuestaHttpTexto>((_resolver, rechazar) => {
          opciones.signal?.addEventListener('abort', () => rechazar(new Error('Aborted')));
        });
      }
      if (forzada === 'cortar_cuerpo') return respuesta(200, '', true);
      if (forzada !== undefined && forzada !== 'normal') {
        return respuesta(forzada.estadoHttp, forzada.texto);
      }
      return procesar(ruta);
    },
  };
}
