import type { Voice } from 'expo-speech';
import { elegirVoz } from './voces';
function voz(language: string, quality = 'Default'): Voice {
  return { language, quality, identifier: language, name: language } as Voice;
}
test('prima la variante y después la calidad, sin mutar el catálogo', () => {
  const voces = [voz('es-MX', 'Enhanced'), voz('es-419'), voz('es_CL'), voz('es-CL', 'Enhanced')];
  expect(elegirVoz(voces, 'es')).toBe(voces[3]);
  expect(elegirVoz(voces.slice(0, 2), 'es')).toBe(voces[1]);
  expect(elegirVoz(voces, 'en')).toBeUndefined();
  expect(elegirVoz([voz('en-GB'), voz('en-US')], 'en')?.language).toBe('en-US');
  expect(elegirVoz([voz('es-AR')], 'es')?.language).toBe('es-AR');
});
