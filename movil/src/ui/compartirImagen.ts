import type { RefObject } from 'react';
import type { HostInstance } from 'react-native';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';

/** Cómo terminó «Compartir»: la pantalla muestra un mensaje en su lugar si no se pudo. */
export type ResultadoCompartir = 'compartido' | 'no_disponible' | 'error';

export type OpcionesCompartir = {
  /** Título de la hoja de compartir (Android). */
  titulo: string;
};

/**
 * Captura una vista como imagen PNG en un archivo temporal del teléfono (`react-native-view-shot`) y abre
 * la hoja de compartir del sistema (`expo-sharing`). Todo es local: funciona sin conexión y no guarda
 * nada en la base de datos ni en la galería. Nunca lanza.
 *
 * - `no_disponible`: el teléfono no ofrece compartir archivos (p. ej. en la web).
 * - `error`: la captura o la hoja fallaron. Cerrar la hoja sin elegir una app cuenta como `compartido`
 *   (el sistema no distingue).
 */
export async function compartirVistaComoImagen(
  vista: RefObject<HostInstance | null>,
  { titulo }: OpcionesCompartir,
): Promise<ResultadoCompartir> {
  try {
    if (!(await Sharing.isAvailableAsync())) return 'no_disponible';
    if (vista.current === null) return 'error';
    const uri = await captureRef(vista, { format: 'png', quality: 1, result: 'tmpfile' });
    await Sharing.shareAsync(uri, {
      mimeType: 'image/png',
      UTI: 'public.png',
      dialogTitle: titulo,
    });
    return 'compartido';
  } catch {
    return 'error';
  }
}
