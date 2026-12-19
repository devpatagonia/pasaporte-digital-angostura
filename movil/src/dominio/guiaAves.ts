// Guía de aves del embalse Angostura: las 100 especies de la 1ª Guía de Aves (Colbún, 2023), con datos de Wikidata,
// Wikipedia en español y fotos de Wikimedia Commons (ver docs/fuentes/README.md). Es contenido local de consulta:
// no se colecciona, no cuenta para el pasaporte ni para las insignias y no registra nada del visitante.
import { AVES_GENERADAS } from './guiaAves.generado';
import { normalizarBusqueda } from './guiaServicios';

export const GRUPOS_AVES = [
  'patos_cisnes_cauquenes',
  'taguas_pidencos_zambullidores',
  'garzas_ibis_otras_acuaticas',
  'gaviotas_playeros_riberenas',
  'rapaces_diurnas_carroñeras',
  'aves_nocturnas',
  'loros_carpinteros_picaflores',
  'bosque_nativo_sotobosque',
  'praderas_matorrales_espacios_abiertos',
] as const;

export type GrupoAve = (typeof GRUPOS_AVES)[number];

export const NOMBRE_GRUPO_AVE: Readonly<Record<GrupoAve, string>> = {
  patos_cisnes_cauquenes: 'Patos, cisnes y caiquenes',
  taguas_pidencos_zambullidores: 'Taguas, pidenes y zambullidores',
  garzas_ibis_otras_acuaticas: 'Garzas, ibis y otras acuáticas',
  gaviotas_playeros_riberenas: 'Gaviotas, playeros y ribereñas',
  rapaces_diurnas_carroñeras: 'Rapaces diurnas y carroñeras',
  aves_nocturnas: 'Aves nocturnas',
  loros_carpinteros_picaflores: 'Loros, carpinteros y picaflores',
  bosque_nativo_sotobosque: 'Bosque nativo y sotobosque',
  praderas_matorrales_espacios_abiertos: 'Praderas, matorrales y espacios abiertos',
};

export type Ave = {
  codigo: string;
  nombreComun: string;
  nombreCientifico: string;
  nombreIngles: string | null;
  orden: string | null;
  familia: string | null;
  grupo: string;
  uicn: string | null;
  /** Clave ESP-xx si el ave también está en la Colección del pasaporte. */
  especieColeccion: string | null;
  descripcion: string | null;
  imagen: { textoAlternativo: string; origen: string; licencia: string; pagina: string | null };
  wikipedia: string | null;
};

export const AVES: readonly Ave[] = AVES_GENERADAS;

export const FUENTES_GUIA_AVES =
  'Listado: 1ª Guía de Aves del embalse Angostura (Colbún, 2023). Descripciones: Wikipedia en español ' +
  '(CC BY-SA 4.0). Orden, familia y categoría UICN: Wikidata. Fotografías: Wikimedia Commons, con su autor ' +
  'y licencia en cada ficha.';

export function esGrupoAve(valor: string): valor is GrupoAve {
  return (GRUPOS_AVES as readonly string[]).includes(valor);
}

export function nombreGrupoAve(grupo: string): string {
  return esGrupoAve(grupo) ? NOMBRE_GRUPO_AVE[grupo] : grupo;
}

/** Busca por nombre común, científico o en inglés y por familia, sin distinguir tildes ni mayúsculas. */
export function filtrarAves(
  aves: readonly Ave[],
  { grupo, texto }: { grupo: GrupoAve | null; texto: string },
): Ave[] {
  const busqueda = normalizarBusqueda(texto);
  return aves.filter(
    (a) =>
      (grupo === null || a.grupo === grupo) &&
      (busqueda === '' ||
        [a.nombreComun, a.nombreCientifico, a.nombreIngles ?? '', a.familia ?? ''].some((campo) =>
          normalizarBusqueda(campo).includes(busqueda),
        )),
  );
}

/** Agrupa en el orden de la guía (GRUPOS_AVES); omite los grupos vacíos. */
export function agruparAves(
  aves: readonly Ave[],
): { grupo: string; titulo: string; aves: Ave[] }[] {
  const grupos: { grupo: string; titulo: string; aves: Ave[] }[] = [];
  for (const a of aves) {
    const ultimo = grupos[grupos.length - 1];
    if (ultimo !== undefined && ultimo.grupo === a.grupo) ultimo.aves.push(a);
    else grupos.push({ grupo: a.grupo, titulo: nombreGrupoAve(a.grupo), aves: [a] });
  }
  return grupos;
}

export function buscarAve(codigo: string): Ave | null {
  return AVES.find((a) => a.codigo === codigo) ?? null;
}
