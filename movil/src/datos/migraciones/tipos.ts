export interface Migracion {
  /** Valor de PRAGMA user_version que deja la migracion (1, 2, ...). */
  version: number;
  /** Nombre del archivo .sql sin extension. */
  nombre: string;
  sql: string;
}
