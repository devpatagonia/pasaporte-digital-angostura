import type { BaseDatos } from './baseDatos';
import { cargarContenido } from './cargaContenido';
import { avanceSesion, estadoEstaciones } from './consultas';
import type { Dependencias } from './dependencias';
import { eventosDeSesion } from './eventos';
import {
  crearBaseDePrueba,
  dependenciasDePrueba,
  leerContenidoPrueba,
  type BaseDePrueba,
} from './pruebas/utilidades';
import { responderDesafio } from './repoDesafios';
import { iniciarSesion, type Sesion } from './repoSesion';
import { registrarVisita } from './repoVisitas';

interface OpcionFila {
  id_desafio: number;
  id_opcion: number;
  es_correcta: number;
}

describe('responderDesafio (RN05, CP-07)', () => {
  let base: BaseDePrueba;
  let db: BaseDatos;
  let deps: Dependencias;
  let sesion: Sesion;

  beforeEach(async () => {
    base = await crearBaseDePrueba();
    db = base.db;
    deps = dependenciasDePrueba();
    await cargarContenido(db, leerContenidoPrueba(), deps);
    sesion = (await iniciarSesion(db, deps)).sesion;
  });
  afterEach(() => base.limpiar());

  async function opcionesDeEstacion(codigo: string) {
    const filas = await db.consultar<OpcionFila>(
      `SELECT o.id_desafio, o.id_opcion, o.es_correcta FROM opcion o
         JOIN desafio d ON d.id_desafio = o.id_desafio
         JOIN estacion e ON e.id_estacion = d.id_estacion
        WHERE e.codigo = ? ORDER BY o.id_opcion`,
      [codigo],
    );
    return {
      id_desafio: filas[0].id_desafio,
      correcta: filas.find((f) => f.es_correcta === 1)!.id_opcion,
      incorrecta: filas.find((f) => f.es_correcta === 0)!.id_opcion,
    };
  }

  it('CP-07: mal y luego bien -> 2 respuestas con retroalimentacion; solo la primera es primer intento', async () => {
    await registrarVisita(db, { entrada: '1', metodo: 'qr' }, deps);
    const { id_desafio, correcta, incorrecta } = await opcionesDeEstacion('EST-01');

    const mal = await responderDesafio(db, { id_desafio, id_opcion: incorrecta }, deps);
    const bien = await responderDesafio(db, { id_desafio, id_opcion: correcta }, deps);
    expect(mal).toMatchObject({
      estado: 'registrada',
      es_correcta: false,
      es_primer_intento: true,
    });
    expect(bien).toMatchObject({
      estado: 'registrada',
      es_correcta: true,
      es_primer_intento: false,
    });
    expect(mal.estado === 'registrada' && mal.retroalimentacion).toMatch(/\[PRUEBA\]/);

    const respuestas = await db.consultar<{ es_primer_intento: number; es_correcta: number }>(
      'SELECT es_primer_intento, es_correcta FROM respuesta_desafio ORDER BY ocurrido_en',
    );
    expect(respuestas).toEqual([
      { es_primer_intento: 1, es_correcta: 0 },
      { es_primer_intento: 0, es_correcta: 1 },
    ]);

    const cargas = (await eventosDeSesion(db, sesion.uuid_sesion))
      .filter((e) => e.tipo === 'respuesta_desafio')
      .map((e) => JSON.parse(e.carga));
    expect(cargas).toEqual([
      { tipo: 'respuesta_desafio', id_desafio, id_opcion: incorrecta, es_primer_intento: true },
      { tipo: 'respuesta_desafio', id_desafio, id_opcion: correcta, es_primer_intento: false },
    ]);

    // RN03: respondida (aunque el primer intento fue incorrecto) -> estacion completada.
    expect((await estadoEstaciones(db, sesion))[0]).toMatchObject({ completada: true });
    // Dos respuestas al mismo desafio cuentan como un desafio respondido.
    expect((await avanceSesion(db, sesion)).desafiosRespondidos).toBe(1);
  });

  it('la base impide un segundo primer intento (indice parcial uq_primer_intento)', async () => {
    await registrarVisita(db, { entrada: '1', metodo: 'qr' }, deps);
    const { id_desafio, correcta } = await opcionesDeEstacion('EST-01');
    await responderDesafio(db, { id_desafio, id_opcion: correcta }, deps);
    const [evento] = (await eventosDeSesion(db, sesion.uuid_sesion)).filter(
      (e) => e.tipo === 'respuesta_desafio',
    );
    await expect(
      db.transaccion(async (tx) => {
        const uuid = deps.generarUuid();
        await tx.ejecutar(
          `INSERT INTO evento (uuid_evento, uuid_sesion, tipo, carga, ocurrido_en)
           VALUES (?, ?, 'respuesta_desafio', '{}', ?)`,
          [uuid, sesion.uuid_sesion, evento.ocurrido_en],
        );
        await tx.ejecutar(`INSERT INTO respuesta_desafio VALUES (?, ?, ?, ?, 1, 1, ?)`, [
          uuid,
          sesion.uuid_sesion,
          id_desafio,
          correcta,
          evento.ocurrido_en,
        ]);
      }),
    ).rejects.toThrow(/UNIQUE/);
    expect(await db.primero('SELECT COUNT(*) AS n FROM evento')).toEqual({ n: 2 });
  });

  it('no registra respuestas de estaciones no visitadas ni opciones ajenas', async () => {
    const est1 = await opcionesDeEstacion('EST-01');
    const est2 = await opcionesDeEstacion('EST-02');
    expect(
      await responderDesafio(db, { id_desafio: est1.id_desafio, id_opcion: est1.correcta }, deps),
    ).toEqual({
      estado: 'estacion_no_visitada',
    });
    await registrarVisita(db, { entrada: '1', metodo: 'qr' }, deps);
    expect(
      await responderDesafio(db, { id_desafio: est1.id_desafio, id_opcion: est2.correcta }, deps),
    ).toEqual({
      estado: 'invalida',
    });
    expect(await db.primero('SELECT COUNT(*) AS n FROM respuesta_desafio')).toEqual({ n: 0 });
    expect(
      await db.primero("SELECT COUNT(*) AS n FROM evento WHERE tipo = 'respuesta_desafio'"),
    ).toEqual({
      n: 0,
    });
  });

  it('fallo simulado: no queda ni la respuesta ni su evento', async () => {
    await registrarVisita(db, { entrada: '1', metodo: 'qr' }, deps);
    const { id_desafio, correcta } = await opcionesDeEstacion('EST-01');
    base.fallo.patron = /INSERT INTO respuesta_desafio/;
    await expect(responderDesafio(db, { id_desafio, id_opcion: correcta }, deps)).rejects.toThrow(
      /Fallo simulado/,
    );
    expect(
      await db.primero("SELECT COUNT(*) AS n FROM evento WHERE tipo = 'respuesta_desafio'"),
    ).toEqual({
      n: 0,
    });
    // El reintento sigue siendo el primer intento.
    base.fallo.patron = null;
    expect(await responderDesafio(db, { id_desafio, id_opcion: correcta }, deps)).toMatchObject({
      es_primer_intento: true,
    });
  });

  it('«Mente curiosa» al responder 4 desafios distintos', async () => {
    let ultima;
    for (const n of [1, 2, 3, 4]) {
      await registrarVisita(db, { entrada: String(n), metodo: 'qr' }, deps);
      const { id_desafio, incorrecta } = await opcionesDeEstacion(`EST-0${n}`);
      ultima = await responderDesafio(db, { id_desafio, id_opcion: incorrecta }, deps);
    }
    expect(ultima?.estado === 'registrada' && ultima.insigniasNuevas.map((i) => i.nombre)).toEqual([
      'Mente curiosa',
    ]);
  });
});
