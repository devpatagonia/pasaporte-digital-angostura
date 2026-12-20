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
    // Claves estables (parte 5b): codigo de estacion + orden de la opcion, nunca ids de SQLite.
    const orden = async (id: number) =>
      (await db.primero<{ orden: number }>('SELECT orden FROM opcion WHERE id_opcion = ?', [id]))
        ?.orden;
    expect(cargas).toEqual([
      {
        tipo: 'respuesta_desafio',
        codigo_estacion: 'EST-01',
        orden_opcion: await orden(incorrecta),
        es_primer_intento: true,
      },
      {
        tipo: 'respuesta_desafio',
        codigo_estacion: 'EST-01',
        orden_opcion: await orden(correcta),
        es_primer_intento: false,
      },
    ]);
    expect(cargas.every((c) => !('id_desafio' in c) && !('id_opcion' in c))).toBe(true);

    // Regla del 19/12/2026: responder el desafio oficial (bien o mal) ya no completa la estacion;
    // la completa una ronda de quiz superada (repoRondas.test.ts).
    expect((await estadoEstaciones(db, sesion))[0]).toMatchObject({ completada: false });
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
        await tx.ejecutar(
          `INSERT INTO respuesta_desafio
           (uuid_evento, uuid_sesion, id_desafio, id_opcion, es_correcta, es_primer_intento, ocurrido_en)
           VALUES (?, ?, ?, ?, 1, 1, ?)`,
          [uuid, sesion.uuid_sesion, id_desafio, correcta, evento.ocurrido_en],
        );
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

  it('CP-07: cada respuesta queda enlazada a su propio evento pendiente (misma transaccion)', async () => {
    await registrarVisita(db, { entrada: '1', metodo: 'qr' }, deps);
    const { id_desafio, correcta, incorrecta } = await opcionesDeEstacion('EST-01');
    await responderDesafio(db, { id_desafio, id_opcion: incorrecta }, deps);
    await responderDesafio(db, { id_desafio, id_opcion: correcta }, deps);
    const filas = await db.consultar<{
      es_primer_intento: number;
      tipo: string;
      estado: string;
      carga: string;
      r_ocurrido: string;
      e_ocurrido: string;
    }>(
      `SELECT r.es_primer_intento, e.tipo, e.estado, e.carga,
              r.ocurrido_en AS r_ocurrido, e.ocurrido_en AS e_ocurrido
         FROM respuesta_desafio r JOIN evento e ON e.uuid_evento = r.uuid_evento
        ORDER BY r.ocurrido_en`,
    );
    expect(filas).toHaveLength(2);
    for (const fila of filas) {
      expect(fila).toMatchObject({ tipo: 'respuesta_desafio', estado: 'pendiente' });
      expect(fila.r_ocurrido).toBe(fila.e_ocurrido);
      // La carga del evento dice lo mismo que la fila local.
      expect(JSON.parse(fila.carga).es_primer_intento).toBe(fila.es_primer_intento === 1);
    }
    expect(filas.map((f) => f.es_primer_intento)).toEqual([1, 0]);
  });

  it('fallo tardio (al otorgar la insignia): se revierten respuesta, su evento y la insignia', async () => {
    // Tres desafios respondidos; el cuarto otorga «Mente curiosa» (umbral 4).
    for (const n of [1, 2, 3]) {
      await registrarVisita(db, { entrada: String(n), metodo: 'qr' }, deps);
      const { id_desafio, incorrecta } = await opcionesDeEstacion(`EST-0${n}`);
      await responderDesafio(db, { id_desafio, id_opcion: incorrecta }, deps);
    }
    await registrarVisita(db, { entrada: '4', metodo: 'qr' }, deps);
    const { id_desafio, correcta } = await opcionesDeEstacion('EST-04');
    const contar = async (sql: string) => (await db.primero<{ n: number }>(sql))?.n;
    const foto = async () => ({
      respuestas: await contar('SELECT COUNT(*) AS n FROM respuesta_desafio'),
      eventos: await contar('SELECT COUNT(*) AS n FROM evento'),
      insignias: await contar('SELECT COUNT(*) AS n FROM insignia_obtenida'),
    });
    const antes = await foto();

    // Falla despues de escribir evento(respuesta_desafio), respuesta_desafio y evento(insignia).
    base.fallo.patron = /INSERT INTO insignia_obtenida/;
    await expect(responderDesafio(db, { id_desafio, id_opcion: correcta }, deps)).rejects.toThrow(
      /Fallo simulado/,
    );
    expect(await foto()).toEqual(antes);
    expect((await estadoEstaciones(db, sesion))[3]).toMatchObject({ estado: 'visitada' });

    // Reintento: sigue siendo el primer intento y la insignia se otorga una sola vez.
    base.fallo.patron = null;
    const reintento = await responderDesafio(db, { id_desafio, id_opcion: correcta }, deps);
    expect(reintento).toMatchObject({ estado: 'registrada', es_primer_intento: true });
    expect(
      reintento.estado === 'registrada' && reintento.insigniasNuevas.map((i) => i.nombre),
    ).toEqual(['Mente curiosa']);
    expect(await foto()).toEqual({
      respuestas: (antes.respuestas ?? 0) + 1,
      eventos: (antes.eventos ?? 0) + 2,
      insignias: (antes.insignias ?? 0) + 1,
    });
  });

  it('estacion no visitada: nada registrado aunque la opcion sea valida, y no crea visita', async () => {
    const { id_desafio, incorrecta } = await opcionesDeEstacion('EST-02');
    const eventosAntes = (await eventosDeSesion(db, sesion.uuid_sesion)).length;
    expect(await responderDesafio(db, { id_desafio, id_opcion: incorrecta }, deps)).toEqual({
      estado: 'estacion_no_visitada',
    });
    expect(await db.primero('SELECT COUNT(*) AS n FROM respuesta_desafio')).toEqual({ n: 0 });
    expect(await db.primero('SELECT COUNT(*) AS n FROM visita_estacion')).toEqual({ n: 0 });
    expect((await eventosDeSesion(db, sesion.uuid_sesion)).length).toBe(eventosAntes);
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
