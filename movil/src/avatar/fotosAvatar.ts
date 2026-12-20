import { IMAGENES_AVES } from '@/datos/imagenesAves.generado';
import type { IconoAvatar } from '@/dominio/avatar';

/** Ave de la Guía de aves de cada ícono del avatar, con foto empaquetada (se ve sin conexión). */
export const AVE_DEL_ICONO: Readonly<Record<IconoAvatar, string>> = {
  huala: 'AVE-021',
  garza: 'AVE-025',
  martin_pescador: 'AVE-034',
  perdiz: 'AVE-086',
  turca: 'AVE-074',
  yeco: 'AVE-033',
};

/** Foto empaquetada del ícono, o undefined si el ícono no se conoce (versión nueva del servidor). */
export function fotoAvatar(icono: string): number | undefined {
  const codigo = (AVE_DEL_ICONO as Record<string, string>)[icono];
  return codigo === undefined ? undefined : IMAGENES_AVES[codigo];
}
