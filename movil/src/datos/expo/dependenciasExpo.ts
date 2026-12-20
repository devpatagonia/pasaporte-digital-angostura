// Dependencias reales de la app: UUID v4 de expo-crypto, hora del dispositivo y aviso de cola.
import * as Crypto from 'expo-crypto';

import { notificarAvanceRegistrado } from '../avisosAvance';
import { notificarColaCambiada } from '../avisosCola';
import type { Dependencias } from '../dependencias';

export const dependenciasExpo: Dependencias = {
  generarUuid: () => Crypto.randomUUID(),
  ahora: () => new Date().toISOString(),
  // Tras el COMMIT de una accion con eventos: el sincronizador refresca y programa el envio.
  alRegistrarEvento: notificarColaCambiada,
  // Tras el COMMIT de una visita, ronda o Gran Travesia: respaldo automatico del avatar (si esta activo).
  alRegistrarAvance: notificarAvanceRegistrado,
};
