// Resolvedor local de imagenes de contenido (parte 6f, RNF01, RNF02):
//   1. archivo descargado en documentDirectory/imagenes/<sha256>.<ext>;
//   2. recurso empaquetado en assets/imagenes/ (mapa estatico sha256 -> require(...));
//   3. respaldo visual (sin imagen).
// Nunca consulta la red; la apertura de la estacion o ficha es siempre local.
import type { ImageSourcePropType } from 'react-native';

import { uriImagenDescargada } from '@/actualizacion/expo/almacenImagenesExpo';
import {
  esSha256Valido,
  esTipoMimeImagen,
  nombreArchivoImagen,
  type TipoMimeImagen,
} from '@/dominio/imagenes';

import { IMAGENES_EMPAQUETADAS } from './imagenesEmpaquetadas.generado';

export type FuenteImagenResuelta =
  | { tipo: 'descargada'; source: { uri: string } }
  | { tipo: 'empaquetada'; source: ImageSourcePropType }
  | { tipo: 'respaldo' };

export interface EntornoResolvedorImagen {
  buscarDescargada: (nombreArchivo: string) => string | null;
  empaquetadas: Readonly<Record<string, ImageSourcePropType>>;
}

const entornoPorDefecto: EntornoResolvedorImagen = {
  buscarDescargada: uriImagenDescargada,
  empaquetadas: IMAGENES_EMPAQUETADAS,
};

/**
 * Resuelve la fuente local de una imagen por su `sha256` y `tipoMime`.
 * Prioridad: archivo descargado -> recurso empaquetado -> respaldo.
 */
export function resolverImagenLocal(
  sha256: string | null,
  tipoMime: TipoMimeImagen | null,
  entorno: EntornoResolvedorImagen = entornoPorDefecto,
): FuenteImagenResuelta {
  if (!esSha256Valido(sha256)) {
    return { tipo: 'respaldo' };
  }

  if (tipoMime !== null && esTipoMimeImagen(tipoMime)) {
    const nombre = nombreArchivoImagen(sha256, tipoMime);
    try {
      const uri = entorno.buscarDescargada(nombre);
      if (typeof uri === 'string' && uri.length > 0) {
        return { tipo: 'descargada', source: { uri } };
      }
    } catch {
      // Si el sistema de archivos local falla, cae limpiamente a empaquetada o respaldo.
    }
  }

  const empaquetada = entorno.empaquetadas[sha256];
  if (empaquetada !== undefined) {
    return { tipo: 'empaquetada', source: empaquetada };
  }

  return { tipo: 'respaldo' };
}
