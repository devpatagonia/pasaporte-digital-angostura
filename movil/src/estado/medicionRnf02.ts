// Marcador de medicion para RNF02 (parte 6h, D7): solo emite codigo de estacion, milisegundos y
// una etiqueta de serie opcional. Nunca incluye identificadores de sesion ni datos personales (RNF09).

const PATRON_ETIQUETA_SERIE = /^[A-Za-z0-9_-]{1,32}$/;

/** Solo __DEV__ o EXPO_PUBLIC_MEDIR_RNF02 === '1' habilitan el marcador [RNF02]. */
export function medicionRnf02Habilitada(esDev: boolean, bandera: string | undefined): boolean {
  return esDev || bandera === '1';
}

/** Acepta solo etiquetas ASCII seguras (1 a 32 caracteres); cualquier otro valor se descarta. */
export function normalizarEtiquetaSerieRnf02(etiqueta: string | undefined): string | null {
  if (etiqueta === undefined) return null;
  const limpia = etiqueta.trim();
  return PATRON_ETIQUETA_SERIE.test(limpia) ? limpia : null;
}

/** Formatea la linea de log para RNF02: solo codigo, ms y etiqueta de serie si corresponde. */
export function formatearMarcadorRnf02(
  codigoEstacion: string,
  milisegundos: number,
  etiquetaSerie: string | null = null,
): string {
  const ms = Math.max(0, Math.round(milisegundos));
  return etiquetaSerie === null
    ? `[RNF02] ${codigoEstacion}: ${ms} ms`
    : `[RNF02] ${codigoEstacion}: ${ms} ms serie=${etiquetaSerie}`;
}
