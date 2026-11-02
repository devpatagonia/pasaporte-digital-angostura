// Dependencias inyectables de los repositorios: UUID y hora del dispositivo.
// En la app se usan las de src/datos/expo/dependenciasExpo.ts (expo-crypto);
// en Jest se usan las de src/datos/pruebas (node:crypto y un reloj controlado).

export interface Dependencias {
  /** UUID v4 generado en el dispositivo (clave de idempotencia). */
  generarUuid: () => string;
  /** Hora del dispositivo en ISO 8601. */
  ahora: () => string;
}
