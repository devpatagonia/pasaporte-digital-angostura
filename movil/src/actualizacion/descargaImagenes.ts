// Descarga atomica de imagenes del paquete con concurrencia acotada (4), verificacion de tamano
// y SHA-256 binario, y purga segura respetando versiones conservadas en SQLite (RN01).
import type { BaseDatos } from '@/datos/baseDatos';
import { imagenesReferenciadasEnBase } from '@/datos/cargaContenido';
import type { AlmacenImagenesLocal, ArchivoImagenDescargado } from '@/datos/dependencias';
import {
  CONCURRENCIA_DESCARGA_IMAGENES,
  nombreArchivoImagen,
  TAMANO_MAXIMO_IMAGEN,
  type ImagenManifiesto,
} from '@/dominio/imagenes';

import { TIEMPO_MAXIMO_DESCARGA_MS } from './clienteContenido';

export type ErrorDescargaImagenes =
  | {
      tipo: 'error';
      causa: 'red' | 'tiempo' | 'almacenamiento' | 'tamano_incorrecto' | 'huella_incorrecta';
    }
  | { tipo: 'error'; causa: 'servidor'; estadoHttp: number };

export type ResultadoPreparacionImagenes = { tipo: 'ok' } | ErrorDescargaImagenes;

async function descartarTodas(archivos: readonly ArchivoImagenDescargado[]): Promise<void> {
  for (const archivo of archivos) {
    try {
      await archivo.descartar();
    } catch {
      // Limpieza defensiva.
    }
  }
}

/**
 * Descarga a temporal todas las imagenes faltantes del manifiesto (maximo 4 en paralelo),
 * verifica tamano exacto (<= 300 KiB) y SHA-256 binario de cada una, y SOLO si todas pasan
 * mueve los archivos al directorio definitivo `documentDirectory/imagenes/<sha256>.<ext>`.
 * Si falla cualquiera, descarta todos los temporales y no modifica los archivos definitivos.
 */
export async function descargarYVerificarImagenes(
  imagenes: readonly ImagenManifiesto[],
  urlBase: string,
  almacen: AlmacenImagenesLocal,
  tiempoMaximoMs: number = TIEMPO_MAXIMO_DESCARGA_MS,
): Promise<ResultadoPreparacionImagenes> {
  if (imagenes.length === 0) {
    return { tipo: 'ok' };
  }

  // Deduplica por sha256 y omite imagenes que ya estan integras en disco (p. ej. de otra version).
  const pendientes: ImagenManifiesto[] = [];
  const vistas = new Set<string>();
  for (const img of imagenes) {
    if (vistas.has(img.sha256)) continue;
    vistas.add(img.sha256);
    const nombre = nombreArchivoImagen(img.sha256, img.tipo_mime);
    let yaEsta = false;
    try {
      yaEsta = await almacen.existeIntegro(nombre, img.tamano_bytes, img.sha256);
    } catch {
      return { tipo: 'error', causa: 'almacenamiento' };
    }
    if (!yaEsta) {
      pendientes.push(img);
    }
  }

  if (pendientes.length === 0) {
    return { tipo: 'ok' };
  }

  let siguiente = 0;
  let primerError: ErrorDescargaImagenes | null = null;
  const temporales: ArchivoImagenDescargado[] = [];

  const trabajador = async (): Promise<void> => {
    while (primerError === null) {
      const indice = siguiente;
      if (indice >= pendientes.length) return;
      siguiente += 1;

      const img = pendientes[indice];
      const nombre = nombreArchivoImagen(img.sha256, img.tipo_mime);
      const url = `${urlBase}/api/v1/imagenes/${img.sha256}`;

      let resultado;
      try {
        resultado = await almacen.descargarATemporal(url, nombre, tiempoMaximoMs);
      } catch {
        primerError ??= { tipo: 'error', causa: 'red' };
        return;
      }

      if (resultado.tipo === 'fallo') {
        primerError ??= { tipo: 'error', causa: resultado.causa };
        return;
      }
      if (resultado.tipo === 'servidor') {
        primerError ??= { tipo: 'error', causa: 'servidor', estadoHttp: resultado.estadoHttp };
        return;
      }

      const { archivo } = resultado;
      if (archivo.tamanoBytes !== img.tamano_bytes || archivo.tamanoBytes > TAMANO_MAXIMO_IMAGEN) {
        await archivo.descartar().catch(() => undefined);
        primerError ??= { tipo: 'error', causa: 'tamano_incorrecto' };
        return;
      }
      if (archivo.sha256.toLowerCase() !== img.sha256) {
        await archivo.descartar().catch(() => undefined);
        primerError ??= { tipo: 'error', causa: 'huella_incorrecta' };
        return;
      }

      if (primerError !== null) {
        await archivo.descartar().catch(() => undefined);
        return;
      }
      temporales.push(archivo);
    }
  };

  const limite = Math.min(CONCURRENCIA_DESCARGA_IMAGENES, pendientes.length);
  await Promise.all(Array.from({ length: limite }, () => trabajador()));

  if (primerError !== null) {
    await descartarTodas(temporales);
    return primerError;
  }

  // Solo si TODAS las imagenes llegaron integras se mueven a su ubicacion definitiva.
  for (let i = 0; i < temporales.length; i += 1) {
    try {
      await temporales[i].confirmar();
    } catch {
      await descartarTodas(temporales.slice(i));
      return { tipo: 'error', causa: 'almacenamiento' };
    }
  }

  return { tipo: 'ok' };
}

/**
 * Elimina del directorio local solo los archivos que NINGUNA version conservada en SQLite
 * referencia (RN01). Se ejecuta dentro del mismo candado que la instalación.
 */
export async function purgarImagenesSinUso(
  db: BaseDatos,
  almacen: AlmacenImagenesLocal,
): Promise<string[]> {
  const presentes = await almacen.listarArchivos();
  const referenciadas = await imagenesReferenciadasEnBase(db);
  const nombresVigentes = new Set(
    referenciadas.map((ref) => nombreArchivoImagen(ref.sha256, ref.tipo_mime)),
  );
  const eliminados: string[] = [];
  for (const nombre of presentes) {
    if (!nombresVigentes.has(nombre)) {
      await almacen.eliminarArchivo(nombre);
      eliminados.push(nombre);
    }
  }
  return eliminados;
}
