// Respuesta a un desafio (HU08, RN03, RN05). Una sola transaccion: calcular es_primer_intento ->
// evento(respuesta_desafio) -> respuesta_desafio -> evaluar insignias.
// Se adelanta de la etapa 4 porque 02_datos_locales.md exige su prueba (CP-07).
import { avisarEventoRegistrado } from './avisosCola';
import { ErrorDatos, type BaseDatos } from './baseDatos';
import type { Dependencias } from './dependencias';
import { insertarEvento } from './eventos';
import { otorgarInsigniasNuevas, type InsigniaOtorgada } from './repoInsignias';
import { sesionActiva } from './repoSesion';

export type ResultadoRespuesta =
  | {
      estado: 'registrada';
      es_correcta: boolean;
      /** RN05: solo el primer intento cuenta para indicadores; los demas son practica. */
      es_primer_intento: boolean;
      retroalimentacion: string;
      insigniasNuevas: InsigniaOtorgada[];
    }
  /** El desafio u opcion no pertenecen a la version de la sesion: nada registrado. */
  | { estado: 'invalida' }
  /** La estacion del desafio aun no tiene visita en la sesion: nada registrado. */
  | { estado: 'estacion_no_visitada' };

export function responderDesafio(
  db: BaseDatos,
  { id_desafio, id_opcion }: { id_desafio: number; id_opcion: number },
  dependencias: Dependencias,
): Promise<ResultadoRespuesta> {
  const registro = db.transaccion<ResultadoRespuesta>(async (tx) => {
    const sesion = await sesionActiva(tx);
    if (sesion === null) {
      throw new ErrorDatos('sin_sesion_activa', 'No hay una sesion activa');
    }
    const datos = await tx.primero<{
      id_estacion: number;
      codigo_estacion: string;
      orden_opcion: number;
      es_correcta: number;
      retroalimentacion: string;
    }>(
      `SELECT e.id_estacion, e.codigo AS codigo_estacion, o.orden AS orden_opcion, o.es_correcta,
              d.retroalimentacion
         FROM opcion o
         JOIN desafio d ON d.id_desafio = o.id_desafio
         JOIN estacion e ON e.id_estacion = d.id_estacion
        WHERE o.id_opcion = ? AND d.id_desafio = ? AND e.id_version = ?`,
      [id_opcion, id_desafio, sesion.id_version],
    );
    if (datos === null) {
      return { estado: 'invalida' };
    }
    const visita = await tx.primero<{ uuid_evento: string }>(
      'SELECT uuid_evento FROM visita_estacion WHERE uuid_sesion = ? AND id_estacion = ?',
      [sesion.uuid_sesion, datos.id_estacion],
    );
    if (visita === null) {
      return { estado: 'estacion_no_visitada' };
    }
    const previa = await tx.primero<{ n: number }>(
      'SELECT COUNT(*) AS n FROM respuesta_desafio WHERE uuid_sesion = ? AND id_desafio = ?',
      [sesion.uuid_sesion, id_desafio],
    );
    const esPrimerIntento = (previa?.n ?? 0) === 0;
    const esCorrecta = datos.es_correcta === 1;

    const ocurridoEn = dependencias.ahora();
    const uuidEvento = dependencias.generarUuid();
    await insertarEvento(tx, {
      uuid_evento: uuidEvento,
      uuid_sesion: sesion.uuid_sesion,
      // Claves estables (C1): un desafio por estacion, asi codigo + orden identifican la opcion.
      carga: {
        tipo: 'respuesta_desafio',
        codigo_estacion: datos.codigo_estacion,
        orden_opcion: datos.orden_opcion,
        es_primer_intento: esPrimerIntento,
      },
      ocurrido_en: ocurridoEn,
    });
    await tx.ejecutar(
      `INSERT INTO respuesta_desafio
         (uuid_evento, uuid_sesion, id_desafio, id_opcion, es_correcta, es_primer_intento, ocurrido_en)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        uuidEvento,
        sesion.uuid_sesion,
        id_desafio,
        id_opcion,
        esCorrecta ? 1 : 0,
        esPrimerIntento ? 1 : 0,
        ocurridoEn,
      ],
    );
    const insigniasNuevas = await otorgarInsigniasNuevas(tx, sesion, ocurridoEn, dependencias);
    return {
      estado: 'registrada',
      es_correcta: esCorrecta,
      es_primer_intento: esPrimerIntento,
      retroalimentacion: datos.retroalimentacion,
      insigniasNuevas,
    };
  });
  // Fuera de la transaccion, ya confirmada: avisa que hay eventos nuevos en la cola.
  return registro.then((resultado) => {
    if (resultado.estado === 'registrada') avisarEventoRegistrado(dependencias);
    return resultado;
  });
}
