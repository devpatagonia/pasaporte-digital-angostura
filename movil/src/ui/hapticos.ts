import * as Haptics from 'expo-haptics';
import { pausaVibracion } from '@/tema';

/**
 * Vibraciones suaves de la app (Fase 4b, M3). Cada momento tiene su patrón, para que se distingan sin
 * mirar la pantalla; nunca son la única señal (lo que pasó siempre se ve escrito con ícono, RNF06):
 * - `sello`: un golpe medio al registrar la visita de una estación.
 * - `acierto`: la notificación de éxito del sistema.
 * - `error`: la de advertencia (más suave que la de error: acertar no es requisito, RN03).
 * - `insignia`: dos golpes (fuerte y suave) separados por `pausaVibracion`.
 * - `corriente`: una ola que crece (suave, medio, fuerte) al recuperar una gota con 3 aciertos seguidos.
 */
export type Vibracion = 'sello' | 'acierto' | 'error' | 'insignia' | 'corriente';

/** Ignora el resultado: si el teléfono no vibra (web, sin motor, ahorro de batería) no pasa nada. */
function silenciar(tarea: () => Promise<unknown>): void {
  try {
    tarea().catch(() => {});
  } catch {
    // Módulo no disponible o fallo síncrono: la vibración es un adorno, nunca rompe la pantalla.
  }
}

const PATRONES: Record<Vibracion, () => void> = {
  sello: () => silenciar(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
  acierto: () =>
    silenciar(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  error: () => silenciar(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
  insignia: () => {
    silenciar(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy));
    setTimeout(
      () => silenciar(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
      pausaVibracion,
    );
  },
  corriente: () => {
    const golpes = [
      Haptics.ImpactFeedbackStyle.Light,
      Haptics.ImpactFeedbackStyle.Medium,
      Haptics.ImpactFeedbackStyle.Heavy,
    ];
    golpes.forEach((estilo, i) => {
      if (i === 0) silenciar(() => Haptics.impactAsync(estilo));
      else setTimeout(() => silenciar(() => Haptics.impactAsync(estilo)), pausaVibracion * i);
    });
  },
};

/** Vibra con el patrón del momento. No espera ni lanza nunca: se puede llamar en cualquier manejador. */
export function vibrar(tipo: Vibracion): void {
  try {
    PATRONES[tipo]();
  } catch {
    // Igual que arriba: falla en silencio.
  }
}
