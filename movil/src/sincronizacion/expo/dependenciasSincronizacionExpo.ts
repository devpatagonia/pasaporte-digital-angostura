// Dependencias reales del cliente de sincronizacion en la app (Expo Go: Android e iPad).
import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import type { AlmacenTokens, DependenciasSincronizacion } from '@/datos/dependencias';

import { normalizarUrlBase, normalizarVersionApp } from '../configuracion';

/** Token en el llavero (iOS) / almacen cifrado (Android), solo en este dispositivo. */
const almacenTokensSecureStore: AlmacenTokens = {
  leer: (clave) => SecureStore.getItemAsync(clave),
  borrar: (clave) => SecureStore.deleteItemAsync(clave),
  guardar: (clave, valor) =>
    SecureStore.setItemAsync(clave, valor, {
      keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
    }),
};

export function dependenciasSincronizacionExpo(): DependenciasSincronizacion & {
  registrar: (mensaje: string) => void;
} {
  return {
    fetch: (url, opciones) => fetch(url, opciones),
    almacenTokens: almacenTokensSecureStore,
    bytesAleatorios: (cantidad) => Crypto.getRandomBytes(cantidad),
    ahora: () => new Date().toISOString(),
    programar: (tarea, ms) => {
      const id = setTimeout(tarea, ms);
      return () => clearTimeout(id);
    },
    // Expo reemplaza EXPO_PUBLIC_* al empaquetar; debe leerse con esta forma literal.
    urlBase: normalizarUrlBase(process.env.EXPO_PUBLIC_URL_API),
    versionApp: normalizarVersionApp(Constants.expoConfig?.version),
    plataforma: Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : null,
    // Solo en desarrollo; los mensajes nunca incluyen el token ni datos del visitante.
    registrar: (mensaje) => {
      if (__DEV__) console.info(mensaje);
    },
  };
}
