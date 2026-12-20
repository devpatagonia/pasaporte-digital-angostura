// Textos del avatar del pasaporte (08_avatar.md). Todo en español: las pantallas lo muestran con `Texto`,
// que lo traduce al inglés con los catálogos de src/idiomas (claves fijas o formatos con cifras y fechas).
import type { FalloAvatar } from '@/avatar/useAvatar';
import type { DescripcionRespaldo } from '@/dominio/avatar';
import { fechaLarga } from './ModalInsignia';

/** Qué intentaba hacer el visitante cuando algo falló (cambia el mensaje «Necesitas internet para …»). */
export type AccionAvatar = 'crear' | 'respaldar' | 'buscar' | 'borrar';

export const TEXTO_SIN_CONEXION_AVATAR: Readonly<Record<AccionAvatar, string>> = {
  crear: 'Necesitas internet para crear tu avatar. Conéctate e intenta de nuevo.',
  respaldar: 'Necesitas internet para respaldar tu pasaporte. Lo intentaremos de nuevo más tarde.',
  buscar: 'Necesitas internet para buscar tu pasaporte.',
  borrar: 'Necesitas internet para borrar tu avatar de la nube. No se borró nada.',
};

export const TEXTO_NO_ENCONTRADO =
  'No encontramos un pasaporte con ese código. Revisa que esté bien escrito.';
export const TEXTO_AVATAR_OLVIDADO =
  'La nube ya no reconoce tu avatar. Lo quitamos de este teléfono; tu avance sigue aquí.';
export const TEXTO_LIMITE_SIN_PLAZO = 'Demasiados intentos. Espera un momento e intenta de nuevo.';
export const TEXTO_DEMASIADO_GRANDE = 'Tu avance es demasiado grande para respaldarlo.';
export const TEXTO_ERROR_AVATAR = 'Algo falló. Intenta de nuevo en un momento.';
export const TEXTO_FORMATO_CODIGO =
  'Revisa el código: son 16 letras y números, como ABCD-EFGH-JKMN-PQRS.';
export const TEXTO_AUN_SIN_RESPALDO = 'Aún sin respaldo';
export const TEXTO_RESPALDANDO = 'Respaldando…';

/** «Demasiados intentos. Espera 3 minutos.» (redondea hacia arriba; sin plazo, «Espera un momento…»). */
export function textoLimite(esperaSegundos: number | null): string {
  if (esperaSegundos === null || !Number.isFinite(esperaSegundos) || esperaSegundos <= 0) {
    return TEXTO_LIMITE_SIN_PLAZO;
  }
  const minutos = Math.max(1, Math.ceil(esperaSegundos / 60));
  return minutos === 1
    ? 'Demasiados intentos. Espera 1 minuto.'
    : `Demasiados intentos. Espera ${minutos} minutos.`;
}

/**
 * Mensaje claro para cada fallo. Con `codigo_invalido` o `no_encontrado` al respaldar o borrar, la nube ya
 * no reconoce el código de este teléfono: la pantalla llama a `olvidarEnEsteTelefono()` y muestra esto.
 */
export function mensajeFalloAvatar(fallo: FalloAvatar, accion: AccionAvatar): string {
  switch (fallo.tipo) {
    case 'sin_conexion':
      return TEXTO_SIN_CONEXION_AVATAR[accion];
    case 'codigo_invalido':
    case 'no_encontrado':
      if (accion === 'buscar') return TEXTO_NO_ENCONTRADO;
      if (accion === 'crear') return TEXTO_ERROR_AVATAR;
      return TEXTO_AVATAR_OLVIDADO;
    case 'limite':
      return textoLimite(fallo.esperaSegundos);
    case 'demasiado_grande':
      return TEXTO_DEMASIADO_GRANDE;
    case 'error':
      return TEXTO_ERROR_AVATAR;
  }
}

/** true si el fallo significa que la nube ya no reconoce el código guardado en este teléfono. */
export function esCodigoRechazado(fallo: { tipo: string }): boolean {
  return fallo.tipo === 'codigo_invalido' || fallo.tipo === 'no_encontrado';
}

const dosDigitos = (n: number) => String(n).padStart(2, '0');

/**
 * «Último respaldo: hoy a las 14:05» o «Último respaldo: 17 de diciembre de 2026 a las 09:30», en la zona
 * del teléfono; «Aún sin respaldo» si no hay fecha válida.
 */
export function textoUltimoRespaldo(iso: string | null, ahora: Date = new Date()): string {
  if (iso === null) return TEXTO_AUN_SIN_RESPALDO;
  const dia = fechaLarga(iso);
  if (dia === null) return TEXTO_AUN_SIN_RESPALDO;
  const fecha = new Date(iso);
  const hora = `${dosDigitos(fecha.getHours())}:${dosDigitos(fecha.getMinutes())}`;
  const esHoy =
    fecha.getFullYear() === ahora.getFullYear() &&
    fecha.getMonth() === ahora.getMonth() &&
    fecha.getDate() === ahora.getDate();
  return `Último respaldo: ${esHoy ? 'hoy' : dia} a las ${hora}`;
}

/** «Respaldado el 20 de diciembre de 2026», o null sin fecha válida. */
export function textoRespaldadoEl(iso: string | null): string | null {
  const dia = iso === null ? null : fechaLarga(iso);
  return dia === null ? null : `Respaldado el ${dia}`;
}

const plural = (n: number, uno: string, varios: string) => (n === 1 ? uno : `${n} ${varios}`);

/** «5 estaciones visitadas · 3 superadas · 7 insignias · 9 plumas» (singular con 1). */
export function textoResumenRespaldo(d: DescripcionRespaldo): string {
  return [
    plural(d.estacionesVisitadas, '1 estación visitada', 'estaciones visitadas'),
    plural(d.estacionesSuperadas, '1 superada', 'superadas'),
    plural(d.insignias, '1 insignia', 'insignias'),
    plural(d.plumas, '1 pluma', 'plumas'),
  ].join(' · ');
}

/** Agrupa el código para leerlo letra por letra: «A B C D, E F G H, …» (sin guiones). */
export function codigoDeletreado(codigo: string): string {
  return codigo
    .split('-')
    .map((grupo) => grupo.split('').join(' '))
    .join(', ');
}
