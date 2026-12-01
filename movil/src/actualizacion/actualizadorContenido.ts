// Actualizacion del contenido desde el servicio central (etapa 5c; Informe 2, SP2.4; RN01).
//
// Flujo de buscarContenidoNuevo (todo dentro del candado de modulo por base, ver mas abajo):
//   1. Sin URL configurada -> error 'sin_configurar' (sin red). Si no se pidio ignorarIntervalo y
//      la ultima consulta terminada fue hace < 1 h -> sin_novedad 'consultado_hace_poco'.
//   2. GET version-vigente. 404 -> sin_novedad 'sin_publicacion'. Se vuelve a leer la version
//      instalada (comprobacion doble) y si numero <= instalado -> sin_novedad 'al_dia' (nunca se
//      descarga una version igual o menor).
//   3. Si es mayor: tamano declarado <= 80 MB (RNF12); descarga; bytes UTF-8 del texto recibido =
//      tamano_bytes; SHA-256 del texto EXACTO (sin re-serializar) = sha256; JSON; numero del
//      paquete = numero anunciado.
//   4. cargarContenido (el MISMO validador y la misma regla de recarga por version que el
//      contenido empaquetado): una transaccion; la sesion en curso sigue con su version y las
//      nuevas toman la mas alta (RN01). Se guarda la huella en version_recorrido.huella.
//      Idempotente: si la version ya esta (misma version, misma huella), la transaccion responde
//      'ya_instalada' sin escribir y aqui se devuelve sin_novedad 'al_dia'.
// Cualquier fallo (red, tiempo, servidor, tamano, huella, validacion, SQLite) deja la base como
// estaba y devuelve { estado: 'error', causa }. NUNCA lanza hacia la interfaz.
//
// Intervalo: solo una consulta que TERMINA (instalada, al_dia, sin_publicacion) guarda la hora y
// consume el intervalo. Un error no lo consume: se reintenta en la proxima apertura o vuelta a
// primer plano. Para no descargar una y otra vez un paquete que ya se comprobo invalido (la huella
// coincide, asi que el resultado es el mismo), se recuerda 'numero:sha256' y, en las consultas
// automaticas, se responde el error sin descargarlo; ignorarIntervalo tambien salta ese recuerdo.
//
// Privacidad: las peticiones no llevan token, uuid de sesion ni datos del visitante, por eso no
// requieren consentimiento (RN09 aplica al envio de datos del visitante, no a esta descarga).
import { cargarContenido } from '@/datos/cargaContenido';
import type { BaseDatos } from '@/datos/baseDatos';
import type { DependenciasActualizacion } from '@/datos/dependencias';
import {
  borrarAjuste,
  CLAVE_PAQUETE_DESCARTADO,
  CLAVE_ULTIMA_CONSULTA,
  guardarAjuste,
  leerAjuste,
  versionContenidoInstalada,
} from '@/datos/repoActualizacion';
import {
  bytesUtf8,
  clavePaquete,
  debeConsultar,
  INTERVALO_CONSULTA_MS,
  numeroDeclarado,
  TAMANO_MAXIMO_PAQUETE,
  type VersionPublicada,
} from '@/dominio/actualizacion';
import { validarContenido } from '@/dominio/contenido';
import { tamanoTotalImagenes } from '@/dominio/imagenes';

import {
  actualizarConfiguracionCentro,
  type ResultadoActualizacionCentro,
} from './actualizadorCentro';
import { consultarVersionVigente, descargarPaquete } from './clienteContenido';
import { descargarYVerificarImagenes, purgarImagenesSinUso } from './descargaImagenes';

export type CausaErrorActualizacion =
  /** No hay URL del servidor (EXPO_PUBLIC_URL_API): no se llama a la red. */
  | 'sin_configurar'
  | 'red'
  | 'tiempo'
  /** El servidor respondio con un estado inesperado (5xx, o 4xx distinto de 404 en la consulta). */
  | 'servidor'
  /** version-vigente respondio 200 sin la forma del contrato. */
  | 'respuesta_invalida'
  /** tamano_bytes declarado supera 80 MB (RNF12): no se descarga. */
  | 'paquete_demasiado_grande'
  /** Los bytes recibidos no coinciden con tamano_bytes (descarga incompleta o alterada). */
  | 'tamano_incorrecto'
  /** El SHA-256 del texto recibido no coincide con el anunciado. */
  | 'huella_incorrecta'
  /** El paquete declara un version.numero distinto del anunciado. */
  | 'version_distinta'
  /** El paquete no es JSON o no pasa la validacion del contenido (ver `errores`). */
  | 'contenido_invalido'
  /** Fallo de SQLite: la transaccion se revirtio y queda la version anterior. */
  | 'almacenamiento'
  /** Fallo inesperado (p. ej. del calculo de la huella). */
  | 'interno';

export type ResultadoActualizacion =
  | {
      estado: 'instalada';
      numero: number;
      /** Version mas alta instalada antes (null si no habia contenido). */
      numero_anterior: number | null;
      /** Numeros anteriores que se conservan porque alguna sesion los usa (RN01). */
      conservadas: number[];
    }
  | {
      estado: 'sin_novedad';
      motivo: 'al_dia' | 'sin_publicacion' | 'consultado_hace_poco';
      /** Version mas alta instalada (la que usan las sesiones nuevas). */
      numero_instalado: number | null;
    }
  | {
      estado: 'error';
      causa: CausaErrorActualizacion;
      /** Solo con 'contenido_invalido': errores del validador. */
      errores?: string[];
      /** Solo con 'servidor': estado HTTP recibido. */
      estado_http?: number;
    };

export interface OpcionesBusqueda {
  /** true = consultar aunque no haya pasado 1 h (boton de la interfaz). */
  ignorarIntervalo?: boolean;
}

const error = (
  causa: CausaErrorActualizacion,
  extra: { errores?: string[]; estado_http?: number } = {},
): ResultadoActualizacion => ({ estado: 'error', causa, ...extra });

/** Guarda la hora de la consulta terminada; si falla, no cambia el resultado (solo es un freno). */
async function registrarConsulta(db: BaseDatos, instante: string): Promise<void> {
  try {
    await guardarAjuste(db, CLAVE_ULTIMA_CONSULTA, instante);
  } catch {
    // Sin la hora guardada se volvera a consultar antes; no se pierde nada.
  }
}

async function recordarDescartado(db: BaseDatos, version: VersionPublicada): Promise<void> {
  try {
    await guardarAjuste(db, CLAVE_PAQUETE_DESCARTADO, clavePaquete(version));
  } catch {
    // Sin el recuerdo solo se volvera a descargar; no afecta la base.
  }
}

async function nucleo(
  db: BaseDatos,
  deps: DependenciasActualizacion,
  opciones: OpcionesBusqueda,
): Promise<ResultadoActualizacion> {
  const instante = deps.ahora();
  const urlBase = deps.urlBase;
  if (urlBase === null) return error('sin_configurar');
  const ignorar = opciones.ignorarIntervalo === true;

  let instalado: number | null;
  try {
    if (!ignorar) {
      const ultima = await leerAjuste(db, CLAVE_ULTIMA_CONSULTA);
      if (!debeConsultar(ultima, instante, deps.intervaloMs ?? INTERVALO_CONSULTA_MS)) {
        return {
          estado: 'sin_novedad',
          motivo: 'consultado_hace_poco',
          numero_instalado: await versionContenidoInstalada(db),
        };
      }
    }
    instalado = await versionContenidoInstalada(db);
  } catch {
    return error('almacenamiento');
  }

  const cfg = { ...deps, urlBase };
  const consulta = await consultarVersionVigente(cfg);
  switch (consulta.tipo) {
    case 'fallo':
      return error(consulta.causa);
    case 'servidor':
      return error('servidor', { estado_http: consulta.estadoHttp });
    case 'respuesta_invalida':
      return error('respuesta_invalida');
    case 'sin_publicacion':
      await registrarConsulta(db, instante);
      return { estado: 'sin_novedad', motivo: 'sin_publicacion', numero_instalado: instalado };
    case 'ok':
      break;
  }
  const publicada = consulta.version;
  // Comprobacion doble (dentro del candado, tras la espera de red): si otro camino instalo una
  // version mientras se consultaba (el arranque con el JSON empaquetado, o un modulo reevaluado
  // por Fast Refresh, que tiene otro candado), no se descarga lo que ya esta instalado.
  try {
    instalado = await versionContenidoInstalada(db);
  } catch {
    return error('almacenamiento');
  }
  if (instalado !== null && publicada.numero <= instalado) {
    await registrarConsulta(db, instante);
    return { estado: 'sin_novedad', motivo: 'al_dia', numero_instalado: instalado };
  }
  if (publicada.tamano_bytes > TAMANO_MAXIMO_PAQUETE) return error('paquete_demasiado_grande');

  if (!ignorar) {
    let descartado: string | null = null;
    try {
      descartado = await leerAjuste(db, CLAVE_PAQUETE_DESCARTADO);
    } catch {
      // Sin el recuerdo se descarga de nuevo.
    }
    if (descartado === clavePaquete(publicada)) {
      return error('contenido_invalido', {
        errores: [
          `El paquete de la version ${publicada.numero} ya se reviso y no es valido; se espera otra publicacion`,
        ],
      });
    }
  }

  const descarga = await descargarPaquete(cfg, publicada.numero);
  if (descarga.tipo === 'fallo') return error(descarga.causa);
  if (descarga.tipo === 'servidor') return error('servidor', { estado_http: descarga.estadoHttp });
  const texto = descarga.texto;

  if (bytesUtf8(texto) !== publicada.tamano_bytes) return error('tamano_incorrecto');
  let huella: string;
  try {
    huella = (await deps.sha256Hex(texto)).toLowerCase();
  } catch {
    return error('interno');
  }
  if (huella !== publicada.sha256) return error('huella_incorrecta');

  // Desde aqui el texto es exactamente el publicado: un rechazo se repetiria igual (se recuerda).
  let datos: unknown;
  try {
    datos = JSON.parse(texto);
  } catch {
    await recordarDescartado(db, publicada);
    return error('contenido_invalido', { errores: ['El paquete no es JSON valido'] });
  }
  const declarado = numeroDeclarado(datos);
  if (declarado !== null && declarado !== publicada.numero) {
    await recordarDescartado(db, publicada);
    return error('version_distinta');
  }

  // Validacion previa antes de descargar imagenes: un paquete invalido no toca red ni disco.
  const validacion = validarContenido(datos);
  if (!validacion.valido) {
    await recordarDescartado(db, publicada);
    return error('contenido_invalido', { errores: validacion.errores });
  }
  const imagenes = validacion.contenido.imagenes ?? [];
  if (publicada.tamano_bytes + tamanoTotalImagenes(imagenes) > TAMANO_MAXIMO_PAQUETE) {
    return error('paquete_demasiado_grande');
  }
  if (imagenes.length > 0) {
    if (deps.almacenImagenes === undefined) {
      return error('almacenamiento');
    }
    const prep = await descargarYVerificarImagenes(
      imagenes,
      urlBase,
      deps.almacenImagenes,
      deps.tiempoMaximoDescargaMs,
    );
    if (prep.tipo === 'error') {
      return prep.causa === 'servidor'
        ? error('servidor', { estado_http: prep.estadoHttp })
        : error(prep.causa);
    }
  }

  let carga: Awaited<ReturnType<typeof cargarContenido>>;
  try {
    carga = await cargarContenido(db, datos, { ahora: deps.ahora }, { huella });
  } catch {
    if (deps.almacenImagenes !== undefined) {
      await purgarImagenesSinUso(db, deps.almacenImagenes).catch(() => undefined);
    }
    return error('almacenamiento');
  }
  switch (carga.estado) {
    case 'instalada':
      if (deps.almacenImagenes !== undefined) {
        await purgarImagenesSinUso(db, deps.almacenImagenes).catch(() => undefined);
      }
      await registrarConsulta(db, instante);
      try {
        await borrarAjuste(db, CLAVE_PAQUETE_DESCARTADO);
      } catch {
        // Recuerdo de otro paquete: inofensivo.
      }
      return {
        estado: 'instalada',
        numero: carga.numero,
        numero_anterior: instalado,
        conservadas: carga.conservadas,
      };
    case 'ya_instalada':
      await registrarConsulta(db, instante);
      return { estado: 'sin_novedad', motivo: 'al_dia', numero_instalado: carga.numero };
    case 'descartada':
      if (carga.motivo === 'version_anterior') {
        await registrarConsulta(db, instante);
        return { estado: 'sin_novedad', motivo: 'al_dia', numero_instalado: carga.numero };
      }
      await recordarDescartado(db, publicada);
      return error('contenido_invalido', { errores: carga.errores });
    case 'invalido':
      await recordarDescartado(db, publicada);
      return error('contenido_invalido', { errores: carga.errores });
  }
}

// Candado de MODULO, una entrada por base abierta (no por instancia del actualizador).
// Antes era una variable dentro de crearActualizadorContenido: cada montaje del proveedor creaba
// su propio candado, asi el doble montaje de desarrollo (StrictMode) o dos proveedores sobre la
// misma base descargaban dos veces (la segunda terminaba en 'ya_instalada'). Ahora cualquier
// llamada sobre la misma BaseDatos, venga de donde venga, se une a la busqueda en curso y recibe
// el MISMO objeto resultado. Clave = la base: tras reiniciarla (otra conexion) no se mezcla con
// una busqueda sobre la base cerrada. WeakMap: no retiene bases cerradas.
// Limite conocido: una recarga completa de Metro reinicia el proceso JS (no hay busqueda vieja
// viva); Fast Refresh de ESTE archivo crea otro mapa: lo cubren la comprobacion doble de `nucleo`
// y la transaccion de cargarContenido ('ya_instalada'), que nunca instala dos veces.
const busquedasEnCurso = new WeakMap<BaseDatos, Promise<ResultadoActualizacion>>();

async function buscarSinCandado(
  db: BaseDatos,
  deps: DependenciasActualizacion,
  opciones: OpcionesBusqueda,
): Promise<ResultadoActualizacion> {
  let resultado: ResultadoActualizacion;
  try {
    resultado = await nucleo(db, deps, opciones);
  } catch {
    resultado = error('interno');
  }
  // HU20: solo en modo equipo del centro acompana el ciclo de actualizacion con la consulta
  // independiente de /api/v1/configuracion-centro (ETag/304). Sin la bandera nunca llama a la red.
  if (deps.modoEquipoCentro === true) {
    await actualizarConfiguracionCentro(db, deps, opciones);
  }
  return resultado;
}

/**
 * Busca e instala una version de contenido mas reciente (ver encabezado). Nunca lanza.
 * Una sola busqueda a la vez por base: si ya hay una en curso, devuelve esa misma promesa (sin
 * otra consulta ni descarga). El intervalo y la version instalada se leen DENTRO de la seccion
 * critica, y la hora de la consulta se guarda antes de soltarla: una llamada secuencial inmediata
 * ve el estado ya instalado y no vuelve a descargar.
 */
export function buscarContenidoNuevo(
  db: BaseDatos,
  deps: DependenciasActualizacion,
  opciones: OpcionesBusqueda = {},
): Promise<ResultadoActualizacion> {
  const enCurso = busquedasEnCurso.get(db);
  if (enCurso !== undefined) {
    // Un pedido manual que llega mientras corre uno automatico frenado por el intervalo no debe
    // quedarse con «consultado hace poco»: al terminar, consulta de verdad (otra vez con candado).
    if (opciones.ignorarIntervalo !== true) return enCurso;
    return enCurso.then((previo) =>
      previo.estado === 'sin_novedad' && previo.motivo === 'consultado_hace_poco'
        ? buscarContenidoNuevo(db, deps, opciones)
        : previo,
    );
  }
  // El candado se toma de forma SINCRONA (sin await entre get y set): dos llamadas en el mismo
  // tick no pueden pasar ambas. `finally` lo suelta antes de que los llamadores reciban el valor.
  const busqueda = buscarSinCandado(db, deps, opciones).finally(() => {
    if (busquedasEnCurso.get(db) === busqueda) busquedasEnCurso.delete(db);
  });
  busquedasEnCurso.set(db, busqueda);
  return busqueda;
}

export interface ActualizadorContenido {
  /** true solo en equipos del centro (EXPO_PUBLIC_MODO_EQUIPO_CENTRO === '1'). */
  modoEquipoCentro: boolean;
  /** Si ya hay una busqueda en curso sobre la misma base, devuelve esa misma (no duplica descargas). */
  buscarContenidoNuevo(opciones?: OpcionesBusqueda): Promise<ResultadoActualizacion>;
  /** Consulta bajo demanda `/api/v1/configuracion-centro` (solo en modo equipo del centro). */
  actualizarConfiguracionCentro(opciones?: OpcionesBusqueda): Promise<ResultadoActualizacionCentro>;
}

/** Atajo con la base y las dependencias fijas. El candado es del modulo (compartido por base). */
export function crearActualizadorContenido(
  db: BaseDatos,
  deps: DependenciasActualizacion,
): ActualizadorContenido {
  return {
    modoEquipoCentro: deps.modoEquipoCentro === true,
    buscarContenidoNuevo: (opciones: OpcionesBusqueda = {}) =>
      buscarContenidoNuevo(db, deps, opciones),
    actualizarConfiguracionCentro: (opciones: OpcionesBusqueda = {}) =>
      actualizarConfiguracionCentro(db, deps, opciones),
  };
}
