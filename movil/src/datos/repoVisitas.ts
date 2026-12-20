// Registro de la visita a una estacion (HU04, HU05, RN02, RN06, RN07).
// Una sola transaccion: evento(visita_estacion) -> visita_estacion -> evaluar insignias ->
// evento(insignia_obtenida) -> insignia_obtenida por cada nueva. Si algo falla, no queda nada.
import { normalizarCodigo } from '@/dominio/codigos';
import type { MetodoVisita } from '@/dominio/eventos';

import { avisarAvanceRegistrado } from './avisosAvance';
import { avisarEventoRegistrado } from './avisosCola';
import { ErrorDatos, type BaseDatos } from './baseDatos';
import type { Dependencias } from './dependencias';
import { insertarEvento } from './eventos';
import { otorgarInsigniasNuevas, type InsigniaOtorgada } from './repoInsignias';
import { sesionActiva } from './repoSesion';

export interface EstacionVisitada {
  id_estacion: number;
  codigo: string;
  nombre: string;
  orden: number;
}

export type ResultadoVisita =
  /** Visita nueva registrada; `insigniasNuevas` sirve para notificar (CP-08). */
  | { estado: 'registrada'; estacion: EstacionVisitada; insigniasNuevas: InsigniaOtorgada[] }
  /** Ya estaba visitada: no se escribio nada; la interfaz abre el contenido igual. */
  | { estado: 'ya_visitada'; estacion: EstacionVisitada }
  /** El texto no es un codigo o no existe en la version de la sesion (CP-03): nada registrado. */
  | { estado: 'codigo_invalido' };

export interface EntradaVisita {
  /** Lo leido del QR (URL) o lo escrito a mano ('EST-03', '3'). */
  entrada: string;
  metodo: MetodoVisita;
}

export function registrarVisita(
  db: BaseDatos,
  { entrada, metodo }: EntradaVisita,
  dependencias: Dependencias,
): Promise<ResultadoVisita> {
  if (metodo !== 'qr' && metodo !== 'manual') {
    return Promise.reject(new ErrorDatos('dato_invalido', 'Metodo de visita no valido'));
  }
  const codigo = normalizarCodigo(entrada);

  const registro = db.transaccion<ResultadoVisita>(async (tx) => {
    const sesion = await sesionActiva(tx);
    if (sesion === null) {
      throw new ErrorDatos('sin_sesion_activa', 'No hay una sesion activa');
    }
    if (codigo === null) {
      return { estado: 'codigo_invalido' };
    }
    // RN01/RN02: el codigo debe existir en la version asociada a la sesion.
    const estacion = await tx.primero<EstacionVisitada>(
      'SELECT id_estacion, codigo, nombre, orden FROM estacion WHERE id_version = ? AND codigo = ?',
      [sesion.id_version, codigo],
    );
    if (estacion === null) {
      return { estado: 'codigo_invalido' };
    }
    const previa = await tx.primero<{ uuid_evento: string }>(
      'SELECT uuid_evento FROM visita_estacion WHERE uuid_sesion = ? AND id_estacion = ?',
      [sesion.uuid_sesion, estacion.id_estacion],
    );
    if (previa !== null) {
      return { estado: 'ya_visitada', estacion };
    }

    const ocurridoEn = dependencias.ahora();
    const uuidEvento = dependencias.generarUuid();
    await insertarEvento(tx, {
      uuid_evento: uuidEvento,
      uuid_sesion: sesion.uuid_sesion,
      carga: { tipo: 'visita_estacion', codigo_estacion: estacion.codigo, metodo },
      ocurrido_en: ocurridoEn,
    });
    await tx.ejecutar(
      `INSERT INTO visita_estacion (uuid_evento, uuid_sesion, id_estacion, metodo, ocurrido_en)
       VALUES (?, ?, ?, ?, ?)`,
      [uuidEvento, sesion.uuid_sesion, estacion.id_estacion, metodo, ocurridoEn],
    );
    const insigniasNuevas = await otorgarInsigniasNuevas(tx, sesion, ocurridoEn, dependencias);
    return { estado: 'registrada', estacion, insigniasNuevas };
  });
  // Fuera de la transaccion, ya confirmada: avisa que hay eventos nuevos en la cola.
  return registro.then((resultado) => {
    if (resultado.estado === 'registrada') {
      avisarEventoRegistrado(dependencias);
      avisarAvanceRegistrado(dependencias);
    }
    return resultado;
  });
}
