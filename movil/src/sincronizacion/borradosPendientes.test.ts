import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { generarToken, claveToken, crearAlmacenTokensMemoria } from './token';
import {
  crearRastreadorTransportes,
  crearSincronizador,
  ESPERA_TRAS_ABORTO_MS,
  ESPERA_TRAS_EVENTO_MS,
} from './sincronizador';
import type { BaseDatos } from '@/datos/baseDatos';
import { cargarContenido } from '@/datos/cargaContenido';
import type { DependenciasSincronizacion, RespuestaHttp } from '@/datos/dependencias';
import { aplicarMigraciones, prepararBaseDatos } from '@/datos/migraciones/aplicarMigraciones';
import { MIGRACIONES } from '@/datos/migraciones/migraciones.generado';
import { abrirConexionNode } from '@/datos/pruebas/conexionNode';
import {
  crearBaseDePrueba,
  dependenciasDePrueba,
  leerContenidoPrueba,
  type BaseDePrueba,
} from '@/datos/pruebas/utilidades';
import {
  borrarVisitaLocal,
  borradosPendientes,
  leerAvisoBorrado,
  leerRegistroPorBorrar,
} from '@/datos/repoBorrado';
import { guardarConsentimiento, iniciarSesion, sesionActiva } from '@/datos/repoSesion';
import { marcarSesionRegistrada, resumenCola } from '@/datos/repoSincronizacion';
import { registrarVisita } from '@/datos/repoVisitas';

describe('HU14 · eliminación central y limpieza recuperable', () => {
  let base: BaseDePrueba;
  let uuid: string;
  let clave: string;
  let deps: DependenciasSincronizacion;
  let fetch: jest.MockedFunction<DependenciasSincronizacion['fetch']>;
  const depsDatos = dependenciasDePrueba();
  const token = generarToken((cantidad) => new Uint8Array(cantidad));
  const respuesta = (status: number, cuerpo: unknown = null) => ({
    status,
    json: async () => cuerpo,
  });

  function usarRelojFijo() {
    let instante = Date.parse('2026-11-27T14:00:00.000Z');
    deps.ahora = () => new Date(instante).toISOString();
    return (ms: number) => {
      instante += ms;
    };
  }

  function vencerTemporizador(ms: number) {
    const llamada = jest.mocked(deps.programar).mock.calls.findLast(([, demora]) => demora === ms);
    expect(llamada).toBeDefined();
    llamada?.[0]();
  }

  /** Cada temporizador devuelve su propio cancelador observable. */
  function usarCanceladores() {
    deps.programar = jest.fn(() => jest.fn());
  }

  function cancelador(ms: number): jest.Mock {
    const { calls, results } = jest.mocked(deps.programar).mock;
    const indice = calls.findLastIndex(([, demora]) => demora === ms);
    expect(indice).toBeGreaterThanOrEqual(0);
    return results[indice]?.value as jest.Mock;
  }

  async function vaciarCola() {
    for (let vuelta = 0; vuelta < 20; vuelta += 1) {
      await new Promise((resolver) => setImmediate(resolver));
    }
  }

  function diferido<T = void>() {
    let resolver: (valor: T) => void = () => undefined;
    const promesa = new Promise<T>((r) => {
      resolver = r;
    });
    return { promesa, resolver: (valor: T) => resolver(valor) };
  }

  /** Reloj y temporizadores simulados: cada tarea corre solo cuando el reloj llega a su vencimiento. */
  function usarPlanificador() {
    const avanzarReloj = usarRelojFijo();
    let transcurrido = 0;
    const tareas: { vence: number; tarea: () => void; activa: boolean }[] = [];
    deps.programar = jest.fn((tarea: () => void, ms: number) => {
      const registro = { vence: transcurrido + ms, tarea, activa: true };
      tareas.push(registro);
      return () => {
        registro.activa = false;
      };
    });
    return async (ms: number) => {
      const limite = transcurrido + ms;
      for (;;) {
        const siguiente = tareas
          .filter((t) => t.activa && t.vence <= limite)
          .sort((a, b) => a.vence - b.vence)
          .at(0);
        if (siguiente === undefined) break;
        avanzarReloj(siguiente.vence - transcurrido);
        transcurrido = siguiente.vence;
        siguiente.activa = false;
        siguiente.tarea();
        await vaciarCola();
      }
      avanzarReloj(limite - transcurrido);
      transcurrido = limite;
    };
  }

  /** Segunda visita registrada, con credencial propia, borrada después de la primera. */
  async function prepararSegundoBorrado() {
    const uuidB = (await iniciarSesion(base.db, depsDatos)).sesion.uuid_sesion;
    const claveB = claveToken(uuidB);
    await marcarSesionRegistrada(base.db, uuidB, deps.ahora());
    await deps.almacenTokens.guardar(
      claveB,
      generarToken((cantidad) => new Uint8Array(cantidad).fill(7)),
    );
    await borrarVisitaLocal(base.db, uuidB);
    return { uuidB, claveB };
  }

  const limitado = (segundos: string) => ({
    ...respuesta(429),
    headers: { get: (nombre: string) => (nombre === 'Retry-After' ? segundos : null) },
  });

  async function prepararEnvio() {
    await guardarConsentimiento(base.db, uuid, 'aceptado');
    await registrarVisita(base.db, { entrada: '1', metodo: 'manual' }, depsDatos);
  }

  beforeEach(async () => {
    base = await crearBaseDePrueba();
    await cargarContenido(base.db, leerContenidoPrueba(), depsDatos);
    uuid = (await iniciarSesion(base.db, depsDatos)).sesion.uuid_sesion;
    clave = claveToken(uuid);
    fetch = jest.fn().mockResolvedValue(respuesta(204));
    deps = {
      fetch,
      ahora: depsDatos.ahora,
      almacenTokens: crearAlmacenTokensMemoria(),
      bytesAleatorios: (cantidad) => new Uint8Array(cantidad),
      programar: jest.fn(() => () => undefined),
      plataforma: 'android',
      versionApp: '0.5.0',
      urlBase: 'https://pasaporte.prueba',
    };
  });
  afterEach(() => base.limpiar());

  it('no hace peticiones para una visita exclusivamente local', async () => {
    await borrarVisitaLocal(base.db, uuid);
    await crearSincronizador(base.db, deps).sincronizar('apertura');
    expect(fetch).not.toHaveBeenCalled();
    expect(await borradosPendientes(base.db)).toEqual([]);
    expect(await leerAvisoBorrado(base.db)).toBeNull();
  });

  it('repite el DELETE tras perder un 204 y reabrir sin sesión activa ni consentimiento', async () => {
    const { db } = base;
    await guardarConsentimiento(db, uuid, 'rechazado');
    await marcarSesionRegistrada(db, uuid, deps.ahora());
    await deps.almacenTokens.guardar(clave, token);
    await borrarVisitaLocal(db, uuid);
    fetch.mockRejectedValueOnce(new Error('Se perdió la respuesta 204'));
    const anterior = crearSincronizador(db, deps);
    await anterior.sincronizar('apertura');
    anterior.detener();
    expect(await leerAvisoBorrado(db)).toBe('pendiente');
    expect(await deps.almacenTokens.leer(clave)).toBe(token);
    await db.cerrar();

    const reabierta = await base.reabrir();
    await crearSincronizador(reabierta, deps).sincronizar('primer_plano');
    expect(await sesionActiva(reabierta)).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(2);
    for (const [url, opciones] of fetch.mock.calls) {
      expect(url).toBe(`https://pasaporte.prueba/api/v1/sesiones/${uuid}`);
      expect(opciones.method).toBe('DELETE');
      expect(opciones.headers.Authorization).toBe(`Bearer ${token}`);
      expect(opciones.body).toBeUndefined();
    }
    expect(await leerAvisoBorrado(reabierta)).toBe('confirmado');
    expect(await deps.almacenTokens.leer(clave)).toBeNull();
  });

  it.each(['almacen', 'sqlite'])(
    'reanuda después del 204 si se interrumpe la limpieza en %s',
    async (punto) => {
      const { db } = base;
      await marcarSesionRegistrada(db, uuid, deps.ahora());
      await deps.almacenTokens.guardar(clave, token);
      await borrarVisitaLocal(db, uuid);
      if (punto === 'almacen') {
        jest.spyOn(deps.almacenTokens, 'borrar').mockRejectedValueOnce(new Error('Bloqueado'));
      } else {
        base.fallo.patron = /DELETE FROM borrado_pendiente/;
      }
      const sincronizador = crearSincronizador(db, deps);
      await sincronizador.sincronizar('apertura');
      expect(await borradosPendientes(db)).toEqual([
        { uuid_sesion: uuid, evidencia_envio: 1, fase: 'limpiar' },
      ]);
      expect(await leerAvisoBorrado(db)).toBe('confirmado');
      sincronizador.detener();
      await db.cerrar();
      base.fallo.patron = null;

      const reabierta = await base.reabrir();
      await crearSincronizador(reabierta, deps).sincronizar('apertura');
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(await borradosPendientes(reabierta)).toEqual([]);
      expect(await deps.almacenTokens.leer(clave)).toBeNull();
    },
  );

  it('informa un fallo cuando una visita registrada perdió su credencial', async () => {
    await marcarSesionRegistrada(base.db, uuid, deps.ahora());
    await borrarVisitaLocal(base.db, uuid);
    await crearSincronizador(base.db, deps).sincronizar('apertura');
    expect(fetch).not.toHaveBeenCalled();
    expect(await leerAvisoBorrado(base.db)).toBe('fallido');
  });

  it('reconoce la evidencia de un lote después de que un 401 desmarca el registro', async () => {
    await registrarVisita(base.db, { entrada: '1', metodo: 'manual' }, depsDatos);
    await base.db.ejecutar('UPDATE evento SET intentos = 1 WHERE uuid_sesion = ?', [uuid]);
    await borrarVisitaLocal(base.db, uuid);
    await crearSincronizador(base.db, deps).sincronizar('apertura');
    expect(fetch).not.toHaveBeenCalled();
    expect(await leerAvisoBorrado(base.db)).toBe('fallido');
  });

  it('programa el reintento de un 429 según Retry-After', async () => {
    await deps.almacenTokens.guardar(clave, token);
    await borrarVisitaLocal(base.db, uuid);
    fetch.mockResolvedValueOnce({ ...respuesta(429), headers: { get: () => '60' } });
    const sincronizador = crearSincronizador(base.db, deps);
    await sincronizador.sincronizar('primer_plano');
    expect(deps.programar).toHaveBeenLastCalledWith(expect.any(Function), 60_000);
    expect(await leerAvisoBorrado(base.db)).toBe('pendiente');
    expect(await deps.almacenTokens.leer(clave)).toBe(token);
    sincronizador.detener();
  });

  it.each(['antes', 'después'])(
    'reconfirma tras reabrir si el registro llegó %s del primer DELETE',
    async (orden) => {
      const avanzar = usarRelojFijo();
      await prepararEnvio();
      const servidor = new Set<string>();
      let despachoPersistido: unknown;
      fetch.mockImplementation(async (_url, opciones) => {
        if (opciones.method === 'POST') {
          despachoPersistido = await base.db.primero(
            'SELECT uuid_sesion FROM registro_sesion_despachado WHERE uuid_sesion = ?',
            [uuid],
          );
          if (orden === 'antes') servidor.add(uuid);
          throw new Error('Se perdió la respuesta del registro');
        }
        servidor.delete(uuid);
        return respuesta(204);
      });
      const anterior = crearSincronizador(base.db, deps);
      await anterior.sincronizar('apertura');
      expect(despachoPersistido).toEqual({ uuid_sesion: uuid });
      await borrarVisitaLocal(base.db, uuid);
      await anterior.sincronizar('primer_plano');
      expect(await borradosPendientes(base.db)).toEqual([
        { uuid_sesion: uuid, evidencia_envio: 1, fase: 'reconfirmar' },
      ]);
      expect(await leerRegistroPorBorrar(base.db, uuid)).toMatchObject({
        registrada_en: null,
        reconfirmar_en: '2026-11-27T14:05:00.000Z',
      });
      expect(await deps.almacenTokens.leer(clave)).toBe(token);
      expect(await leerAvisoBorrado(base.db)).toBe('pendiente');
      anterior.detener();
      await base.db.cerrar();
      if (orden === 'después') servidor.add(uuid);

      const reabierta = await base.reabrir();
      const nuevo = crearSincronizador(reabierta, deps);
      avanzar(299_999);
      await nuevo.sincronizar('apertura');
      expect(fetch).toHaveBeenCalledTimes(2);
      expect(await deps.almacenTokens.leer(clave)).toBe(token);
      avanzar(1);
      await nuevo.sincronizar('primer_plano');
      expect(fetch).toHaveBeenCalledTimes(3);
      expect(servidor.has(uuid)).toBe(false);
      expect(await leerAvisoBorrado(reabierta)).toBe('confirmado');
      expect(await borradosPendientes(reabierta)).toEqual([]);
      expect(await deps.almacenTokens.leer(clave)).toBeNull();
      nuevo.detener();
    },
  );

  it('conserva la gestión visible si falla la lectura de una credencial posiblemente despachada', async () => {
    await prepararEnvio();
    fetch.mockRejectedValueOnce(new Error('Se perdió la respuesta del registro'));
    const sincronizador = crearSincronizador(base.db, deps);
    await sincronizador.sincronizar('apertura');
    const leer = jest.spyOn(deps.almacenTokens, 'leer');
    leer.mockRejectedValueOnce(new Error('Almacén inaccesible'));
    leer.mockResolvedValueOnce(null);
    await borrarVisitaLocal(base.db, uuid);
    await sincronizador.sincronizar('primer_plano');
    expect(await borradosPendientes(base.db)).toEqual([
      { uuid_sesion: uuid, evidencia_envio: 1, fase: 'pendiente' },
    ]);
    expect(await leerAvisoBorrado(base.db)).toBe('pendiente');
    expect(fetch).toHaveBeenCalledTimes(1);

    await sincronizador.sincronizar('reintento');
    expect(await leerAvisoBorrado(base.db)).toBe('fallido');
    expect(await borradosPendientes(base.db)).toEqual([]);
    expect(fetch).toHaveBeenCalledTimes(1);
    sincronizador.detener();
  });

  it.each(['/api/v1/sesiones', '/api/v1/eventos'])(
    'espera el POST en curso a %s y no vuelve a registrar la visita',
    async (ruta) => {
      const { db } = base;
      const subidas: string[] = [];
      let liberar: (r: RespuestaHttp) => void = () => undefined;
      let avisar: () => void = () => undefined;
      const inicio = new Promise<void>((resolver) => {
        avisar = resolver;
      });
      const post = new Promise<RespuestaHttp>((resolver) => {
        liberar = resolver;
      });
      fetch.mockImplementation(async (url, opciones) => {
        subidas.push(opciones.method);
        if (opciones.method === 'POST' && url.endsWith(ruta)) {
          avisar();
          return post;
        }
        return respuesta(opciones.method === 'DELETE' ? 204 : 201);
      });
      await guardarConsentimiento(db, uuid, 'aceptado');
      await registrarVisita(db, { entrada: '1', metodo: 'manual' }, depsDatos);
      const sincronizador = crearSincronizador(db, deps);
      const envio = sincronizador.sincronizar('apertura');
      await inicio;
      expect(await sincronizador.borrarVisita(uuid)).toBe(true);
      expect(await sesionActiva(db)).toBeNull();
      expect(subidas).not.toContain('DELETE');
      liberar(respuesta(201));
      await envio;
      await sincronizador.sincronizar('primer_plano');
      expect(subidas).toEqual(
        ruta.endsWith('/eventos') ? ['POST', 'POST', 'DELETE'] : ['POST', 'DELETE'],
      );
      expect((await resumenCola(db)).ultimoEnvioCorrecto).toBeNull();
      expect(await leerAvisoBorrado(db)).toBe('confirmado');
    },
  );

  it('reconfirma el borrado aunque el POST abortado responda después del primer 204', async () => {
    const { db } = base;
    const avanzar = usarRelojFijo();
    let liberar: (r: RespuestaHttp) => void = () => undefined;
    let avisarPost: () => void = () => undefined;
    let avisarDelete: () => void = () => undefined;
    const post = new Promise<RespuestaHttp>((resolver) => {
      liberar = resolver;
    });
    const iniciado = new Promise<void>((resolver) => {
      avisarPost = resolver;
    });
    const eliminado = new Promise<void>((resolver) => {
      avisarDelete = resolver;
    });
    fetch.mockImplementation(async (_url, opciones) => {
      if (opciones.method === 'POST') {
        avisarPost();
        return post;
      }
      avisarDelete();
      return respuesta(204);
    });
    await prepararEnvio();
    const sincronizador = crearSincronizador(db, deps);
    const envio = sincronizador.sincronizar('apertura');
    await iniciado;
    vencerTemporizador(15_000);
    await envio;
    expect(await sincronizador.borrarVisita(uuid)).toBe(true);
    await sincronizador.sincronizar('primer_plano');
    expect(fetch).toHaveBeenCalledTimes(1);
    vencerTemporizador(20_000);
    await eliminado;
    await sincronizador.sincronizar();
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(await borradosPendientes(db)).toEqual([
      { uuid_sesion: uuid, evidencia_envio: 1, fase: 'reconfirmar' },
    ]);
    expect(await leerAvisoBorrado(db)).toBe('pendiente');
    expect(await deps.almacenTokens.leer(clave)).toBe(token);

    liberar(respuesta(201));
    await sincronizador.sincronizar('primer_plano');
    expect(await leerRegistroPorBorrar(db, uuid)).toMatchObject({
      registrada_en: null,
      reconfirmar_en: '2026-11-27T14:05:00.000Z',
    });
    expect(await leerAvisoBorrado(db)).toBe('pendiente');
    expect(await deps.almacenTokens.leer(clave)).toBe(token);
    expect(fetch).toHaveBeenCalledTimes(2);

    avanzar(300_000);
    await sincronizador.sincronizar('primer_plano');
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(await leerAvisoBorrado(db)).toBe('confirmado');
    expect(await deps.almacenTokens.leer(clave)).toBeNull();
    sincronizador.detener();
  });

  it('retoma el borrado persistido cuando el transporte abortado nunca responde', async () => {
    const avanzar = usarRelojFijo();
    await prepararEnvio();
    let avisarPost = () => {};
    const iniciado = new Promise<void>((resolver) => {
      avisarPost = resolver;
    });
    let avisarDelete = () => {};
    const eliminado = new Promise<void>((resolver) => {
      avisarDelete = resolver;
    });
    fetch.mockImplementation(async (_url, opciones) => {
      if (opciones.method === 'POST') {
        avisarPost();
        return new Promise<RespuestaHttp>(() => {});
      }
      avisarDelete();
      return respuesta(204);
    });
    const sincronizador = crearSincronizador(base.db, deps);
    const envio = sincronizador.sincronizar('apertura');
    await iniciado;
    expect(await sincronizador.borrarVisita(uuid)).toBe(true);
    vencerTemporizador(15_000);
    await envio;
    expect(fetch.mock.calls[0][1].signal?.aborted).toBe(true);
    vencerTemporizador(20_000);
    await eliminado;
    await sincronizador.sincronizar('primer_plano');
    expect(await leerAvisoBorrado(base.db)).toBe('pendiente');
    avanzar(300_000);
    await sincronizador.sincronizar('primer_plano');
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(await leerAvisoBorrado(base.db)).toBe('confirmado');
    expect(await deps.almacenTokens.leer(clave)).toBeNull();
    sincronizador.detener();
  });

  it('reconfirma un borrado heredado de 006 con evidencia 0 cuya credencial aparece en SecureStore', async () => {
    const avanzar = usarRelojFijo();
    const carpeta = mkdtempSync(join(tmpdir(), 'pasaporte-006-'));
    const db = await prepararBaseDatos(
      abrirConexionNode(join(carpeta, 'heredada.db')),
      MIGRACIONES.slice(0, 6),
    );
    try {
      const uuidConToken = '11111111-1111-4111-8111-111111111111';
      const uuidSoloLocal = '22222222-2222-4222-8222-222222222222';
      await db.ejecutar(
        `INSERT INTO borrado_pendiente (uuid_sesion, evidencia_envio, fase) VALUES
          (?, 0, 'pendiente'),
          (?, 0, 'pendiente')`,
        [uuidConToken, uuidSoloLocal],
      );
      await aplicarMigraciones(db);
      await deps.almacenTokens.guardar(claveToken(uuidConToken), token);

      const sincronizador = crearSincronizador(db, deps);
      await sincronizador.sincronizar('apertura');
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(fetch.mock.calls[0][0]).toBe(
        `https://pasaporte.prueba/api/v1/sesiones/${uuidConToken}`,
      );
      expect(await borradosPendientes(db)).toEqual([
        { uuid_sesion: uuidConToken, evidencia_envio: 1, fase: 'reconfirmar' },
      ]);
      expect(await leerRegistroPorBorrar(db, uuidConToken)).toMatchObject({
        registro_posiblemente_despachado: 1,
        registrada_en: null,
        reconfirmar_en: '2026-11-27T14:05:00.000Z',
      });
      expect(await deps.almacenTokens.leer(claveToken(uuidConToken))).toBe(token);
      expect(await leerAvisoBorrado(db)).toBe('pendiente');

      avanzar(300_000);
      await sincronizador.sincronizar('primer_plano');
      expect(fetch).toHaveBeenCalledTimes(2);
      expect(await borradosPendientes(db)).toEqual([]);
      expect(await deps.almacenTokens.leer(claveToken(uuidConToken))).toBeNull();
      expect(await leerAvisoBorrado(db)).toBe('confirmado');
      sincronizador.detener();
    } finally {
      await db.cerrar();
      rmSync(carpeta, { recursive: true, force: true });
    }
  });

  it('reconfirma si una sesión sin marca previa solo tiene token en SecureStore', async () => {
    const avanzar = usarRelojFijo();
    await deps.almacenTokens.guardar(clave, token);
    await borrarVisitaLocal(base.db, uuid);
    const sincronizador = crearSincronizador(base.db, deps);
    await sincronizador.sincronizar('apertura');
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(await borradosPendientes(base.db)).toEqual([
      { uuid_sesion: uuid, evidencia_envio: 1, fase: 'reconfirmar' },
    ]);
    expect(await leerRegistroPorBorrar(base.db, uuid)).toMatchObject({
      registro_posiblemente_despachado: 1,
      registrada_en: null,
    });
    expect(await deps.almacenTokens.leer(clave)).toBe(token);

    avanzar(300_000);
    await sincronizador.sincronizar('primer_plano');
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(await leerAvisoBorrado(base.db)).toBe('confirmado');
    expect(await deps.almacenTokens.leer(clave)).toBeNull();
    sincronizador.detener();
  });

  it('no retrasa la sincronización de una visita nueva mientras espera la reconfirmación', async () => {
    const avanzar = usarRelojFijo();
    const canceladores = new Map<number, jest.Mock>();
    deps.programar = jest.fn((_cb, ms) => {
      const cancelar = jest.fn();
      canceladores.set(ms, cancelar);
      return cancelar;
    });

    await prepararEnvio();
    fetch.mockRejectedValueOnce(new Error('Se perdió la respuesta del registro'));
    const sincronizador = crearSincronizador(base.db, deps);
    await sincronizador.sincronizar('apertura');
    await borrarVisitaLocal(base.db, uuid);

    fetch.mockImplementation(async (url, opciones) => {
      if (opciones.method === 'DELETE') return respuesta(204);
      if (url.endsWith('/api/v1/sesiones')) return respuesta(201);
      const cuerpo = JSON.parse(opciones.body ?? '{}') as { eventos?: { uuid_evento: string }[] };
      return respuesta(200, {
        aceptados: (cuerpo.eventos ?? []).map((e) => e.uuid_evento),
        rechazados: [],
      });
    });

    await sincronizador.sincronizar('primer_plano');
    expect(await borradosPendientes(base.db)).toEqual([
      { uuid_sesion: uuid, evidencia_envio: 1, fase: 'reconfirmar' },
    ]);
    expect(deps.programar).toHaveBeenCalledWith(expect.any(Function), 300_000);

    // Se inicia una visita nueva y llega un evento: debe enviarse sin esperar los 5 min.
    const nueva = (await iniciarSesion(base.db, depsDatos)).sesion.uuid_sesion;
    await guardarConsentimiento(base.db, nueva, 'aceptado');
    await registrarVisita(base.db, { entrada: '1', metodo: 'manual' }, depsDatos);
    avanzar(ESPERA_TRAS_EVENTO_MS);
    await sincronizador.sincronizar('evento');

    expect(sincronizador.obtenerEstado()).toMatchObject({
      estado: 'al_dia',
      pendientes: 0,
      enviados: 1,
    });
    expect(await borradosPendientes(base.db)).toEqual([
      { uuid_sesion: uuid, evidencia_envio: 1, fase: 'reconfirmar' },
    ]);
    expect(await deps.almacenTokens.leer(clave)).toBe(token);

    const cancelarReconfirmacion = canceladores.get(300_000 - ESPERA_TRAS_EVENTO_MS);
    expect(cancelarReconfirmacion).toBeDefined();
    sincronizador.detener();
    expect(cancelarReconfirmacion).toHaveBeenCalledTimes(1);
  });

  it('no entrega el POST /sesiones al transporte si falla la escritura previa de la marca', async () => {
    await prepararEnvio();
    base.fallo.patron = /registro_sesion_despachado/;
    const sincronizador = crearSincronizador(base.db, deps);
    await sincronizador.sincronizar('apertura');
    expect(fetch).not.toHaveBeenCalled();
    expect(
      await base.db.primero(
        'SELECT uuid_sesion FROM registro_sesion_despachado WHERE uuid_sesion = ?',
        [uuid],
      ),
    ).toBeNull();
    expect(sincronizador.obtenerEstado().estado).toBe('sin_conexion');
    expect(deps.programar).toHaveBeenCalledWith(expect.any(Function), 5_000);

    base.fallo.patron = null;
    fetch.mockImplementation(async (url, opciones) => {
      if (url.endsWith('/api/v1/sesiones')) return respuesta(201);
      const cuerpo = JSON.parse(opciones.body ?? '{}') as { eventos?: { uuid_evento: string }[] };
      return respuesta(200, {
        aceptados: (cuerpo.eventos ?? []).map((e) => e.uuid_evento),
        rechazados: [],
      });
    });
    await sincronizador.sincronizar('reintento');
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(
      await base.db.primero(
        'SELECT uuid_sesion FROM registro_sesion_despachado WHERE uuid_sesion = ?',
        [uuid],
      ),
    ).toEqual({ uuid_sesion: uuid });
    sincronizador.detener();
  });

  it('descarta un refresco rezagado para no sobreescribir el estado de una visita nueva activa', async () => {
    let pausarResumen = false;
    let avisoInterceptado = () => {};
    const interceptado = new Promise<void>((resolver) => {
      avisoInterceptado = resolver;
    });
    let liberarResumen = () => {};
    const pausa = new Promise<void>((resolver) => {
      liberarResumen = resolver;
    });

    const dbEnvuelta: BaseDatos = {
      ...base.db,
      transaccion: (fn) => base.db.transaccion(fn),
      async primero<T>(
        sql: string,
        parametros?: Parameters<BaseDatos['primero']>[1],
      ): Promise<T | null> {
        const resultado = await base.db.primero<T>(sql, parametros);
        if (pausarResumen && sql.includes('FROM sesion')) {
          pausarResumen = false;
          avisoInterceptado();
          await pausa;
        }
        return resultado;
      },
      consultar: (sql, parametros) => base.db.consultar(sql, parametros),
      ejecutar: (sql, parametros) => base.db.ejecutar(sql, parametros),
      ejecutarScript: (sql) => base.db.ejecutarScript(sql),
      cerrar: () => base.db.cerrar(),
    };

    const publicarBorrado = jest.fn();
    await marcarSesionRegistrada(base.db, uuid, deps.ahora());
    await borrarVisitaLocal(base.db, uuid);
    const sincronizador = crearSincronizador(dbEnvuelta, deps, publicarBorrado);

    pausarResumen = true;
    const refrescoViejo = sincronizador.refrescar();
    await interceptado;

    const nueva = (await iniciarSesion(base.db, depsDatos)).sesion.uuid_sesion;
    await guardarConsentimiento(base.db, nueva, 'aceptado');
    await registrarVisita(base.db, { entrada: '1', metodo: 'manual' }, depsDatos);
    await sincronizador.refrescar();

    expect(sincronizador.obtenerEstado()).toMatchObject({
      estado: 'enviando',
      pendientes: 1,
    });
    publicarBorrado.mockClear();

    liberarResumen();
    await refrescoViejo;

    expect(sincronizador.obtenerEstado()).toMatchObject({
      estado: 'enviando',
      pendientes: 1,
    });
    expect(publicarBorrado).not.toHaveBeenCalled();
    sincronizador.detener();
  });

  it('mantiene enCurso activo hasta que termine refrescar en finally y siempre lo libera', async () => {
    let pausarRefrescoFinal = false;
    let avisoInterceptado = () => {};
    const interceptado = new Promise<void>((resolver) => {
      avisoInterceptado = resolver;
    });
    let liberarRefresco = () => {};
    const pausa = new Promise<void>((resolver) => {
      liberarRefresco = resolver;
    });

    const dbEnvuelta: BaseDatos = {
      ...base.db,
      transaccion: (fn) => base.db.transaccion(fn),
      async primero<T>(
        sql: string,
        parametros?: Parameters<BaseDatos['primero']>[1],
      ): Promise<T | null> {
        const resultado = await base.db.primero<T>(sql, parametros);
        if (pausarRefrescoFinal && sql.includes('FROM sesion')) {
          pausarRefrescoFinal = false;
          avisoInterceptado();
          await pausa;
        }
        return resultado;
      },
      consultar: (sql, parametros) => base.db.consultar(sql, parametros),
      ejecutar: (sql, parametros) => base.db.ejecutar(sql, parametros),
      ejecutarScript: (sql) => base.db.ejecutarScript(sql),
      cerrar: () => base.db.cerrar(),
    };

    // Sin eventos pendientes, ciclo() termina directo y el unico resumenCola es el de finally.
    await guardarConsentimiento(base.db, uuid, 'aceptado');
    pausarRefrescoFinal = true;

    const sincronizador = crearSincronizador(dbEnvuelta, deps);
    const primerCiclo = sincronizador.sincronizar('apertura');
    await interceptado;

    // Mientras refrescar() en finally sigue pendiente, otro disparo se une al mismo ciclo.
    const solapado = sincronizador.sincronizar('primer_plano');
    expect(solapado).toBe(primerCiclo);

    liberarRefresco();
    await primerCiclo;

    // Una vez terminado finally, enCurso queda libre para el siguiente ciclo.
    fetch.mockImplementation(async (url, opciones) => {
      if (url.endsWith('/api/v1/sesiones')) return respuesta(201);
      const cuerpo = JSON.parse(opciones.body ?? '{}') as { eventos?: { uuid_evento: string }[] };
      return respuesta(200, {
        aceptados: (cuerpo.eventos ?? []).map((e) => e.uuid_evento),
        rechazados: [],
      });
    });
    await registrarVisita(base.db, { entrada: '1', metodo: 'manual' }, depsDatos);
    const siguiente = sincronizador.sincronizar('primer_plano');
    expect(siguiente).not.toBe(primerCiclo);
    await siguiente;
    expect(sincronizador.obtenerEstado()).toMatchObject({
      estado: 'al_dia',
      pendientes: 0,
      enviados: 1,
    });
    sincronizador.detener();
  });

  describe('M1 · espera acotada del transporte y detener()', () => {
    it('detener() resuelve las promesas pendientes del rastreador sin dejarlas colgadas ni repetir cierres', async () => {
      usarCanceladores();
      const rastreador = crearRastreadorTransportes(deps.programar);
      const primero = new AbortController();
      const segundo = new AbortController();
      const quitarPrimero = jest.spyOn(primero.signal, 'removeEventListener');
      const quitarSegundo = jest.spyOn(segundo.signal, 'removeEventListener');
      segundo.abort();

      // Dos transportes encadenados para la misma sesión: uno antes del aborto y otro ya abortado.
      const esperaUno = rastreador.seguir(
        uuid,
        new Promise<RespuestaHttp>(() => {}),
        primero.signal,
      );
      const esperaDos = rastreador.seguir(
        uuid,
        new Promise<RespuestaHttp>(() => {}),
        segundo.signal,
      );
      primero.abort();
      expect(jest.mocked(deps.programar).mock.calls.map(([, ms]) => ms)).toEqual([
        ESPERA_TRAS_ABORTO_MS,
        ESPERA_TRAS_ABORTO_MS,
      ]);

      const estadoAntes = await Promise.race([
        esperaDos.then(() => 'resuelta'),
        vaciarCola().then(() => 'pendiente'),
      ]);
      expect(estadoAntes).toBe('pendiente');

      rastreador.detener();
      const estadoDespues = await Promise.race([
        Promise.all([esperaUno, esperaDos]).then(() => 'resuelta'),
        vaciarCola().then(() => 'pendiente'),
      ]);
      expect(estadoDespues).toBe('resuelta');
      expect(quitarPrimero).toHaveBeenCalledTimes(1);
      expect(quitarSegundo).toHaveBeenCalledTimes(1);
      for (const resultado of jest.mocked(deps.programar).mock.results) {
        expect(resultado.value).toHaveBeenCalledTimes(1);
      }

      // Un segundo detener() o un transporte nuevo tras detener() no registra timers ni bloquea.
      rastreador.detener();
      const tercero = new AbortController();
      const agregarTercero = jest.spyOn(tercero.signal, 'addEventListener');
      await rastreador.seguir(uuid, new Promise<RespuestaHttp>(() => {}), tercero.signal);
      expect(agregarTercero).not.toHaveBeenCalled();
      expect(deps.programar).toHaveBeenCalledTimes(2);
    });

    async function iniciarRegistroColgado(colgar: () => Promise<RespuestaHttp>) {
      usarCanceladores();
      await prepararEnvio();
      const iniciado = diferido();
      const eliminado = diferido();
      fetch.mockImplementation(async (_url, opciones) => {
        if (opciones.method === 'POST') {
          iniciado.resolver();
          return colgar();
        }
        eliminado.resolver();
        return respuesta(204);
      });
      const sincronizador = crearSincronizador(base.db, deps);
      const envio = sincronizador.sincronizar('apertura');
      await iniciado.promesa;
      const senal = fetch.mock.calls[0][1].signal;
      if (senal === undefined) throw new Error('El registro debe llevar AbortSignal');
      const quitarOyente = jest.spyOn(senal, 'removeEventListener');
      return { sincronizador, envio, eliminado, quitarOyente };
    }

    it('detener resuelve la espera acotada de un transporte abortado sin red ni escrituras', async () => {
      const { sincronizador, envio, quitarOyente } = await iniciarRegistroColgado(
        () => new Promise<RespuestaHttp>(() => {}),
      );
      expect(await sincronizador.borrarVisita(uuid)).toBe(true);
      vencerTemporizador(15_000);
      await envio;
      const cancelarEspera = cancelador(20_000);
      const quitadosAntes = quitarOyente.mock.calls.length;
      expect(cancelarEspera).not.toHaveBeenCalled();

      sincronizador.detener();
      expect(cancelarEspera).toHaveBeenCalledTimes(1);
      expect(quitarOyente).toHaveBeenCalledTimes(quitadosAntes + 1);
      await vaciarCola();
      // Aunque el temporizador ya cancelado llegara a ejecutarse, no repite la liberación.
      vencerTemporizador(20_000);
      await vaciarCola();
      expect(cancelarEspera).toHaveBeenCalledTimes(1);
      expect(quitarOyente).toHaveBeenCalledTimes(quitadosAntes + 1);
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(await borradosPendientes(base.db)).toEqual([
        { uuid_sesion: uuid, evidencia_envio: 1, fase: 'pendiente' },
      ]);
      expect(await leerRegistroPorBorrar(base.db, uuid)).toMatchObject({ reconfirmar_en: null });
      expect(await deps.almacenTokens.leer(clave)).toBe(token);
    });

    it('detener antes del aborto quita el oyente y no programa la espera acotada', async () => {
      const { sincronizador, envio, quitarOyente } = await iniciarRegistroColgado(
        () => new Promise<RespuestaHttp>(() => {}),
      );
      expect(await sincronizador.borrarVisita(uuid)).toBe(true);
      sincronizador.detener();
      expect(quitarOyente).toHaveBeenCalledTimes(1);
      vencerTemporizador(15_000);
      await envio;
      await vaciarCola();
      expect(jest.mocked(deps.programar).mock.calls.some(([, ms]) => ms === 20_000)).toBe(false);
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(await borradosPendientes(base.db)).toEqual([
        { uuid_sesion: uuid, evidencia_envio: 1, fase: 'pendiente' },
      ]);
      expect(await deps.almacenTokens.leer(clave)).toBe(token);
    });

    it('acota la espera aunque la señal ya esté abortada al registrar el transporte', async () => {
      usarCanceladores();
      await prepararEnvio();
      const eliminado = diferido();
      fetch.mockImplementation((_url, opciones) => {
        if (opciones.method === 'POST') {
          // El timeout del cliente vence antes de que fetch entregue su promesa.
          vencerTemporizador(15_000);
          return new Promise<RespuestaHttp>(() => {});
        }
        eliminado.resolver();
        return Promise.resolve(respuesta(204));
      });
      const sincronizador = crearSincronizador(base.db, deps);
      await sincronizador.sincronizar('apertura');
      expect(fetch.mock.calls[0][1].signal?.aborted).toBe(true);
      expect(await sincronizador.borrarVisita(uuid)).toBe(true);
      await vaciarCola();
      expect(fetch).toHaveBeenCalledTimes(1);

      vencerTemporizador(20_000);
      await eliminado.promesa;
      await sincronizador.sincronizar('primer_plano');
      expect(fetch).toHaveBeenCalledTimes(2);
      expect(await borradosPendientes(base.db)).toEqual([
        { uuid_sesion: uuid, evidencia_envio: 1, fase: 'reconfirmar' },
      ]);
      sincronizador.detener();
    });

    it.each(['respuesta', 'vencimiento'])(
      'libera el transporte abortado una sola vez si primero llega la %s',
      async (primero) => {
        const post = diferido<RespuestaHttp>();
        const { sincronizador, envio, eliminado, quitarOyente } = await iniciarRegistroColgado(
          () => post.promesa,
        );
        expect(await sincronizador.borrarVisita(uuid)).toBe(true);
        vencerTemporizador(15_000);
        await envio;
        const cancelarEspera = cancelador(20_000);
        const quitadosAntes = quitarOyente.mock.calls.length;
        const responder = () => post.resolver(respuesta(201));
        const vencer = () => vencerTemporizador(20_000);

        (primero === 'respuesta' ? responder : vencer)();
        await eliminado.promesa;
        (primero === 'respuesta' ? vencer : responder)();
        await sincronizador.sincronizar('primer_plano');
        await vaciarCola();
        expect(cancelarEspera).toHaveBeenCalledTimes(1);
        expect(quitarOyente).toHaveBeenCalledTimes(quitadosAntes + 1);
        expect(fetch).toHaveBeenCalledTimes(2);
        expect(await borradosPendientes(base.db)).toEqual([
          { uuid_sesion: uuid, evidencia_envio: 1, fase: 'reconfirmar' },
        ]);
        sincronizador.detener();
      },
    );
  });

  describe('M2 · reloj del dispositivo y fecha de reconfirmación', () => {
    async function programarPrimeraReconfirmacion() {
      await deps.almacenTokens.guardar(clave, token);
      await borrarVisitaLocal(base.db, uuid);
      const sincronizador = crearSincronizador(base.db, deps);
      await sincronizador.sincronizar('apertura');
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(await leerRegistroPorBorrar(base.db, uuid)).toMatchObject({
        reconfirmar_en: '2026-11-27T14:05:00.000Z',
      });
      return sincronizador;
    }

    it('reprograma y persiste la fecha si el reloj retrocede, sin adelantar el segundo DELETE', async () => {
      const avanzar = usarRelojFijo();
      const anterior = await programarPrimeraReconfirmacion();
      anterior.detener();
      await base.db.cerrar();

      avanzar(-24 * 60 * 60_000);
      const reabierta = await base.reabrir();
      const corregido = crearSincronizador(reabierta, deps);
      await corregido.sincronizar('apertura');
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(await leerRegistroPorBorrar(reabierta, uuid)).toMatchObject({
        reconfirmar_en: '2026-11-26T14:05:00.000Z',
      });
      expect(deps.programar).toHaveBeenLastCalledWith(expect.any(Function), 300_000);
      expect(await deps.almacenTokens.leer(clave)).toBe(token);
      expect(await leerAvisoBorrado(reabierta)).toBe('pendiente');
      corregido.detener();
      await reabierta.cerrar();

      // Tras otra reapertura se respeta la fecha corregida, sin volver a desplazarla.
      const otra = await base.reabrir();
      const nuevo = crearSincronizador(otra, deps);
      avanzar(299_999);
      await nuevo.sincronizar('apertura');
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(await leerRegistroPorBorrar(otra, uuid)).toMatchObject({
        reconfirmar_en: '2026-11-26T14:05:00.000Z',
      });
      expect(deps.programar).toHaveBeenLastCalledWith(expect.any(Function), 1);
      avanzar(1);
      await nuevo.sincronizar('primer_plano');
      expect(fetch).toHaveBeenCalledTimes(2);
      expect(await leerAvisoBorrado(otra)).toBe('confirmado');
      expect(await borradosPendientes(otra)).toEqual([]);
      expect(await deps.almacenTokens.leer(clave)).toBeNull();
      nuevo.detener();
    });

    it('no adelanta la reconfirmación si la fecha persistida es inválida y guarda una válida', async () => {
      const avanzar = usarRelojFijo();
      const sincronizador = await programarPrimeraReconfirmacion();
      await base.db.ejecutar(
        "UPDATE borrado_pendiente SET reconfirmar_en = 'fecha-invalida' WHERE uuid_sesion = ?",
        [uuid],
      );
      avanzar(60_000);
      await sincronizador.sincronizar('primer_plano');
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(await leerRegistroPorBorrar(base.db, uuid)).toMatchObject({
        reconfirmar_en: '2026-11-27T14:06:00.000Z',
      });
      expect(deps.programar).toHaveBeenLastCalledWith(expect.any(Function), 300_000);

      avanzar(299_999);
      await sincronizador.sincronizar('primer_plano');
      expect(fetch).toHaveBeenCalledTimes(1);
      avanzar(1);
      await sincronizador.sincronizar('primer_plano');
      expect(fetch).toHaveBeenCalledTimes(2);
      expect(await leerAvisoBorrado(base.db)).toBe('confirmado');
      expect(await deps.almacenTokens.leer(clave)).toBeNull();
      sincronizador.detener();
    });

    it('no reconfirma ni reescribe la fecha si la hora del dispositivo es inválida', async () => {
      usarRelojFijo();
      const sincronizador = await programarPrimeraReconfirmacion();
      deps.ahora = () => 'hora-invalida';
      await sincronizador.sincronizar('primer_plano');
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(await leerRegistroPorBorrar(base.db, uuid)).toMatchObject({
        reconfirmar_en: '2026-11-27T14:05:00.000Z',
      });
      expect(deps.programar).toHaveBeenLastCalledWith(expect.any(Function), 300_000);
      expect(await deps.almacenTokens.leer(clave)).toBe(token);
      expect(await leerAvisoBorrado(base.db)).toBe('pendiente');
      sincronizador.detener();
    });
  });

  describe('M3 · HTTP 429 con una reconfirmación pendiente', () => {
    it('respeta Retry-After de una solicitud mientras otra espera la reconfirmación, sin ciclos solapados', async () => {
      const avanzar = usarRelojFijo();
      usarCanceladores();
      await deps.almacenTokens.guardar(clave, token);
      await borrarVisitaLocal(base.db, uuid);
      const { uuidB, claveB } = await prepararSegundoBorrado();
      const pedidos: { sesion: string; cuando: string; estado: number }[] = [];
      const retryAfterB = ['60'];
      let enVuelo = 0;
      let maximoEnVuelo = 0;
      let retenerB: { pedido: () => void; liberacion: Promise<void> } | null = null;
      fetch.mockImplementation(async (url) => {
        enVuelo += 1;
        maximoEnVuelo = Math.max(maximoEnVuelo, enVuelo);
        try {
          const sesion = url.endsWith(uuidB) ? 'B' : 'A';
          const cuando = deps.ahora();
          const retencion = sesion === 'B' ? retenerB : null;
          if (retencion !== null) {
            retencion.pedido();
            await retencion.liberacion;
          }
          const segundos = sesion === 'B' ? retryAfterB.shift() : undefined;
          const r = segundos === undefined ? respuesta(204) : limitado(segundos);
          pedidos.push({ sesion, cuando, estado: r.status });
          return r;
        } finally {
          enVuelo -= 1;
        }
      });
      const sincronizador = crearSincronizador(base.db, deps);
      await sincronizador.sincronizar('primer_plano');
      expect(pedidos).toEqual([
        { sesion: 'A', cuando: '2026-11-27T14:00:00.000Z', estado: 204 },
        { sesion: 'B', cuando: '2026-11-27T14:00:00.000Z', estado: 429 },
      ]);
      expect(await borradosPendientes(base.db)).toEqual([
        { uuid_sesion: uuid, evidencia_envio: 1, fase: 'reconfirmar' },
        { uuid_sesion: uuidB, evidencia_envio: 1, fase: 'pendiente' },
      ]);
      // Reintento según Retry-After y reconfirmación a los 5 min; ninguna espera más corta.
      const esperas = jest
        .mocked(deps.programar)
        .mock.calls.map(([, ms]) => ms)
        .filter((ms) => ms !== 15_000);
      expect(esperas).toEqual([60_000, 300_000]);

      // Un evento nuevo dentro de la ventana de Retry-After no adelanta el DELETE.
      avanzar(59_999);
      await sincronizador.sincronizar('evento');
      expect(pedidos).toHaveLength(2);

      // Vence Retry-After; los disparos que llegan durante el ciclo se unen al ciclo en curso.
      avanzar(1);
      const pedidoB = diferido();
      const liberarB = diferido();
      retenerB = { pedido: () => pedidoB.resolver(), liberacion: liberarB.promesa };
      vencerTemporizador(60_000);
      await pedidoB.promesa;
      const unido = sincronizador.sincronizar('primer_plano');
      vencerTemporizador(300_000);
      expect(sincronizador.sincronizar('manual')).toBe(unido);
      expect(sincronizador.enviarAhora()).toBe(unido);
      liberarB.resolver();
      await unido;
      expect(pedidos.slice(2)).toEqual([
        { sesion: 'B', cuando: '2026-11-27T14:01:00.000Z', estado: 204 },
      ]);
      expect(await borradosPendientes(base.db)).toEqual([
        { uuid_sesion: uuid, evidencia_envio: 1, fase: 'reconfirmar' },
      ]);
      expect(await deps.almacenTokens.leer(claveB)).toBeNull();
      expect(await deps.almacenTokens.leer(clave)).toBe(token);
      expect(await leerAvisoBorrado(base.db)).toBe('pendiente');
      expect(deps.programar).toHaveBeenLastCalledWith(expect.any(Function), 240_000);

      avanzar(240_000);
      vencerTemporizador(240_000);
      await sincronizador.sincronizar('primer_plano');
      expect(pedidos.slice(3)).toEqual([
        { sesion: 'A', cuando: '2026-11-27T14:05:00.000Z', estado: 204 },
      ]);
      expect(maximoEnVuelo).toBe(1);
      expect(await borradosPendientes(base.db)).toEqual([]);
      expect(await deps.almacenTokens.leer(clave)).toBeNull();
      expect(await leerAvisoBorrado(base.db)).toBe('confirmado');
      sincronizador.detener();
    });

    it('posterga una reconfirmación próxima si otra solicitud recibe 429 con Retry-After mayor', async () => {
      const avanzar = usarPlanificador();
      await deps.almacenTokens.guardar(clave, token);
      await borrarVisitaLocal(base.db, uuid);
      const pedidos: { sesion: string; cuando: string; estado: number }[] = [];
      let enVuelo = 0;
      let maximoEnVuelo = 0;
      let limitarB = true;
      fetch.mockImplementation(async (url) => {
        enVuelo += 1;
        maximoEnVuelo = Math.max(maximoEnVuelo, enVuelo);
        try {
          const sesion = url.endsWith(uuid) ? 'A' : 'B';
          const r =
            sesion === 'B' && limitarB ? ((limitarB = false), limitado('60')) : respuesta(204);
          pedidos.push({ sesion, cuando: deps.ahora(), estado: r.status });
          return r;
        } finally {
          enVuelo -= 1;
        }
      });

      const sincronizador = crearSincronizador(base.db, deps);
      await sincronizador.sincronizar('apertura');
      // Quedan solo 10 s para la reconfirmación de A cuando B recibe Retry-After de 60 s.
      await avanzar(290_000);
      const { claveB } = await prepararSegundoBorrado();
      await sincronizador.sincronizar('primer_plano');
      expect(pedidos).toEqual([
        { sesion: 'A', cuando: '2026-11-27T14:00:00.000Z', estado: 204 },
        { sesion: 'B', cuando: '2026-11-27T14:04:50.000Z', estado: 429 },
      ]);

      // Ni a los 10 s (plazo original de A) ni a los 59,999 s se dispara una petición prematura.
      await avanzar(10_000);
      expect(pedidos).toHaveLength(2);
      await avanzar(49_999);
      await sincronizador.sincronizar('evento');
      expect(pedidos).toHaveLength(2);

      // Al cumplir los 60 s de Retry-After se procesan ambas solicitudes sin ciclos solapados.
      await avanzar(1);
      expect(pedidos.slice(2)).toEqual([
        { sesion: 'A', cuando: '2026-11-27T14:05:50.000Z', estado: 204 },
        { sesion: 'B', cuando: '2026-11-27T14:05:50.000Z', estado: 204 },
      ]);
      expect(maximoEnVuelo).toBe(1);
      expect(await borradosPendientes(base.db)).toEqual([]);
      expect(await deps.almacenTokens.leer(clave)).toBeNull();
      expect(await deps.almacenTokens.leer(claveB)).toBeNull();
      expect(await leerAvisoBorrado(base.db)).toBe('confirmado');
      sincronizador.detener();
    });

    it('cuando el backoff ordinario supera Retry-After con una reconfirmación pendiente, espera el backoff', async () => {
      const avanzar = usarPlanificador();
      await deps.almacenTokens.guardar(clave, token);
      await borrarVisitaLocal(base.db, uuid);
      const { uuidB, claveB } = await prepararSegundoBorrado();
      const pedidos: { sesion: string; cuando: string }[] = [];
      let limitadosB = 2;
      fetch.mockImplementation(async (url) => {
        const sesion = url.endsWith(uuidB) ? 'B' : 'A';
        pedidos.push({ sesion, cuando: deps.ahora() });
        if (sesion === 'B' && limitadosB > 0) {
          limitadosB -= 1;
          return limitado('1');
        }
        return respuesta(204);
      });
      const sincronizador = crearSincronizador(base.db, deps);
      await sincronizador.sincronizar('primer_plano');
      await avanzar(1_000);
      await sincronizador.sincronizar('evento');
      expect(pedidos).toEqual([
        { sesion: 'A', cuando: '2026-11-27T14:00:00.000Z' },
        { sesion: 'B', cuando: '2026-11-27T14:00:00.000Z' },
      ]);

      // Retry-After de 1 s queda cubierto por el backoff de 5 s y luego de 10 s; A espera sus 5 min.
      await avanzar(59_000);
      expect(pedidos.slice(2)).toEqual([
        { sesion: 'B', cuando: '2026-11-27T14:00:05.000Z' },
        { sesion: 'B', cuando: '2026-11-27T14:00:15.000Z' },
      ]);
      expect(await borradosPendientes(base.db)).toEqual([
        { uuid_sesion: uuid, evidencia_envio: 1, fase: 'reconfirmar' },
      ]);
      expect(await deps.almacenTokens.leer(claveB)).toBeNull();
      expect(await deps.almacenTokens.leer(clave)).toBe(token);

      await avanzar(240_000);
      expect(pedidos.slice(4)).toEqual([{ sesion: 'A', cuando: '2026-11-27T14:05:00.000Z' }]);
      expect(await borradosPendientes(base.db)).toEqual([]);
      expect(await deps.almacenTokens.leer(clave)).toBeNull();
      expect(await leerAvisoBorrado(base.db)).toBe('confirmado');
      sincronizador.detener();
    });

    it('una reconfirmación que vence entre Retry-After y el backoff procesa ambas solicitudes sin adelantarlas', async () => {
      const avanzar = usarPlanificador();
      await deps.almacenTokens.guardar(clave, token);
      await borrarVisitaLocal(base.db, uuid);
      const pedidos: { sesion: string; cuando: string }[] = [];
      let limitarB = true;
      fetch.mockImplementation(async (url) => {
        const sesion = url.endsWith(uuid) ? 'A' : 'B';
        pedidos.push({ sesion, cuando: deps.ahora() });
        if (sesion === 'B' && limitarB) {
          limitarB = false;
          return limitado('1');
        }
        return respuesta(204);
      });
      const sincronizador = crearSincronizador(base.db, deps);
      await sincronizador.sincronizar('apertura');
      await avanzar(297_000);
      const { claveB } = await prepararSegundoBorrado();
      await sincronizador.sincronizar('primer_plano');
      expect(pedidos).toEqual([
        { sesion: 'A', cuando: '2026-11-27T14:00:00.000Z' },
        { sesion: 'B', cuando: '2026-11-27T14:04:57.000Z' },
      ]);

      await avanzar(60_000);
      // A espera su fecha (14:05:00) y B espera al menos Retry-After (1 s). El ciclo de la
      // reconfirmación procesa B a los 3 s, antes del backoff ordinario de 5 s.
      expect(pedidos.slice(2)).toEqual([
        { sesion: 'A', cuando: '2026-11-27T14:05:00.000Z' },
        { sesion: 'B', cuando: '2026-11-27T14:05:00.000Z' },
      ]);
      expect(await borradosPendientes(base.db)).toEqual([]);
      expect(await deps.almacenTokens.leer(clave)).toBeNull();
      expect(await deps.almacenTokens.leer(claveB)).toBeNull();
      expect(await leerAvisoBorrado(base.db)).toBe('confirmado');
      sincronizador.detener();
    });
  });

  describe('M4 · segundo DELETE y temporizador de reconfirmación', () => {
    async function llegarAlSegundoDelete() {
      const avanzar = usarPlanificador();
      await deps.almacenTokens.guardar(clave, token);
      await borrarVisitaLocal(base.db, uuid);
      const sincronizador = crearSincronizador(base.db, deps);
      await sincronizador.sincronizar('apertura');
      expect(await borradosPendientes(base.db)).toEqual([
        { uuid_sesion: uuid, evidencia_envio: 1, fase: 'reconfirmar' },
      ]);
      return { sincronizador, avanzar };
    }

    async function esperarReconfirmacionIntacta() {
      expect(await borradosPendientes(base.db)).toEqual([
        { uuid_sesion: uuid, evidencia_envio: 1, fase: 'reconfirmar' },
      ]);
      expect(await leerRegistroPorBorrar(base.db, uuid)).toMatchObject({
        reconfirmar_en: '2026-11-27T14:05:00.000Z',
      });
      expect(await deps.almacenTokens.leer(clave)).toBe(token);
      expect(await leerAvisoBorrado(base.db)).toBe('pendiente');
    }

    async function esperarCierreConfirmado() {
      expect(await borradosPendientes(base.db)).toEqual([]);
      expect(await deps.almacenTokens.leer(clave)).toBeNull();
      expect(await leerAvisoBorrado(base.db)).toBe('confirmado');
    }

    it('recupera la reconfirmación tras un fallo transitorio del segundo DELETE', async () => {
      const { sincronizador, avanzar } = await llegarAlSegundoDelete();
      fetch.mockRejectedValueOnce(new Error('Red caída'));
      await avanzar(300_000);
      expect(fetch).toHaveBeenCalledTimes(2);
      await esperarReconfirmacionIntacta();

      await avanzar(4_999);
      expect(fetch).toHaveBeenCalledTimes(2);
      await avanzar(1);
      expect(fetch).toHaveBeenCalledTimes(3);
      await esperarCierreConfirmado();
      sincronizador.detener();
    });

    it('recupera la reconfirmación tras un 429 en el segundo DELETE, según Retry-After', async () => {
      const { sincronizador, avanzar } = await llegarAlSegundoDelete();
      fetch.mockResolvedValueOnce(limitado('30'));
      await avanzar(300_000);
      expect(fetch).toHaveBeenCalledTimes(2);
      await esperarReconfirmacionIntacta();

      await avanzar(29_999);
      await sincronizador.sincronizar('evento');
      expect(fetch).toHaveBeenCalledTimes(2);
      await avanzar(1);
      expect(fetch).toHaveBeenCalledTimes(3);
      await esperarCierreConfirmado();
      sincronizador.detener();
    });

    it('el temporizador de reconfirmación ejecuta por sí solo el segundo DELETE al vencer', async () => {
      const avanzar = usarPlanificador();
      await deps.almacenTokens.guardar(clave, token);
      await borrarVisitaLocal(base.db, uuid);
      const sincronizador = crearSincronizador(base.db, deps);
      await sincronizador.sincronizar('apertura');
      expect(fetch).toHaveBeenCalledTimes(1);
      await esperarReconfirmacionIntacta();

      await avanzar(299_999);
      expect(fetch).toHaveBeenCalledTimes(1);
      await avanzar(1);
      expect(fetch).toHaveBeenCalledTimes(2);
      expect(fetch.mock.calls[1][1].method).toBe('DELETE');
      await esperarCierreConfirmado();
      sincronizador.detener();
    });
  });
});
