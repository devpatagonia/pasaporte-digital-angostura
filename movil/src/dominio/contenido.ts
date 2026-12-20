// Tipos del JSON de contenido y sus validaciones (03_contenido.md). Logica pura.
// Si la validacion falla, el contenido no se instala y se informan TODOS los errores encontrados.

import { TAMANO_MAXIMO_PAQUETE } from './actualizacion';
import { esCodigoEstacion } from './codigos';
import {
  esSha256Valido,
  esTipoMimeImagen,
  LARGO_MAXIMO_METADATO_IMAGEN,
  TAMANO_MAXIMO_IMAGEN,
  tamanoTotalImagenes,
  type ImagenManifiesto,
} from './imagenes';
import { esTipoRegla, type TipoRegla } from './insignias';

export type { ImagenManifiesto } from './imagenes';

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
  /** SHA-256 (64 hex minusculas) presente en el manifiesto raiz `imagenes`, o null. */
  imagen: string | null;
  /** Obligatoria si hay imagen; sin imagen puede ser null u omitirse. */
  licencia_imagen?: string | null;
  /** Obligatorio si hay imagen; sin imagen puede ser null u omitirse. */
  origen_imagen?: string | null;
  /** Obligatorio si hay imagen (accesibilidad RNF06); sin imagen puede ser null u omitirse. */
  texto_alternativo?: string | null;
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
  licencia_imagen?: string | null;
  origen_imagen?: string | null;
  texto_alternativo?: string | null;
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
  imagenes?: ImagenManifiesto[];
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

function validarLargo(
  valor: string,
  campo: string,
  maximo: number | null,
  lugar: string,
  errores: string[],
) {
  if (maximo !== null && [...valor].length > maximo) {
    errores.push(`${lugar}: "${campo}" no puede superar ${maximo} caracteres`);
  }
}

function exigirTextos(
  objeto: Objeto,
  topes: Record<string, number | null>,
  lugar: string,
  errores: string[],
) {
  for (const [clave, tope] of Object.entries(topes)) {
    const valor = objeto[clave];
    if (!esTextoNoVacio(valor)) {
      errores.push(`${lugar}: "${clave}" debe ser un texto no vacio`);
    } else {
      validarLargo(valor, clave, tope, lugar, errores);
    }
  }
}

function exigirTextosONulos(
  objeto: Objeto,
  topes: Record<string, number>,
  lugar: string,
  errores: string[],
) {
  for (const [clave, tope] of Object.entries(topes)) {
    const valor = objeto[clave];
    if (!esTextoONulo(valor)) {
      errores.push(`${lugar}: "${clave}" debe ser texto o null`);
    } else if (valor !== null) {
      validarLargo(valor, clave, tope, lugar, errores);
    }
  }
}

const METADATOS_IMAGEN = ['licencia_imagen', 'origen_imagen', 'texto_alternativo'] as const;

function validarImagenes(imagenes: unknown, errores: string[]): Map<string, ImagenManifiesto> {
  const mapa = new Map<string, ImagenManifiesto>();
  if (imagenes === undefined) {
    return mapa;
  }
  if (!Array.isArray(imagenes)) {
    errores.push('"imagenes" debe ser una lista');
    return mapa;
  }
  imagenes.forEach((entrada: unknown, indice) => {
    const lugar = `Imagen ${indice + 1}`;
    if (!esObjeto(entrada)) {
      errores.push(`${lugar}: debe ser un objeto`);
      return;
    }
    const { sha256, tamano_bytes: tamano, tipo_mime: mime } = entrada;
    const shaValido = esSha256Valido(sha256);
    if (!shaValido) {
      errores.push(`${lugar}: "sha256" debe tener 64 caracteres hexadecimales en minusculas`);
    } else if (mapa.has(sha256)) {
      errores.push(`${lugar}: sha256 "${sha256}" repetido en "imagenes"`);
    }
    const tamValido = esEnteroPositivo(tamano) && tamano <= TAMANO_MAXIMO_IMAGEN;
    if (!tamValido) {
      errores.push(`${lugar}: "tamano_bytes" debe ser un entero entre 1 y ${TAMANO_MAXIMO_IMAGEN}`);
    }
    const mimeValido = esTipoMimeImagen(mime);
    if (!mimeValido) {
      errores.push(`${lugar}: "tipo_mime" debe ser image/jpeg, image/webp o image/png`);
    }
    if (shaValido && tamValido && mimeValido && !mapa.has(sha256)) {
      mapa.set(sha256, { sha256, tamano_bytes: tamano, tipo_mime: mime });
    }
  });
  if (tamanoTotalImagenes([...mapa.values()]) > TAMANO_MAXIMO_PAQUETE) {
    errores.push(`El tamano total de las imagenes supera ${TAMANO_MAXIMO_PAQUETE} bytes`);
  }
  return mapa;
}

function validarImagenEntidad(
  objeto: Objeto,
  lugar: string,
  manifiesto: Map<string, ImagenManifiesto>,
  usadas: Set<string>,
  errores: string[],
) {
  if (!esTextoONulo(objeto.imagen)) {
    errores.push(`${lugar}: "imagen" debe ser texto o null`);
  }
  for (const campo of METADATOS_IMAGEN) {
    const valor = objeto[campo];
    if (valor === undefined) continue;
    if (!esTextoONulo(valor)) {
      errores.push(`${lugar}: "${campo}" debe ser texto o null`);
    } else if (valor !== null) {
      validarLargo(valor, campo, LARGO_MAXIMO_METADATO_IMAGEN, lugar, errores);
    }
  }
  if (typeof objeto.imagen === 'string') {
    if (objeto.imagen.trim().length === 0) {
      errores.push(`${lugar}: "imagen" no puede ser un texto vacio (usa null si no hay imagen)`);
      return;
    }
    if (!esSha256Valido(objeto.imagen)) {
      errores.push(`${lugar}: "imagen" debe ser un SHA-256 valido (64 hex minusculas)`);
      return;
    }
    usadas.add(objeto.imagen);
    if (!manifiesto.has(objeto.imagen)) {
      errores.push(`${lugar}: la imagen "${objeto.imagen}" no existe en "imagenes"`);
    }
    for (const campo of METADATOS_IMAGEN) {
      if (!esTextoNoVacio(objeto[campo])) {
        errores.push(`${lugar}: tiene imagen pero no "${campo}"`);
      }
    }
  } else if (objeto.imagen === null) {
    for (const campo of METADATOS_IMAGEN) {
      if (objeto[campo] !== undefined && objeto[campo] !== null) {
        errores.push(`${lugar}: no tiene imagen pero declara "${campo}"`);
      }
    }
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
  exigirTextos(desafio, { enunciado: 300, retroalimentacion: null }, `${lugar} desafio`, errores);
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
    exigirTextos(opcion, { texto: 200 }, lugarOpcion, errores);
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

function validarEspecies(
  especies: unknown[],
  manifiesto: Map<string, ImagenManifiesto>,
  imagenesUsadas: Set<string>,
  errores: string[],
): Set<string> {
  const claves = new Set<string>();
  especies.forEach((especie: unknown, indice) => {
    const lugar = `Especie ${indice + 1}`;
    if (!esObjeto(especie)) {
      errores.push(`${lugar}: debe ser un objeto`);
      return;
    }
    exigirTextos(
      especie,
      { clave: 12, nombre_comun: 80, nombre_cientifico: 120, descripcion: null },
      lugar,
      errores,
    );
    exigirTextosONulos(
      especie,
      { estado_conservacion: 40, lugar_observacion: 200 },
      lugar,
      errores,
    );
    validarImagenEntidad(especie, lugar, manifiesto, imagenesUsadas, errores);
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
  });
  return claves;
}

/** Valida las estaciones y devuelve las claves de especie que aparecen en alguna. */
function validarEstaciones(
  estaciones: unknown[],
  clavesEspecies: Set<string>,
  manifiesto: Map<string, ImagenManifiesto>,
  imagenesUsadas: Set<string>,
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
    exigirTextos(estacion, { nombre: 80, tema: 80, texto: null, fuente: 300 }, lugar, errores);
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
    validarImagenEntidad(estacion, lugar, manifiesto, imagenesUsadas, errores);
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

/** Aciertos seguidos maximos posibles: 20 preguntas (ronda de 20 o Gran Travesia). */
export const RACHA_MAXIMA_POSIBLE = 20;

/**
 * Limites del umbral por tipo de regla. Fuera de ellos la insignia seria imposible de obtener (o
 * trivial en recorrido_completo). `estacionesConDesafio` = estaciones con `desafio` no nulo.
 * - recorrido_completo: umbral = total de estaciones (02_datos_locales.md).
 * - rondas_superadas: 1 <= umbral <= estaciones con desafio (una ronda superada cuenta por estacion).
 * - plumas_obtenidas: 1 <= umbral <= 3 x estaciones con desafio (mejores plumas por estacion, 0 a 3).
 * - vuelo_perfecto: 1 <= umbral <= estaciones con desafio (3 plumas en modo Experto, por estacion).
 * - racha_maxima: 1 <= umbral <= 20 (la ronda mas larga y la Gran Travesia tienen 20 preguntas).
 * - gran_travesia: umbral = 1 (se supera o no).
 */
function validarUmbralInsignia(
  tipoRegla: unknown,
  umbral: number,
  totales: { estaciones: number; estacionesConDesafio: number },
  lugar: string,
  errores: string[],
) {
  if (tipoRegla === 'recorrido_completo' && umbral !== totales.estaciones) {
    errores.push(
      `${lugar}: "recorrido_completo" debe tener umbral igual al total de estaciones (${totales.estaciones})`,
    );
  } else if (tipoRegla === 'rondas_superadas' && umbral > totales.estacionesConDesafio) {
    errores.push(
      `${lugar}: "rondas_superadas" debe tener umbral entre 1 y las estaciones con desafio (${totales.estacionesConDesafio})`,
    );
  } else if (tipoRegla === 'plumas_obtenidas' && umbral > 3 * totales.estacionesConDesafio) {
    errores.push(
      `${lugar}: "plumas_obtenidas" debe tener umbral entre 1 y 3 por estacion con desafio (${3 * totales.estacionesConDesafio})`,
    );
  } else if (tipoRegla === 'vuelo_perfecto' && umbral > totales.estacionesConDesafio) {
    errores.push(
      `${lugar}: "vuelo_perfecto" debe tener umbral entre 1 y las estaciones con desafio (${totales.estacionesConDesafio})`,
    );
  } else if (tipoRegla === 'racha_maxima' && umbral > RACHA_MAXIMA_POSIBLE) {
    errores.push(`${lugar}: "racha_maxima" debe tener umbral entre 1 y ${RACHA_MAXIMA_POSIBLE}`);
  } else if (tipoRegla === 'gran_travesia' && umbral !== 1) {
    errores.push(`${lugar}: "gran_travesia" debe tener umbral igual a 1`);
  }
}

function validarInsignias(
  insignias: unknown[],
  totales: { estaciones: number; estacionesConDesafio: number },
  errores: string[],
) {
  const codigos = new Set<string>();
  insignias.forEach((insignia: unknown, indice) => {
    const lugar = `Insignia ${indice + 1}`;
    if (!esObjeto(insignia)) {
      errores.push(`${lugar}: debe ser un objeto`);
      return;
    }
    exigirTextos(insignia, { nombre: 80, descripcion: 200 }, lugar, errores);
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
    } else {
      validarUmbralInsignia(insignia.tipo_regla, insignia.umbral, totales, lugar, errores);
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
  const { estaciones, especies, insignias, imagenes } = datos;
  if (!Array.isArray(estaciones)) errores.push('"estaciones" debe ser una lista');
  if (!Array.isArray(especies)) errores.push('"especies" debe ser una lista');
  if (!Array.isArray(insignias)) errores.push('"insignias" debe ser una lista');
  const manifiesto = validarImagenes(imagenes, errores);

  if (Array.isArray(estaciones) && Array.isArray(especies) && Array.isArray(insignias)) {
    const imagenesUsadas = new Set<string>();
    const clavesEspecies = validarEspecies(especies, manifiesto, imagenesUsadas, errores);
    const usadas = validarEstaciones(
      estaciones,
      clavesEspecies,
      manifiesto,
      imagenesUsadas,
      errores,
    );
    exigirEspeciesEnEstaciones(especies, usadas, errores);
    const estacionesConDesafio = estaciones.filter(
      (estacion) => esObjeto(estacion) && esObjeto(estacion.desafio),
    ).length;
    validarInsignias(insignias, { estaciones: estaciones.length, estacionesConDesafio }, errores);
    for (const sha of manifiesto.keys()) {
      if (!imagenesUsadas.has(sha)) {
        errores.push(
          `Imagen "${sha}" en "imagenes" no esta referenciada por ninguna estacion ni especie`,
        );
      }
    }
  }

  if (errores.length > 0) {
    return { valido: false, errores };
  }
  return { valido: true, contenido: datos as unknown as ContenidoRecorrido };
}
