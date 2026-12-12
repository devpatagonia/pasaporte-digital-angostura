// Las instalaciones comparten el directorio de imágenes, incluso con otra conexión a SQLite.
// Fast Refresh puede reevaluar este módulo mientras una instalación todavía está en curso.
const clave = Symbol.for('pasaporte.candadoContenido');
const ambito = globalThis as typeof globalThis & { [clave]?: Promise<void> };

export function conCandadoContenido<T>(tarea: () => Promise<T>): Promise<T> {
  const resultado = (ambito[clave] ?? Promise.resolve()).then(tarea);
  ambito[clave] = resultado.then(
    () => undefined,
    () => undefined,
  );
  return resultado;
}
