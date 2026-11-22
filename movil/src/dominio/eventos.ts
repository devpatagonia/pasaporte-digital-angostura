// Cargas de los eventos de sincronizacion (02_datos_locales.md, "Carga del evento").
// Logica pura. La serializacion construye un objeto nuevo con las claves permitidas, de modo que
// ningun campo extra (ni dato personal, RNF09) pueda colarse en la cola.
//
// Claves estables (05_api.md, decision C1): el contenido se identifica por codigo de estacion,
// orden de la opcion dentro de su desafio y codigo de insignia, nunca por los id de SQLite (que
// dependen del historial de cada dispositivo). `tipo` va tambien dentro de la carga: el servidor
// exige carga.tipo igual al tipo del evento (api/app/esquemas.py).

export const TIPOS_EVENTO = [
  'visita_estacion',
  'respuesta_desafio',
  'insignia_obtenida',
  'cierre_sesion',
] as const;

export type TipoEvento = (typeof TIPOS_EVENTO)[number];

export type MetodoVisita = 'qr' | 'manual';

export type CargaEvento =
  | { tipo: 'visita_estacion'; codigo_estacion: string; metodo: MetodoVisita }
  | {
      tipo: 'respuesta_desafio';
      codigo_estacion: string;
      orden_opcion: number;
      es_primer_intento: boolean;
    }
  | { tipo: 'insignia_obtenida'; codigo_insignia: string }
  | { tipo: 'cierre_sesion' };

/** Claves permitidas por tipo; las pruebas de privacidad las usan para revisar la cola. */
export const CLAVES_CARGA: Readonly<Record<TipoEvento, readonly string[]>> = {
  visita_estacion: ['tipo', 'codigo_estacion', 'metodo'],
  respuesta_desafio: ['tipo', 'codigo_estacion', 'orden_opcion', 'es_primer_intento'],
  insignia_obtenida: ['tipo', 'codigo_insignia'],
  cierre_sesion: ['tipo'],
};

/** JSON de la carga; `es_correcta` nunca viaja (el servidor la recalcula, Tabla 26). */
export function serializarCarga(carga: CargaEvento): string {
  switch (carga.tipo) {
    case 'visita_estacion':
      return JSON.stringify({
        tipo: carga.tipo,
        codigo_estacion: carga.codigo_estacion,
        metodo: carga.metodo,
      });
    case 'respuesta_desafio':
      return JSON.stringify({
        tipo: carga.tipo,
        codigo_estacion: carga.codigo_estacion,
        orden_opcion: carga.orden_opcion,
        es_primer_intento: carga.es_primer_intento,
      });
    case 'insignia_obtenida':
      return JSON.stringify({ tipo: carga.tipo, codigo_insignia: carga.codigo_insignia });
    case 'cierre_sesion':
      return JSON.stringify({ tipo: carga.tipo });
  }
}
