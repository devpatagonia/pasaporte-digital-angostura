// Almacen en memoria de los sellos que el visitante ya vio en el Pasaporte, para que cada sello nuevo haga
// su «estampado» una sola vez (07_diseno_ui.md §5, punto 06). No se guarda en disco: el sello ya esta en
// SQLite (regla de oro); esto solo decide si se anima. Sigue el estilo de avisosEstacion.ts.
//
// Marca inicial (al abrir la app no se anima nada):
// - La primera vez que el Pasaporte se muestra en esta ejecucion de la app (o con otra sesion), todos los
//   sellos que ya tiene la sesion se dan por vistos, salvo los obtenidos en esta ejecucion antes de esa
//   primera vez (los avisa abrirEstacionPorCodigo con registrarSelloNuevo): esos si se estampan.
// - Despues, se estampan los sellos que no estaban en la ultima vista.
// Asi, tras un cierre forzado (RNF01) los sellos recuperados aparecen quietos.

let sesionVista: string | null = null;
let vistos = new Set<string>();
const nuevosAntesDeVer = new Set<string>();

/** Avisa que se obtuvo el sello de una estacion en esta ejecucion de la app (visita nueva). */
export function registrarSelloNuevo(codigo: string): void {
  nuevosAntesDeVer.add(codigo);
}

/**
 * Recibe los codigos de las estaciones con sello que el Pasaporte va a mostrar y devuelve los que debe
 * estampar (los que el visitante aun no habia visto). Los marca como vistos: una segunda llamada con los
 * mismos codigos devuelve [].
 */
export function sellosPorEstampar(uuidSesion: string, conSello: readonly string[]): string[] {
  if (sesionVista !== uuidSesion) {
    sesionVista = uuidSesion;
    vistos = new Set(conSello.filter((codigo) => !nuevosAntesDeVer.has(codigo)));
  }
  nuevosAntesDeVer.clear();
  const nuevos = conSello.filter((codigo) => !vistos.has(codigo));
  for (const codigo of nuevos) vistos.add(codigo);
  return nuevos;
}

/** Solo para pruebas: vuelve al estado de una app recien abierta. */
export function reiniciarSellosVistos(): void {
  sesionVista = null;
  vistos = new Set();
  nuevosAntesDeVer.clear();
}
