// Puente en memoria entre el chat del asistente y la pantalla del modo voz (docs/especificacion/10_voz.md):
// la voz continúa la conversación activa y sus turnos vuelven al chat. Nada se guarda en el teléfono.
import type { DependenciasAsistente, MensajeAsistente } from '@/asistente/clienteAsistente';
import type { TurnoVoz } from './tipos';

export type PuenteChat = {
  /** Conversación del chat al abrir el modo voz. */
  mensajes: readonly MensajeAsistente[];
  /** Mismas dependencias (y el mismo idCliente para las cuotas) que el chat. */
  dependencias: DependenciasAsistente;
  /** Agrega al chat el par pregunta y respuesta de cada turno de voz. */
  agregar: (turnos: readonly [TurnoVoz, TurnoVoz]) => void;
};

let puente: PuenteChat | null = null;

/** El chat lo llama justo antes de abrir la pantalla de voz. */
export function prepararVozDesdeChat(datos: PuenteChat): void {
  puente = datos;
}

/** La pantalla de voz lo lee una vez al montarse; null si se abrió sin pasar por el chat. */
export function tomarPuenteChat(): PuenteChat | null {
  return puente;
}

/** Convierte los turnos de voz en mensajes del chat (la transcripción y la respuesta con sus fuentes). */
export function turnosComoMensajes(turnos: readonly TurnoVoz[]): MensajeAsistente[] {
  return turnos.map((turno) =>
    turno.rol === 'asistente' && turno.fuentes && turno.fuentes.length > 0
      ? { rol: 'asistente', texto: turno.texto, web: true, fuentes: turno.fuentes }
      : { rol: turno.rol, texto: turno.texto },
  );
}
