// Consultas de la coleccion de especies (HU06, HU07, RN06, CP-06). Solo lectura; se calculan,
// no se guardan (02_datos_locales.md, "Datos derivados").
//
// Regla de descubrimiento (RN06): una especie esta descubierta si alguna estacion donde aparece
// tiene visita en la sesion. Cada especie se devuelve UNA vez (por id_especie), aunque aparezca
// en varias estaciones, asi el conteo coincide con AvanceSesion.especiesDescubiertas y con la
// regla de insignia 'especies_descubiertas' (repoInsignias.conteosProgreso).
//
// Una especie NO descubierta solo expone lo minimo para «Por descubrir · Visita la estacion 0N»:
// id, grupo y estaciones. Nunca nombre, descripcion, lugar, estado ni imagen.
import { conteosColeccion, type ConteoColeccion } from '@/dominio/coleccion';
import type { GrupoEspecie } from '@/dominio/contenido';
import type { TipoMimeImagen } from '@/dominio/imagenes';

import type { BaseDatos, Ejecutor } from './baseDatos';
import type { SesionConsulta } from './consultas';

export type { ConteoColeccion } from '@/dominio/coleccion';

/** Estacion de la version donde aparece la especie. */
export interface EstacionDeEspecie {
  id_estacion: number;
  codigo: string;
  nombre: string;
  orden: number;
  /** La sesion visito esta estacion (es donde se descubrio la especie). */
  visitada: boolean;
}

interface BaseEspecieColeccion {
  id_especie: number;
  /** null solo en contenido instalado antes de la migracion 002 (sin grupo). */
  grupo: GrupoEspecie | null;
  /** Ordenadas por `orden`. Nunca vacia en contenido validado. */
  estaciones: EstacionDeEspecie[];
}

export interface EspecieDescubierta extends BaseEspecieColeccion {
  descubierta: true;
  nombre_comun: string;
  nombre_cientifico: string;
  imagen: string | null;
  imagen_sha256: string | null;
  tipo_mime: TipoMimeImagen | null;
  licencia_imagen: string | null;
  origen_imagen: string | null;
  texto_alternativo: string | null;
}

/** «Por descubrir»: sin nombre ni ningun dato de la ficha. */
export interface EspeciePorDescubrir extends BaseEspecieColeccion {
  descubierta: false;
}

export type EspecieColeccion = EspecieDescubierta | EspeciePorDescubrir;

export interface FiltroColeccion {
  /** Sin grupo: todas. Con grupo: solo las de ese grupo (excluye las de grupo null). */
  grupo?: GrupoEspecie;
}

export interface ColeccionSesion {
  /** Especies de la version de la sesion (filtradas si hay filtro), sin repetir. */
  especies: EspecieColeccion[];
  /** Totales de TODA la version, sin filtro: «4 de 14 especies descubiertas». */
  conteo: ConteoColeccion;
  porGrupo: Record<GrupoEspecie, ConteoColeccion>;
}

export interface FichaEspecieDescubierta extends EspecieDescubierta {
  estado_conservacion: string | null;
  descripcion: string;
  lugar_observacion: string | null;
}

/** Ficha (HU07). Si no esta descubierta, solo lo minimo (EspeciePorDescubrir). */
export type FichaEspecie = FichaEspecieDescubierta | EspeciePorDescubrir;

interface FilaEspecie {
  id_especie: number;
  grupo: GrupoEspecie | null;
  nombre_comun: string;
  nombre_cientifico: string;
  estado_conservacion: string | null;
  descripcion: string;
  lugar_observacion: string | null;
  imagen: string | null;
  imagen_sha256: string | null;
  tipo_mime: TipoMimeImagen | null;
  licencia_imagen: string | null;
  origen_imagen: string | null;
  texto_alternativo: string | null;
}

interface FilaEstacionEspecie {
  id_especie: number;
  id_estacion: number;
  codigo: string;
  nombre: string;
  orden: number;
  visitada: number;
}

const COLUMNAS_ESPECIE = `es.id_especie, es.grupo, es.nombre_comun, es.nombre_cientifico,
  es.estado_conservacion, es.descripcion, es.lugar_observacion, es.imagen, es.imagen_sha256,
  es.tipo_mime, es.licencia_imagen, es.origen_imagen, es.texto_alternativo`;

/** Estaciones de la version por especie (ordenadas por `orden`), con la visita de la sesion. */
async function estacionesPorEspecie(
  ejecutor: Ejecutor,
  sesion: SesionConsulta,
  idEspecie: number | null,
): Promise<Map<number, EstacionDeEspecie[]>> {
  const filas = await ejecutor.consultar<FilaEstacionEspecie>(
    `SELECT ee.id_especie, e.id_estacion, e.codigo, e.nombre, e.orden,
            EXISTS (SELECT 1 FROM visita_estacion v
                     WHERE v.id_estacion = e.id_estacion AND v.uuid_sesion = ?) AS visitada
       FROM estacion_especie ee
       JOIN estacion e ON e.id_estacion = ee.id_estacion
      WHERE e.id_version = ? AND (? IS NULL OR ee.id_especie = ?)
      ORDER BY e.orden`,
    [sesion.uuid_sesion, sesion.id_version, idEspecie, idEspecie],
  );
  const mapa = new Map<number, EstacionDeEspecie[]>();
  for (const { id_especie, visitada, ...estacion } of filas) {
    const lista = mapa.get(id_especie) ?? [];
    lista.push({ ...estacion, visitada: visitada === 1 });
    mapa.set(id_especie, lista);
  }
  return mapa;
}

/** Arma la vista de coleccion: solo copia campos permitidos segun este descubierta o no. */
function aEspecieColeccion(fila: FilaEspecie, estaciones: EstacionDeEspecie[]): EspecieColeccion {
  const base = { id_especie: fila.id_especie, grupo: fila.grupo, estaciones };
  if (!estaciones.some((estacion) => estacion.visitada)) {
    return { ...base, descubierta: false };
  }
  return {
    ...base,
    descubierta: true,
    nombre_comun: fila.nombre_comun,
    nombre_cientifico: fila.nombre_cientifico,
    imagen: fila.imagen,
    imagen_sha256: fila.imagen_sha256,
    tipo_mime: fila.tipo_mime,
    licencia_imagen: fila.licencia_imagen,
    origen_imagen: fila.origen_imagen,
    texto_alternativo: fila.texto_alternativo,
  };
}

/** Primera estacion (por orden) donde aparece; las especies sin estacion van al final. */
const ordenDe = (especie: EspecieColeccion): number =>
  especie.estaciones[0]?.orden ?? Number.MAX_SAFE_INTEGER;

/**
 * Coleccion de la sesion (HU06, CP-06): todas las especies de la version de la sesion (RN01),
 * cada una una vez, con descubierta si/no, grupo y estaciones. Orden: primera estacion donde
 * aparece y luego id_especie. Primero las descubiertas y luego las por descubrir. `conteo` y `porGrupo` siempre cubren toda la version.
 * Lectura consistente en una transaccion.
 */
export function coleccionSesion(
  db: BaseDatos,
  sesion: SesionConsulta,
  filtro: FiltroColeccion = {},
): Promise<ColeccionSesion> {
  return db.transaccion(async (tx) => {
    const filas = await tx.consultar<FilaEspecie>(
      `SELECT ${COLUMNAS_ESPECIE} FROM especie es WHERE es.id_version = ? ORDER BY es.id_especie`,
      [sesion.id_version],
    );
    const estaciones = await estacionesPorEspecie(tx, sesion, null);
    const especies = filas
      .map((fila) => aEspecieColeccion(fila, estaciones.get(fila.id_especie) ?? []))
      .sort(
        (a, b) =>
          Number(b.descubierta) - Number(a.descubierta) ||
          ordenDe(a) - ordenDe(b) ||
          a.id_especie - b.id_especie,
      );
    const { conteo, porGrupo } = conteosColeccion(especies);
    return {
      especies:
        filtro.grupo === undefined
          ? especies
          : especies.filter((especie) => especie.grupo === filtro.grupo),
      conteo,
      porGrupo,
    };
  });
}

/**
 * Ficha de una especie (HU07). null si `idEspecie` no pertenece a la version de la sesion (RN01).
 * Si la especie no esta descubierta devuelve EspeciePorDescubrir (sin descripcion, lugar,
 * estado, nombres ni imagen). `estaciones[].visitada` indica donde se descubrio.
 * Lectura consistente en una transaccion.
 */
export function fichaEspecie(
  db: BaseDatos,
  sesion: SesionConsulta,
  idEspecie: number,
): Promise<FichaEspecie | null> {
  if (!Number.isInteger(idEspecie)) {
    return Promise.resolve(null);
  }
  return db.transaccion(async (tx) => {
    const fila = await tx.primero<FilaEspecie>(
      `SELECT ${COLUMNAS_ESPECIE} FROM especie es WHERE es.id_especie = ? AND es.id_version = ?`,
      [idEspecie, sesion.id_version],
    );
    if (fila === null) {
      return null;
    }
    const estaciones = (await estacionesPorEspecie(tx, sesion, idEspecie)).get(idEspecie) ?? [];
    const especie = aEspecieColeccion(fila, estaciones);
    if (!especie.descubierta) {
      return especie;
    }
    return {
      ...especie,
      estado_conservacion: fila.estado_conservacion,
      descripcion: fila.descripcion,
      lugar_observacion: fila.lugar_observacion,
    };
  });
}
