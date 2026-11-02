import type { BaseDatos } from './baseDatos';
import { cargarContenido } from './cargaContenido';
import { avanceSesion, estadoEstaciones, visitasDeSesion } from './consultas';
import type { Dependencias } from './dependencias';
import { eventosDeSesion } from './eventos';
import {
  crearBaseDePrueba,
  dependenciasDePrueba,
  leerContenidoPrueba,
  type BaseDePrueba,
} from './pruebas/utilidades';
import { insigniasObtenidas } from './repoInsignias';
import { iniciarSesion, type Sesion } from './repoSesion';
import { registrarVisita } from './repoVisitas';

describe('registrarVisita', () => {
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

  const contar = async (tabla: string) =>
    (await db.primero<{ n: number }>(`SELECT COUNT(*) AS n FROM ${tabla}`))?.n;

  it('CP-02 (datos): QR valido registra la visita y su evento con la misma clave', async () => {
    const resultado = await registrarVisita(
      db,
      { entrada: 'https://pasaporte.ejemplo.cl/e/EST-01', metodo: 'qr' },
      deps,
    );
    expect(resultado).toMatchObject({
      estado: 'registrada',
      estacion: { codigo: 'EST-01', orden: 1 },
      insigniasNuevas: [],
    });
    const visitas = await visitasDeSesion(db, sesion.uuid_sesion);
    const eventos = await eventosDeSesion(db, sesion.uuid_sesion);
    expect(visitas).toHaveLength(1);
    expect(eventos).toHaveLength(1);
    expect(visitas[0].uuid_evento).toBe(eventos[0].uuid_evento);
    expect(visitas[0].ocurrido_en).toBe(eventos[0].ocurrido_en);
    expect(JSON.parse(eventos[0].carga)).toEqual({
      tipo: 'visita_estacion',
      codigo_estacion: 'EST-01',
      metodo: 'qr',
    });
  });

  it('RN02: visitar dos veces la misma estacion deja 1 visita y 1 evento', async () => {
    await registrarVisita(db, { entrada: 'EST-02', metodo: 'manual' }, deps);
    const segunda = await registrarVisita(
      db,
      { entrada: 'https://pasaporte.ejemplo.cl/e/EST-02', metodo: 'qr' },
      deps,
    );
    expect(segunda).toMatchObject({ estado: 'ya_visitada', estacion: { codigo: 'EST-02' } });
    expect(await contar('visita_estacion')).toBe(1);
    expect(await contar('evento')).toBe(1);
  });

  it('CP-04 (datos): el ingreso manual habilita igual que el QR', async () => {
    const resultado = await registrarVisita(db, { entrada: '2', metodo: 'manual' }, deps);
    expect(resultado).toMatchObject({ estado: 'registrada', estacion: { codigo: 'EST-02' } });
    const [visita] = await visitasDeSesion(db, sesion.uuid_sesion);
    expect(visita).toMatchObject({ codigo: 'EST-02', metodo: 'manual' });
  });

  it.each(['EST-09', '42', 'hola', 'https://otro.cl/e/EST-01', ''])(
    'CP-03: codigo %p inexistente no registra nada',
    async (entrada) => {
      expect(await registrarVisita(db, { entrada, metodo: 'manual' }, deps)).toEqual({
        estado: 'codigo_invalido',
      });
      expect(await contar('visita_estacion')).toBe(0);
      expect(await contar('evento')).toBe(0);
    },
  );

  it('rechaza un metodo invalido y exige sesion activa', async () => {
    await expect(
      registrarVisita(db, { entrada: '1', metodo: 'nfc' as 'qr' }, deps),
    ).rejects.toMatchObject({ codigo: 'dato_invalido' });
    await db.ejecutar("UPDATE sesion SET cerrada_en = '2026-11-02T11:00:00.000Z'");
    await expect(registrarVisita(db, { entrada: '1', metodo: 'qr' }, deps)).rejects.toMatchObject({
      codigo: 'sin_sesion_activa',
    });
  });

  it('fallo simulado al insertar la visita: no queda ni la visita ni el evento', async () => {
    base.fallo.patron = /INSERT INTO visita_estacion/;
    await expect(registrarVisita(db, { entrada: '1', metodo: 'qr' }, deps)).rejects.toThrow(
      /Fallo simulado/,
    );
    expect(await contar('visita_estacion')).toBe(0);
    expect(await contar('evento')).toBe(0);

    // El reintento funciona y no deja duplicados.
    base.fallo.patron = null;
    expect((await registrarVisita(db, { entrada: '1', metodo: 'qr' }, deps)).estado).toBe(
      'registrada',
    );
    expect(await contar('visita_estacion')).toBe(1);
    expect(await contar('evento')).toBe(1);
  });

  it('fallo simulado al otorgar la insignia: se revierte tambien la visita que la gatillo', async () => {
    await registrarVisita(db, { entrada: '1', metodo: 'qr' }, deps);
    await registrarVisita(db, { entrada: '2', metodo: 'qr' }, deps);
    base.fallo.patron = /INSERT INTO insignia_obtenida/;
    await expect(registrarVisita(db, { entrada: '3', metodo: 'qr' }, deps)).rejects.toThrow(
      /Fallo simulado/,
    );
    expect(await contar('visita_estacion')).toBe(2);
    expect(await contar('evento')).toBe(2);
    expect(await contar('insignia_obtenida')).toBe(0);
  });

  it('el UUID de la visita es la clave del evento: un UUID repetido aborta todo', async () => {
    await registrarVisita(db, { entrada: '1', metodo: 'qr' }, deps);
    const [evento] = await eventosDeSesion(db, sesion.uuid_sesion);
    const repetido: Dependencias = { ...deps, generarUuid: () => evento.uuid_evento };
    await expect(registrarVisita(db, { entrada: '2', metodo: 'qr' }, repetido)).rejects.toThrow(
      /UNIQUE|PRIMARY/,
    );
    expect(await contar('visita_estacion')).toBe(1);
    expect(await contar('evento')).toBe(1);
  });

  it('CP-08 (base): la tercera estacion otorga «Primeros pasos» una sola vez', async () => {
    const r1 = await registrarVisita(db, { entrada: '1', metodo: 'qr' }, deps);
    const r2 = await registrarVisita(db, { entrada: '2', metodo: 'qr' }, deps);
    expect(r1.estado === 'registrada' && r1.insigniasNuevas).toEqual([]);
    expect(r2.estado === 'registrada' && r2.insigniasNuevas).toEqual([]);

    const r3 = await registrarVisita(db, { entrada: '3', metodo: 'qr' }, deps);
    if (r3.estado !== 'registrada') throw new Error('se esperaba registrada');
    const nombres = r3.insigniasNuevas.map((i) => i.nombre);
    expect(nombres).toContain('Primeros pasos');
    // 3 estaciones x 2 especies = 6 especies: tambien corresponde «Naturalista».
    expect(nombres).toEqual(['Primeros pasos', 'Naturalista']);

    // Repetir la tercera y visitar una cuarta no la vuelve a otorgar.
    await registrarVisita(db, { entrada: '3', metodo: 'qr' }, deps);
    const r4 = await registrarVisita(db, { entrada: '4', metodo: 'qr' }, deps);
    expect(r4.estado === 'registrada' && r4.insigniasNuevas).toEqual([]);

    const obtenidas = await insigniasObtenidas(db, sesion.uuid_sesion);
    expect(obtenidas.filter((i) => i.nombre === 'Primeros pasos')).toHaveLength(1);
    const eventosInsignia = (await eventosDeSesion(db, sesion.uuid_sesion)).filter(
      (e) => e.tipo === 'insignia_obtenida',
    );
    expect(eventosInsignia).toHaveLength(2);
    // Cada insignia_obtenida referencia su propio evento.
    const filas = await db.consultar<{ uuid_evento: string }>(
      'SELECT uuid_evento FROM insignia_obtenida ORDER BY id_insignia',
    );
    expect(filas.map((f) => f.uuid_evento).sort()).toEqual(
      eventosInsignia.map((e) => e.uuid_evento).sort(),
    );
  });

  it('«Pasaporte completo» al visitar las 8 estaciones', async () => {
    let ultima;
    for (let n = 1; n <= 8; n += 1) {
      ultima = await registrarVisita(db, { entrada: String(n), metodo: 'manual' }, deps);
    }
    expect(ultima?.estado === 'registrada' && ultima.insigniasNuevas.map((i) => i.nombre)).toEqual([
      'Pasaporte completo',
    ]);
    const avance = await avanceSesion(db, sesion);
    expect(avance).toMatchObject({ visitadas: 8, porcentaje: 100, especiesDescubiertas: 14 });
  });

  it('CP-05 (datos): dos visitas -> 2 visitadas y 6 pendientes', async () => {
    await registrarVisita(db, { entrada: '1', metodo: 'qr' }, deps);
    await registrarVisita(db, { entrada: '5', metodo: 'qr' }, deps);
    const estados = await estadoEstaciones(db, sesion);
    expect(estados.filter((e) => e.visitada).map((e) => e.codigo)).toEqual(['EST-01', 'EST-05']);
    expect(estados.filter((e) => !e.visitada)).toHaveLength(6);
    const avance = await avanceSesion(db, sesion);
    expect(avance).toMatchObject({
      totalEstaciones: 8,
      visitadas: 2,
      porcentaje: 25,
      completadas: 0,
    });
  });

  it('RN03: la estacion 8 (sin desafio) queda completada solo con la visita', async () => {
    await registrarVisita(db, { entrada: '8', metodo: 'manual' }, deps);
    const estados = await estadoEstaciones(db, sesion);
    expect(estados[7]).toMatchObject({ codigo: 'EST-08', visitada: true, completada: true });
    expect((await avanceSesion(db, sesion)).completadas).toBe(1);
  });
});
