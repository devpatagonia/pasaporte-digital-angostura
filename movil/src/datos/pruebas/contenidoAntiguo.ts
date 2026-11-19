// SOLO PRUEBAS: instala una version de contenido con el esquema ANTERIOR a la migracion 003
// (opcion sin orden, insignia sin codigo), como lo hacia cargarContenido hasta la v0.4.
// Sirve para probar el relleno de la 003 y la traduccion de la cola de la 004.
import type { Ejecutor } from '../baseDatos';

export interface ContenidoAntiguo {
  id_version: number;
  /** EST-01 (con desafio) y EST-02 (sin desafio). */
  estaciones: { codigo: string; id_estacion: number }[];
  id_desafio: number;
  /** Ids de las 3 opciones en el orden del arreglo JSON de entonces. */
  opciones: number[];
  /** Ids de las 2 insignias en el orden del arreglo JSON de entonces. */
  insignias: number[];
}

/**
 * Inserta la version `numero` en el orden en que lo hacia cargarContenido. Llamarla dos veces deja
 * la segunda version con ids que no empiezan en 1, como en un dispositivo con historial.
 */
export async function instalarContenidoAntiguo(
  ejecutor: Ejecutor,
  numero: number,
  /** true si la base ya tiene la migracion 003 (exige opcion.orden e insignia.codigo). */
  { conClaves = false }: { conClaves?: boolean } = {},
): Promise<ContenidoAntiguo> {
  const { ultimoId: idVersion } = await ejecutor.ejecutar(
    'INSERT INTO version_recorrido (numero, instalada_en) VALUES (?, ?)',
    [numero, '2026-11-01T10:00:00.000Z'],
  );
  const estaciones: ContenidoAntiguo['estaciones'] = [];
  for (const [indice, codigo] of ['EST-01', 'EST-02'].entries()) {
    const { ultimoId } = await ejecutor.ejecutar(
      `INSERT INTO estacion (id_version, codigo, nombre, tema, orden, autoguiada, pos_x, pos_y,
                             texto, fuente)
       VALUES (?, ?, '[PRUEBA] E', '[PRUEBA] T', ?, 1, 10, 10, '[PRUEBA] x', '[PRUEBA] f')`,
      [idVersion, codigo, indice + 1],
    );
    estaciones.push({ codigo, id_estacion: ultimoId });
  }
  const { ultimoId: idDesafio } = await ejecutor.ejecutar(
    "INSERT INTO desafio (id_estacion, enunciado, retroalimentacion) VALUES (?, '[PRUEBA] e', '[PRUEBA] r')",
    [estaciones[0].id_estacion],
  );
  const opciones: number[] = [];
  for (const [indice, texto] of ['A', 'B', 'C'].entries()) {
    const { ultimoId } = conClaves
      ? await ejecutor.ejecutar(
          'INSERT INTO opcion (id_desafio, orden, texto, es_correcta) VALUES (?, ?, ?, ?)',
          [idDesafio, indice + 1, texto, indice === 1 ? 1 : 0],
        )
      : await ejecutor.ejecutar(
          'INSERT INTO opcion (id_desafio, texto, es_correcta) VALUES (?, ?, ?)',
          [idDesafio, texto, indice === 1 ? 1 : 0],
        );
    opciones.push(ultimoId);
  }
  const insignias: number[] = [];
  for (const [indice, [nombre, regla, umbral]] of (
    [
      ['Primeros pasos', 'estaciones_visitadas', 1],
      ['Mente curiosa', 'desafios_respondidos', 1],
    ] as const
  ).entries()) {
    const { ultimoId } = conClaves
      ? await ejecutor.ejecutar(
          `INSERT INTO insignia (id_version, codigo, nombre, descripcion, tipo_regla, umbral)
           VALUES (?, ?, ?, '[PRUEBA] d', ?, ?)`,
          [idVersion, `INS-0${indice + 1}`, nombre, regla, umbral],
        )
      : await ejecutor.ejecutar(
          `INSERT INTO insignia (id_version, nombre, descripcion, tipo_regla, umbral)
           VALUES (?, ?, '[PRUEBA] d', ?, ?)`,
          [idVersion, nombre, regla, umbral],
        );
    insignias.push(ultimoId);
  }
  return { id_version: idVersion, estaciones, id_desafio: idDesafio, opciones, insignias };
}
