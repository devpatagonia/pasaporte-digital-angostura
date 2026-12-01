// Almacen local de imagenes en Expo Go (Android e iPad) usando expo-file-system (SDK 58).
// Guarda los archivos definitivos en `Paths.document/imagenes/<sha256>.<ext>` y descarga primero a
// `Paths.cache/imagenes-tmp/` para verificar tamano y SHA-256 binario antes de moverlos.
// Las descargas nunca envian token, cookies ni datos del visitante (RNF09).
import { Directory, File, Paths } from 'expo-file-system';

import type { AlmacenImagenesLocal, ResultadoDescargaImagen } from '@/datos/dependencias';

const CARPETA_IMAGENES = 'imagenes';
const CARPETA_TEMPORAL = 'imagenes-tmp';

let contadorTemporal = 0;

function directorioDefinitivo(): Directory {
  return new Directory(Paths.document, CARPETA_IMAGENES);
}

function directorioTemporal(): Directory {
  return new Directory(Paths.cache, CARPETA_TEMPORAL);
}

function asegurarDirectorio(dir: Directory): void {
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
}

function borrarSilencioso(archivo: File): void {
  try {
    if (archivo.exists) {
      archivo.delete();
    }
  } catch {
    // Limpieza defensiva de temporales.
  }
}

function estadoHttpDeError(error: unknown): number | null {
  const mensaje = error instanceof Error ? error.message : String(error);
  const coincide = /\b([45]\d{2})\b/.exec(mensaje);
  return coincide === null ? null : Number(coincide[1]);
}

/**
 * URI `file://` de una imagen ya descargada localmente en `documentDirectory/imagenes/<nombre>`,
 * o `null` si no existe. Lectura local sincrona; nunca consulta la red.
 */
export function uriImagenDescargada(nombreArchivo: string): string | null {
  try {
    const archivo = new File(directorioDefinitivo(), nombreArchivo);
    return archivo.exists && archivo.size > 0 ? archivo.uri : null;
  } catch {
    return null;
  }
}

export function crearAlmacenImagenesExpo(): AlmacenImagenesLocal {
  return {
    async existeIntegro(nombreArchivo, tamanoEsperado, sha256Esperado): Promise<boolean> {
      try {
        const archivo = new File(directorioDefinitivo(), nombreArchivo);
        return (
          archivo.exists &&
          archivo.size === tamanoEsperado &&
          (await archivo.digest('SHA-256')).toLowerCase() === sha256Esperado
        );
      } catch {
        return false;
      }
    },

    async descargarATemporal(
      url: string,
      nombreDestino: string,
      tiempoMaximoMs: number,
    ): Promise<ResultadoDescargaImagen> {
      let dirDef: Directory;
      let dirTmp: Directory;
      try {
        dirDef = directorioDefinitivo();
        dirTmp = directorioTemporal();
        asegurarDirectorio(dirDef);
        asegurarDirectorio(dirTmp);
      } catch {
        return { tipo: 'fallo', causa: 'almacenamiento' };
      }

      contadorTemporal += 1;
      const tempFile = new File(dirTmp, `${Date.now()}-${contadorTemporal}-${nombreDestino}`);
      const controlador = new AbortController();
      let vencido = false;
      const idTiempo = setTimeout(() => {
        vencido = true;
        controlador.abort();
      }, tiempoMaximoMs);

      try {
        await File.downloadFileAsync(url, tempFile, {
          idempotent: true,
          headers: { Accept: 'image/*' },
          signal: controlador.signal,
        });
      } catch (err) {
        borrarSilencioso(tempFile);
        if (vencido) {
          return { tipo: 'fallo', causa: 'tiempo' };
        }
        const estadoHttp = estadoHttpDeError(err);
        if (estadoHttp !== null) {
          return { tipo: 'servidor', estadoHttp };
        }
        return { tipo: 'fallo', causa: 'red' };
      } finally {
        clearTimeout(idTiempo);
      }

      let tamanoBytes: number;
      let sha256: string;
      try {
        tamanoBytes = tempFile.size;
        sha256 = (await tempFile.digest('SHA-256')).toLowerCase();
      } catch {
        borrarSilencioso(tempFile);
        return { tipo: 'fallo', causa: 'almacenamiento' };
      }

      return {
        tipo: 'ok',
        archivo: {
          tamanoBytes,
          sha256,
          confirmar: async () => {
            asegurarDirectorio(dirDef);
            const destino = new File(dirDef, nombreDestino);
            await tempFile.move(destino, { overwrite: true });
          },
          descartar: async () => {
            borrarSilencioso(tempFile);
          },
        },
      };
    },

    async listarArchivos(): Promise<string[]> {
      const dir = directorioDefinitivo();
      if (!dir.exists) return [];
      return dir
        .list()
        .filter((entrada): entrada is File => entrada instanceof File)
        .map((archivo) => archivo.name);
    },

    async eliminarArchivo(nombreArchivo: string): Promise<void> {
      const archivo = new File(directorioDefinitivo(), nombreArchivo);
      borrarSilencioso(archivo);
    },
  };
}
