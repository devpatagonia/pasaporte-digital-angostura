// Descarga del hash y la sal del PIN de reinicio para equipos del centro (HU20, CU-12, parte 6g).
//
// Reglas:
//   - Solo corre si `deps.modoEquipoCentro === true` (EXPO_PUBLIC_MODO_EQUIPO_CENTRO === '1'). Con
//     cualquier otro valor devuelve 'desactivado' sin consultar la red ni guardar hash o sal.
//   - Usa ETag fuerte `"<sha256(pin_reinicio_hash + ':' + pin_sal)>"` en `If-None-Match` para
//     aprovechar respuestas 304 sin reescribir SQLite.
//   - 404 (sin PIN configurado en el servidor) no guarda nada y consume el intervalo automatico.
//   - Al guardar un hash/sal nuevo en `configuracion_local` (via `guardarPinCentro`), nunca borra
//     un bloqueo vigente; sin bloqueo, reinicia el contador de intentos a 0.
//   - No envia token, uuid de sesion ni datos del visitante (RN09, RNF09). Nunca lanza.
import type { BaseDatos } from '@/datos/baseDatos';
import type { DependenciasActualizacion } from '@/datos/dependencias';
import { CLAVE_ULTIMA_CONSULTA_CENTRO, guardarAjuste, leerAjuste } from '@/datos/repoActualizacion';
import { guardarPinCentro, leerConfiguracionLocal } from '@/datos/repoPin';
import { debeConsultar, INTERVALO_CONSULTA_MS } from '@/dominio/actualizacion';
import { calcularEtagConfiguracionCentro, esHashPinValido, esSalPinValida } from '@/dominio/pin';

import { consultarConfiguracionCentro } from './clienteContenido';

export type CausaErrorConfiguracionCentro =
  | 'sin_configurar'
  | 'red'
  | 'tiempo'
  | 'servidor'
  | 'respuesta_invalida'
  | 'almacenamiento'
  | 'interno';

export type ResultadoActualizacionCentro =
  /** La app no esta en modo equipo del centro: cero llamadas de red y cero escrituras. */
  | { estado: 'desactivado' }
  | { estado: 'actualizado'; cambiado: boolean; bloqueoConservado: boolean }
  /** 304: el servidor confirmo que el PIN vigente coincide con el ETag local. */
  | { estado: 'sin_cambios' }
  /** 404: aun no hay un PIN de reinicio configurado en el panel del centro. */
  | { estado: 'sin_pin' }
  /** Consulta automatica omitida porque ya se consulto dentro del intervalo configurado. */
  | { estado: 'consultado_hace_poco' }
  | { estado: 'error'; causa: CausaErrorConfiguracionCentro; estado_http?: number };

export interface OpcionesBusquedaCentro {
  /** true = consultar de inmediato ignorando el intervalo (p. ej. boton en pantalla de reinicio). */
  ignorarIntervalo?: boolean;
}

const errorCentro = (
  causa: CausaErrorConfiguracionCentro,
  extra: { estado_http?: number } = {},
): ResultadoActualizacionCentro => ({ estado: 'error', causa, ...extra });

async function registrarConsultaCentro(db: BaseDatos, instante: string): Promise<void> {
  try {
    await guardarAjuste(db, CLAVE_ULTIMA_CONSULTA_CENTRO, instante);
  } catch {
    // Sin la hora guardada solo se volvera a consultar antes; no afecta el PIN.
  }
}

async function nucleoCentro(
  db: BaseDatos,
  deps: DependenciasActualizacion,
  opciones: OpcionesBusquedaCentro,
): Promise<ResultadoActualizacionCentro> {
  if (deps.modoEquipoCentro !== true) return { estado: 'desactivado' };
  const urlBase = deps.urlBase;
  if (urlBase === null) return errorCentro('sin_configurar');

  const instante = deps.ahora();
  const ignorar = opciones.ignorarIntervalo === true;

  let etag: string | null = null;
  try {
    if (!ignorar) {
      const ultima = await leerAjuste(db, CLAVE_ULTIMA_CONSULTA_CENTRO);
      if (!debeConsultar(ultima, instante, deps.intervaloMs ?? INTERVALO_CONSULTA_MS)) {
        return { estado: 'consultado_hace_poco' };
      }
    }
    const local = await leerConfiguracionLocal(db);
    if (esHashPinValido(local.pin_reinicio_hash) && esSalPinValida(local.pin_sal)) {
      try {
        etag = await calcularEtagConfiguracionCentro(
          local.pin_reinicio_hash,
          local.pin_sal,
          deps.sha256Hex,
        );
      } catch {
        // Si el calculo del ETag falla, consultamos sin If-None-Match (falla segura hacia 200).
        etag = null;
      }
    }
  } catch {
    return errorCentro('almacenamiento');
  }

  const consulta = await consultarConfiguracionCentro({ ...deps, urlBase }, { etag });
  switch (consulta.tipo) {
    case 'fallo':
      return errorCentro(consulta.causa);
    case 'servidor':
      return errorCentro('servidor', { estado_http: consulta.estadoHttp });
    case 'respuesta_invalida':
      return errorCentro('respuesta_invalida');
    case 'sin_cambios':
      if (etag === null) return errorCentro('respuesta_invalida');
      await registrarConsultaCentro(db, instante);
      return { estado: 'sin_cambios' };
    case 'sin_pin':
      await registrarConsultaCentro(db, instante);
      return { estado: 'sin_pin' };
    case 'ok':
      break;
  }

  try {
    const guardado = await guardarPinCentro(db, consulta.configuracion, deps.ahora);
    await registrarConsultaCentro(db, instante);
    return {
      estado: 'actualizado',
      cambiado: guardado.cambiado,
      bloqueoConservado: guardado.bloqueoConservado,
    };
  } catch {
    return errorCentro('almacenamiento');
  }
}

const busquedasCentroEnCurso = new WeakMap<BaseDatos, Promise<ResultadoActualizacionCentro>>();

async function buscarCentroSinCandado(
  db: BaseDatos,
  deps: DependenciasActualizacion,
  opciones: OpcionesBusquedaCentro,
): Promise<ResultadoActualizacionCentro> {
  try {
    return await nucleoCentro(db, deps, opciones);
  } catch {
    return errorCentro('interno');
  }
}

/**
 * Consulta `/api/v1/configuracion-centro` con ETag/304 y persiste el hash+sal del PIN cuando la
 * app corre en modo equipo del centro (`deps.modoEquipoCentro === true`). Candado de modulo por
 * base para evitar consultas simultaneas duplicadas. Nunca lanza.
 */
export function actualizarConfiguracionCentro(
  db: BaseDatos,
  deps: DependenciasActualizacion,
  opciones: OpcionesBusquedaCentro = {},
): Promise<ResultadoActualizacionCentro> {
  if (deps.modoEquipoCentro !== true) {
    return Promise.resolve({ estado: 'desactivado' });
  }
  const enCurso = busquedasCentroEnCurso.get(db);
  if (enCurso !== undefined) {
    if (opciones.ignorarIntervalo !== true) return enCurso;
    return enCurso.then((previo) =>
      previo.estado === 'consultado_hace_poco'
        ? actualizarConfiguracionCentro(db, deps, opciones)
        : previo,
    );
  }
  const busqueda = buscarCentroSinCandado(db, deps, opciones).finally(() => {
    if (busquedasCentroEnCurso.get(db) === busqueda) busquedasCentroEnCurso.delete(db);
  });
  busquedasCentroEnCurso.set(db, busqueda);
  return busqueda;
}
