// Donde aparece la burbuja del asistente. Lista corta y explicita: en el lector de QR (camara), el desafio, el
// quiz, el diploma, los ajustes, la bienvenida y el aviso de datos nunca aparece (no debe tapar nada ahi).

const PESTANAS_CON_ASISTENTE = ['/mapa', '/coleccion', '/pasaporte'] as const;
const PREFIJOS_CON_ASISTENTE = ['/estacion/', '/especie/', '/ave/'] as const;

/** Rutas de las pestañas con barra inferior: la burbuja se sube para no taparla. */
export function rutaConBarraInferior(ruta: string): boolean {
  return (PESTANAS_CON_ASISTENTE as readonly string[]).includes(quitarBarraFinal(ruta));
}

/** Estación: tiene un pie fijo con la acción principal («Responder desafío»); la burbuja se sube para no taparlo. */
export function rutaConPieFijo(ruta: string): boolean {
  return quitarBarraFinal(ruta).startsWith('/estacion/');
}

export function rutaConAsistente(ruta: string): boolean {
  const limpia = quitarBarraFinal(ruta);
  return (
    (PESTANAS_CON_ASISTENTE as readonly string[]).includes(limpia) ||
    PREFIJOS_CON_ASISTENTE.some((prefijo) => limpia.startsWith(prefijo))
  );
}

function quitarBarraFinal(ruta: string): string {
  return ruta.length > 1 ? ruta.replace(/\/+$/, '') : ruta;
}
