import { cargarContenido } from './cargaContenido';
import { crearBaseDePrueba, dependenciasDePrueba, leerContenidoPrueba } from './pruebas/utilidades';
import type { BaseDePrueba } from './pruebas/utilidades';
import { guardarAjuste, leerAjuste } from './repoActualizacion';
import { borrarVisitaLocal, borradosPendientes } from './repoBorrado';
import { cerrarSesion, iniciarSesion, sesionActiva } from './repoSesion';
import { CLAVE_ULTIMO_ENVIO, marcarSesionRegistrada } from './repoSincronizacion';
import { registrarVisita } from './repoVisitas';

describe('borrado local de la visita activa', () => {
  let base: BaseDePrueba;
  const deps = dependenciasDePrueba();
  const contenido = (numero: number) => ({
    ...leerContenidoPrueba(),
    version: { numero, estado: 'PRUEBA' },
  });

  beforeEach(async () => {
    base = await crearBaseDePrueba();
    await cargarContenido(base.db, contenido(2), deps);
  });
  afterEach(() => base.limpiar());

  it('borra la visita y la cola, y conserva otra sesión con su propia versión', async () => {
    const { db } = base;
    const { sesion: cerrada } = await iniciarSesion(db, deps);
    await cerrarSesion(db, cerrada.uuid_sesion, deps);
    await cargarContenido(db, contenido(3), deps);
    const { sesion } = await iniciarSesion(db, deps);
    await registrarVisita(db, { entrada: '1', metodo: 'manual' }, deps);
    await marcarSesionRegistrada(db, sesion.uuid_sesion, deps.ahora());
    await guardarAjuste(db, CLAVE_ULTIMO_ENVIO, deps.ahora());

    expect(await borrarVisitaLocal(db, cerrada.uuid_sesion)).toBe(false);
    expect(await borrarVisitaLocal(db, sesion.uuid_sesion)).toBe(true);
    const reabierta = await base.reabrir();
    expect(await sesionActiva(reabierta)).toBeNull();
    expect(await leerAjuste(reabierta, CLAVE_ULTIMO_ENVIO)).toBeNull();
    expect(
      await reabierta.consultar('SELECT numero FROM version_recorrido ORDER BY numero'),
    ).toEqual([{ numero: 2 }, { numero: 3 }]);
    expect(await reabierta.consultar('SELECT uuid_sesion, tipo FROM evento')).toEqual([
      { uuid_sesion: cerrada.uuid_sesion, tipo: 'cierre_sesion' },
    ]);
    expect(await reabierta.consultar('SELECT * FROM visita_estacion')).toEqual([]);
    expect(await borradosPendientes(reabierta)).toEqual([
      { uuid_sesion: sesion.uuid_sesion, evidencia_envio: 1, fase: 'pendiente' },
    ]);
  });

  it('libera la versión anterior cuando la visita borrada era su última referencia', async () => {
    const { db } = base;
    const { sesion } = await iniciarSesion(db, deps);
    await cargarContenido(db, contenido(3), deps);
    await borrarVisitaLocal(db, sesion.uuid_sesion);
    expect(await db.consultar('SELECT numero FROM version_recorrido')).toEqual([{ numero: 3 }]);
  });

  it('revierte la solicitud y la cascada si la transacción falla', async () => {
    const { db } = base;
    const { sesion } = await iniciarSesion(db, deps);
    await registrarVisita(db, { entrada: '1', metodo: 'manual' }, deps);
    base.fallo.patron = /DELETE FROM ajuste/;
    await expect(borrarVisitaLocal(db, sesion.uuid_sesion)).rejects.toThrow();
    expect((await sesionActiva(db))?.uuid_sesion).toBe(sesion.uuid_sesion);
    expect(await db.consultar('SELECT * FROM visita_estacion')).toHaveLength(1);
    expect(await borradosPendientes(db)).toEqual([]);
  });
});
