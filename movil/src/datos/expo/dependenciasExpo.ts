// Dependencias reales de la app: UUID v4 de expo-crypto y hora del dispositivo.
import * as Crypto from 'expo-crypto';

import type { Dependencias } from '../dependencias';

export const dependenciasExpo: Dependencias = {
  generarUuid: () => Crypto.randomUUID(),
  ahora: () => new Date().toISOString(),
};
