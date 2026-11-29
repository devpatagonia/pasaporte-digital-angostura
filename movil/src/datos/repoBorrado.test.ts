import { cargarContenido } from './cargaContenido';
import { coleccionSesion } from './coleccion';
import { avanceSesion, pasaporteSesion } from './consultas';
import { insigniasSesion } from './insignias';
import { crearBaseDePrueba, dependenciasDePrueba, leerContenidoPrueba } from './pruebas/utilidades';
import type { BaseDePrueba } from './pruebas/utilidades';
import { guardarAjuste, leerAjuste } from './repoActualizacion';
import {
  AVISO_BORRADO_VACIO,
  borrarVisitaLocal,
  borradosPendientes,
  descartarAvisosBorrado,
  leerAvisoBorrado,
  prepararLimpiezaToken,
  terminarLimpiezaToken,
} from './repoBorrado';
import { responderDesafio } from './repoDesafios';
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

  it('conserva el progreso real de una visita sobreviviente y purga solo la versión sin referencias (RN01)', async () => {
    const { db } = base;
    // Visita sobreviviente en versión 2 con progreso real: 3 visitas, desafío respondido, especies e insignias.
    const { sesion: sobreviviente } = await iniciarSesion(db, deps);
    await registrarVisita(db, { entrada: '1', metodo: 'qr' }, deps);
    await registrarVisita(db, { entrada: '2', metodo: 'manual' }, deps);
    await registrarVisita(db, { entrada: '3', metodo: 'qr' }, deps);
    const desafioV2 = await db.primero<{ id_desafio: number; id_opcion: number }>(
      `SELECT d.id_desafio, o.id_opcion
         FROM desafio d
         JOIN opcion o ON o.id_desafio = d.id_desafio
         JOIN estacion e ON e.id_estacion = d.id_estacion
        WHERE e.id_version = ? AND e.codigo = 'EST-01' AND o.es_correcta = 1`,
      [sobreviviente.id_version],
    );
    expect(desafioV2).not.toBeNull();
    const respV2 = await responderDesafio(db, desafioV2!, deps);
    expect(respV2.estado).toBe('registrada');
    await cerrarSesion(db, sobreviviente.uuid_sesion, deps);

    const avanceAntes = await avanceSesion(db, sobreviviente);
    const pasaporteAntes = await pasaporteSesion(db, sobreviviente);
    const coleccionAntes = await coleccionSesion(db, sobreviviente);
    const insigniasAntes = await insigniasSesion(db, sobreviviente);
    expect(avanceAntes.visitadas).toBe(3);
    expect(avanceAntes.completadas).toBeGreaterThanOrEqual(1);
    expect(avanceAntes.especiesDescubiertas).toBeGreaterThan(0);
    expect(avanceAntes.insignias.length).toBeGreaterThanOrEqual(1);

    // Visita activa en versión 3 con su propio progreso; luego se instala versión 4 como vigente.
    await cargarContenido(db, contenido(3), deps);
    const { sesion: activaV3 } = await iniciarSesion(db, deps);
    expect(activaV3.id_version).not.toBe(sobreviviente.id_version);
    await registrarVisita(db, { entrada: '1', metodo: 'manual' }, deps);
    const desafioV3 = await db.primero<{ id_desafio: number; id_opcion: number }>(
      `SELECT d.id_desafio, o.id_opcion
         FROM desafio d
         JOIN opcion o ON o.id_desafio = d.id_desafio
         JOIN estacion e ON e.id_estacion = d.id_estacion
        WHERE e.id_version = ? AND e.codigo = 'EST-01' AND o.es_correcta = 1`,
      [activaV3.id_version],
    );
    expect(desafioV3).not.toBeNull();
    await responderDesafio(db, desafioV3!, deps);
    await cargarContenido(db, contenido(4), deps);

    // Antes del borrado conviven v2 (sobreviviente), v3 (activa) y v4 (vigente).
    expect(await db.consultar('SELECT numero FROM version_recorrido ORDER BY numero')).toEqual([
      { numero: 2 },
      { numero: 3 },
      { numero: 4 },
    ]);

    // Al borrar la visita activa de v3: v2 y v4 permanecen; solo v3 se purga.
    expect(await borrarVisitaLocal(db, activaV3.uuid_sesion)).toBe(true);
    const reabierta = await base.reabrir();

    expect(
      await reabierta.consultar('SELECT numero FROM version_recorrido ORDER BY numero'),
    ).toEqual([{ numero: 2 }, { numero: 4 }]);
    expect(
      await reabierta.consultar('SELECT * FROM estacion WHERE id_version = ?', [
        activaV3.id_version,
      ]),
    ).toEqual([]);
    expect(
      await reabierta.consultar('SELECT * FROM sesion WHERE uuid_sesion = ?', [
        activaV3.uuid_sesion,
      ]),
    ).toEqual([]);
    expect(
      await reabierta.consultar('SELECT * FROM evento WHERE uuid_sesion = ?', [
        activaV3.uuid_sesion,
      ]),
    ).toEqual([]);

    // El progreso completo de la visita sobreviviente en v2 permanece intacto.
    expect(await avanceSesion(reabierta, sobreviviente)).toEqual(avanceAntes);
    expect(await pasaporteSesion(reabierta, sobreviviente)).toEqual(pasaporteAntes);
    expect(await coleccionSesion(reabierta, sobreviviente)).toEqual(coleccionAntes);
    expect(await insigniasSesion(reabierta, sobreviviente)).toEqual(insigniasAntes);
    expect(
      await reabierta.consultar('SELECT uuid_sesion FROM visita_estacion WHERE uuid_sesion = ?', [
        sobreviviente.uuid_sesion,
      ]),
    ).toHaveLength(3);
    expect(
      await reabierta.consultar('SELECT uuid_sesion FROM respuesta_desafio WHERE uuid_sesion = ?', [
        sobreviviente.uuid_sesion,
      ]),
    ).toHaveLength(1);
    expect(
      await reabierta.consultar('SELECT uuid_sesion FROM insignia_obtenida WHERE uuid_sesion = ?', [
        sobreviviente.uuid_sesion,
      ]),
    ).toHaveLength(avanceAntes.insignias.length);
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

  it('conserva fallos y confirmaciones previas al iniciar otro borrado local', async () => {
    const { db } = base;
    const s1 = (await iniciarSesion(db, deps)).sesion;
    await marcarSesionRegistrada(db, s1.uuid_sesion, deps.ahora());
    await borrarVisitaLocal(db, s1.uuid_sesion);
    await prepararLimpiezaToken(db, s1.uuid_sesion, 'fallido');
    await terminarLimpiezaToken(db, s1.uuid_sesion);

    const s2 = (await iniciarSesion(db, deps)).sesion;
    await marcarSesionRegistrada(db, s2.uuid_sesion, deps.ahora());
    await borrarVisitaLocal(db, s2.uuid_sesion);
    await prepararLimpiezaToken(db, s2.uuid_sesion, 'confirmado');
    await terminarLimpiezaToken(db, s2.uuid_sesion);

    // Un tercer borrado (incluso puramente local) no elimina fallos ni confirmaciones previas.
    const s3 = (await iniciarSesion(db, deps)).sesion;
    await borrarVisitaLocal(db, s3.uuid_sesion);
    const s4 = (await iniciarSesion(db, deps)).sesion;
    await marcarSesionRegistrada(db, s4.uuid_sesion, deps.ahora());
    await borrarVisitaLocal(db, s4.uuid_sesion);

    const reabierta = await base.reabrir();
    expect(await leerAvisoBorrado(reabierta)).toEqual({
      pendientes: 1,
      confirmados: 1,
      fallidos: 1,
      hastaIdConfirmado: 2,
      hastaIdFallido: 1,
    });
  });

  it('prepararLimpiezaToken es atómica (revierte fase si falla el aviso) e idempotente', async () => {
    const { db } = base;
    const s1 = (await iniciarSesion(db, deps)).sesion;
    await marcarSesionRegistrada(db, s1.uuid_sesion, deps.ahora());
    await borrarVisitaLocal(db, s1.uuid_sesion);

    base.fallo.patron = /INSERT INTO aviso_borrado/;
    await expect(prepararLimpiezaToken(db, s1.uuid_sesion, 'fallido')).rejects.toThrow();
    expect(await borradosPendientes(db)).toEqual([
      { uuid_sesion: s1.uuid_sesion, evidencia_envio: 1, fase: 'pendiente' },
    ]);
    expect(await leerAvisoBorrado(db)).toEqual({ ...AVISO_BORRADO_VACIO, pendientes: 1 });

    base.fallo.patron = null;
    await prepararLimpiezaToken(db, s1.uuid_sesion, 'fallido');
    // Repetir prepararLimpiezaToken sobre una fila ya en fase limpiar no duplica el aviso.
    await prepararLimpiezaToken(db, s1.uuid_sesion, 'fallido');
    await prepararLimpiezaToken(db, s1.uuid_sesion, 'confirmado');
    expect(await leerAvisoBorrado(db)).toEqual({
      pendientes: 0,
      confirmados: 0,
      fallidos: 1,
      hastaIdConfirmado: null,
      hastaIdFallido: 1,
    });
  });

  it('descartarAvisosBorrado respeta las cotas, conserva nuevos resultados y pendientes, y es idempotente', async () => {
    const { db } = base;
    const s1 = (await iniciarSesion(db, deps)).sesion;
    await marcarSesionRegistrada(db, s1.uuid_sesion, deps.ahora());
    await borrarVisitaLocal(db, s1.uuid_sesion);
    await prepararLimpiezaToken(db, s1.uuid_sesion, 'fallido');
    await terminarLimpiezaToken(db, s1.uuid_sesion);

    const s2 = (await iniciarSesion(db, deps)).sesion;
    await marcarSesionRegistrada(db, s2.uuid_sesion, deps.ahora());
    await borrarVisitaLocal(db, s2.uuid_sesion);
    await prepararLimpiezaToken(db, s2.uuid_sesion, 'confirmado');
    await terminarLimpiezaToken(db, s2.uuid_sesion);

    const s3 = (await iniciarSesion(db, deps)).sesion;
    await marcarSesionRegistrada(db, s3.uuid_sesion, deps.ahora());
    await borrarVisitaLocal(db, s3.uuid_sesion);

    const mostrado = await leerAvisoBorrado(db);
    expect(mostrado).toEqual({
      pendientes: 1,
      confirmados: 1,
      fallidos: 1,
      hastaIdConfirmado: 2,
      hastaIdFallido: 1,
    });

    // Antes de ejecutar el descarte llega un nuevo fallo (id_aviso = 3) de una cuarta visita.
    const s4 = (await iniciarSesion(db, deps)).sesion;
    await marcarSesionRegistrada(db, s4.uuid_sesion, deps.ahora());
    await borrarVisitaLocal(db, s4.uuid_sesion);
    await prepararLimpiezaToken(db, s4.uuid_sesion, 'fallido');
    await terminarLimpiezaToken(db, s4.uuid_sesion);

    await descartarAvisosBorrado(db, {
      hastaIdConfirmado: mostrado.hastaIdConfirmado,
      hastaIdFallido: mostrado.hastaIdFallido,
    });
    // Repetir el mismo descarte con las mismas cotas no borra el nuevo fallo.
    await descartarAvisosBorrado(db, {
      hastaIdConfirmado: mostrado.hastaIdConfirmado,
      hastaIdFallido: mostrado.hastaIdFallido,
    });

    const reabierta = await base.reabrir();
    expect(await leerAvisoBorrado(reabierta)).toEqual({
      pendientes: 1,
      confirmados: 0,
      fallidos: 1,
      hastaIdConfirmado: null,
      hastaIdFallido: 3,
    });
    expect(await borradosPendientes(reabierta)).toEqual([
      { uuid_sesion: s3.uuid_sesion, evidencia_envio: 1, fase: 'pendiente' },
    ]);
  });
});
