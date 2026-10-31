// Insercion de eventos en la cola de sincronizacion. Solo se llama dentro de una transaccion,
// ANTES de la fila de dominio que lo referencia (visita_estacion.uuid_evento -> evento).
import { serializarCarga, type CargaEvento } from '@/dominio/eventos';
import { esUuidV4 } from '@/dominio/uuid';

import { ErrorDatos, type Ejecutor } from './baseDatos';

export interface NuevoEvento {
  uuid_evento: string;
  uuid_sesion: string;
  carga: CargaEvento;
  ocurrido_en: string;
}

export async function insertarEvento(tx: Ejecutor, evento: NuevoEvento): Promise<void> {
  if (!esUuidV4(evento.uuid_evento)) {
    throw new ErrorDatos('uuid_invalido', 'El UUID del evento no es un UUID v4');
  }
  await tx.ejecutar(
    `INSERT INTO evento (uuid_evento, uuid_sesion, tipo, carga, ocurrido_en)
     VALUES (?, ?, ?, ?, ?)`,
    [
      evento.uuid_evento,
      evento.uuid_sesion,
      evento.carga.tipo,
      serializarCarga(evento.carga),
      evento.ocurrido_en,
    ],
  );
}

export interface FilaEvento {
  uuid_evento: string;
  uuid_sesion: string;
  tipo: CargaEvento['tipo'];
  carga: string;
  ocurrido_en: string;
  estado: 'pendiente' | 'confirmado' | 'rechazado';
  intentos: number;
  motivo_rechazo: string | null;
}

/** Eventos de una sesion en orden de ocurrencia (para pruebas y, en la etapa 5, para el envio). */
export function eventosDeSesion(ejecutor: Ejecutor, uuidSesion: string): Promise<FilaEvento[]> {
  return ejecutor.consultar<FilaEvento>(
    `SELECT uuid_evento, uuid_sesion, tipo, carga, ocurrido_en, estado, intentos, motivo_rechazo
       FROM evento WHERE uuid_sesion = ? ORDER BY ocurrido_en, rowid`,
    [uuidSesion],
  );
}
