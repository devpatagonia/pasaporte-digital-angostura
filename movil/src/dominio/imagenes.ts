// Constantes unicas y logica pura de imagenes de contenido (parte 6f, RNF12, RNF06).
// Deben coincidir exactamente con api/app/imagenes.py y docs/especificacion/03_contenido.md.

/** Tamano maximo por imagen saneada: 300 KiB = 307 200 bytes (RNF12, decision 4.1). */
export const TAMANO_MAXIMO_IMAGEN = 300 * 1024;

/** Lado mayor maximo permitido por imagen: 1600 px (decision 4.1). */
export const LADO_MAXIMO_IMAGEN = 1600;

/** Maximo de descargas simultaneas de imagenes durante una actualizacion. */
export const CONCURRENCIA_DESCARGA_IMAGENES = 4;

/** Largo maximo de licencia_imagen, origen_imagen y texto_alternativo (decision 5.1). */
export const LARGO_MAXIMO_METADATO_IMAGEN = 200;

/** Formatos admitidos por contrato (decision 4.1). */
export const TIPOS_MIME_IMAGEN = ['image/jpeg', 'image/webp', 'image/png'] as const;

export type TipoMimeImagen = (typeof TIPOS_MIME_IMAGEN)[number];

export const EXTENSION_DE_MIME: Record<TipoMimeImagen, 'jpg' | 'webp' | 'png'> = {
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/png': 'png',
};

/** SHA-256 en hexadecimal minusculas (64 caracteres). */
export const PATRON_SHA256 = /^[0-9a-f]{64}$/;

/** Entrada del manifiesto raiz `imagenes` del paquete canonico (decision 1.1). */
export interface ImagenManifiesto {
  sha256: string;
  tamano_bytes: number;
  tipo_mime: TipoMimeImagen;
}

export function esTipoMimeImagen(valor: unknown): valor is TipoMimeImagen {
  return typeof valor === 'string' && (TIPOS_MIME_IMAGEN as readonly string[]).includes(valor);
}

export function esSha256Valido(valor: unknown): valor is string {
  return typeof valor === 'string' && PATRON_SHA256.test(valor);
}

/** Nombre canonico de archivo local bajo `documentDirectory/imagenes/`: `<sha256>.<ext>`. */
export function nombreArchivoImagen(sha256: string, tipoMime: TipoMimeImagen): string {
  return `${sha256}.${EXTENSION_DE_MIME[tipoMime]}`;
}

/** Suma deduplicada por `sha256` de los bytes declarados en el manifiesto. */
export function tamanoTotalImagenes(imagenes: readonly ImagenManifiesto[]): number {
  const vistas = new Set<string>();
  let total = 0;
  for (const img of imagenes) {
    if (!vistas.has(img.sha256)) {
      vistas.add(img.sha256);
      total += img.tamano_bytes;
    }
  }
  return total;
}
