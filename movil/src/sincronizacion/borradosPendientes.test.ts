import { generarToken, claveToken, crearAlmacenTokensMemoria } from './token';
import { crearSincronizador } from './sincronizador';
import { cargarContenido } from '@/datos/cargaContenido';
import type { DependenciasSincronizacion, RespuestaHttp } from '@/datos/dependencias';
import {
  crearBaseDePrueba,
  dependenciasDePrueba,
  leerContenidoPrueba,
  type BaseDePrueba,
} from '@/datos/pruebas/utilidades';
import { borrarVisitaLocal, borradosPendientes, leerAvisoBorrado } from '@/datos/repoBorrado';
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
    await deps.almacenTokens.guardar(clave, token);
    // registrada_en quedó nulo porque se perdió el 201.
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

  it('un timeout del POST no adelanta el DELETE mientras fetch siga en vuelo', async () => {
    const { db } = base;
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
    await guardarConsentimiento(db, uuid, 'aceptado');
    await registrarVisita(db, { entrada: '1', metodo: 'manual' }, depsDatos);
    const sincronizador = crearSincronizador(db, deps);
    const envio = sincronizador.sincronizar('apertura');
    await iniciado;
    jest.mocked(deps.programar).mock.calls[0][0]();
    await envio;
    expect(await sincronizador.borrarVisita(uuid)).toBe(true);
    await sincronizador.sincronizar('primer_plano');
    expect(fetch).toHaveBeenCalledTimes(1);
    liberar(respuesta(201));
    await eliminado;
    await sincronizador.sincronizar();
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(await leerAvisoBorrado(db)).toBe('confirmado');
  });
});
