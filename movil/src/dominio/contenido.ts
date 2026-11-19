// Tipos del JSON de contenido y sus validaciones (03_contenido.md). Logica pura.
// Si la validacion falla, el contenido no se instala y se informan TODOS los errores encontrados.

import { esCodigoEstacion } from './codigos';
import { esTipoRegla, type TipoRegla } from './insignias';

export interface OpcionContenido {
  /** Clave estable de la opcion dentro de su desafio (1..N sin repetir); viaja en los eventos. */
  orden: number;
  texto: string;
  es_correcta: boolean;
}

export interface DesafioContenido {
  enunciado: string;
  retroalimentacion: string;
  opciones: OpcionContenido[];
}

export interface EstacionContenido {
  codigo: string;
  orden: number;
  nombre: string;
  tema: string;
  autoguiada: boolean;
  pos_x: number;
  pos_y: number;
  texto: string;
  fuente: string;
  imagen: string | null;
  /** Obligatoria si hay imagen; sin imagen puede ser null u omitirse. */
  licencia_imagen?: string | null;
  especies: string[];
  desafio: DesafioContenido | null;
}

/** Grupo de la especie en la colección (HU06, filtro Flora / Fauna). */
export const GRUPOS_ESPECIE = ['flora', 'fauna'] as const;

export type GrupoEspecie = (typeof GRUPOS_ESPECIE)[number];

export function esGrupoEspecie(valor: unknown): valor is GrupoEspecie {
  return typeof valor === 'string' && (GRUPOS_ESPECIE as readonly string[]).includes(valor);
}

export interface EspecieContenido {
  clave: string;
  nombre_comun: string;
  nombre_cientifico: string;
  /** Obligatorio: 'flora' o 'fauna' (minusculas). */
  grupo: GrupoEspecie;
  estado_conservacion: string | null;
  descripcion: string;
  lugar_observacion: string | null;
  imagen: string | null;
  licencia_imagen: string | null;
}

export interface InsigniaContenido {
  /** Clave estable 'INS-NN', unica en la version; viaja en los eventos. */
  codigo: string;
  nombre: string;
  descripcion: string;
  tipo_regla: TipoRegla;
  umbral: number;
}

export interface ContenidoRecorrido {
  version: { numero: number; estado?: string };
  aviso?: string;
  estaciones: EstacionContenido[];
  especies: EspecieContenido[];
  insignias: InsigniaContenido[];
}

export type ResultadoValidacion =
  { valido: true; contenido: ContenidoRecorrido } | { valido: false; errores: string[] };

export const MIN_OPCIONES = 3;
export const MAX_OPCIONES = 4;

type Objeto = Record<string, unknown>;

function esObjeto(valor: unknown): valor is Objeto {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function esTextoNoVacio(valor: unknown): valor is string {
  return typeof valor === 'string' && valor.trim().length > 0;
}

function esTextoONulo(valor: unknown): valor is string | null {
  return valor === null || typeof valor === 'string';
}

function esEnteroPositivo(valor: unknown): valor is number {
  return typeof valor === 'number' && Number.isInteger(valor) && valor > 0;
}

function esPorcentaje(valor: unknown): valor is number {
  return typeof valor === 'number' && Number.isFinite(valor) && valor >= 0 && valor <= 100;
}

function exigirTextos(objeto: Objeto, claves: readonly string[], lugar: string, errores: string[]) {
  for (const clave of claves) {
    if (!esTextoNoVacio(objeto[clave])) {
      errores.push(`${lugar}: "${clave}" debe ser un texto no vacio`);
    }
  }
}

function exigirTextosONulos(
  objeto: Objeto,
  claves: readonly string[],
  lugar: string,
  errores: string[],
) {
  for (const clave of claves) {
    if (!esTextoONulo(objeto[clave])) {
      errores.push(`${lugar}: "${clave}" debe ser texto o null`);
    }
  }
}

/** "imagen" es null o un nombre de archivo; "" o solo espacios no es una imagen valida. */
function rechazarImagenVacia(objeto: Objeto, lugar: string, errores: string[]) {
  if (typeof objeto.imagen === 'string' && objeto.imagen.trim().length === 0) {
    errores.push(`${lugar}: "imagen" no puede ser un texto vacio (usa null si no hay imagen)`);
  }
}

function validarDesafio(desafio: unknown, lugar: string, errores: string[]) {
  if (desafio === null) {
    return;
  }
  if (!esObjeto(desafio)) {
    errores.push(`${lugar}: "desafio" debe ser un objeto o null`);
    return;
  }
  exigirTextos(desafio, ['enunciado', 'retroalimentacion'], `${lugar} desafio`, errores);
  const opciones = desafio.opciones;
  if (!Array.isArray(opciones)) {
    errores.push(`${lugar} desafio: "opciones" debe ser una lista`);
    return;
  }
  if (opciones.length < MIN_OPCIONES || opciones.length > MAX_OPCIONES) {
    errores.push(
      `${lugar} desafio: debe tener entre ${MIN_OPCIONES} y ${MAX_OPCIONES} opciones (tiene ${opciones.length})`,
    );
  }
  let correctas = 0;
  const ordenes: number[] = [];
  opciones.forEach((opcion: unknown, indice) => {
    const lugarOpcion = `${lugar} desafio opcion ${indice + 1}`;
    if (!esObjeto(opcion)) {
      errores.push(`${lugarOpcion}: debe ser un objeto`);
      return;
    }
    exigirTextos(opcion, ['texto'], lugarOpcion, errores);
    if (esEnteroPositivo(opcion.orden)) {
      ordenes.push(opcion.orden);
    } else {
      errores.push(`${lugarOpcion}: "orden" debe ser un entero mayor que 0`);
    }
    if (typeof opcion.es_correcta !== 'boolean') {
      errores.push(`${lugarOpcion}: "es_correcta" debe ser true o false`);
    } else if (opcion.es_correcta) {
      correctas += 1;
    }
  });
  if (correctas !== 1) {
    errores.push(
      `${lugar} desafio: debe tener exactamente una opcion correcta (tiene ${correctas})`,
    );
  }
  // Los eventos de respuesta identifican la opcion por su "orden" (clave estable, 05_api.md C1).
  if (ordenes.length === opciones.length && !sonCorrelativos(ordenes)) {
    errores.push(
      `${lugar} desafio: los "orden" de las opciones deben ser 1..${opciones.length} sin repetir`,
    );
  }
}

/** true si los numeros son exactamente 1..N (en cualquier orden, sin repetir). */
function sonCorrelativos(numeros: readonly number[]): boolean {
  return [...numeros].sort((a, b) => a - b).every((numero, posicion) => numero === posicion + 1);
}

/** Formato de la clave estable de una insignia (03_contenido.md). */
export const PATRON_CODIGO_INSIGNIA = /^INS-\d{2}$/;

function validarEspecies(especies: unknown[], errores: string[]): Set<string> {
  const claves = new Set<string>();
  especies.forEach((especie: unknown, indice) => {
    const lugar = `Especie ${indice + 1}`;
    if (!esObjeto(especie)) {
      errores.push(`${lugar}: debe ser un objeto`);
      return;
    }
    exigirTextos(
      especie,
      ['clave', 'nombre_comun', 'nombre_cientifico', 'descripcion'],
      lugar,
      errores,
    );
    exigirTextosONulos(
      especie,
      ['estado_conservacion', 'lugar_observacion', 'imagen', 'licencia_imagen'],
      lugar,
      errores,
    );
    rechazarImagenVacia(especie, lugar, errores);
    if (especie.grupo === undefined || especie.grupo === null) {
      errores.push(`${lugar}: falta "grupo" (debe ser "flora" o "fauna")`);
    } else if (!esGrupoEspecie(especie.grupo)) {
      errores.push(
        `${lugar}: "grupo" debe ser "flora" o "fauna" (se recibio ${JSON.stringify(especie.grupo)})`,
      );
    }
    if (esTextoNoVacio(especie.clave)) {
      if (claves.has(especie.clave)) {
        errores.push(`${lugar}: clave "${especie.clave}" repetida`);
      }
      claves.add(especie.clave);
    }
    if (esTextoNoVacio(especie.imagen) && !esTextoNoVacio(especie.licencia_imagen)) {
      errores.push(`${lugar}: tiene imagen pero no "licencia_imagen"`);
    }
  });
  return claves;
}

/** Valida las estaciones y devuelve las claves de especie que aparecen en alguna. */
function validarEstaciones(
  estaciones: unknown[],
  clavesEspecies: Set<string>,
  errores: string[],
): Set<string> {
  if (estaciones.length === 0) {
    errores.push('"estaciones" no puede estar vacia');
  }
  const usadas = new Set<string>();
  const codigos = new Set<string>();
  const ordenes: number[] = [];
  estaciones.forEach((estacion: unknown, indice) => {
    const lugar = `Estacion ${indice + 1}`;
    if (!esObjeto(estacion)) {
      errores.push(`${lugar}: debe ser un objeto`);
      return;
    }
    exigirTextos(estacion, ['nombre', 'tema', 'texto', 'fuente'], lugar, errores);
    const codigo = estacion.codigo;
    if (typeof codigo !== 'string' || !esCodigoEstacion(codigo)) {
      errores.push(`${lugar}: "codigo" debe tener formato EST-NN`);
    } else if (codigos.has(codigo)) {
      errores.push(`${lugar}: codigo "${codigo}" repetido`);
    } else {
      codigos.add(codigo);
    }
    if (esEnteroPositivo(estacion.orden)) {
      ordenes.push(estacion.orden);
    } else {
      errores.push(`${lugar}: "orden" debe ser un entero mayor que 0`);
    }
    if (typeof estacion.autoguiada !== 'boolean') {
      errores.push(`${lugar}: "autoguiada" debe ser true o false`);
    }
    if (!esPorcentaje(estacion.pos_x)) {
      errores.push(`${lugar}: "pos_x" debe estar entre 0 y 100`);
    }
    if (!esPorcentaje(estacion.pos_y)) {
      errores.push(`${lugar}: "pos_y" debe estar entre 0 y 100`);
    }
    exigirTextosONulos(estacion, ['imagen'], lugar, errores);
    rechazarImagenVacia(estacion, lugar, errores);
    // licencia_imagen puede omitirse (equivale a null); si viene, debe ser texto o null.
    if (estacion.licencia_imagen !== undefined && !esTextoONulo(estacion.licencia_imagen)) {
      errores.push(`${lugar}: "licencia_imagen" debe ser texto o null`);
    }
    // 03_contenido.md: toda imagen tiene licencia (misma regla que especie).
    if (esTextoNoVacio(estacion.imagen) && !esTextoNoVacio(estacion.licencia_imagen)) {
      errores.push(`${lugar}: tiene imagen pero no "licencia_imagen"`);
    }
    if (!Array.isArray(estacion.especies)) {
      errores.push(`${lugar}: "especies" debe ser una lista`);
    } else {
      const vistas = new Set<unknown>();
      for (const clave of estacion.especies) {
        if (typeof clave !== 'string' || !clavesEspecies.has(clave)) {
          errores.push(`${lugar}: la especie "${String(clave)}" no existe en "especies"`);
        } else if (vistas.has(clave)) {
          errores.push(`${lugar}: la especie "${clave}" esta repetida en la estacion`);
        } else {
          usadas.add(clave);
        }
        vistas.add(clave);
      }
    }
    validarDesafio(estacion.desafio, lugar, errores);
  });

  if (ordenes.length === estaciones.length && !sonCorrelativos(ordenes)) {
    errores.push(`Los "orden" deben ser 1..${estaciones.length} sin repetir`);
  }
  return usadas;
}

/**
 * RN06: una especie solo se descubre visitando una estacion donde aparece. Una especie sin
 * estacion nunca podria descubrirse y dejaria la coleccion imposible de completar.
 */
function exigirEspeciesEnEstaciones(especies: unknown[], usadas: Set<string>, errores: string[]) {
  especies.forEach((especie: unknown, indice) => {
    if (esObjeto(especie) && esTextoNoVacio(especie.clave) && !usadas.has(especie.clave)) {
      errores.push(
        `Especie ${indice + 1}: "${especie.clave}" no aparece en ninguna estacion (no se podria descubrir)`,
      );
    }
  });
}

function validarInsignias(insignias: unknown[], totalEstaciones: number, errores: string[]) {
  const codigos = new Set<string>();
  insignias.forEach((insignia: unknown, indice) => {
    const lugar = `Insignia ${indice + 1}`;
    if (!esObjeto(insignia)) {
      errores.push(`${lugar}: debe ser un objeto`);
      return;
    }
    exigirTextos(insignia, ['nombre', 'descripcion'], lugar, errores);
    // Los eventos de insignia la identifican por su "codigo" (clave estable, 05_api.md C1).
    const codigo = insignia.codigo;
    if (typeof codigo !== 'string' || !PATRON_CODIGO_INSIGNIA.test(codigo)) {
      errores.push(`${lugar}: "codigo" debe tener formato INS-NN`);
    } else if (codigos.has(codigo)) {
      errores.push(`${lugar}: codigo "${codigo}" repetido`);
    } else {
      codigos.add(codigo);
    }
    if (!esTipoRegla(insignia.tipo_regla)) {
      errores.push(`${lugar}: "tipo_regla" no es valido`);
    }
    if (!esEnteroPositivo(insignia.umbral)) {
      errores.push(`${lugar}: "umbral" debe ser un entero mayor que 0`);
    } else if (
      insignia.tipo_regla === 'recorrido_completo' &&
      insignia.umbral !== totalEstaciones
    ) {
      // 02_datos_locales.md: recorrido_completo usa umbral = total de estaciones.
      errores.push(
        `${lugar}: "recorrido_completo" debe tener umbral igual al total de estaciones (${totalEstaciones})`,
      );
    }
  });
}

/** Valida el JSON completo. No modifica la entrada. */
export function validarContenido(datos: unknown): ResultadoValidacion {
  const errores: string[] = [];
  if (!esObjeto(datos)) {
    return { valido: false, errores: ['El contenido debe ser un objeto JSON'] };
  }
  if (!esObjeto(datos.version) || !esEnteroPositivo(datos.version.numero)) {
    errores.push('"version.numero" debe ser un entero mayor que 0');
  }
  const { estaciones, especies, insignias } = datos;
  if (!Array.isArray(estaciones)) errores.push('"estaciones" debe ser una lista');
  if (!Array.isArray(especies)) errores.push('"especies" debe ser una lista');
  if (!Array.isArray(insignias)) errores.push('"insignias" debe ser una lista');

  if (Array.isArray(estaciones) && Array.isArray(especies) && Array.isArray(insignias)) {
    const clavesEspecies = validarEspecies(especies, errores);
    const usadas = validarEstaciones(estaciones, clavesEspecies, errores);
    exigirEspeciesEnEstaciones(especies, usadas, errores);
    validarInsignias(insignias, estaciones.length, errores);
  }

  if (errores.length > 0) {
    return { valido: false, errores };
  }
  return { valido: true, contenido: datos as unknown as ContenidoRecorrido };
}
