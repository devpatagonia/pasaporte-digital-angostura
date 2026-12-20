// Cliente del avatar del pasaporte (docs/especificacion/08_avatar.md; contrato en 05_api.md).
//   POST   /api/v1/avatares            {icono, apodo} -> 201 {id_avatar, apodo, icono, codigo, version_respaldo}
//   PUT    /api/v1/avatares/respaldo   Bearer <codigo> {version_contenido, respaldo, version_base?}
//                                        -> 200 {version_respaldo, actualizado_en} (204 en servidores antiguos)
//                                        -> 409 {codigo: 'respaldo_desactualizado', version_actual} (401, 413)
//   POST   /api/v1/avatares/recuperar  {codigo} -> 200 {id_avatar, apodo, icono, version_contenido, respaldo,
//                                                      actualizado_en, version_respaldo} (404, 429 con Retry-After)
//   DELETE /api/v1/avatares            Bearer <codigo> -> 204 (401)
// Reglas:
//   - Misma URL base (EXPO_PUBLIC_URL_API) y tiempo maximo (15 s) que la sincronizacion; sin URL o sin red
//     el resultado es 'sin_conexion' y no se escribe nada.
//   - Ninguna funcion lanza hacia la interfaz: todo termina en un resultado tipado.
//   - El codigo de recuperacion vive solo en SecureStore (almacenCodigo.ts) y nunca aparece en errores,
//     estados ni registros. Se muestra una vez (resultado de crearAvatar) y bajo pedido (leerCodigo).
//   - Control de version optimista (migraciones 0015 del servidor y 015 local): cada PUT lleva como
//     version_base la ultima version_respaldo confirmada. Un 409 respaldo_desactualizado significa que otro
//     telefono tomo el pasaporte: el avatar local queda `desplazado` y no se vuelve a respaldar (ni
//     automatico, ni reintento, ni «Respaldar ahora»), sin llamar a la red.
//   - Independiente del consentimiento de datos anonimos (RN09 tiene su aviso en la pantalla de creacion)
//     y de la cola de eventos: no crea eventos ni toca indicadores.
import type { BaseDatos } from '@/datos/baseDatos';
import type { AlmacenTokens, Dependencias, RespuestaHttp } from '@/datos/dependencias';
import {
  borrarAvatarLocal,
  guardarAvatarLocal,
  leerAvatarLocal,
  marcarAvatarDesplazado,
  marcarAvatarRespaldado,
  type AvatarLocal,
} from '@/datos/repoAvatar';
import {
  exportarRespaldo,
  importarRespaldo,
  validarRespaldo,
  type ConteoImportacion,
  type SesionRespaldo,
} from '@/datos/respaldoAvatar';
import { sesionActiva, type Sesion } from '@/datos/repoSesion';
import {
  MAXIMO_BYTES_RESPALDO,
  bytesUtf8,
  describirRespaldo,
  esApodoValido,
  esIconoAvatar,
  normalizarCodigoRecuperacion,
  type DescripcionRespaldo,
  type IconoAvatar,
  type RespaldoAvance,
} from '@/dominio/avatar';

import {
  borrarCodigoAvatar,
  guardarCodigoAvatar,
  leerCodigoAvatar,
  leerCodigoGuardado,
} from './almacenCodigo';

export const TIEMPO_MAXIMO_AVATAR_MS = 15_000;
/** Minimo entre respaldos automaticos (salvo `forzar`). */
export const INTERVALO_RESPALDO_MS = 30_000;

/** Activa la funcion: EXPO_PUBLIC_AVATAR_ACTIVO=1 al iniciar Metro o construir el APK. */
export function avatarActivo(
  valor: string | undefined = process.env.EXPO_PUBLIC_AVATAR_ACTIVO,
): boolean {
  return valor?.trim() === '1';
}

export type FuncionFetchAvatar = (
  url: string,
  opciones: {
    method: 'POST' | 'PUT' | 'DELETE';
    headers: Record<string, string>;
    body?: string;
    signal?: AbortSignal;
  },
) => Promise<RespuestaHttp>;

export interface DependenciasAvatar {
  fetch: FuncionFetchAvatar;
  /** Almacen seguro (expo-secure-store en la app; memoria en pruebas). */
  almacen: AlmacenTokens;
  /** Misma URL base que la sincronizacion; null = sin configurar (se trata como sin conexion). */
  urlBase: string | null;
  /** Hora del dispositivo en ISO 8601. */
  ahora: () => string;
  /** Ejecuta `tarea` tras `ms` y devuelve como cancelarla (setTimeout en la app). */
  programar: (tarea: () => void, ms: number) => () => void;
  /** Tiempo maximo de cada peticion (por omision 15 000 ms). */
  tiempoMaximoMs?: number;
  /** Minimo entre respaldos automaticos (por omision 30 000 ms). */
  intervaloRespaldoMs?: number;
}

/** Fallos comunes (nunca incluyen el codigo). */
export type FalloAvatar =
  | { tipo: 'sin_conexion' }
  | { tipo: 'codigo_invalido' }
  | { tipo: 'no_encontrado' }
  | { tipo: 'limite'; esperaSegundos: number | null }
  | { tipo: 'demasiado_grande' }
  | { tipo: 'error' };

export type ResultadoCrearAvatar =
  /** `codigo` se muestra UNA vez (texto grande y QR); ya quedo guardado en SecureStore. */
  | { tipo: 'ok'; avatar: AvatarLocal; codigo: string }
  | { tipo: 'sin_sesion' }
  | { tipo: 'ya_tiene_avatar' }
  | FalloAvatar;

export type ResultadoRespaldo =
  | { tipo: 'ok'; respaldado_en: string }
  /** No hay avatar de la sesion activa (o falta su codigo): nada que respaldar. */
  | { tipo: 'sin_avatar' }
  /** Hubo un respaldo hace menos de 30 s (solo automatico). */
  | { tipo: 'frenado'; esperaMs: number }
  /**
   * Otro telefono tomo el pasaporte (409 respaldo_desactualizado, o ya marcado antes): no se escribio nada
   * y no se volvera a respaldar desde este telefono.
   */
  | { tipo: 'desplazado' }
  | FalloAvatar;

export interface AvatarRecuperado {
  id_avatar: string;
  apodo: string;
  icono: IconoAvatar;
  version_contenido: number | null;
  respaldo: RespaldoAvance | null;
  actualizado_en: string | null;
  /** version_respaldo del servidor (migracion 0015); null si no la informo (servidor antiguo). */
  version_respaldo: number | null;
  /** Para «¿Este es tu pasaporte?». */
  descripcion: DescripcionRespaldo;
  /** Codigo normalizado (para guardarlo al confirmar la importacion). */
  codigo: string;
}

export type ResultadoRecuperar = { tipo: 'ok'; avatar: AvatarRecuperado } | FalloAvatar;

export type ResultadoBorrarAvatar = { tipo: 'ok' } | { tipo: 'sin_avatar' } | FalloAvatar;

export type ResultadoImportarAvatar =
  | { tipo: 'ok'; sesion: Sesion; importados: ConteoImportacion; omitidos: number }
  | { tipo: 'hay_sesion_activa' }
  | { tipo: 'respaldo_invalido' }
  | { tipo: 'sin_contenido' }
  | { tipo: 'error' };

export type EstadoAvatarLocal =
  { tipo: 'sin_avatar' } | { tipo: 'con_avatar'; avatar: AvatarLocal; tieneCodigo: boolean };

// ---------------------------------------------------------------------------------------------
// Transporte

type Respuesta =
  | { tipo: 'respuesta'; estadoHttp: number; cuerpo: unknown; retryAfter: string | null }
  | { tipo: 'fallo' };

async function peticion(
  deps: DependenciasAvatar,
  metodo: 'POST' | 'PUT' | 'DELETE',
  ruta: string,
  cuerpo: unknown,
  codigo: string | null,
): Promise<Respuesta> {
  if (deps.urlBase === null) return { tipo: 'fallo' };
  const controlador = new AbortController();
  let alVencer: () => void = () => undefined;
  const vencimiento = new Promise<'vencido'>((resolver) => {
    alVencer = () => resolver('vencido');
  });
  const cancelar = deps.programar(() => {
    controlador.abort();
    alVencer();
  }, deps.tiempoMaximoMs ?? TIEMPO_MAXIMO_AVATAR_MS);
  const cabeceras: Record<string, string> = { Accept: 'application/json' };
  if (cuerpo !== undefined) cabeceras['Content-Type'] = 'application/json';
  if (codigo !== null) cabeceras.Authorization = `Bearer ${codigo}`;
  try {
    const tarea = (async () => {
      const respuesta = await deps.fetch(`${deps.urlBase}${ruta}`, {
        method: metodo,
        headers: cabeceras,
        ...(cuerpo !== undefined ? { body: JSON.stringify(cuerpo) } : {}),
        signal: controlador.signal,
      });
      let leido: unknown = null;
      if (respuesta.status === 200 || respuesta.status === 201 || respuesta.status === 409) {
        try {
          leido = await respuesta.json();
        } catch {
          leido = null;
        }
      }
      return {
        tipo: 'respuesta' as const,
        estadoHttp: respuesta.status,
        cuerpo: leido,
        retryAfter: respuesta.headers?.get('Retry-After') ?? null,
      };
    })();
    tarea.catch(() => undefined);
    const ganador = await Promise.race([tarea, vencimiento]);
    return ganador === 'vencido' ? { tipo: 'fallo' } : ganador;
  } catch {
    // Nunca se propaga el error original: podria describir la peticion (y su cabecera).
    return { tipo: 'fallo' };
  } finally {
    cancelar();
  }
}

function esperaDe(retryAfter: string | null): number | null {
  const segundos = Number(retryAfter);
  return Number.isFinite(segundos) && segundos > 0 ? Math.ceil(segundos) : null;
}

function idAvatarDe(valor: unknown): string | null {
  if (typeof valor === 'string' && valor.length > 0 && valor.length <= 64) return valor;
  if (typeof valor === 'number' && Number.isSafeInteger(valor) && valor > 0) return String(valor);
  return null;
}

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

/** version_respaldo del servidor: entero >= 0, o null si falta o no es valida. */
function versionRespaldoDe(valor: unknown): number | null {
  return typeof valor === 'number' && Number.isSafeInteger(valor) && valor >= 0 ? valor : null;
}

/** 409 del PUT de respaldo por control de version (otro telefono respaldo primero). */
function esRespaldoDesactualizado(cuerpo: unknown): boolean {
  return esObjeto(cuerpo) && cuerpo.codigo === 'respaldo_desactualizado';
}

// ---------------------------------------------------------------------------------------------
// Estado local

/**
 * Estado del avatar para la sesion dada. Solo cuenta el avatar ligado a esa sesion: el de una visita
 * anterior en este telefono no se muestra ni se respalda. Limpia un codigo huerfano (sin fila local, p. ej.
 * una creacion cortada a mitad o un borrado HU14 que no alcanzo a limpiar SecureStore). Nunca lanza.
 */
export async function leerEstadoAvatar(
  db: BaseDatos,
  sesion: { uuid_sesion: string } | null,
  deps: Pick<DependenciasAvatar, 'almacen'>,
): Promise<EstadoAvatarLocal> {
  try {
    const avatar = await leerAvatarLocal(db);
    if (avatar === null) {
      if ((await leerCodigoGuardado(deps.almacen)) !== null) await borrarCodigoAvatar(deps.almacen);
      return { tipo: 'sin_avatar' };
    }
    if (sesion === null || avatar.uuid_sesion !== sesion.uuid_sesion) return { tipo: 'sin_avatar' };
    const codigo = await leerCodigoAvatar(deps.almacen, avatar.id_avatar);
    return { tipo: 'con_avatar', avatar, tieneCodigo: codigo !== null };
  } catch {
    return { tipo: 'sin_avatar' };
  }
}

/** Codigo de recuperacion del avatar de la sesion (para «Ver mi código»), o null. Nunca lanza. */
export async function leerCodigoDeSesion(
  db: BaseDatos,
  sesion: { uuid_sesion: string } | null,
  deps: Pick<DependenciasAvatar, 'almacen'>,
): Promise<string | null> {
  const estado = await leerEstadoAvatar(db, sesion, deps);
  if (estado.tipo !== 'con_avatar') return null;
  return leerCodigoAvatar(deps.almacen, estado.avatar.id_avatar);
}

// ---------------------------------------------------------------------------------------------
// Crear

/**
 * Crea el avatar en el servidor para la sesion activa y, en cuanto responde, guarda el codigo en
 * SecureStore y la fila local. Necesita internet. El apodo debe ser uno generado por generarApodo.
 */
export async function crearAvatar(
  db: BaseDatos,
  entrada: { icono: IconoAvatar; apodo: string },
  deps: DependenciasAvatar,
): Promise<ResultadoCrearAvatar> {
  try {
    if (!esIconoAvatar(entrada.icono) || !esApodoValido(entrada.apodo, entrada.icono)) {
      return { tipo: 'error' };
    }
    const sesion = await sesionActiva(db);
    if (sesion === null) return { tipo: 'sin_sesion' };
    const previo = await leerAvatarLocal(db);
    if (previo !== null && previo.uuid_sesion === sesion.uuid_sesion)
      return { tipo: 'ya_tiene_avatar' };

    const r = await peticion(
      deps,
      'POST',
      '/api/v1/avatares',
      { icono: entrada.icono, apodo: entrada.apodo },
      null,
    );
    if (r.tipo === 'fallo') return { tipo: 'sin_conexion' };
    if (r.estadoHttp === 429) return { tipo: 'limite', esperaSegundos: esperaDe(r.retryAfter) };
    if (r.estadoHttp !== 201 || !esObjeto(r.cuerpo)) return { tipo: 'error' };
    const idAvatar = idAvatarDe(r.cuerpo.id_avatar);
    const codigo = normalizarCodigoRecuperacion(r.cuerpo.codigo);
    const icono = esIconoAvatar(r.cuerpo.icono) ? r.cuerpo.icono : entrada.icono;
    const apodo =
      typeof r.cuerpo.apodo === 'string' && esApodoValido(r.cuerpo.apodo, icono)
        ? r.cuerpo.apodo
        : entrada.apodo;
    if (idAvatar === null || codigo === null) return { tipo: 'error' };

    // Primero el codigo (marcado con su id_avatar), despues la fila: si la app se corta entre ambos,
    // queda un codigo huerfano que leerEstadoAvatar limpia; nunca una fila con el codigo de otro avatar.
    await guardarCodigoAvatar(deps.almacen, idAvatar, codigo);
    const avatar: AvatarLocal = {
      id_avatar: idAvatar,
      uuid_sesion: sesion.uuid_sesion,
      apodo,
      icono,
      creado_en: deps.ahora(),
      respaldado_en: null,
      // Un avatar recien creado esta en la version 0 del servidor (sin respaldo). Si el servidor no la
      // informa (antiguo), 0 igual es correcto: ese servidor no compara version_base.
      version_respaldo: versionRespaldoDe(r.cuerpo.version_respaldo) ?? 0,
      desplazado: false,
    };
    try {
      await db.transaccion(async (tx) => {
        const activa = await sesionActiva(tx);
        if (activa === null || activa.uuid_sesion !== sesion.uuid_sesion) {
          throw new Error('La sesion cambio mientras se creaba el avatar');
        }
        await guardarAvatarLocal(tx, avatar);
      });
    } catch {
      await borrarCodigoAvatar(deps.almacen);
      return { tipo: 'error' };
    }
    return { tipo: 'ok', avatar, codigo };
  } catch {
    return { tipo: 'error' };
  }
}

// ---------------------------------------------------------------------------------------------
// Respaldar

/** Sube el respaldo de la sesion del avatar. Sin candado ni intervalo (ver respaldarAvatarSiCorresponde). */
export async function respaldar(
  db: BaseDatos,
  sesion: SesionRespaldo,
  deps: DependenciasAvatar,
): Promise<ResultadoRespaldo> {
  try {
    const avatar = await leerAvatarLocal(db);
    if (avatar === null || avatar.uuid_sesion !== sesion.uuid_sesion) return { tipo: 'sin_avatar' };
    if (avatar.desplazado) return { tipo: 'desplazado' };
    const codigo = await leerCodigoAvatar(deps.almacen, avatar.id_avatar);
    if (codigo === null) return { tipo: 'sin_avatar' };
    if (deps.urlBase === null) return { tipo: 'sin_conexion' };

    const respaldo = await exportarRespaldo(db, sesion, deps.ahora);
    // Sin version conocida (fila anterior a la 015) va sin version_base: el servidor acepta sin comparar.
    const cuerpo = {
      version_contenido: respaldo.version_contenido,
      respaldo,
      ...(avatar.version_respaldo !== null ? { version_base: avatar.version_respaldo } : {}),
    };
    if (bytesUtf8(JSON.stringify(respaldo)) > MAXIMO_BYTES_RESPALDO)
      return { tipo: 'demasiado_grande' };

    const r = await peticion(deps, 'PUT', '/api/v1/avatares/respaldo', cuerpo, codigo);
    if (r.tipo === 'fallo') return { tipo: 'sin_conexion' };
    if (r.estadoHttp === 200 || r.estadoHttp === 204) {
      const cuando = deps.ahora();
      // 200: el servidor informa la version nueva. 204 (servidor antiguo) o 200 sin version valida: la
      // version guardada no cambia (ese servidor no compara version_base).
      const version =
        r.estadoHttp === 200 && esObjeto(r.cuerpo)
          ? versionRespaldoDe(r.cuerpo.version_respaldo)
          : null;
      await marcarAvatarRespaldado(db, avatar.id_avatar, cuando, version);
      return { tipo: 'ok', respaldado_en: cuando };
    }
    if (r.estadoHttp === 409 && esRespaldoDesactualizado(r.cuerpo)) {
      await marcarAvatarDesplazado(db, avatar.id_avatar);
      return { tipo: 'desplazado' };
    }
    if (r.estadoHttp === 401) return { tipo: 'codigo_invalido' };
    if (r.estadoHttp === 413) return { tipo: 'demasiado_grande' };
    if (r.estadoHttp === 429) return { tipo: 'limite', esperaSegundos: esperaDe(r.retryAfter) };
    return { tipo: 'error' };
  } catch {
    return { tipo: 'error' };
  }
}

const enCurso = new WeakMap<BaseDatos, Promise<ResultadoRespaldo>>();
const ultimoIntento = new WeakMap<BaseDatos, number>();

/**
 * Respaldo silencioso: si la sesion tiene avatar y codigo, exporta y sube; actualiza respaldado_en.
 * - Candado por base: una llamada mientras otra corre recibe esa misma promesa (no se solapan envios).
 * - Como maximo un intento cada 30 s (contado desde el inicio del ultimo intento con red), salvo `forzar`
 *   («Respaldar ahora»). El intervalo vive en memoria: al reabrir la app se puede respaldar de inmediato.
 * Nunca lanza.
 */
export function respaldarAvatarSiCorresponde(
  db: BaseDatos,
  sesion: SesionRespaldo | null,
  deps: DependenciasAvatar,
  opciones: { forzar?: boolean } = {},
): Promise<ResultadoRespaldo> {
  if (sesion === null) return Promise.resolve({ tipo: 'sin_avatar' });
  const actual = enCurso.get(db);
  if (actual !== undefined) return actual;

  const tarea = (async (): Promise<ResultadoRespaldo> => {
    try {
      const avatar = await leerAvatarLocal(db);
      if (avatar === null || avatar.uuid_sesion !== sesion.uuid_sesion)
        return { tipo: 'sin_avatar' };
      // Desplazado: ni intervalo ni red (tampoco con `forzar`).
      if (avatar.desplazado) return { tipo: 'desplazado' };
      const ahora = Date.parse(deps.ahora());
      const previo = ultimoIntento.get(db);
      const intervalo = deps.intervaloRespaldoMs ?? INTERVALO_RESPALDO_MS;
      // Un reloj que retrocede (previo en el futuro) no frena.
      if (
        !opciones.forzar &&
        previo !== undefined &&
        ahora >= previo &&
        ahora - previo < intervalo
      ) {
        return { tipo: 'frenado', esperaMs: intervalo - (ahora - previo) };
      }
      if (deps.urlBase !== null && Number.isFinite(ahora)) ultimoIntento.set(db, ahora);
      return await respaldar(db, sesion, deps);
    } catch {
      return { tipo: 'error' };
    }
  })();
  enCurso.set(db, tarea);
  void tarea.finally(() => {
    if (enCurso.get(db) === tarea) enCurso.delete(db);
  });
  return tarea;
}

/** Solo para pruebas: olvida candados e intervalos de una base. */
export function reiniciarEstadoRespaldo(db: BaseDatos): void {
  enCurso.delete(db);
  ultimoIntento.delete(db);
}

/**
 * Respaldo automatico tras cada aviso de avance (visita, ronda, Gran Travesia). Si el aviso cae dentro
 * del intervalo de 30 s, programa UN intento al vencer el intervalo (el ultimo avance tambien se sube).
 * Nunca lanza ni retrasa la accion que lo aviso.
 */
export function crearRespaldoAutomatico(
  db: BaseDatos,
  obtenerSesion: () => SesionRespaldo | null,
  deps: DependenciasAvatar,
  alTerminar?: (resultado: ResultadoRespaldo) => void,
): { avisar: () => void; detener: () => void } {
  let detenido = false;
  let cancelarProgramado: (() => void) | null = null;

  const intentar = (): void => {
    if (detenido) return;
    void respaldarAvatarSiCorresponde(db, obtenerSesion(), deps).then((resultado) => {
      if (detenido) return;
      if (resultado.tipo === 'frenado' && cancelarProgramado === null) {
        cancelarProgramado = deps.programar(() => {
          cancelarProgramado = null;
          intentar();
        }, resultado.esperaMs);
      }
      try {
        alTerminar?.(resultado);
      } catch {
        // Informativo.
      }
    });
  };

  return {
    avisar: intentar,
    detener() {
      detenido = true;
      cancelarProgramado?.();
      cancelarProgramado = null;
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Recuperar e importar

/** Pide al servidor el avatar del codigo. No escribe nada en el telefono. */
export async function recuperar(
  codigoEscrito: string,
  deps: DependenciasAvatar,
): Promise<ResultadoRecuperar> {
  try {
    const codigo = normalizarCodigoRecuperacion(codigoEscrito);
    if (codigo === null) return { tipo: 'codigo_invalido' };
    const r = await peticion(deps, 'POST', '/api/v1/avatares/recuperar', { codigo }, null);
    if (r.tipo === 'fallo') return { tipo: 'sin_conexion' };
    if (r.estadoHttp === 404) return { tipo: 'no_encontrado' };
    if (r.estadoHttp === 429) return { tipo: 'limite', esperaSegundos: esperaDe(r.retryAfter) };
    if (r.estadoHttp === 400 || r.estadoHttp === 401 || r.estadoHttp === 422) {
      return { tipo: 'codigo_invalido' };
    }
    if (r.estadoHttp !== 200 || !esObjeto(r.cuerpo)) return { tipo: 'error' };
    const c = r.cuerpo;
    const idAvatar = idAvatarDe(c.id_avatar);
    if (idAvatar === null || !esIconoAvatar(c.icono) || typeof c.apodo !== 'string') {
      return { tipo: 'error' };
    }
    if (c.apodo.length === 0 || c.apodo.length > 60) return { tipo: 'error' };
    const respaldo =
      c.respaldo === null || c.respaldo === undefined ? null : validarRespaldo(c.respaldo);
    if (c.respaldo !== null && c.respaldo !== undefined && respaldo === null)
      return { tipo: 'error' };
    const version =
      typeof c.version_contenido === 'number' && Number.isSafeInteger(c.version_contenido)
        ? c.version_contenido
        : null;
    const actualizado =
      typeof c.actualizado_en === 'string' && Number.isFinite(Date.parse(c.actualizado_en))
        ? c.actualizado_en
        : null;
    return {
      tipo: 'ok',
      avatar: {
        id_avatar: idAvatar,
        apodo: c.apodo,
        icono: c.icono,
        version_contenido: version,
        respaldo,
        actualizado_en: actualizado,
        version_respaldo: versionRespaldoDe(c.version_respaldo),
        descripcion: describirRespaldo(respaldo),
        codigo,
      },
    };
  } catch {
    return { tipo: 'error' };
  }
}

/**
 * Tras «¿Este es tu pasaporte?» → Si: guarda el codigo y, en UNA transaccion, crea la sesion nueva,
 * importa el avance (sin eventos) y deja el avatar ligado a esa sesion con la version_respaldo recibida.
 * Exige que no haya sesion activa (se ofrece desde Bienvenida). Nunca lanza. Quien la llama debe respaldar
 * al tiro con `forzar` (ProveedorAvatar lo hace) para tomar el control del pasaporte: asi el telefono
 * anterior queda desplazado en su proximo intento.
 */
export async function importarAvatarRecuperado(
  db: BaseDatos,
  recuperado: AvatarRecuperado,
  deps: Pick<DependenciasAvatar, 'almacen'>,
  dependenciasDatos: Pick<Dependencias, 'generarUuid' | 'ahora'>,
): Promise<ResultadoImportarAvatar> {
  try {
    if ((await sesionActiva(db)) !== null) return { tipo: 'hay_sesion_activa' };
    await guardarCodigoAvatar(deps.almacen, recuperado.id_avatar, recuperado.codigo);
    const resultado = await importarRespaldo(db, recuperado.respaldo, dependenciasDatos, {
      avatar: {
        id_avatar: recuperado.id_avatar,
        apodo: recuperado.apodo,
        icono: recuperado.icono,
        respaldado_en: recuperado.actualizado_en,
        version_respaldo: recuperado.version_respaldo,
      },
    });
    if (resultado.estado !== 'importada') {
      // Si no se importo, el codigo recien guardado queda huerfano: se limpia ahora mismo.
      const fila = await leerAvatarLocal(db).catch(() => null);
      if (fila === null || fila.id_avatar !== recuperado.id_avatar)
        await borrarCodigoAvatar(deps.almacen);
      return { tipo: resultado.estado };
    }
    return {
      tipo: 'ok',
      sesion: resultado.sesion,
      importados: resultado.importados,
      omitidos: resultado.omitidos,
    };
  } catch {
    const fila = await leerAvatarLocal(db).catch(() => null);
    if (fila === null || fila.id_avatar !== recuperado.id_avatar)
      await borrarCodigoAvatar(deps.almacen);
    return { tipo: 'error' };
  }
}

// ---------------------------------------------------------------------------------------------
// Borrar

/**
 * «Borrar mi avatar de la nube»: DELETE en el servidor (avatar y respaldo) y, solo si respondio 204,
 * borra la fila local y el codigo. Sin conexion no borra nada. El avance de la visita en el telefono no
 * se toca (eso es HU14).
 */
export async function borrarAvatar(
  db: BaseDatos,
  deps: DependenciasAvatar,
): Promise<ResultadoBorrarAvatar> {
  try {
    const avatar = await leerAvatarLocal(db);
    if (avatar === null) return { tipo: 'sin_avatar' };
    const codigo = await leerCodigoAvatar(deps.almacen, avatar.id_avatar);
    if (codigo === null) return { tipo: 'codigo_invalido' };
    const r = await peticion(deps, 'DELETE', '/api/v1/avatares', undefined, codigo);
    if (r.tipo === 'fallo') return { tipo: 'sin_conexion' };
    if (r.estadoHttp === 401) return { tipo: 'codigo_invalido' };
    if (r.estadoHttp === 429) return { tipo: 'limite', esperaSegundos: esperaDe(r.retryAfter) };
    if (r.estadoHttp !== 204 && r.estadoHttp !== 200) return { tipo: 'error' };
    await borrarAvatarLocal(db);
    await borrarCodigoAvatar(deps.almacen);
    return { tipo: 'ok' };
  } catch {
    return { tipo: 'error' };
  }
}

/**
 * Olvida el avatar SOLO en este telefono (fila y codigo), sin llamar al servidor. Para cuando el servidor
 * ya no reconoce el codigo (401: se borro desde otro telefono) o el avatar quedo desplazado (409: otro
 * telefono lo tomo). Nunca lanza.
 */
export async function olvidarAvatarLocal(
  db: BaseDatos,
  deps: Pick<DependenciasAvatar, 'almacen'>,
): Promise<void> {
  try {
    await borrarAvatarLocal(db);
  } catch {
    // Se intenta igual limpiar el codigo.
  }
  await borrarCodigoAvatar(deps.almacen);
}
