import type { ConversacionVoz, ErrorVoz, EstadoVoz, TurnoVoz } from './tipos';

type Estado = Pick<ConversacionVoz, 'estado' | 'turnos' | 'error' | 'esperaSegundos' | 'nivel'>;
export const estadoInicial: Estado = {
  estado: 'inactivo',
  turnos: [],
  nivel: 0,
  error: null,
  esperaSegundos: null,
};
export type Accion =
  | { tipo: 'iniciar' | 'denegar' | 'escuchar' | 'procesar' | 'silenciar' | 'pausar' | 'terminar' }
  | { tipo: 'nivel'; nivel: number }
  | { tipo: 'responder'; turnos: readonly [TurnoVoz, TurnoVoz] }
  | { tipo: 'error'; error: ErrorVoz; esperaSegundos?: number | null };

export function reducirConversacion(actual: Estado, accion: Accion): Estado {
  const pasar = (estado: EstadoVoz): Estado => ({
    ...estadoInicial,
    turnos: actual.turnos,
    estado,
  });
  const { estado } = actual;
  switch (accion.tipo) {
    case 'iniciar':
      return ['inactivo', 'sin_permiso', 'error', 'en_pausa', 'silenciado'].includes(estado)
        ? pasar('pidiendo_permiso')
        : actual;
    case 'denegar':
      return estado === 'pidiendo_permiso' ? pasar('sin_permiso') : actual;
    case 'escuchar':
      return ['pidiendo_permiso', 'hablando', 'escuchando'].includes(estado)
        ? pasar('escuchando')
        : actual;
    case 'nivel':
      return estado === 'escuchando'
        ? { ...actual, nivel: Math.min(1, Math.max(0, accion.nivel)) }
        : actual;
    case 'procesar':
      return estado === 'escuchando' ? pasar('procesando') : actual;
    case 'responder':
      return estado === 'procesando'
        ? { ...pasar('hablando'), turnos: [...actual.turnos, ...accion.turnos] }
        : actual;
    case 'error':
      return ['pidiendo_permiso', 'escuchando', 'procesando', 'hablando'].includes(estado)
        ? { ...pasar('error'), error: accion.error, esperaSegundos: accion.esperaSegundos ?? null }
        : actual;
    case 'silenciar':
      return estado === 'escuchando' ? pasar('silenciado') : actual;
    case 'pausar':
      return estado === 'inactivo' ? actual : pasar('en_pausa');
    case 'terminar':
      return pasar('inactivo');
  }
}
