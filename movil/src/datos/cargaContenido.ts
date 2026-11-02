// Carga del contenido del recorrido en SQLite (HU02). Valida primero (logica pura) y luego
// inserta todo en UNA transaccion: si algo falla, no queda ninguna fila de la version.
import { validarContenido, type ContenidoRecorrido } from '@/dominio/contenido';

import type { BaseDatos, Ejecutor } from './baseDatos';
import type { Dependencias } from './dependencias';

export type ResultadoCarga =
  | { estado: 'instalada'; id_version: number; numero: number }
  | { estado: 'ya_instalada'; id_version: number; numero: number }
  | { estado: 'invalido'; errores: string[] };

const aEntero = (valor: boolean): number => (valor ? 1 : 0);

async function insertarContenido(
  tx: Ejecutor,
  contenido: ContenidoRecorrido,
  instaladaEn: string,
): Promise<number> {
  const { ultimoId: idVersion } = await tx.ejecutar(
    'INSERT INTO version_recorrido (numero, huella, instalada_en) VALUES (?, NULL, ?)',
    [contenido.version.numero, instaladaEn],
  );

  const idPorClave = new Map<string, number>();
  for (const especie of contenido.especies) {
    const { ultimoId } = await tx.ejecutar(
      `INSERT INTO especie (id_version, nombre_comun, nombre_cientifico, estado_conservacion,
                            descripcion, lugar_observacion, imagen, licencia_imagen)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        idVersion,
        especie.nombre_comun,
        especie.nombre_cientifico,
        especie.estado_conservacion,
        especie.descripcion,
        especie.lugar_observacion,
        especie.imagen,
        especie.licencia_imagen,
      ],
    );
    idPorClave.set(especie.clave, ultimoId);
  }

  for (const estacion of contenido.estaciones) {
    const { ultimoId: idEstacion } = await tx.ejecutar(
      `INSERT INTO estacion (id_version, codigo, nombre, tema, orden, autoguiada, pos_x, pos_y,
                             texto, fuente, imagen, licencia_imagen)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        idVersion,
        estacion.codigo,
        estacion.nombre,
        estacion.tema,
        estacion.orden,
        aEntero(estacion.autoguiada),
        estacion.pos_x,
        estacion.pos_y,
        estacion.texto,
        estacion.fuente,
        estacion.imagen,
        estacion.licencia_imagen ?? null,
      ],
    );
    for (const clave of estacion.especies) {
      // La validacion garantiza que la clave existe.
      await tx.ejecutar('INSERT INTO estacion_especie (id_estacion, id_especie) VALUES (?, ?)', [
        idEstacion,
        idPorClave.get(clave) ?? null,
      ]);
    }
    if (estacion.desafio !== null) {
      const { ultimoId: idDesafio } = await tx.ejecutar(
        'INSERT INTO desafio (id_estacion, enunciado, retroalimentacion) VALUES (?, ?, ?)',
        [idEstacion, estacion.desafio.enunciado, estacion.desafio.retroalimentacion],
      );
      for (const opcion of estacion.desafio.opciones) {
        await tx.ejecutar('INSERT INTO opcion (id_desafio, texto, es_correcta) VALUES (?, ?, ?)', [
          idDesafio,
          opcion.texto,
          aEntero(opcion.es_correcta),
        ]);
      }
    }
  }

  for (const insignia of contenido.insignias) {
    await tx.ejecutar(
      `INSERT INTO insignia (id_version, nombre, descripcion, tipo_regla, umbral)
       VALUES (?, ?, ?, ?, ?)`,
      [idVersion, insignia.nombre, insignia.descripcion, insignia.tipo_regla, insignia.umbral],
    );
  }
  return idVersion;
}

/**
 * Instala el contenido si no hay ninguna version instalada. Si ya hay una, no hace nada.
 * Un contenido invalido devuelve los errores sin tocar la base. Un error de SQLite a mitad
 * de la carga revierte la transaccion completa y se propaga.
 */
export async function cargarContenido(
  db: BaseDatos,
  datos: unknown,
  dependencias: Pick<Dependencias, 'ahora'>,
): Promise<ResultadoCarga> {
  const validacion = validarContenido(datos);
  return db.transaccion(async (tx) => {
    const instalada = await tx.primero<{ id_version: number; numero: number }>(
      'SELECT id_version, numero FROM version_recorrido ORDER BY numero DESC LIMIT 1',
    );
    if (instalada !== null) {
      return { estado: 'ya_instalada', ...instalada };
    }
    if (!validacion.valido) {
      return { estado: 'invalido', errores: validacion.errores };
    }
    const idVersion = await insertarContenido(tx, validacion.contenido, dependencias.ahora());
    return {
      estado: 'instalada',
      id_version: idVersion,
      numero: validacion.contenido.version.numero,
    };
  });
}
