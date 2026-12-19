import { cargarContenido } from './cargaContenido';
import { coleccionSesion } from './coleccion';
import { avanceSesion, pasaporteSesion } from './consultas';
import { insigniasSesion } from './insignias';
import {
  crearBaseDePrueba,
  dependenciasDePrueba,
  leerContenidoPrueba,
  superarRonda,
} from './pruebas/utilidades';
import type { BaseDePrueba } from './pruebas/utilidades';
import {
  CLAVE_ULTIMA_CONSULTA,
  CLAVE_ULTIMA_CONSULTA_CENTRO,
  guardarAjuste,
  leerAjuste,
} from './repoActualizacion';
import {
  AVISO_BORRADO_VACIO,
  borrarVisitaLocal,
  borradosPendientes,
  descartarAvisosBorrado,
  leerAvisoBorrado,
  leerRegistroPorBorrar,
  prepararLimpiezaToken,
  reiniciarDispositivoLocal,
  terminarLimpiezaToken,
} from './repoBorrado';
import { responderDesafio } from './repoDesafios';
import { guardarPinCentro, leerConfiguracionLocal } from './repoPin';
import { cerrarSesion, guardarConsentimiento, iniciarSesion, sesionActiva } from './repoSesion';
import {
  aplicarResultadoLote,
  CLAVE_ULTIMO_ENVIO,
  lotePendiente,
  marcarRegistroDespachado,
  marcarSesionRegistrada,
  resumenPendientesReinicio,
} from './repoSincronizacion';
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
    await superarRonda(db, 'EST-01', deps);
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
    expect(await reabierta.consultar('SELECT * FROM ronda_quiz')).toEqual([]);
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
    // Desde el 19/12/2026 la estacion con desafio se completa al superar una ronda.
    expect((await superarRonda(db, 'EST-01', deps, { plumas: 3 })).estado).toBe('registrada');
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
    await superarRonda(db, 'EST-01', deps, { plumas: 1 });
    await superarRonda(db, 'EST-01', deps, { superada: false, plumas: 0, gotas_restantes: 0 });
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
    // Las rondas de la visita borrada desaparecen; las de la sobreviviente quedan (RNF09, RN01).
    expect(
      await reabierta.consultar('SELECT uuid_sesion, plumas FROM ronda_quiz ORDER BY rowid'),
    ).toEqual([{ uuid_sesion: sobreviviente.uuid_sesion, plumas: 3 }]);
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

  describe('HU20 · reinicio local en una transaccion', () => {
    const hashValido = 'dc12316db4ef89cff143e5b15819180ecf503322c44dd22c1be7c904da446ca5';
    const salValida = '0123456789abcdef0123456789abcdef';

    it('borra todas las sesiones, encola limpiar sin evidencia, silencia HU14 y conserva PIN y contenido', async () => {
      const { db } = base;
      // 1) Borrado pendiente previo de HU14 + un aviso confirmado previo.
      const sHu14Confirmada = (await iniciarSesion(db, deps)).sesion;
      await marcarSesionRegistrada(db, sHu14Confirmada.uuid_sesion, deps.ahora());
      await borrarVisitaLocal(db, sHu14Confirmada.uuid_sesion);
      await prepararLimpiezaToken(db, sHu14Confirmada.uuid_sesion, 'confirmado');
      await terminarLimpiezaToken(db, sHu14Confirmada.uuid_sesion);

      const sHu14Pendiente = (await iniciarSesion(db, deps)).sesion;
      await marcarSesionRegistrada(db, sHu14Pendiente.uuid_sesion, deps.ahora());
      await borrarVisitaLocal(db, sHu14Pendiente.uuid_sesion);

      // 2) Sesion cerrada en v2 y sesion activa en v3, con avance, registro despachado y ajustes.
      const sCerrada = (await iniciarSesion(db, deps)).sesion;
      await registrarVisita(db, { entrada: '1', metodo: 'qr' }, deps);
      await cerrarSesion(db, sCerrada.uuid_sesion, deps);

      await cargarContenido(db, contenido(3), deps);
      const sActiva = (await iniciarSesion(db, deps)).sesion;
      await registrarVisita(db, { entrada: '1', metodo: 'manual' }, deps);
      expect((await superarRonda(db, 'EST-01', deps)).estado).toBe('registrada');
      await marcarRegistroDespachado(db, sActiva.uuid_sesion);
      await guardarAjuste(db, CLAVE_ULTIMO_ENVIO, deps.ahora());
      await guardarAjuste(db, CLAVE_ULTIMA_CONSULTA, '2026-11-29T10:00:00.000Z');
      await guardarAjuste(db, CLAVE_ULTIMA_CONSULTA_CENTRO, '2026-11-29T10:00:00.000Z');
      await guardarPinCentro(db, { pin_reinicio_hash: hashValido, pin_sal: salValida }, deps.ahora);

      const uuids = await reiniciarDispositivoLocal(db);
      expect(uuids).toEqual([sCerrada.uuid_sesion, sActiva.uuid_sesion]);

      const reabierta = await base.reabrir();
      expect(await reabierta.consultar('SELECT * FROM sesion')).toEqual([]);
      expect(await reabierta.consultar('SELECT * FROM evento')).toEqual([]);
      expect(await reabierta.consultar('SELECT * FROM visita_estacion')).toEqual([]);
      expect(await reabierta.consultar('SELECT * FROM ronda_quiz')).toEqual([]);
      expect(await reabierta.consultar('SELECT * FROM registro_sesion_despachado')).toEqual([]);
      expect(await reabierta.consultar('SELECT * FROM aviso_borrado')).toEqual([]);
      expect(await leerAjuste(reabierta, CLAVE_ULTIMO_ENVIO)).toBeNull();
      expect(await leerAjuste(reabierta, CLAVE_ULTIMA_CONSULTA)).toBe('2026-11-29T10:00:00.000Z');
      expect(await leerAjuste(reabierta, CLAVE_ULTIMA_CONSULTA_CENTRO)).toBe(
        '2026-11-29T10:00:00.000Z',
      );
      // Purga v2 (ya sin uso) y conserva la vigente (v3) y configuracion_local.
      expect(await reabierta.consultar('SELECT numero FROM version_recorrido')).toEqual([
        { numero: 3 },
      ]);
      expect(await leerConfiguracionLocal(reabierta)).toEqual({
        pin_reinicio_hash: hashValido,
        pin_sal: salValida,
        intentos_fallidos: 0,
        bloqueado_hasta: null,
        bloqueado_desde: null,
      });

      // Las filas en fase limpiar van primero; el pendiente de HU14 queda detras con avisar = 0.
      expect(await borradosPendientes(reabierta)).toEqual([
        { uuid_sesion: sCerrada.uuid_sesion, evidencia_envio: 0, fase: 'limpiar' },
        { uuid_sesion: sActiva.uuid_sesion, evidencia_envio: 0, fase: 'limpiar' },
        { uuid_sesion: sHu14Pendiente.uuid_sesion, evidencia_envio: 1, fase: 'pendiente' },
      ]);
      expect(await leerRegistroPorBorrar(reabierta, sHu14Pendiente.uuid_sesion)).toMatchObject({
        avisar: 0,
      });
      expect(await leerRegistroPorBorrar(reabierta, sCerrada.uuid_sesion)).toEqual({
        registro_posiblemente_despachado: 0,
        registrada_en: null,
        reconfirmar_en: null,
        avisar: 0,
      });
      expect(await leerRegistroPorBorrar(reabierta, sActiva.uuid_sesion)).toEqual({
        registro_posiblemente_despachado: 0,
        registrada_en: null,
        reconfirmar_en: null,
        avisar: 0,
      });

      // El siguiente visitante no ve avisos ni pendientes de visitas anteriores.
      expect(await leerAvisoBorrado(reabierta)).toEqual(AVISO_BORRADO_VACIO);

      // Al concluir el pendiente de HU14 con avisar = 0, prepararLimpiezaToken no escribe en aviso_borrado.
      await prepararLimpiezaToken(reabierta, sHu14Pendiente.uuid_sesion, 'confirmado');
      expect(await reabierta.consultar('SELECT * FROM aviso_borrado')).toEqual([]);
      expect(await leerAvisoBorrado(reabierta)).toEqual(AVISO_BORRADO_VACIO);
    });

    it('revierte todo si falla SQLite durante el reinicio local', async () => {
      const { db } = base;
      const s1 = (await iniciarSesion(db, deps)).sesion;
      await registrarVisita(db, { entrada: '1', metodo: 'qr' }, deps);
      await superarRonda(db, 'EST-01', deps);
      await db.ejecutar("INSERT INTO aviso_borrado (resultado) VALUES ('confirmado')");

      base.fallo.patron = /DELETE FROM aviso_borrado/;
      await expect(reiniciarDispositivoLocal(db)).rejects.toThrow();
      base.fallo.patron = null;

      expect((await sesionActiva(db))?.uuid_sesion).toBe(s1.uuid_sesion);
      expect(await db.consultar('SELECT * FROM visita_estacion')).toHaveLength(1);
      expect(await db.consultar('SELECT * FROM ronda_quiz')).toHaveLength(1);
      expect(await borradosPendientes(db)).toEqual([]);
      expect(await db.consultar('SELECT resultado FROM aviso_borrado')).toEqual([
        { resultado: 'confirmado' },
      ]);
    });

    it('resumenPendientesReinicio cuenta pendientes de todas las sesiones y separa los con consentimiento', async () => {
      const { db } = base;
      expect(await resumenPendientesReinicio(db)).toEqual({
        totalPendientes: 0,
        pendientesConConsentimiento: 0,
      });

      // Sesion 1 cerrada con consentimiento aceptado: 1 confirmado + 1 rechazado + 1 pendiente (cierre).
      const s1 = (await iniciarSesion(db, deps)).sesion;
      await guardarConsentimiento(db, s1.uuid_sesion, 'aceptado');
      await registrarVisita(db, { entrada: '1', metodo: 'qr' }, deps);
      await registrarVisita(db, { entrada: '2', metodo: 'manual' }, deps);
      const lote1 = await lotePendiente(db, s1.uuid_sesion);
      await aplicarResultadoLote(
        db,
        lote1.map((e) => e.uuid_evento),
        {
          aceptados: [lote1[0].uuid_evento],
          rechazados: [{ uuid: lote1[1].uuid_evento, motivo: 'motivo' }],
        },
        deps.ahora(),
      );
      await cerrarSesion(db, s1.uuid_sesion, deps);

      // Sesion 2 activa sin consentimiento: 1 evento pendiente.
      const s2 = (await iniciarSesion(db, deps)).sesion;
      await guardarConsentimiento(db, s2.uuid_sesion, 'rechazado');
      await registrarVisita(db, { entrada: '1', metodo: 'qr' }, deps);

      expect(await resumenPendientesReinicio(db)).toEqual({
        totalPendientes: 2,
        pendientesConConsentimiento: 1,
      });
    });
  });
});
