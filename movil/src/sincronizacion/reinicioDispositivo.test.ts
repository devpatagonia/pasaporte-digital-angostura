// HU20: coordinacion de reiniciarDispositivo() en el sincronizador, limpieza de SecureStore sin
// DELETE al servidor, transporte en vuelo (y espera acotada de 20 s), recuperacion tras cierre
// forzado, y pendientes previos de HU14 que terminan en el servidor sin escribir en aviso_borrado.
import { cargarContenido } from '@/datos/cargaContenido';
import type { DependenciasSincronizacion, RespuestaHttp } from '@/datos/dependencias';
import {
  crearBaseDePrueba,
  dependenciasDePrueba,
  leerContenidoPrueba,
  type BaseDePrueba,
} from '@/datos/pruebas/utilidades';
import {
  AVISO_BORRADO_VACIO,
  borrarVisitaLocal,
  borradosPendientes,
  leerAvisoBorrado,
  prepararLimpiezaToken,
  reiniciarDispositivoLocal,
  terminarLimpiezaToken,
} from '@/datos/repoBorrado';
import { guardarPinCentro, leerConfiguracionLocal } from '@/datos/repoPin';
import {
  cerrarSesion,
  guardarConsentimiento,
  iniciarSesion,
  sesionActiva,
} from '@/datos/repoSesion';
import { marcarSesionRegistrada, resumenCola } from '@/datos/repoSincronizacion';
import { registrarVisita } from '@/datos/repoVisitas';

import { crearSincronizador } from './sincronizador';
import { claveToken, crearAlmacenTokensMemoria, generarToken } from './token';

describe('HU20 · reiniciarDispositivo() y borrados pendientes con avisar = 0', () => {
  let base: BaseDePrueba;
  let deps: DependenciasSincronizacion;
  let fetch: jest.MockedFunction<DependenciasSincronizacion['fetch']>;
  const depsDatos = dependenciasDePrueba();
  const tokenDe = (semilla: number) =>
    generarToken((cantidad) => new Uint8Array(cantidad).fill(semilla));
  const respuesta = (status: number, cuerpo: unknown = null): RespuestaHttp => ({
    status,
    json: async () => cuerpo,
  });

  async function vaciarCola() {
    for (let i = 0; i < 20; i += 1) {
      await new Promise((resolver) => setImmediate(resolver));
    }
  }

  function vencerTemporizador(ms: number) {
    const llamada = jest.mocked(deps.programar).mock.calls.findLast(([, demora]) => demora === ms);
    expect(llamada).toBeDefined();
    llamada?.[0]();
  }

  beforeEach(async () => {
    base = await crearBaseDePrueba();
    await cargarContenido(base.db, leerContenidoPrueba(), depsDatos);
    fetch = jest.fn().mockResolvedValue(respuesta(204));
    deps = {
      fetch,
      ahora: depsDatos.ahora,
      almacenTokens: crearAlmacenTokensMemoria(),
      bytesAleatorios: (cantidad) => new Uint8Array(cantidad).fill(1),
      programar: jest.fn(() => () => undefined),
      plataforma: 'android',
      versionApp: '0.5.0',
      urlBase: 'https://pasaporte.prueba',
    };
  });

  afterEach(() => base.limpiar());

  it('limpia tokens de sesiones activas y cerradas en SecureStore sin enviar DELETE al servidor', async () => {
    const { db } = base;
    const hash = 'dc12316db4ef89cff143e5b15819180ecf503322c44dd22c1be7c904da446ca5';
    const sal = '0123456789abcdef0123456789abcdef';
    await guardarPinCentro(db, { pin_reinicio_hash: hash, pin_sal: sal }, deps.ahora);

    const sCerrada = (await iniciarSesion(db, depsDatos)).sesion.uuid_sesion;
    await guardarConsentimiento(db, sCerrada, 'aceptado');
    await marcarSesionRegistrada(db, sCerrada, deps.ahora());
    await deps.almacenTokens.guardar(claveToken(sCerrada), tokenDe(2));
    await cerrarSesion(db, sCerrada, depsDatos);

    const sActiva = (await iniciarSesion(db, depsDatos)).sesion.uuid_sesion;
    await guardarConsentimiento(db, sActiva, 'aceptado');
    await registrarVisita(db, { entrada: '1', metodo: 'qr' }, depsDatos);
    await marcarSesionRegistrada(db, sActiva, deps.ahora());
    await deps.almacenTokens.guardar(claveToken(sActiva), tokenDe(3));

    const sincronizador = crearSincronizador(db, deps);
    expect(await sincronizador.reiniciarDispositivo()).toBe(true);
    await vaciarCola();

    expect(fetch).not.toHaveBeenCalled();
    expect(await sesionActiva(db)).toBeNull();
    expect(await borradosPendientes(db)).toEqual([]);
    expect(await deps.almacenTokens.leer(claveToken(sCerrada))).toBeNull();
    expect(await deps.almacenTokens.leer(claveToken(sActiva))).toBeNull();
    expect(await leerAvisoBorrado(db)).toEqual(AVISO_BORRADO_VACIO);
    expect(await leerConfiguracionLocal(db)).toMatchObject({
      pin_reinicio_hash: hash,
      pin_sal: sal,
    });
    expect(sincronizador.obtenerEstado()).toMatchObject({
      estado: 'desactivado',
      pendientes: 0,
      ultimoEnvioCorrecto: null,
    });
    sincronizador.detener();
  });

  it.each(['/api/v1/sesiones', '/api/v1/eventos'])(
    'espera el POST en vuelo a %s antes de limpiar SecureStore y nunca envia DELETE',
    async (ruta) => {
      const { db } = base;
      const uuid = (await iniciarSesion(db, depsDatos)).sesion.uuid_sesion;
      await guardarConsentimiento(db, uuid, 'aceptado');
      await registrarVisita(db, { entrada: '1', metodo: 'manual' }, depsDatos);

      const metodos: string[] = [];
      let liberar: (r: RespuestaHttp) => void = () => undefined;
      let avisar: () => void = () => undefined;
      const iniciado = new Promise<void>((resolver) => {
        avisar = resolver;
      });
      const postEnVuelo = new Promise<RespuestaHttp>((resolver) => {
        liberar = resolver;
      });

      fetch.mockImplementation(async (url, opciones) => {
        metodos.push(opciones.method);
        if (opciones.method === 'POST' && url.endsWith(ruta)) {
          avisar();
          return postEnVuelo;
        }
        return respuesta(201);
      });

      const sincronizador = crearSincronizador(db, deps);
      const envio = sincronizador.sincronizar('apertura');
      await iniciado;

      expect(await sincronizador.reiniciarDispositivo()).toBe(true);
      expect(await sesionActiva(db)).toBeNull();
      // Mientras el transporte sigue en vuelo, el token no se borra aun y no hay DELETE.
      expect(await deps.almacenTokens.leer(claveToken(uuid))).not.toBeNull();
      expect(await borradosPendientes(db)).toEqual([
        { uuid_sesion: uuid, evidencia_envio: 0, fase: 'limpiar' },
      ]);

      liberar(
        ruta.endsWith('/eventos')
          ? respuesta(200, { aceptados: [], rechazados: [] })
          : respuesta(201),
      );
      await envio;
      await vaciarCola();

      expect(metodos).not.toContain('DELETE');
      expect(await deps.almacenTokens.leer(claveToken(uuid))).toBeNull();
      expect(await borradosPendientes(db)).toEqual([]);
      expect((await resumenCola(db)).ultimoEnvioCorrecto).toBeNull();
      expect(await leerAvisoBorrado(db)).toEqual(AVISO_BORRADO_VACIO);
      sincronizador.detener();
    },
  );

  it('acota a 20 s la espera de un POST abortado antes de limpiar el token, sin enviar DELETE', async () => {
    const { db } = base;
    const uuid = (await iniciarSesion(db, depsDatos)).sesion.uuid_sesion;
    await guardarConsentimiento(db, uuid, 'aceptado');
    await registrarVisita(db, { entrada: '1', metodo: 'manual' }, depsDatos);

    let avisarPost = () => {};
    const iniciado = new Promise<void>((resolver) => {
      avisarPost = resolver;
    });
    fetch.mockImplementation(async () => {
      avisarPost();
      return new Promise<RespuestaHttp>(() => {});
    });

    const sincronizador = crearSincronizador(db, deps);
    const envio = sincronizador.sincronizar('apertura');
    await iniciado;

    expect(await sincronizador.reiniciarDispositivo()).toBe(true);
    vencerTemporizador(15_000);
    await envio;
    await vaciarCola();

    // Aun dentro de la espera acotada de 20 s: el token sigue en SecureStore.
    expect(fetch.mock.calls[0][1].signal?.aborted).toBe(true);
    expect(await deps.almacenTokens.leer(claveToken(uuid))).not.toBeNull();
    expect(await borradosPendientes(db)).toEqual([
      { uuid_sesion: uuid, evidencia_envio: 0, fase: 'limpiar' },
    ]);

    vencerTemporizador(20_000);
    await vaciarCola();

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(await deps.almacenTokens.leer(claveToken(uuid))).toBeNull();
    expect(await borradosPendientes(db)).toEqual([]);
    expect(await leerAvisoBorrado(db)).toEqual(AVISO_BORRADO_VACIO);
    sincronizador.detener();
  });

  it.each(['almacen', 'sqlite'])(
    'recupera la limpieza de tokens tras cierre forzado interrumpido en %s, incluso sin URL',
    async (punto) => {
      const { db } = base;
      const uuid = (await iniciarSesion(db, depsDatos)).sesion.uuid_sesion;
      await deps.almacenTokens.guardar(claveToken(uuid), tokenDe(9));
      await reiniciarDispositivoLocal(db);

      if (punto === 'almacen') {
        jest.spyOn(deps.almacenTokens, 'borrar').mockRejectedValueOnce(new Error('Bloqueado'));
      } else {
        base.fallo.patron = /DELETE FROM borrado_pendiente/;
      }

      const primero = crearSincronizador(db, { ...deps, urlBase: null });
      await primero.sincronizar('apertura');
      expect(await borradosPendientes(db)).toEqual([
        { uuid_sesion: uuid, evidencia_envio: 0, fase: 'limpiar' },
      ]);
      primero.detener();
      await db.cerrar();
      base.fallo.patron = null;

      // Reabrir simulando recuperacion tras cierre forzado (incluso sin red / sin URL).
      const reabierta = await base.reabrir();
      const segundo = crearSincronizador(reabierta, { ...deps, urlBase: null });
      await segundo.sincronizar('apertura');

      expect(fetch).not.toHaveBeenCalled();
      expect(await deps.almacenTokens.leer(claveToken(uuid))).toBeNull();
      expect(await borradosPendientes(reabierta)).toEqual([]);
      expect(await leerAvisoBorrado(reabierta)).toEqual(AVISO_BORRADO_VACIO);
      segundo.detener();
    },
  );

  it('pendientes previos de HU14 se completan con DELETE en el servidor pero terminan sin aviso', async () => {
    const { db } = base;
    // Visitante anterior con un aviso confirmado ya en aviso_borrado y un borrado pendiente en servidor.
    const uuidConfirmado = (await iniciarSesion(db, depsDatos)).sesion.uuid_sesion;
    await marcarSesionRegistrada(db, uuidConfirmado, deps.ahora());
    await borrarVisitaLocal(db, uuidConfirmado);
    await prepararLimpiezaToken(db, uuidConfirmado, 'confirmado');
    await terminarLimpiezaToken(db, uuidConfirmado);

    const uuidHu14Ok = (await iniciarSesion(db, depsDatos)).sesion.uuid_sesion;
    const tokenHu14Ok = tokenDe(4);
    await marcarSesionRegistrada(db, uuidHu14Ok, deps.ahora());
    await deps.almacenTokens.guardar(claveToken(uuidHu14Ok), tokenHu14Ok);
    await borrarVisitaLocal(db, uuidHu14Ok);

    const uuidHu14Fallo = (await iniciarSesion(db, depsDatos)).sesion.uuid_sesion;
    await marcarSesionRegistrada(db, uuidHu14Fallo, deps.ahora());
    // Sin token en SecureStore -> normalmente generaria aviso 'fallido'.
    await borrarVisitaLocal(db, uuidHu14Fallo);

    // Visita actual del equipo que se reinicia con PIN.
    const uuidActual = (await iniciarSesion(db, depsDatos)).sesion.uuid_sesion;
    await marcarSesionRegistrada(db, uuidActual, deps.ahora());
    await deps.almacenTokens.guardar(claveToken(uuidActual), tokenDe(5));

    const avisosPublicados: (typeof AVISO_BORRADO_VACIO)[] = [];
    const sincronizador = crearSincronizador(db, deps, (aviso) => avisosPublicados.push(aviso));
    expect(await sincronizador.reiniciarDispositivo()).toBe(true);
    await vaciarCola();

    // Solo uuidHu14Ok envio DELETE al servidor (RNF09); uuidActual nunca envio DELETE.
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][0]).toBe(`https://pasaporte.prueba/api/v1/sesiones/${uuidHu14Ok}`);
    expect(fetch.mock.calls[0][1].method).toBe('DELETE');
    expect(fetch.mock.calls[0][1].headers.Authorization).toBe(`Bearer ${tokenHu14Ok}`);

    // Todos los tokens y pendientes quedan limpios, y NINGUNO escribio en aviso_borrado.
    expect(await borradosPendientes(db)).toEqual([]);
    expect(await deps.almacenTokens.leer(claveToken(uuidHu14Ok))).toBeNull();
    expect(await deps.almacenTokens.leer(claveToken(uuidActual))).toBeNull();
    expect(await db.consultar('SELECT * FROM aviso_borrado')).toEqual([]);
    expect(await leerAvisoBorrado(db)).toEqual(AVISO_BORRADO_VACIO);
    for (const publicado of avisosPublicados) {
      expect(publicado).toEqual(AVISO_BORRADO_VACIO);
    }
    sincronizador.detener();
  });

  it('si un DELETE de HU14 estaba en vuelo durante el reinicio, al responder 204 no crea aviso', async () => {
    const { db } = base;
    const uuidHu14 = (await iniciarSesion(db, depsDatos)).sesion.uuid_sesion;
    await marcarSesionRegistrada(db, uuidHu14, deps.ahora());
    await deps.almacenTokens.guardar(claveToken(uuidHu14), tokenDe(6));
    await borrarVisitaLocal(db, uuidHu14);

    let liberarDelete: (r: RespuestaHttp) => void = () => undefined;
    let avisarDelete: () => void = () => undefined;
    const iniciado = new Promise<void>((resolver) => {
      avisarDelete = resolver;
    });
    const deleteEnVuelo = new Promise<RespuestaHttp>((resolver) => {
      liberarDelete = resolver;
    });
    fetch.mockImplementation(async () => {
      avisarDelete();
      return deleteEnVuelo;
    });

    const sincronizador = crearSincronizador(db, deps);
    const ciclo = sincronizador.sincronizar('apertura');
    await iniciado;

    // Reinicio ocurre mientras DELETE de HU14 sigue esperando respuesta del servidor.
    expect(await sincronizador.reiniciarDispositivo()).toBe(true);
    liberarDelete(respuesta(204));
    await ciclo;
    await vaciarCola();

    expect(await borradosPendientes(db)).toEqual([]);
    expect(await deps.almacenTokens.leer(claveToken(uuidHu14))).toBeNull();
    expect(await db.consultar('SELECT * FROM aviso_borrado')).toEqual([]);
    expect(await leerAvisoBorrado(db)).toEqual(AVISO_BORRADO_VACIO);
    sincronizador.detener();
  });
});
