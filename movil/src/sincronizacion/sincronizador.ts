// Cliente de sincronizacion (ISincronizacion, Informe 2 Tabla 25; HU13, RN09, RNF04).
// TypeScript sin React ni expo: lo usan la app (ProveedorSincronizacion), Jest y el script
// extremo a extremo con el MISMO codigo. Todas las dependencias se inyectan.
//
// Ciclo de envio (uno a la vez: candado `enCurso`):
//   1. Sin URL valida o sin plataforma soportada -> "sin configurar": no se llama a la red.
//   2. Por cada sesion con consentimiento 'aceptado' y eventos pendientes (RN09):
//      a. token del almacen seguro (se genera aqui la primera vez, nunca sin consentimiento);
//      b. si la sesion no esta registrada: POST /sesiones (201/200 -> registrada_en);
//      c. lotes de hasta 200 pendientes por ocurrido_en: POST /eventos y la respuesta se aplica en
//         una transaccion (confirmado / rechazado con motivo; nunca se borra); se repite mientras
//         queden pendientes y el lote avance. Se revisa el consentimiento antes de cada lote.
//   3. Errores:
//      - Transitorios (red caida, tiempo agotado, 5xx, 408/429, 200 ilegible, lote sin avance):
//        los eventos siguen pendientes, se suma un intento y se reintenta tras 5 s, 10 s, 20 s...
//        hasta 5 min (esperaReintento). Tras un ciclo sin fallos el contador vuelve a 0.
//      - Permanentes (409/422 al registrar; 401/413/422 u otro 4xx al enviar): el lote queda
//        pendiente y la SESION queda bloqueada en memoria (estado 'error_permanente') hasta que
//        cambie algo: abrir la app de nuevo (instancia nueva) o «Enviar ahora». No se reintenta en
//        bucle. Un 401 ademas desmarca registrada_en: en el proximo intento se vuelve a registrar
//        la sesion con su token (si el servidor perdio la sesion, eso la recupera; si la tiene con
//        otra credencial respondera 409 y queda bloqueada).
// Disparadores (los conecta ProveedorSincronizacion): apertura, vuelta a primer plano, cambio de
// sesion o consentimiento, ~2 s despues de un evento nuevo (debounce) y «Enviar ahora».
// Nunca lanza hacia la interfaz y nunca expone el token (ni en estado, ni en errores, ni en logs).
import { borrarCodigoAvatar } from '@/avatar/almacenCodigo';
import type { BaseDatos } from '@/datos/baseDatos';
import type { DependenciasSincronizacion, RespuestaHttp } from '@/datos/dependencias';
import {
  AVISO_BORRADO_VACIO,
  borrarVisitaLocal,
  descartarAvisosBorrado,
  leerAvisoBorrado,
  reiniciarDispositivoLocal,
  type AvisoBorrado,
  type CotasDescarteBorrado,
} from '@/datos/repoBorrado';
import {
  aplicarResultadoLote,
  consentimientoAceptado,
  lotePendiente,
  marcarRegistroDespachado,
  marcarSesionRegistrada,
  resumenCola,
  sesionesPorEnviar,
  sumarIntento,
  type RechazoEvento,
  type ResumenCola,
  type SesionPorEnviar,
} from '@/datos/repoSincronizacion';
import { VERSION_AVISO } from '@/datos/repoSesion';

import { procesarBorradosPendientes } from './borradosPendientes';
import { enviarLote, eventoParaEnvio, registrarSesion, type EventoEnvio } from './clienteApi';
import { esperaReintento } from './espera';
import { obtenerOCrearToken } from './token';

/** Espera tras un evento nuevo antes de enviar (agrupa la visita con sus insignias, etc.). */
export const ESPERA_TRAS_EVENTO_MS = 2_000;
/** Tope de lotes por sesion en un ciclo (200 x 100 = 20 000 eventos); evita bucles. */
const MAXIMO_LOTES_POR_CICLO = 100;
/** Espera acotada tras abortar un transporte antes de liberar el borrado pendiente. */
export const ESPERA_TRAS_ABORTO_MS = 20_000;

/**
 * Sigue peticiones de red en vuelo por sesión, acota la espera tras un aborto a
 * `esperaTrasAbortoMs` y resuelve (no solo cancela) las esperas pendientes al detener.
 */
export function crearRastreadorTransportes(
  programar: DependenciasSincronizacion['programar'],
  esperaTrasAbortoMs = ESPERA_TRAS_ABORTO_MS,
) {
  const transportes = new Map<string, Promise<void>>();
  const liberadores = new Set<() => void>();
  let detenido = false;

  function seguir(uuid: string, peticion: Promise<RespuestaHttp>, signal?: AbortSignal) {
    const anterior = transportes.get(uuid);
    const termino = new Promise<void>((resolver) => {
      let terminado = false;
      let cancelarEspera: (() => void) | null = null;
      // Única salida: la respuesta, el fin de la espera acotada o detener(). Las siguientes no hacen nada.
      const terminar = () => {
        if (terminado) return;
        terminado = true;
        liberadores.delete(terminar);
        signal?.removeEventListener('abort', acotar);
        cancelarEspera?.();
        cancelarEspera = null;
        resolver();
      };
      const acotar = () => {
        if (terminado || cancelarEspera !== null) return;
        const cancelar = programar(terminar, esperaTrasAbortoMs);
        if (terminado) {
          cancelar();
        } else {
          cancelarEspera = cancelar;
        }
      };
      liberadores.add(terminar);
      void peticion.then(terminar, terminar);
      if (detenido) {
        terminar();
      } else if (signal?.aborted) {
        // Un 'abort' anterior al registro del oyente no se vuelve a emitir.
        acotar();
      } else {
        signal?.addEventListener('abort', acotar, { once: true });
      }
    });
    const todos = Promise.all([anterior, termino]).then(() => {
      if (transportes.get(uuid) === todos) transportes.delete(uuid);
    });
    transportes.set(uuid, todos);
    return todos;
  }

  return {
    seguir,
    esperar: (uuid: string) => transportes.get(uuid) ?? Promise.resolve(),
    detener() {
      detenido = true;
      // Resuelve (no solo cancela) cada espera para no dejar promesas colgadas.
      for (const liberar of [...liberadores]) liberar();
    },
  };
}

/**
 * Estado que ve la interfaz (Ajustes):
 * - 'desactivado': la sesion actual no tiene consentimiento aceptado (o no hay sesion). Los
 *   eventos quedan solo en el dispositivo; no se usa la red (RN09).
 * - 'enviando': hay un envio en curso, o hay pendientes y el envio esta programado.
 * - 'al_dia': no quedan eventos pendientes de la sesion actual.
 * - 'sin_conexion': quedan pendientes y el ultimo intento fallo por red, tiempo o servidor, o la
 *   URL del servidor no esta configurada. Se reintenta solo, con espera creciente.
 * - 'error_permanente': el servidor rechazo la sesion o el lote (ver `causaError`); no se
 *   reintenta solo hasta reabrir la app o tocar «Enviar ahora».
 */
export type EstadoEnvio =
  'al_dia' | 'enviando' | 'sin_conexion' | 'desactivado' | 'error_permanente';

/**
 * Causa de 'error_permanente' (para elegir el texto en la interfaz):
 * - 'credencial_rechazada': 401, el servidor no reconoce el token de la sesion.
 * - 'sesion_en_conflicto': 409, la sesion ya esta registrada con otra credencial.
 * - 'sesion_rechazada': 422 u otro 4xx al registrar (p. ej. version de contenido que el
 *   servidor no tiene).
 * - 'lote_rechazado': 413, 422 u otro 4xx al enviar eventos.
 */
export type CausaErrorPermanente =
  'credencial_rechazada' | 'sesion_en_conflicto' | 'sesion_rechazada' | 'lote_rechazado';

export interface EstadoSincronizacion {
  estado: EstadoEnvio;
  /** Eventos de la sesion actual que aun no confirma el servidor. */
  pendientes: number;
  /** Eventos de la sesion actual confirmados por el servidor. */
  enviados: number;
  /** Eventos de la sesion actual rechazados (por el servidor o por la traduccion local). */
  rechazados: number;
  /** ISO 8601 del ultimo POST /eventos respondido con 200 (persistente); null si nunca. */
  ultimoEnvioCorrecto: string | null;
  /** Solo con estado 'error_permanente'; null en los demas. */
  causaError: CausaErrorPermanente | null;
}

export const ESTADO_INICIAL: EstadoSincronizacion = {
  estado: 'desactivado',
  pendientes: 0,
  enviados: 0,
  rechazados: 0,
  ultimoEnvioCorrecto: null,
  causaError: null,
};

export type OrigenDisparo =
  'apertura' | 'primer_plano' | 'sesion' | 'evento' | 'reintento' | 'manual' | 'borrado';

export interface Sincronizador {
  /**
   * Ejecuta un ciclo de envio. Si ya hay uno en curso, devuelve ESE (un solo envio a la vez).
   * Nunca rechaza. Con origen 'evento' respeta la espera creciente si hay un reintento programado.
   */
  sincronizar(origen?: OrigenDisparo): Promise<void>;
  /** «Enviar ahora»: olvida bloqueos y la espera de reintento, y envia (o espera el en curso). */
  enviarAhora(): Promise<void>;
  /** Confirma el borrado local y programa el central después del envío en curso. */
  borrarVisita(uuidSesion: string): Promise<boolean>;
  /** Reinicio de equipo del centro (HU20): borra sesiones locales y limpia credenciales sin DELETE central. */
  reiniciarDispositivo(): Promise<boolean>;
  /** Descarta solo los avisos finalizados hasta las cotas mostradas y refresca el resumen. */
  descartarAvisoBorrado(cotas: CotasDescarteBorrado): Promise<void>;
  /** Hay eventos nuevos en la cola: refresca contadores y programa un envio en ~2 s (debounce). */
  avisarEventoNuevo(): void;
  /** Vuelve a leer los contadores y notifica a los oyentes. Nunca rechaza. */
  refrescar(): Promise<void>;
  obtenerEstado(): EstadoSincronizacion;
  /** El oyente recibe cada estado nuevo. Devuelve como quitarlo. */
  suscribir(oyente: (estado: EstadoSincronizacion) => void): () => void;
  /** Cancela temporizadores y deja de notificar (al desmontar o cerrar la base). */
  detener(): void;
}

type ResultadoSesion = 'ok' | 'transitorio' | 'permanente' | 'omitida';

export function crearSincronizador(
  db: BaseDatos,
  deps: DependenciasSincronizacion & { registrar?: (mensaje: string) => void },
  publicarBorrado?: (aviso: AvisoBorrado) => void,
): Sincronizador {
  const configurado = deps.urlBase !== null && deps.plataforma !== null;
  const oyentes = new Set<(estado: EstadoSincronizacion) => void>();
  const bloqueadas = new Map<string, CausaErrorPermanente>();
  const borrando = new Set<string>();
  const transportes = crearRastreadorTransportes(deps.programar);
  let reiniciando = false;
  let estado: EstadoSincronizacion = ESTADO_INICIAL;
  let resumen: ResumenCola | null = null;
  let enCurso: Promise<void> | null = null;
  let enRed = false;
  let fallosSeguidos = 0;
  let cancelarReintento: (() => void) | null = null;
  let cancelarReconfirmacion: (() => void) | null = null;
  let cancelarDebounce: (() => void) | null = null;
  let secuenciaRefresco = 0;
  let eventoDuranteCiclo = false;
  let detenido = false;

  const registrar = (mensaje: string) => {
    try {
      deps.registrar?.(mensaje);
    } catch {
      // Un registro que falla no afecta el envio.
    }
  };

  function calcularEstado(r: ResumenCola | null): EstadoSincronizacion {
    const base = {
      pendientes: r?.pendientes ?? 0,
      enviados: r?.confirmados ?? 0,
      rechazados: r?.rechazados ?? 0,
      ultimoEnvioCorrecto: r?.ultimoEnvioCorrecto ?? null,
      causaError: null,
    };
    if (r === null || r.uuid_sesion === null || r.consentimiento !== 'aceptado') {
      return { ...base, estado: 'desactivado' };
    }
    if (enRed) return { ...base, estado: 'enviando' };
    const causa = bloqueadas.get(r.uuid_sesion);
    if (causa !== undefined) return { ...base, estado: 'error_permanente', causaError: causa };
    if (base.pendientes === 0) return { ...base, estado: 'al_dia' };
    if (!configurado || fallosSeguidos > 0) return { ...base, estado: 'sin_conexion' };
    return { ...base, estado: 'enviando' };
  }

  function publicar() {
    if (detenido) return;
    const nuevo = calcularEstado(resumen);
    const cambio = (Object.keys(nuevo) as (keyof EstadoSincronizacion)[]).some(
      (clave) => nuevo[clave] !== estado[clave],
    );
    estado = nuevo;
    if (!cambio) return;
    for (const oyente of [...oyentes]) {
      try {
        oyente(estado);
      } catch {
        // Un oyente que falla no detiene a los demas.
      }
    }
  }

  async function refrescar(): Promise<void> {
    if (detenido) return;
    const turno = ++secuenciaRefresco;
    try {
      const nuevoResumen = await resumenCola(db);
      if (detenido || turno !== secuenciaRefresco) return;
      const aviso = publicarBorrado ? await leerAvisoBorrado(db) : AVISO_BORRADO_VACIO;
      if (detenido || turno !== secuenciaRefresco) return;
      resumen = nuevoResumen;
      if (publicarBorrado) {
        try {
          publicarBorrado(aviso);
        } catch {
          // Un fallo al publicar el aviso no interrumpe el ciclo ni el estado de envio.
        }
      }
    } catch {
      if (detenido || turno !== secuenciaRefresco) return;
      // Base cerrada o reiniciandose: se conserva el ultimo resumen.
    }
    publicar();
  }

  function marcarEnRed(valor: boolean) {
    enRed = valor;
    publicar();
  }

  function bloquear(uuidSesion: string, causa: CausaErrorPermanente, estadoHttp: number) {
    bloqueadas.set(uuidSesion, causa);
    registrar(`Sincronizacion detenida para la sesion (${causa}, HTTP ${estadoHttp}).`);
  }

  async function enviarSesion(sesion: SesionPorEnviar): Promise<ResultadoSesion> {
    const urlBase = deps.urlBase;
    const plataforma = deps.plataforma;
    if (urlBase === null || plataforma === null) return 'omitida';
    const cfg = {
      ...deps,
      urlBase,
      fetch: ((url, opciones) => {
        const peticion = deps.fetch(url, opciones);
        transportes.seguir(sesion.uuid_sesion, peticion, opciones.signal);
        return peticion;
      }) satisfies DependenciasSincronizacion['fetch'],
    };
    const suspendida = () => detenido || reiniciando || borrando.has(sesion.uuid_sesion);
    // RN09: sin consentimiento no se genera token ni se usa la red.
    if (!(await consentimientoAceptado(db, sesion.uuid_sesion)) || suspendida()) return 'omitida';
    const token = await obtenerOCrearToken(
      deps.almacenTokens,
      sesion.uuid_sesion,
      deps.bytesAleatorios,
    );
    if (suspendida()) return 'omitida';

    if (sesion.registrada_en === null) {
      await marcarRegistroDespachado(db, sesion.uuid_sesion);
      if (suspendida()) return 'omitida';
      marcarEnRed(true);
      const r = await registrarSesion(cfg, {
        uuid_sesion: sesion.uuid_sesion,
        numero_version: sesion.numero_version,
        plataforma,
        version_app: deps.versionApp,
        version_aviso: sesion.version_aviso ?? VERSION_AVISO,
        token,
      }).finally(() => marcarEnRed(false));
      if (!detenido && r.tipo === 'ok') {
        await marcarSesionRegistrada(db, sesion.uuid_sesion, deps.ahora());
      }
      if (suspendida()) return 'omitida';
      if (r.tipo === 'transitorio') return 'transitorio';
      if (r.tipo === 'permanente') {
        bloquear(
          sesion.uuid_sesion,
          r.estadoHttp === 409 ? 'sesion_en_conflicto' : 'sesion_rechazada',
          r.estadoHttp,
        );
        return 'permanente';
      }
    }

    for (let vuelta = 0; vuelta < MAXIMO_LOTES_POR_CICLO; vuelta += 1) {
      if (!(await consentimientoAceptado(db, sesion.uuid_sesion)) || suspendida()) return 'omitida';
      const lote = await lotePendiente(db, sesion.uuid_sesion);
      if (suspendida()) return 'omitida';
      if (lote.length === 0) return 'ok';
      const uuids = lote.map((fila) => fila.uuid_evento);

      // Una carga local ilegible no se puede enviar: se rechaza localmente, sin borrarla.
      const envio: EventoEnvio[] = [];
      const ilegibles: RechazoEvento[] = [];
      for (const fila of lote) {
        const evento = eventoParaEnvio(fila);
        if (evento === null) {
          ilegibles.push({ uuid: fila.uuid_evento, motivo: 'Carga local ilegible.' });
        } else {
          envio.push(evento);
        }
      }
      if (envio.length === 0) {
        await aplicarResultadoLote(db, uuids, { aceptados: [], rechazados: ilegibles }, null);
        continue;
      }

      marcarEnRed(true);
      const r = await enviarLote(cfg, token, envio).finally(() => marcarEnRed(false));
      if (suspendida()) return 'omitida';
      if (r.tipo === 'transitorio') {
        await sumarIntento(db, uuids);
        return 'transitorio';
      }
      if (r.tipo === 'permanente') {
        await sumarIntento(db, uuids);
        if (r.estadoHttp === 401) {
          await marcarSesionRegistrada(db, sesion.uuid_sesion, null);
          bloquear(sesion.uuid_sesion, 'credencial_rechazada', r.estadoHttp);
        } else {
          bloquear(sesion.uuid_sesion, 'lote_rechazado', r.estadoHttp);
        }
        return 'permanente';
      }
      const aplicado = await aplicarResultadoLote(
        db,
        uuids,
        { aceptados: r.cuerpo.aceptados, rechazados: [...r.cuerpo.rechazados, ...ilegibles] },
        deps.ahora(),
      );
      await refrescar();
      if (aplicado.confirmados + aplicado.rechazados === 0) {
        // El servidor respondio sin decidir nada del lote: no se insiste en este ciclo.
        return 'transitorio';
      }
    }
    return 'ok';
  }

  function programarReintento(espera: number) {
    cancelarReintento?.();
    cancelarReintento = deps.programar(() => {
      cancelarReintento = null;
      void sincronizar('reintento');
    }, espera);
  }

  function programarReconfirmacion(espera: number) {
    cancelarReconfirmacion?.();
    cancelarReconfirmacion = deps.programar(() => {
      cancelarReconfirmacion = null;
      void sincronizar('borrado');
    }, espera);
  }

  async function ciclo(): Promise<void> {
    // La gestión de privacidad también corre sin sesión, consentimiento o URL.
    const { reintentarEnMs, reconfirmarEnMs } = await procesarBorradosPendientes(
      db,
      deps,
      () => detenido,
      (uuid) => reiniciando || borrando.has(uuid),
      publicarBorrado ? refrescar : undefined,
    );
    let transitorio = reintentarEnMs !== null;
    if (configurado) {
      for (const sesion of await sesionesPorEnviar(db)) {
        if (detenido || reiniciando) return;
        if (bloqueadas.has(sesion.uuid_sesion)) continue;
        const resultado = await enviarSesion(sesion);
        if (resultado === 'transitorio') {
          transitorio = true;
          break; // Sin red para una sesion, sin red para todas: se espera.
        }
      }
    }
    if (transitorio && !detenido) {
      fallosSeguidos += 1;
      const espera = Math.max(reintentarEnMs ?? 0, esperaReintento(fallosSeguidos));
      programarReintento(espera);
      registrar(`Sincronizacion sin conexion; reintento en ${espera} ms.`);
    } else {
      fallosSeguidos = 0;
      cancelarReintento?.();
      cancelarReintento = null;
    }
    cancelarReconfirmacion?.();
    cancelarReconfirmacion = null;
    if (reconfirmarEnMs !== null && !detenido) {
      programarReconfirmacion(Math.max(reconfirmarEnMs, reintentarEnMs ?? 0));
    }
  }

  function sincronizar(origen: OrigenDisparo = 'manual'): Promise<void> {
    if (detenido) return Promise.resolve();
    if (enCurso !== null) {
      if (origen === 'evento') eventoDuranteCiclo = true;
      return enCurso;
    }
    // Un evento nuevo no adelanta un reintento programado (respeta la espera creciente).
    if (origen === 'evento' && cancelarReintento !== null) {
      return refrescar();
    }
    const actual = (async () => {
      try {
        // Al abrir, publica el resumen persistido en SQLite antes de esperar peticiones de red.
        if (origen === 'apertura') await refrescar();
        await ciclo();
      } catch {
        // Error local inesperado (p. ej. la base se cerro): se trata como transitorio.
        fallosSeguidos += 1;
        if (!detenido) programarReintento(esperaReintento(fallosSeguidos));
      } finally {
        enRed = false;
        try {
          await refrescar();
        } finally {
          enCurso = null;
        }
        if (eventoDuranteCiclo && !detenido) {
          eventoDuranteCiclo = false;
          avisarEventoNuevo();
        }
      }
    })();
    enCurso = actual;
    return actual;
  }

  function avisarEventoNuevo() {
    if (detenido) return;
    void refrescar();
    cancelarDebounce?.();
    cancelarDebounce = deps.programar(() => {
      cancelarDebounce = null;
      void sincronizar('evento');
    }, ESPERA_TRAS_EVENTO_MS);
  }

  return {
    sincronizar,
    enviarAhora() {
      if (enCurso !== null) return enCurso;
      bloqueadas.clear();
      cancelarReintento?.();
      cancelarReintento = null;
      return sincronizar('manual');
    },
    async borrarVisita(uuidSesion) {
      if (detenido || borrando.has(uuidSesion)) return false;
      borrando.add(uuidSesion);
      try {
        const borrada = await borrarVisitaLocal(db, uuidSesion);
        if (!borrada) {
          borrando.delete(uuidSesion);
          return false;
        }
        bloqueadas.delete(uuidSesion);
        // HU14 tambien olvida el avatar en este telefono: la fila ya cayo en la transaccion; el codigo
        // de recuperacion se borra de SecureStore despues del COMMIT (nunca lanza). El respaldo del
        // servidor se conserva (eso es «Borrar mi avatar»).
        void borrarCodigoAvatar(deps.almacenTokens);
        void refrescar();
        // Mientras dure el ciclo anterior no se vuelve a usar su token ni su respuesta.
        void Promise.resolve(enCurso).then(async () => {
          // El timeout del cliente puede vencer antes de que fetch termine realmente.
          await transportes.esperar(uuidSesion);
          borrando.delete(uuidSesion);
          if (detenido) return;
          if (enCurso) await enCurso;
          return sincronizar('borrado');
        });
        return true;
      } catch (error) {
        borrando.delete(uuidSesion);
        throw error;
      }
    },
    async reiniciarDispositivo() {
      if (detenido || reiniciando) return false;
      reiniciando = true;
      let uuids: string[] = [];
      try {
        uuids = await reiniciarDispositivoLocal(db);
        // HU20: el avatar del grupo anterior tampoco queda en el equipo (fila borrada en la transaccion).
        void borrarCodigoAvatar(deps.almacenTokens);
        for (const uuid of uuids) {
          borrando.add(uuid);
          bloqueadas.delete(uuid);
        }
        cancelarDebounce?.();
        cancelarDebounce = null;
        eventoDuranteCiclo = false;
        fallosSeguidos = 0;
        cancelarReintento?.();
        cancelarReintento = null;
        reiniciando = false;
        await refrescar();
        // Espera el ciclo anterior y los transportes en vuelo de todas las sesiones reiniciadas
        // (acotado a 20 s tras aborto) antes de limpiar sus credenciales en SecureStore.
        void Promise.resolve(enCurso).then(async () => {
          await Promise.all(uuids.map((uuid) => transportes.esperar(uuid)));
          for (const uuid of uuids) {
            borrando.delete(uuid);
          }
          if (detenido) return;
          if (enCurso) await enCurso;
          return sincronizar('borrado');
        });
        return true;
      } catch (error) {
        for (const uuid of uuids) {
          borrando.delete(uuid);
        }
        reiniciando = false;
        throw error;
      }
    },
    async descartarAvisoBorrado(cotas) {
      if (detenido) return;
      await descartarAvisosBorrado(db, cotas);
      if (detenido) return;
      await refrescar();
    },
    avisarEventoNuevo,
    refrescar,
    obtenerEstado: () => estado,
    suscribir(oyente) {
      oyentes.add(oyente);
      return () => {
        oyentes.delete(oyente);
      };
    },
    detener() {
      detenido = true;
      secuenciaRefresco += 1;
      cancelarReintento?.();
      cancelarReconfirmacion?.();
      cancelarDebounce?.();
      cancelarReintento = null;
      cancelarReconfirmacion = null;
      cancelarDebounce = null;
      transportes.detener();
      oyentes.clear();
    },
  };
}
