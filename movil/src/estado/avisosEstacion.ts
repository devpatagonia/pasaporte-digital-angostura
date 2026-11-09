// Almacen en memoria de lo que la estacion debe anunciar al abrirse (sello nuevo, insignias ganadas) y de la
// hora de lectura del codigo (RNF02). No se guarda en disco ni viaja por parametro de ruta: el dato ya esta
// guardado en SQLite (regla de oro), esto solo evita avisar dos veces.

export interface AvisoEstacion {
  sello: boolean;
  /** Nombres de las insignias ganadas con esta visita. */
  insignias: string[];
}

const avisos = new Map<string, AvisoEstacion>();
const lecturas = new Map<string, number>();

/** Deja el aviso de una estacion para que su pantalla lo muestre una vez. */
export function guardarAviso(codigo: string, aviso: AvisoEstacion): void {
  avisos.set(codigo, aviso);
}

/** Entrega el aviso de la estacion y lo borra: una segunda llamada devuelve null. */
export function consumirAviso(codigo: string): AvisoEstacion | null {
  const aviso = avisos.get(codigo) ?? null;
  avisos.delete(codigo);
  return aviso;
}

/** Marca el instante (ms) en que se leyo el codigo, para medir RNF02 en desarrollo. */
export function marcarLectura(codigo: string, instante: number): void {
  lecturas.set(codigo, instante);
}

/** Entrega los ms transcurridos desde la lectura y la borra; null si no hubo lectura previa. */
export function consumirMsDesdeLectura(codigo: string, ahora: number): number | null {
  const inicio = lecturas.get(codigo);
  lecturas.delete(codigo);
  return inicio === undefined ? null : ahora - inicio;
}

/** Solo para pruebas. */
export function vaciarAvisos(): void {
  avisos.clear();
  lecturas.clear();
}
