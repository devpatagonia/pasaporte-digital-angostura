import * as Speech from 'expo-speech';
import type { Idioma } from '@/idiomas/traduccion';
import { elegirVoz } from './voces';
import { textoParaVoz } from './textoParaVoz';

export async function leer(respuesta: string, idioma: Idioma, senal: AbortSignal) {
  const texto = textoParaVoz(respuesta);
  if (!texto) throw new Error('Respuesta sin texto para leer');
  const voces = await Speech.getAvailableVoicesAsync().catch(() => []);
  if (senal.aborted) return;
  const voz = elegirVoz(voces, idioma);
  await new Promise<void>((resolver, rechazar) => {
    const cancelar = () => {
      Speech.stop().then(resolver, rechazar);
    };
    senal.addEventListener('abort', cancelar);
    function terminar(error?: Error) {
      senal.removeEventListener('abort', cancelar);
      if (senal.aborted) return;
      if (error) rechazar(error);
      else resolver();
    }
    try {
      Speech.speak(texto, {
        language: voz?.language ?? (idioma === 'es' ? 'es-CL' : 'en-US'),
        voice: voz?.identifier,
        onDone: () => terminar(),
        onStopped: () => terminar(new Error('Lectura interrumpida')),
        onError: (error) => terminar(error),
      });
    } catch (error) {
      senal.removeEventListener('abort', cancelar);
      rechazar(error);
    }
  });
}
