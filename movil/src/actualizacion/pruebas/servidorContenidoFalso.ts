// SOLO PRUEBAS: fetch GET falso que imita el contrato de contenido y configuracion del centro:
//   GET /api/v1/version-vigente            -> {numero, tamano_bytes, sha256} | 404
//   GET /api/v1/versiones/{numero}/paquete -> texto exacto del paquete
//   GET /api/v1/configuracion-centro       -> {pin_reinicio_hash, pin_sal} | 304 | 404
// tamano_bytes, sha256 y ETag se calculan igual que en el servidor real.
import { createHash } from 'node:crypto';

import type { FuncionFetchGet, RespuestaHttpTexto } from '@/datos/dependencias';
import type { ConfiguracionCentroRemota } from '@/dominio/pin';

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
  | { estadoHttp: number; texto: string; cabeceras?: Record<string, string> };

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
  /** Define o retira (null -> 404) la configuracion del PIN del centro. */
  configurarPin(configuracion: ConfiguracionCentroRemota | null): void;
  forzar(...respuestas: ForzadaGet[]): void;
  llamadasA(tipo: 'version' | 'paquete' | 'centro'): LlamadaGet[];
}

const respuesta = (
  status: number,
  texto: string,
  fallarCuerpo = false,
  cabeceras: Record<string, string> = {},
): RespuestaHttpTexto => ({
  status,
  headers: {
    get(nombre: string) {
      const buscado = nombre.toLowerCase();
      for (const [clave, valor] of Object.entries(cabeceras)) {
        if (clave.toLowerCase() === buscado) return valor;
      }
      return null;
    },
  },
  text: async () => {
    if (fallarCuerpo) throw new TypeError('Network request failed');
    return texto;
  },
});

function coincideIfNoneMatch(cabecera: string | undefined, etag: string): boolean {
  if (cabecera === undefined) return false;
  const partes = cabecera.split(',').map((p) => p.trim());
  return partes.some((p) => p === '*' || p === etag || p === `W/${etag}`);
}

export function crearServidorContenidoFalso(): ServidorContenidoFalso {
  const llamadas: LlamadaGet[] = [];
  const paquetes = new Map<number, string>();
  let anuncio: Anuncio | null = null;
  let pinCentro: ConfiguracionCentroRemota | null = null;
  const forzadas: ForzadaGet[] = [];

  function procesar(ruta: string, cabeceras: Record<string, string>): RespuestaHttpTexto {
    if (ruta === '/api/v1/version-vigente') {
      return anuncio === null
        ? respuesta(404, JSON.stringify({ detalle: 'No hay version publicada.', errores: null }))
        : respuesta(200, JSON.stringify(anuncio));
    }
    if (ruta === '/api/v1/configuracion-centro') {
      if (pinCentro === null) {
        return respuesta(
          404,
          JSON.stringify({ detalle: 'No hay un PIN de reinicio configurado.', errores: null }),
        );
      }
      const etag = `"${sha256Node(`${pinCentro.pin_reinicio_hash}:${pinCentro.pin_sal}`)}"`;
      const cabecerasResp = { ETag: etag, 'Cache-Control': 'no-cache' };
      if (coincideIfNoneMatch(cabeceras['If-None-Match'], etag)) {
        return respuesta(304, '', false, cabecerasResp);
      }
      return respuesta(200, JSON.stringify(pinCentro), false, cabecerasResp);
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
    configurarPin(configuracion) {
      pinCentro = configuracion;
    },
    forzar(...respuestas) {
      forzadas.push(...respuestas);
    },
    llamadasA: (tipo) =>
      llamadas.filter((l) => {
        if (tipo === 'version') return l.ruta === '/api/v1/version-vigente';
        if (tipo === 'centro') return l.ruta === '/api/v1/configuracion-centro';
        return l.ruta.endsWith('/paquete');
      }),
    fetch: async (url, opciones) => {
      const ruta = new URL(url).pathname;
      const cabeceras = { ...opciones.headers };
      llamadas.push({ url, ruta, cabeceras });
      const forzada = forzadas.shift();
      if (forzada === 'red') throw new TypeError('Network request failed');
      if (forzada === 'colgar') {
        return new Promise<RespuestaHttpTexto>((_resolver, rechazar) => {
          opciones.signal?.addEventListener('abort', () => rechazar(new Error('Aborted')));
        });
      }
      if (forzada === 'cortar_cuerpo') return respuesta(200, '', true);
      if (forzada !== undefined && forzada !== 'normal') {
        return respuesta(forzada.estadoHttp, forzada.texto, false, forzada.cabeceras);
      }
      return procesar(ruta, cabeceras);
    },
  };
}
