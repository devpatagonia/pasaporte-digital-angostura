// Hook de la interfaz para la sincronizacion (HU13). Lo provee ProveedorSincronizacion, que
// ProveedorDatos ya monta alrededor de toda la app: las pantallas solo llaman al hook.
//
// Uso (p. ej. en Ajustes):
//   const { estado, pendientes, enviados, rechazados, ultimoEnvioCorrecto, causaError, enviarAhora } =
//     useSincronizacion();
//
// Campos (se actualizan solos al terminar cada ciclo de envio y cada vez que se registra un evento):
//   estado:
//     'desactivado'      la sesion actual no tiene consentimiento aceptado (o aun no hay sesion):
//                        nada sale del dispositivo (RN09). Ocultar «Enviar ahora».
//     'enviando'         envio en curso o programado en unos segundos.
//     'al_dia'           no quedan eventos pendientes de la sesion actual.
//     'sin_conexion'     quedan pendientes y no hay red / el servidor no responde / la URL del
//                        servidor no esta configurada. Se reintenta solo (5 s, 10 s, 20 s... 5 min).
//     'error_permanente' el servidor rechazo la sesion o el lote; no se reintenta solo hasta reabrir
//                        la app o tocar «Enviar ahora». Ver `causaError`.
//   pendientes / enviados / rechazados: eventos de la sesion actual (activa, o la ultima cerrada)
//     en la cola local, por estado. `enviados` = confirmados por el servidor.
//   ultimoEnvioCorrecto: ISO 8601 del ultimo envio aceptado por el servidor (persistente), o null.
//   causaError: con 'error_permanente', 'credencial_rechazada' | 'sesion_en_conflicto' |
//     'sesion_rechazada' | 'lote_rechazado'; null en los demas estados.
//   enviarAhora(): envia de inmediato (olvida la espera y los errores permanentes). Nunca rechaza
//     y nunca bloquea la interfaz; si ya hay un envio en curso, espera ese mismo (no duplica).
// Nunca expone el token de la sesion.
import { createContext, useContext } from 'react';

import {
  AVISO_BORRADO_VACIO,
  type AvisoBorrado,
  type CotasDescarteBorrado,
} from '@/datos/repoBorrado';

import { ESTADO_INICIAL, type EstadoSincronizacion } from './sincronizador';

export type { CausaErrorPermanente, EstadoEnvio, EstadoSincronizacion } from './sincronizador';
export { AVISO_BORRADO_VACIO, type AvisoBorrado, type CotasDescarteBorrado };

export interface ValorSincronizacion extends EstadoSincronizacion {
  urlConfigurada: boolean;
  enviarAhora: () => Promise<void>;
  borrarVisita: (uuidSesion: string) => Promise<boolean>;
  reiniciarDispositivo: () => Promise<boolean>;
  avisoBorrado: AvisoBorrado;
  descartarAvisoBorrado: (cotas: CotasDescarteBorrado) => Promise<void>;
}

/** Valor neutro ('desactivado', contadores en 0) para mocks en pruebas de pantallas. */
export const VALOR_SIN_SINCRONIZADOR: ValorSincronizacion = {
  ...ESTADO_INICIAL,
  urlConfigurada: false,
  enviarAhora: () => Promise.resolve(),
  borrarVisita: () => Promise.resolve(false),
  reiniciarDispositivo: () => Promise.resolve(false),
  avisoBorrado: AVISO_BORRADO_VACIO,
  descartarAvisoBorrado: () => Promise.resolve(),
};

export const ContextoSincronizacion = createContext<ValorSincronizacion | null>(null);

export interface EstadoAvisoBorrado {
  aviso: AvisoBorrado;
  descartar: (cotas: CotasDescarteBorrado) => Promise<void>;
}

export function useAvisoBorrado(): EstadoAvisoBorrado {
  const valor = useContext(ContextoSincronizacion);
  return {
    aviso: valor?.avisoBorrado ?? AVISO_BORRADO_VACIO,
    descartar: valor?.descartarAvisoBorrado ?? VALOR_SIN_SINCRONIZADOR.descartarAvisoBorrado,
  };
}

/** Estado de la sincronizacion para la interfaz. Debe usarse dentro de ProveedorDatos. */
export function useSincronizacion(): ValorSincronizacion {
  const valor = useContext(ContextoSincronizacion);
  if (valor === null) {
    throw new Error('useSincronizacion debe usarse dentro de ProveedorDatos');
  }
  return valor;
}
