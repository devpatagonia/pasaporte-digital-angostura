// Dependencias reales de la actualizacion de contenido en la app (Expo Go: Android e iPad).
// Misma URL base que la sincronizacion (EXPO_PUBLIC_URL_API). Nada del visitante viaja.
import * as Crypto from 'expo-crypto';

import type { DependenciasActualizacion } from '@/datos/dependencias';
import { esModoEquipoCentro } from '@/dominio/pin';
import { normalizarUrlBase } from '@/sincronizacion/configuracion';

import { crearAlmacenImagenesExpo } from './almacenImagenesExpo';

export function dependenciasActualizacionExpo(): DependenciasActualizacion {
  return {
    fetch: (url, opciones) => fetch(url, opciones),
    // digestStringAsync calcula el SHA-256 de los bytes UTF-8 del texto, igual que el servidor.
    sha256Hex: (texto) =>
      Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, texto, {
        encoding: Crypto.CryptoEncoding.HEX,
      }),
    almacenImagenes: crearAlmacenImagenesExpo(),
    ahora: () => new Date().toISOString(),
    programar: (tarea, ms) => {
      const id = setTimeout(tarea, ms);
      return () => clearTimeout(id);
    },
    // Expo reemplaza EXPO_PUBLIC_* al empaquetar; debe leerse con esta forma literal.
    urlBase: normalizarUrlBase(process.env.EXPO_PUBLIC_URL_API),
    modoEquipoCentro: esModoEquipoCentro(process.env.EXPO_PUBLIC_MODO_EQUIPO_CENTRO),
  };
}
