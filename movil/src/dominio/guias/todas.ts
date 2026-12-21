// Registro de las guías de estación: cada una se abre desde su estación en `/guia-estacion/<id>`.
import type { GuiaEstacion } from '../guiasEstacion';
import { GUIA_AGUA } from './agua';
import { GUIA_FAUNA } from './fauna';
import { GUIA_FLORA } from './flora';
import { GUIA_HIDRO } from './hidro';
import { GUIA_QUILACO } from './quilaco';
import { GUIA_PARQUE } from './parque';
import { GUIA_SANTABARBARA } from './santabarbara';

export const GUIAS_ESTACION: readonly GuiaEstacion[] = [
  GUIA_AGUA,
  GUIA_FLORA,
  GUIA_FAUNA,
  GUIA_HIDRO,
  GUIA_QUILACO,
  GUIA_SANTABARBARA,
  GUIA_PARQUE,
];

export function buscarGuia(id: string): GuiaEstacion | null {
  return GUIAS_ESTACION.find((g) => g.id === id) ?? null;
}

/** Guías de consulta propias que se abren desde una estación (EST-01…). */
export function guiasDeEstacion(codigoEstacion: string): GuiaEstacion[] {
  return GUIAS_ESTACION.filter((g) => g.estacion === codigoEstacion.toUpperCase());
}
