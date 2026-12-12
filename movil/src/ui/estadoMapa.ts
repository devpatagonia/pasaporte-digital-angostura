// Estado de una estación tal como lo muestra el mapa (plano, leyenda y lista). Solo presentación: el
// estado guardado (pendiente / visitada / completada) y la «siguiente» los calcula la capa de datos.
import type { EstadoChip, EstadoEstacion } from './ChipEstado';

/**
 * sellada = visitada o completada (tiene sello); siguiente = la pendiente de menor `orden` (sugerencia,
 * el orden es libre); pendiente = el resto sin sello.
 */
export type EstadoMapa = 'sellada' | 'siguiente' | 'pendiente';

/** Texto del estado: el mismo en el plano, la leyenda y la lista (nunca solo color, RNF06). */
export const TEXTO_ESTADO_MAPA: Record<EstadoMapa, string> = {
  sellada: 'Sello obtenido',
  siguiente: 'Siguiente',
  pendiente: 'Pendiente',
};

/** Chip de la lista para cada estado del mapa (sus textos coinciden con `TEXTO_ESTADO_MAPA`). */
export const CHIP_ESTADO_MAPA: Record<EstadoMapa, EstadoChip> = {
  sellada: 'visitada',
  siguiente: 'siguiente',
  pendiente: 'pendiente',
};

export function estadoEnMapa(estado: EstadoEstacion, esSiguiente: boolean): EstadoMapa {
  if (estado !== 'pendiente') return 'sellada';
  return esSiguiente ? 'siguiente' : 'pendiente';
}

/** Texto de la estación con sello cuyo desafío ya se respondió (RN03); en la lista reemplaza a «Sello obtenido». */
export const TEXTO_COMPLETADA = 'Completada';

/** Etiqueta accesible de una estación completada (tiene sello y desafío respondido). */
export const TEXTO_SELLO_Y_COMPLETADA = 'Sello obtenido y completada';

/** Marca visible y accesible de la estación guiada (la 8.ª: la acompaña un guía del parque). */
export const TEXTO_ESTACION_GUIADA = 'Estación guiada';

/**
 * Etiqueta accesible de una estación: «Estación 3, Fauna local, Sello obtenido». Con `completada` (solo la
 * lista; el plano tiene tres estados) dice «Sello obtenido y completada». Con `guiada` agrega «Estación
 * guiada» tras el nombre: «Estación 8, Tour de la Energía, Estación guiada, Pendiente».
 */
export function etiquetaEstacion(
  numero: number,
  nombre: string,
  estado: EstadoMapa,
  completada = false,
  guiada = false,
): string {
  const estacion = `Estación ${numero}, ${nombre}${guiada ? `, ${TEXTO_ESTACION_GUIADA}` : ''}`;
  return completada && estado === 'sellada'
    ? `${estacion}, ${TEXTO_SELLO_Y_COMPLETADA}`
    : `${estacion}, ${TEXTO_ESTADO_MAPA[estado]}`;
}

/** Qué pasa al tocarla: una estación con sello se abre; una sin sello no (se explica cómo abrirla). */
export function pistaEstacion(estado: EstadoMapa): string {
  return estado === 'sellada' ? 'Abre la estación' : 'Explica cómo obtener su sello';
}

/** Posición del contenido (`pos_x` / `pos_y`, de 0 a 100 según 03_contenido.md) como fracción 0–1. */
export function fraccionPlano(valor: number): number {
  if (!Number.isFinite(valor)) return 0;
  return Math.min(1, Math.max(0, valor / 100));
}
