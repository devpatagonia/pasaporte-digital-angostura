// Guías de consulta ligadas a una estación (20/12/2026): entradas agrupadas, cada una con su ficha, foto libre de
// Wikimedia Commons y fuentes citadas. Son contenido local de consulta: no dan sellos, no cuentan para el pasaporte
// ni para las insignias y no registran nada del visitante. Los datos de cada guía viven en `dominio/guias/`; los
// créditos de las fotos salen de `creditosGuias.generado.ts`. Este archivo no importa nada de la interfaz.
import { CREDITOS_GUIAS } from './creditosGuias.generado';

export type FuenteGuia = { id: string; titulo: string; url: string };
export type SeccionFicha = { titulo: string; texto: string; destacada?: boolean };
export type DatoFicha = { etiqueta: string; valor: string };

export type EntradaGuiaEstacion = {
  /** Único en toda la app: «CICLO-01», «FLORA-03»… Nombra también la foto (assets/guias/<codigo>.jpg). */
  codigo: string;
  /** Id de uno de los `grupos` de su guía. */
  grupo: string;
  titulo: string;
  /** Frase corta bajo el título, en la lista y en la ficha. */
  subtitulo?: string;
  /** Ícono de Ionicons. */
  icono?: string;
  /** Bloques de texto de la ficha, en orden. */
  secciones: readonly SeccionFicha[];
  /** Datos cortos (familia, categoría UICN…). */
  datos?: readonly DatoFicha[];
  /** Etiquetas cortas (origen, estado). */
  etiquetas?: readonly string[];
  /** Descripción de la foto; solo las entradas con foto la traen. */
  textoAlternativo?: string;
  /** Ids de `fuentes` de su guía. */
  fuentes: readonly string[];
};

export type GrupoGuia = {
  id: string;
  nombre: string;
  descripcion?: string;
  /** Las entradas del grupo son una secuencia (el viaje del agua, los pasos de la central): numeradas y con «Siguiente». */
  secuencial?: boolean;
  /** Palabra que numera cada entrada de una secuencia: «Etapa» (por defecto), «Paso» o «Hito». */
  unidad?: 'Etapa' | 'Paso' | 'Hito';
  /** La secuencia es un ciclo: después de la última se vuelve a la primera. Si no, la última no tiene «Siguiente». */
  ciclo?: boolean;
  /** Frase al final del grupo secuencial («Después de…, el ciclo empieza otra vez»). */
  cierre?: string;
};

export type GuiaEstacion = {
  /** Id de la ruta: `/guia-estacion/<id>`. */
  id: string;
  /** Estación desde la que se abre (EST-01…). */
  estacion: string;
  /** Título de la pantalla, en mayúsculas como los demás. */
  titulo: string;
  /** Texto del botón en la estación. */
  boton: string;
  indicacion: string;
  introduccion: string;
  grupos: readonly GrupoGuia[];
  entradas: readonly EntradaGuiaEstacion[];
  fuentes: readonly FuenteGuia[];
  /** Nota al pie de la lista, además de las fuentes. */
  notaPie?: string;
};

export function buscarEntrada(guia: GuiaEstacion, codigo: string): EntradaGuiaEstacion | null {
  return guia.entradas.find((e) => e.codigo === codigo.toUpperCase()) ?? null;
}

export function entradasDeGrupo(guia: GuiaEstacion, grupo: string): EntradaGuiaEstacion[] {
  return guia.entradas.filter((e) => e.grupo === grupo);
}

export function grupoDe(guia: GuiaEstacion, entrada: EntradaGuiaEstacion): GrupoGuia {
  return guia.grupos.find((g) => g.id === entrada.grupo) ?? guia.grupos[0];
}

/**
 * Siguiente entrada de su grupo. Después de la última, un grupo cíclico vuelve a la primera y uno lineal devuelve null.
 */
export function siguienteEntrada(guia: GuiaEstacion, codigo: string): EntradaGuiaEstacion | null {
  const actual = buscarEntrada(guia, codigo) ?? guia.entradas[0];
  const hermanas = entradasDeGrupo(guia, actual.grupo);
  const i = hermanas.findIndex((e) => e.codigo === actual.codigo);
  if (i === hermanas.length - 1) return grupoDe(guia, actual).ciclo === true ? hermanas[0] : null;
  return hermanas[i + 1];
}

/** Posición (1…n) de la entrada dentro de su grupo. */
export function posicionEnGrupo(guia: GuiaEstacion, entrada: EntradaGuiaEstacion): number {
  return entradasDeGrupo(guia, entrada.grupo).findIndex((e) => e.codigo === entrada.codigo) + 1;
}

export function fuentesDeEntrada(guia: GuiaEstacion, entrada: EntradaGuiaEstacion): FuenteGuia[] {
  return guia.fuentes.filter((f) => entrada.fuentes.includes(f.id));
}

/** Autor («… / Wikimedia Commons») y licencia de la foto de una entrada, generados al descargarla. */
export function creditoFoto(codigo: string): { origen: string; licencia: string } | null {
  return CREDITOS_GUIAS[codigo] ?? null;
}
