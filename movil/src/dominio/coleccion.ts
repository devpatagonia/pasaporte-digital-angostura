// Conteos de la coleccion de especies (HU06, RN06). Logica pura: recibe cada especie de la
// version UNA vez (la consulta agrupa por id_especie) y cuenta cuantas estan descubiertas.
import { GRUPOS_ESPECIE, type GrupoEspecie } from './contenido';

export interface ConteoColeccion {
  descubiertas: number;
  total: number;
}

export interface EspecieContable {
  /** null solo en contenido instalado antes de la migracion 002 (sin grupo). */
  grupo: GrupoEspecie | null;
  descubierta: boolean;
}

export interface ConteosColeccion {
  /** Todas las especies de la version (no fijo en 14). */
  conteo: ConteoColeccion;
  /** Por grupo; una especie sin grupo cuenta en `conteo` pero en ningun grupo. */
  porGrupo: Record<GrupoEspecie, ConteoColeccion>;
}

function contar(especies: readonly EspecieContable[]): ConteoColeccion {
  return {
    descubiertas: especies.filter((especie) => especie.descubierta).length,
    total: especies.length,
  };
}

export function conteosColeccion(especies: readonly EspecieContable[]): ConteosColeccion {
  const porGrupo = Object.fromEntries(
    GRUPOS_ESPECIE.map((grupo) => [grupo, contar(especies.filter((e) => e.grupo === grupo))]),
  ) as Record<GrupoEspecie, ConteoColeccion>;
  return { conteo: contar(especies), porGrupo };
}
