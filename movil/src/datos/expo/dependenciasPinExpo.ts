// Dependencias reales de verificacion local del PIN en la app (Expo Go: Android e iPad).
// Usa expo-crypto.digestStringAsync para calcular SHA-256 sobre los bytes UTF-8, igual que la API.
import * as Crypto from 'expo-crypto';

import type { DependenciasVerificacionPin } from '../repoPin';

export function sha256HexExpo(texto: string): Promise<string> {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, texto, {
    encoding: Crypto.CryptoEncoding.HEX,
  });
}

export const dependenciasPinExpo: DependenciasVerificacionPin = {
  sha256Hex: sha256HexExpo,
  ahora: () => new Date().toISOString(),
};
