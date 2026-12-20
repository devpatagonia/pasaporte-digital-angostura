// Hook de la interfaz para el avatar del pasaporte (08_avatar.md). Lo provee ProveedorAvatar, que
// ProveedorDatos monta alrededor de toda la app. Sin EXPO_PUBLIC_AVATAR_ACTIVO=1 el valor es neutro
// (`activo: false`, estado 'desactivado') y ninguna accion llama a la red ni toca la base.
//
// Uso:
//   const avatar = useAvatar();
//   if (!avatar.activo) return null;                      // ocultar todo lo del avatar
//   avatar.estado.tipo: 'desactivado' | 'cargando' | 'sin_avatar' | 'con_avatar'
//   con_avatar → avatar.estado.{ id_avatar, apodo, icono, respaldado_en, tieneCodigo, desplazado, respaldando }
//   avatar.generarApodo('huala')                          // «Huala del Biobío 4821» («Otro nombre»)
//   await avatar.crear('huala', apodo)                    // { tipo: 'ok', codigo } → mostrar el código UNA vez
//   await avatar.respaldarAhora()                         // «Respaldar ahora» (ignora el intervalo de 30 s;
//                                                         //  si desplazado → { tipo: 'desplazado' } sin red)
//   await avatar.leerCodigo()                             // «Ver mi código» (string | null)
//   await avatar.borrar()                                 // «Borrar mi avatar de la nube» (necesita internet)
//   await avatar.recuperar(textoEscrito)                  // Bienvenida → «Ya tengo un pasaporte»
//   await avatar.importar(recuperado)                     // tras «¿Este es tu pasaporte?» → Sí
//   await avatar.olvidarEnEsteTelefono()                  // tras un 401 o desplazado: olvidar sin llamar al servidor
// Ninguna accion rechaza: todas resuelven a un resultado tipado (ver clienteAvatar.ts).
import { createContext, useContext } from 'react';

import { generarApodo, type IconoAvatar } from '@/dominio/avatar';

import type {
  AvatarRecuperado,
  ResultadoBorrarAvatar,
  ResultadoCrearAvatar,
  ResultadoImportarAvatar,
  ResultadoRecuperar,
  ResultadoRespaldo,
} from './clienteAvatar';

export type {
  AvatarRecuperado,
  FalloAvatar,
  ResultadoBorrarAvatar,
  ResultadoCrearAvatar,
  ResultadoImportarAvatar,
  ResultadoRecuperar,
  ResultadoRespaldo,
} from './clienteAvatar';
export { avatarActivo } from './clienteAvatar';

export type EstadoAvatar =
  /** Bandera apagada: no mostrar nada del avatar. */
  | { tipo: 'desactivado' }
  | { tipo: 'cargando' }
  /** La sesion activa no tiene avatar (o no hay sesion). */
  | { tipo: 'sin_avatar' }
  | {
      tipo: 'con_avatar';
      id_avatar: string;
      apodo: string;
      icono: IconoAvatar;
      /** ISO 8601 del ultimo respaldo aceptado; null = aun ninguno. */
      respaldado_en: string | null;
      /** false si el codigo no esta en este telefono (no se puede respaldar ni ver el codigo). */
      tieneCodigo: boolean;
      /**
       * true si otro telefono tomo el pasaporte (409 respaldo_desactualizado): este telefono ya no respalda.
       * Salidas: recuperar de nuevo el pasaporte (desde Bienvenida) u olvidarEnEsteTelefono().
       */
      desplazado: boolean;
      /** «Respaldar ahora» en curso. */
      respaldando: boolean;
    };

export interface ValorAvatar {
  activo: boolean;
  estado: EstadoAvatar;
  generarApodo: (icono: IconoAvatar) => string;
  crear: (icono: IconoAvatar, apodo: string) => Promise<ResultadoCrearAvatar>;
  respaldarAhora: () => Promise<ResultadoRespaldo>;
  borrar: () => Promise<ResultadoBorrarAvatar>;
  leerCodigo: () => Promise<string | null>;
  recuperar: (codigo: string) => Promise<ResultadoRecuperar>;
  importar: (recuperado: AvatarRecuperado) => Promise<ResultadoImportarAvatar>;
  olvidarEnEsteTelefono: () => Promise<void>;
}

/** Valor neutro (bandera apagada, o para simular el hook en pruebas de pantallas). */
export const VALOR_SIN_AVATAR: ValorAvatar = {
  activo: false,
  estado: { tipo: 'desactivado' },
  generarApodo: (icono) => generarApodo(icono),
  crear: () => Promise.resolve({ tipo: 'error' }),
  respaldarAhora: () => Promise.resolve({ tipo: 'sin_avatar' }),
  borrar: () => Promise.resolve({ tipo: 'sin_avatar' }),
  leerCodigo: () => Promise.resolve(null),
  recuperar: () => Promise.resolve({ tipo: 'error' }),
  importar: () => Promise.resolve({ tipo: 'error' }),
  olvidarEnEsteTelefono: () => Promise.resolve(),
};

export const ContextoAvatar = createContext<ValorAvatar | null>(null);

/** Estado y acciones del avatar. Fuera de ProveedorAvatar devuelve el valor neutro. */
export function useAvatar(): ValorAvatar {
  return useContext(ContextoAvatar) ?? VALOR_SIN_AVATAR;
}
