// SOLO PRUEBAS: fetch falso que imita el contrato del servicio central (api/openapi.json) y un
// reloj manual para los temporizadores (espera creciente, debounce, tiempo maximo).
import type { FuncionFetch, RespuestaHttp } from '@/datos/dependencias';

export interface Llamada {
  ruta: string;
  cabeceras: Record<string, string>;
  cuerpo: any;
}

/** Respuesta forzada para la siguiente llamada: HTTP, red caida, o sin respuesta (cuelga). */
export type Forzada =
  | { estadoHttp: number; cuerpo?: unknown; cuerpoIlegible?: boolean }
  | 'red'
  | 'colgar'
  /** Responde normalmente (para forzar solo una llamada posterior). */
  | 'normal'
  /** Procesa la peticion normalmente pero la respuesta se pierde (falla la red al volver). */
  | 'perder_respuesta';

export interface ServidorFalso {
  fetch: FuncionFetch;
  llamadas: Llamada[];
  /** uuid_sesion -> token registrado. */
  sesiones: Map<string, string>;
  /** uuid_evento -> resultado guardado (como evento_sincronizacion del servidor). */
  eventos: Map<
    string,
    { uuid_sesion: string; estado: 'aceptado' | 'rechazado'; motivo: string | null }
  >;
  /** Respuestas forzadas en cola (se consumen una por llamada). */
  forzar(...respuestas: Forzada[]): void;
  /** Motivo de rechazo para un evento nuevo (null = se acepta). */
  rechazar: (evento: any) => string | null;
  llamadasA(ruta: 'sesiones' | 'eventos'): Llamada[];
}

const respuesta = (estadoHttp: number, cuerpo: unknown, ilegible = false): RespuestaHttp => ({
  status: estadoHttp,
  json: async () => {
    if (ilegible) throw new SyntaxError('Unexpected token < in JSON');
    return cuerpo;
  },
});

export function crearServidorFalso(): ServidorFalso {
  const llamadas: Llamada[] = [];
  const sesiones = new Map<string, string>();
  const eventos: ServidorFalso['eventos'] = new Map();
  const forzadas: Forzada[] = [];

  function procesar(ruta: string, cabeceras: Record<string, string>, cuerpo: any): RespuestaHttp {
    if (ruta === '/api/v1/sesiones') {
      const previo = sesiones.get(cuerpo.uuid_sesion);
      const base = {
        uuid_sesion: cuerpo.uuid_sesion,
        numero_version: cuerpo.numero_version,
        plataforma: cuerpo.plataforma,
        version_app: cuerpo.version_app,
        version_aviso: cuerpo.version_aviso,
      };
      if (previo === undefined) {
        sesiones.set(cuerpo.uuid_sesion, cuerpo.token);
        return respuesta(201, { ...base, nueva: true });
      }
      if (previo === cuerpo.token) return respuesta(200, { ...base, nueva: false });
      return respuesta(409, {
        detalle: 'La sesión ya está registrada con otra credencial.',
        errores: null,
      });
    }
    if (ruta === '/api/v1/eventos') {
      const token = (cabeceras.Authorization ?? '').replace(/^Bearer /, '');
      const uuidSesion = [...sesiones].find(([, t]) => t === token)?.[0];
      if (uuidSesion === undefined) {
        return respuesta(401, { detalle: 'Credencial ausente o inválida.', errores: null });
      }
      const lote: any[] = cuerpo.eventos;
      if (lote.length > 200) {
        return respuesta(413, {
          detalle: 'El lote supera el máximo de 200 eventos.',
          errores: null,
        });
      }
      const aceptados: string[] = [];
      const rechazados: { uuid: string; motivo: string }[] = [];
      for (const evento of lote) {
        let guardado = eventos.get(evento.uuid_evento);
        if (guardado === undefined) {
          const motivo = servidor.rechazar(evento);
          guardado = {
            uuid_sesion: evento.uuid_sesion,
            estado: motivo === null ? 'aceptado' : 'rechazado',
            motivo,
          };
          eventos.set(evento.uuid_evento, guardado); // ON CONFLICT DO NOTHING
        }
        if (guardado.estado === 'aceptado') aceptados.push(evento.uuid_evento);
        else rechazados.push({ uuid: evento.uuid_evento, motivo: guardado.motivo ?? '' });
      }
      return respuesta(200, { aceptados, rechazados });
    }
    return respuesta(404, { detalle: 'No encontrado.', errores: null });
  }

  const servidor: ServidorFalso = {
    llamadas,
    sesiones,
    eventos,
    rechazar: () => null,
    forzar: (...respuestas) => {
      forzadas.push(...respuestas);
    },
    llamadasA: (ruta) => llamadas.filter((l) => l.ruta === `/api/v1/${ruta}`),
    fetch: async (url, opciones) => {
      const ruta = new URL(url).pathname;
      const cuerpo = opciones.body === undefined ? null : JSON.parse(opciones.body);
      llamadas.push({ ruta, cabeceras: { ...opciones.headers }, cuerpo });
      const forzada = forzadas.shift();
      if (forzada === 'red') {
        // Un error de red que, a proposito, describe la peticion con su cabecera: el cliente
        // nunca debe propagarlo.
        throw new TypeError(`Network request failed: ${JSON.stringify(opciones.headers)}`);
      }
      if (forzada === 'colgar') {
        return new Promise<RespuestaHttp>((_resolver, rechazar) => {
          opciones.signal?.addEventListener('abort', () =>
            rechazar(new Error(`Aborted ${JSON.stringify(opciones.headers)}`)),
          );
        });
      }
      if (forzada === 'perder_respuesta') {
        procesar(ruta, opciones.headers, cuerpo);
        throw new TypeError('Network request failed');
      }
      if (forzada !== undefined && forzada !== 'normal') {
        return respuesta(forzada.estadoHttp, forzada.cuerpo ?? null, forzada.cuerpoIlegible);
      }
      return procesar(ruta, opciones.headers, cuerpo);
    },
  };
  return servidor;
}

export interface Tarea {
  ms: number;
  ejecutar: () => void;
}

/** Reloj manual: `programar` guarda la tarea; la prueba decide cuando ejecutarla. */
export function crearRelojFalso() {
  const tareas = new Set<Tarea>();
  return {
    programar: (ejecutar: () => void, ms: number) => {
      const tarea = { ms, ejecutar };
      tareas.add(tarea);
      return () => {
        tareas.delete(tarea);
      };
    },
    /** Tareas pendientes con esa espera (p. ej. 5000 para el primer reintento). */
    pendientes: (ms?: number) => [...tareas].filter((t) => ms === undefined || t.ms === ms),
    /** Ejecuta (y quita) la primera tarea pendiente con esa espera. */
    ejecutar(ms: number) {
      const tarea = [...tareas].find((t) => t.ms === ms);
      if (tarea === undefined) throw new Error(`No hay tarea programada a ${ms} ms`);
      tareas.delete(tarea);
      tarea.ejecutar();
    },
  };
}
