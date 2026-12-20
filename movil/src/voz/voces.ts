import type { Voice } from 'expo-speech';
import type { Idioma } from '@/idiomas/traduccion';

export function elegirVoz(voces: readonly Voice[], idioma: Idioma): Voice | undefined {
  const variantes =
    idioma === 'es' ? ['es-cl', 'es-419', 'es-us', 'es-mx', 'es-es'] : ['en-us', 'en-gb'];
  let mejor: Voice | undefined;
  let puntaje = Infinity;
  for (const voz of voces) {
    const codigo = voz.language.toLowerCase().replace(/_/g, '-');
    if (codigo.split('-')[0] !== idioma) continue;
    const indice = variantes.indexOf(codigo);
    const orden =
      (indice < 0 ? variantes.length : indice) * 2 + (voz.quality === 'Enhanced' ? 0 : 1);
    if (orden < puntaje) {
      mejor = voz;
      puntaje = orden;
    }
  }
  return mejor;
}
