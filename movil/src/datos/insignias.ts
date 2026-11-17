// Insignias de la sesion para el Pasaporte (HU10, RN07, CP-08). Solo lectura; se calculan, no se
// guardan (02_datos_locales.md, "Datos derivados").
//
// - Las insignias son las de la version de la sesion (RN01); el total sale del contenido.
// - "Obtenida" la decide la tabla insignia_obtenida (se otorga una sola vez, en la transaccion de
//   la accion que la gatilla; ver repoInsignias.otorgarInsigniasNuevas). Esta consulta no otorga.
// - El progreso usa los mismos conteos (conteosProgreso) y la misma regla (progresoRegla) que el
//   otorgamiento, asi que nunca se contradicen.
import { condicionInsignia, progresoRegla, type TipoRegla } from '@/dominio/insignias';

import type { BaseDatos } from './baseDatos';
import type { SesionConsulta } from './consultas';
import { conteosProgreso } from './repoInsignias';

export type { TipoRegla } from '@/dominio/insignias';

/** Una insignia de la version de la sesion, obtenida o por obtener. */
export interface InsigniaVista {
  id_insignia: number;
  nombre: string;
  descripcion: string;
  tipo_regla: TipoRegla;
  /** Texto para el visitante: «Visita 3 estaciones», «Descubre 6 especies»… */
  condicion: string;
  /** Avance de la regla, acotado a `umbral` (nunca «5 de 3»). */
  progreso: number;
  /**
   * Meta de la regla. En `recorrido_completo` es el total de estaciones de la version (el
   * validador de contenido lo iguala al umbral guardado).
   */
  umbral: number;
  obtenida: boolean;
  /** `ocurrido_en` del otorgamiento (hora del dispositivo, ISO 8601); null si no esta obtenida. */
  obtenida_en: string | null;
}

export interface InsigniasSesion {
  /** Todas las insignias de la version de la sesion, en el orden del contenido (`id_insignia`). */
  insignias: InsigniaVista[];
  /** Cuantas tiene la sesion. */
  obtenidas: number;
  /** Insignias de la version (sale del contenido, no es un 4 fijo). */
  total: number;
}

interface FilaInsignia {
  id_insignia: number;
  nombre: string;
  descripcion: string;
  tipo_regla: TipoRegla;
  umbral: number;
  obtenida_en: string | null;
}

/**
 * Insignias de la sesion (HU10): obtenidas con su fecha y por obtener con su condicion y
 * progreso. Sin rankings (RN07). Lectura consistente en una transaccion; no escribe nada.
 */
export function insigniasSesion(db: BaseDatos, sesion: SesionConsulta): Promise<InsigniasSesion> {
  return db.transaccion(async (tx) => {
    const conteos = await conteosProgreso(tx, sesion.uuid_sesion, sesion.id_version);
    // UNIQUE (uuid_sesion, id_insignia): a lo sumo una fila obtenida por insignia.
    const filas = await tx.consultar<FilaInsignia>(
      `SELECT i.id_insignia, i.nombre, i.descripcion, i.tipo_regla, i.umbral,
              io.ocurrido_en AS obtenida_en
         FROM insignia i
         LEFT JOIN insignia_obtenida io
           ON io.id_insignia = i.id_insignia AND io.uuid_sesion = ?
        WHERE i.id_version = ?
        ORDER BY i.id_insignia`,
      [sesion.uuid_sesion, sesion.id_version],
    );
    const insignias = filas.map((fila): InsigniaVista => {
      const { actual, meta } = progresoRegla(fila, conteos);
      return {
        id_insignia: fila.id_insignia,
        nombre: fila.nombre,
        descripcion: fila.descripcion,
        tipo_regla: fila.tipo_regla,
        condicion: condicionInsignia({ tipo_regla: fila.tipo_regla, umbral: meta }),
        progreso: actual,
        umbral: meta,
        obtenida: fila.obtenida_en !== null,
        obtenida_en: fila.obtenida_en,
      };
    });
    return {
      insignias,
      obtenidas: insignias.filter((insignia) => insignia.obtenida).length,
      total: insignias.length,
    };
  });
}
