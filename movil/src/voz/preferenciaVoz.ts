// Voz con que responde el modo voz (docs/especificacion/10_voz.md, «Voz natural»). Las naturales salen del servidor
// (Gemini TTS) mientras haya cuota; «Del teléfono» no gasta cuota. Si la natural no llega, siempre se usa la del
// teléfono: el modo voz nunca queda mudo. La elección se recuerda en el teléfono, como el idioma.
import * as Almacen from 'expo-secure-store';

export type VozElegida = 'Sulafat' | 'Achird' | 'Puck' | 'telefono';

export const OPCIONES_VOZ: readonly { valor: VozElegida; texto: string }[] = [
  { valor: 'Sulafat', texto: 'Cálida' },
  { valor: 'Achird', texto: 'Amigable' },
  { valor: 'Puck', texto: 'Animada' },
  { valor: 'telefono', texto: 'Del teléfono' },
];

export const VOZ_PREDETERMINADA: VozElegida = 'Sulafat';
const CLAVE = 'pasaporte.voz';

export function esVozElegida(valor: unknown): valor is VozElegida {
  return OPCIONES_VOZ.some((opcion) => opcion.valor === valor);
}

export async function leerVozElegida(): Promise<VozElegida> {
  try {
    const guardada = await Almacen.getItemAsync(CLAVE);
    return esVozElegida(guardada) ? guardada : VOZ_PREDETERMINADA;
  } catch {
    return VOZ_PREDETERMINADA;
  }
}

export async function guardarVozElegida(voz: VozElegida): Promise<void> {
  try {
    await Almacen.setItemAsync(CLAVE, voz);
  } catch {
    // Si no se puede guardar, la elección vale igual durante esta conversación.
  }
}
