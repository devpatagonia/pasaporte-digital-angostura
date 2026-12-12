// SOLO PRUEBAS: almacen de imagenes en memoria con descargas temporales, SHA-256 binario real
// (node:crypto) y medicion de concurrencia maxima observada.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';

import type { AlmacenImagenesLocal, ResultadoDescargaImagen } from '@/datos/dependencias';

export type RespuestaImagenFalsa =
  | { tipo: 'bytes'; datos: Uint8Array; retrasoMs?: number }
  | { tipo: 'fallo'; causa: 'red' | 'tiempo' | 'almacenamiento'; retrasoMs?: number }
  | { tipo: 'servidor'; estadoHttp: number; retrasoMs?: number };

export interface AlmacenImagenesFalso extends AlmacenImagenesLocal {
  /** Archivos definitivos (equivalen a documentDirectory/imagenes/<sha256>.<ext>). */
  definitivos: Map<string, Uint8Array>;
  /** Archivos temporales aun sin confirmar ni descartar (deben quedar en 0 al terminar). */
  temporales: Map<string, Uint8Array>;
  /** URLs solicitadas en orden de invocacion. */
  descargas: string[];
  /** Concurrencia maxima simultanea observada en descargarATemporal. */
  concurrenciaMaxima: number;
  /** Registra los bytes reales (o un fallo) que entregara el servidor para un sha256. */
  registrarRespuesta(sha256: string, respuesta: RespuestaImagenFalsa): void;
  /** Atajo para registrar bytes validos bajo su propio SHA-256. */
  registrarBytes(datos: Uint8Array, retrasoMs?: number): string;
}

export function sha256BinarioNode(datos: Uint8Array): string {
  return createHash('sha256').update(datos).digest('hex');
}

export function crearAlmacenImagenesFalso(): AlmacenImagenesFalso {
  const definitivos = new Map<string, Uint8Array>();
  const temporales = new Map<string, Uint8Array>();
  const respuestas = new Map<string, RespuestaImagenFalsa>();
  const descargas: string[] = [];
  let enCurso = 0;
  let contadorTmp = 0;

  const almacen: AlmacenImagenesFalso = {
    definitivos,
    temporales,
    descargas,
    concurrenciaMaxima: 0,

    registrarRespuesta(sha256, respuesta) {
      respuestas.set(sha256, respuesta);
    },

    registrarBytes(datos, retrasoMs) {
      const sha = sha256BinarioNode(datos);
      respuestas.set(sha, { tipo: 'bytes', datos: Uint8Array.from(datos), retrasoMs });
      return sha;
    },

    async existeIntegro(nombreArchivo, tamanoEsperado, sha256Esperado) {
      const guardado = definitivos.get(nombreArchivo);
      return (
        guardado !== undefined &&
        guardado.byteLength === tamanoEsperado &&
        sha256BinarioNode(guardado) === sha256Esperado
      );
    },

    async descargarATemporal(url, nombreDestino): Promise<ResultadoDescargaImagen> {
      descargas.push(url);
      enCurso += 1;
      if (enCurso > almacen.concurrenciaMaxima) {
        almacen.concurrenciaMaxima = enCurso;
      }
      try {
        const ruta = new URL(url).pathname;
        const coincide = /^\/api\/v1\/imagenes\/([0-9a-f]{64})$/.exec(ruta);
        const resp = coincide === null ? undefined : respuestas.get(coincide[1]);
        const retraso = resp?.retrasoMs ?? 0;
        if (retraso > 0) {
          await new Promise((resolver) => setTimeout(resolver, retraso));
        } else {
          await Promise.resolve();
        }
        if (resp === undefined) {
          return { tipo: 'servidor', estadoHttp: 404 };
        }
        if (resp.tipo === 'fallo') {
          return { tipo: 'fallo', causa: resp.causa };
        }
        if (resp.tipo === 'servidor') {
          return { tipo: 'servidor', estadoHttp: resp.estadoHttp };
        }

        contadorTmp += 1;
        const claveTmp = `tmp-${contadorTmp}-${nombreDestino}`;
        const copia = Uint8Array.from(resp.datos);
        temporales.set(claveTmp, copia);

        return {
          tipo: 'ok',
          archivo: {
            tamanoBytes: copia.byteLength,
            sha256: sha256BinarioNode(copia),
            confirmar: async () => {
              const bytes = temporales.get(claveTmp);
              if (bytes === undefined) throw new Error('Archivo temporal inexistente');
              temporales.delete(claveTmp);
              definitivos.set(nombreDestino, bytes);
            },
            descartar: async () => {
              temporales.delete(claveTmp);
            },
          },
        };
      } finally {
        enCurso -= 1;
      }
    },

    async listarArchivos() {
      return [...definitivos.keys()].sort();
    },

    async eliminarArchivo(nombreArchivo) {
      definitivos.delete(nombreArchivo);
    },
  };

  return almacen;
}

const DIR_IMAGENES_PRUEBA = resolve(__dirname, '../../../../contenido/imagenes');
const EXTENSIONES_PRUEBA = new Set(['.jpg', '.jpeg', '.webp', '.png']);

/** Almacen falso precargado con las respuestas de las imagenes sinteticas de contenido/imagenes/. */
export function crearAlmacenConImagenesPrueba(): AlmacenImagenesFalso {
  const almacen = crearAlmacenImagenesFalso();
  for (const nombre of readdirSync(DIR_IMAGENES_PRUEBA).sort()) {
    if (EXTENSIONES_PRUEBA.has(extname(nombre).toLowerCase())) {
      almacen.registrarBytes(readFileSync(resolve(DIR_IMAGENES_PRUEBA, nombre)));
    }
  }
  return almacen;
}
