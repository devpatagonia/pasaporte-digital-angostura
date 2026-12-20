// Rondas de quiz (HU08, decision del usuario del 19/12/2026): una estacion con desafio queda
// completada solo al superar una ronda. Fase A: solo local, sin evento propio. SQLite real.
import type { BaseDatos } from './baseDatos';
import { cargarContenido } from './cargaContenido';
import { avanceSesion, estadoEstaciones } from './consultas';
import type { Dependencias } from './dependencias';
import { eventosDeSesion } from './eventos';
import {
  crearBaseDePrueba,
  dependenciasDePrueba,
  leerContenidoPrueba,
  superarRonda,
  type BaseDePrueba,
} from './pruebas/utilidades';
import { responderDesafio } from './repoDesafios';
import {
  aPlumas,
  registrarRonda,
  rondaCoherente,
  rondasDeSesion,
  type EntradaRonda,
} from './repoRondas';
import { cerrarSesion, iniciarSesion, type Sesion } from './repoSesion';
import { registrarVisita } from './repoVisitas';

const BASE: EntradaRonda = {
  codigo_estacion: 'EST-01',
  modo: 'guardaparques',
  cantidad: 10,
  aciertos: 8,
  errores: 2,
  gotas_restantes: 1,
  plumas: 2,
  superada: true,
  mejor_racha: 4,
  falladas: [],
};

describe('rondaCoherente (valores de la ronda)', () => {
  it('acepta una ronda superada y una perdida coherentes', () => {
    expect(rondaCoherente(BASE)).toBe(true);
    // Superada con media gota: dominio/ronda.ts entrega la parte entera (0).
    expect(rondaCoherente({ ...BASE, gotas_restantes: 0 })).toBe(true);
    expect(
      rondaCoherente({
        ...BASE,
        superada: false,
        plumas: 0,
        gotas_restantes: 0,
        aciertos: 7,
        errores: 3,
      }),
    ).toBe(true);
    // Ronda abandonada a medias (no superada): menos respuestas que la cantidad.
    expect(rondaCoherente({ ...BASE, superada: false, plumas: 0, aciertos: 1, errores: 0 })).toBe(
      true,
    );
  });

  it.each<[string, Partial<EntradaRonda>]>([
    ['modo desconocido', { modo: 'facil' as never }],
    ['cantidad fuera de 5/10/15/20', { cantidad: 6 as never }],
    ['plumas fuera de 0..3', { plumas: 4 as never }],
    ['aciertos negativos', { aciertos: -1 }],
    ['errores no enteros', { errores: 1.5 }],
    ['gotas negativas', { gotas_restantes: -1 }],
    ['aciertos + errores > cantidad', { aciertos: 9, errores: 2 }],
    ['no superada con plumas', { superada: false, plumas: 1, gotas_restantes: 0 }],
    ['superada sin plumas', { plumas: 0 }],
    ['superada no booleana', { superada: 1 as never }],
    ['aciertos NaN', { aciertos: Number.NaN }],
  ])('rechaza: %s', (_, cambios) => {
    expect(rondaCoherente({ ...BASE, ...cambios })).toBe(false);
  });

  it('aPlumas normaliza lo leido de SQLite', () => {
    expect([null, undefined, 0, 1, 2, 3, 4, -1].map(aPlumas)).toEqual([0, 0, 0, 1, 2, 3, 0, 0]);
  });
});

describe('registrarRonda (SQLite)', () => {
  let base: BaseDePrueba;
  let db: BaseDatos;
  let deps: Dependencias;
  let sesion: Sesion;
  let avisos: number;

  beforeEach(async () => {
    base = await crearBaseDePrueba();
    db = base.db;
    avisos = 0;
    deps = { ...dependenciasDePrueba(), alRegistrarEvento: () => (avisos += 1) };
    await cargarContenido(db, leerContenidoPrueba(), deps);
    sesion = (await iniciarSesion(db, deps)).sesion;
  });
  afterEach(() => base.limpiar());

  const visitar = (entrada: string) => registrarVisita(db, { entrada, metodo: 'qr' }, deps);
  const contar = async (tabla: string) =>
    (await db.primero<{ n: number }>(`SELECT COUNT(*) AS n FROM ${tabla}`))?.n ?? 0;
  const estadoDe = async (codigo: string) =>
    (await estadoEstaciones(db, sesion)).find((e) => e.codigo === codigo);

  it('ronda superada: registrada, completa la estacion y guarda la fila con hora del dispositivo', async () => {
    await visitar('EST-01');
    avisos = 0;
    const eventosAntes = await contar('evento');
    const resultado = await registrarRonda(db, BASE, deps);
    expect(resultado).toEqual({
      estado: 'registrada',
      completadaAhora: true,
      mejoresPlumas: 2,
      insigniasNuevas: [],
    });
    expect(await estadoDe('EST-01')).toMatchObject({ estado: 'completada', plumas: 2 });

    const [ronda] = await rondasDeSesion(db, sesion.uuid_sesion);
    expect(ronda).toEqual({
      id: expect.stringMatching(/^[0-9a-f-]{36}$/),
      id_estacion: expect.any(Number),
      codigo_estacion: 'EST-01',
      modo: 'guardaparques',
      cantidad: 10,
      aciertos: 8,
      errores: 2,
      gotas_restantes: 1,
      plumas: 2,
      superada: true,
      mejor_racha: 4,
      ocurrido_en: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
    });
    // Fase A: la ronda no va a la cola de sincronizacion ni avisa al sincronizador.
    expect(await contar('evento')).toBe(eventosAntes);
    expect(avisos).toBe(0);
  });

  it('ronda no superada: se guarda pero no completa; no da plumas', async () => {
    await visitar('EST-02');
    const resultado = await superarRonda(db, 'EST-02', deps, {
      superada: false,
      plumas: 0,
      gotas_restantes: 0,
      aciertos: 1,
      errores: 3,
    });
    expect(resultado).toEqual({
      estado: 'registrada',
      completadaAhora: false,
      mejoresPlumas: 0,
      insigniasNuevas: [],
    });
    expect(await estadoDe('EST-02')).toMatchObject({ estado: 'visitada', plumas: 0 });
    expect(await contar('ronda_quiz')).toBe(1);
  });

  it('responder el desafio oficial no completa; solo la ronda superada (acertar el oficial no importa)', async () => {
    await visitar('EST-03');
    const fila = await db.primero<{ id_desafio: number; id_opcion: number }>(
      `SELECT d.id_desafio, o.id_opcion FROM desafio d
         JOIN estacion e ON e.id_estacion = d.id_estacion
         JOIN opcion o ON o.id_desafio = d.id_desafio
        WHERE e.codigo = 'EST-03' AND o.es_correcta = 1 LIMIT 1`,
    );
    await responderDesafio(db, fila!, deps);
    expect(await estadoDe('EST-03')).toMatchObject({ estado: 'visitada', completada: false });
    expect((await avanceSesion(db, sesion)).completadas).toBe(0);

    await superarRonda(db, 'EST-03', deps);
    expect(await estadoDe('EST-03')).toMatchObject({ estado: 'completada', completada: true });
    expect((await avanceSesion(db, sesion)).completadas).toBe(1);
  });

  it('mejores plumas: la maxima de las superadas; completadaAhora solo la primera vez', async () => {
    await visitar('EST-01');
    const r1 = await superarRonda(db, 'EST-01', deps, { plumas: 1 });
    const r2 = await superarRonda(db, 'EST-01', deps, { plumas: 3, aciertos: 5, errores: 0 });
    const r3 = await superarRonda(db, 'EST-01', deps, { plumas: 2 });
    const r4 = await superarRonda(db, 'EST-01', deps, {
      superada: false,
      plumas: 0,
      gotas_restantes: 0,
    });
    expect([r1, r2, r3, r4].map((r) => r.estado === 'registrada' && r.completadaAhora)).toEqual([
      true,
      false,
      false,
      false,
    ]);
    expect([r1, r2, r3, r4].map((r) => r.estado === 'registrada' && r.mejoresPlumas)).toEqual([
      1, 3, 3, 3,
    ]);
    expect(await estadoDe('EST-01')).toMatchObject({ estado: 'completada', plumas: 3 });
    expect(await contar('ronda_quiz')).toBe(4);
  });

  it('estacion no visitada (RN02): nada registrado y no crea visita', async () => {
    expect(await registrarRonda(db, { ...BASE, codigo_estacion: 'EST-04' }, deps)).toEqual({
      estado: 'estacion_no_visitada',
    });
    expect(await contar('ronda_quiz')).toBe(0);
    expect(await contar('visita_estacion')).toBe(0);
  });

  it.each([
    ['codigo inexistente', { codigo_estacion: 'EST-09' }],
    ['codigo ilegible', { codigo_estacion: 'hola' }],
    ['valores incoherentes', { superada: false, plumas: 2 as const }],
    ['cantidad invalida', { cantidad: 7 as never }],
  ])('invalida: %s -> nada registrado', async (_, cambios) => {
    await visitar('EST-01');
    expect(await registrarRonda(db, { ...BASE, ...cambios }, deps)).toEqual({
      estado: 'invalida',
    });
    expect(await contar('ronda_quiz')).toBe(0);
  });

  it('estacion sin desafio (EST-08): invalida aunque este visitada (se completa con la visita)', async () => {
    await visitar('EST-08');
    expect(await registrarRonda(db, { ...BASE, codigo_estacion: '8' }, deps)).toEqual({
      estado: 'invalida',
    });
    expect(await contar('ronda_quiz')).toBe(0);
    expect(await estadoDe('EST-08')).toMatchObject({ estado: 'completada', plumas: 0 });
  });

  it('normaliza el codigo como el lector: "1" y la URL del QR', async () => {
    await visitar('EST-01');
    expect((await superarRonda(db, '1', deps)).estado).toBe('registrada');
    expect((await superarRonda(db, 'https://pasaporte.ejemplo.cl/e/EST-01', deps)).estado).toBe(
      'registrada',
    );
    expect(await contar('ronda_quiz')).toBe(2);
  });

  it('RN01: una estacion de otra version no sirve para la sesion', async () => {
    await visitar('EST-01');
    const otra = { ...leerContenidoPrueba(), version: { numero: 99, estado: 'PRUEBA' } };
    expect((await cargarContenido(db, otra, deps)).estado).toBe('instalada');
    // La sesion sigue en su version: la ronda se registra contra SU estacion EST-01.
    const resultado = await superarRonda(db, 'EST-01', deps);
    expect(resultado.estado).toBe('registrada');
    const fila = await db.primero<{ id_version: number }>(
      `SELECT e.id_version FROM ronda_quiz q JOIN estacion e ON e.id_estacion = q.id_estacion`,
    );
    expect(fila?.id_version).toBe(sesion.id_version);
  });

  it('sin sesion activa: lanza sin_sesion_activa y no guarda nada', async () => {
    await visitar('EST-01');
    await cerrarSesion(db, sesion.uuid_sesion, deps);
    await expect(registrarRonda(db, BASE, deps)).rejects.toMatchObject({
      codigo: 'sin_sesion_activa',
    });
    expect(await contar('ronda_quiz')).toBe(0);
  });

  it('UUID que no es v4: lanza uuid_invalido y no guarda nada', async () => {
    await visitar('EST-01');
    await expect(
      registrarRonda(db, BASE, { ...deps, generarUuid: () => 'no-es-uuid' }),
    ).rejects.toMatchObject({ codigo: 'uuid_invalido' });
    expect(await contar('ronda_quiz')).toBe(0);
  });

  it('fallo simulado al insertar: no queda la ronda y la estacion sigue visitada', async () => {
    await visitar('EST-01');
    base.fallo.patron = /INSERT INTO ronda_quiz/;
    await expect(registrarRonda(db, BASE, deps)).rejects.toThrow(/Fallo simulado/);
    base.fallo.patron = null;
    expect(await contar('ronda_quiz')).toBe(0);
    expect(await estadoDe('EST-01')).toMatchObject({ estado: 'visitada' });
    // El reintento completa la estacion por primera vez.
    expect(await registrarRonda(db, BASE, deps)).toMatchObject({ completadaAhora: true });
  });

  describe('insignias al completar (mismo mecanismo que visitas y respuestas)', () => {
    /**
     * Ninguna regla actual depende de las rondas (recorrido_completo cuenta visitas). Para probar el
     * mecanismo se deja «Primeros pasos» (INS-01) cumplida pero sin otorgar: se quita su fila y su
     * evento en esta base temporal de prueba, como si la accion que la gatillo no la hubiera evaluado.
     * («Naturalista», otorgada por las mismas visitas, queda como estaba.)
     */
    const contarIns01 = async () =>
      (
        await db.primero<{ n: number }>(
          `SELECT COUNT(*) AS n FROM insignia_obtenida io JOIN insignia i ON i.id_insignia = io.id_insignia
            WHERE i.codigo = 'INS-01'`,
        )
      )?.n ?? 0;
    const dejarInsigniaSinOtorgar = async () => {
      for (const n of ['EST-01', 'EST-02', 'EST-03']) await visitar(n);
      const fila = await db.primero<{ uuid_evento: string }>(
        `SELECT io.uuid_evento FROM insignia_obtenida io JOIN insignia i ON i.id_insignia = io.id_insignia
          WHERE io.uuid_sesion = ? AND i.codigo = 'INS-01'`,
        [sesion.uuid_sesion],
      );
      expect(fila).not.toBeNull();
      await db.ejecutar('DELETE FROM insignia_obtenida WHERE uuid_evento = ?', [fila!.uuid_evento]);
      await db.ejecutar('DELETE FROM evento WHERE uuid_evento = ?', [fila!.uuid_evento]);
      avisos = 0;
    };

    it('la primera ronda superada otorga una vez, con su evento insignia_obtenida y aviso tras el COMMIT', async () => {
      await dejarInsigniaSinOtorgar();
      const primera = await superarRonda(db, 'EST-01', deps);
      expect(
        primera.estado === 'registrada' && primera.insigniasNuevas.map((i) => i.nombre),
      ).toEqual(['Primeros pasos']);
      expect(avisos).toBe(1);
      const eventos = (await eventosDeSesion(db, sesion.uuid_sesion)).filter(
        (e) => e.tipo === 'insignia_obtenida' && JSON.parse(e.carga).codigo_insignia === 'INS-01',
      );
      expect(eventos.map((e) => JSON.parse(e.carga))).toEqual([
        { tipo: 'insignia_obtenida', codigo_insignia: 'INS-01' },
      ]);
      // La hora de la insignia es la de la ronda que la otorgo.
      const [ronda] = await rondasDeSesion(db, sesion.uuid_sesion);
      expect(eventos[0].ocurrido_en).toBe(ronda.ocurrido_en);

      // Otra ronda superada de la misma estacion o una perdida no vuelven a otorgar.
      const segunda = await superarRonda(db, 'EST-01', deps, { plumas: 3 });
      expect(segunda).toMatchObject({ completadaAhora: false, insigniasNuevas: [] });
      expect(await contarIns01()).toBe(1);
      expect(avisos).toBe(1);
    });

    it('una ronda no superada tambien evalua insignias (Fase B: racha_maxima puede cumplirse perdiendo)', async () => {
      await dejarInsigniaSinOtorgar();
      const perdida = await superarRonda(db, 'EST-01', deps, {
        superada: false,
        plumas: 0,
        gotas_restantes: 0,
      });
      expect(perdida).toMatchObject({ completadaAhora: false, mejoresPlumas: 0 });
      expect(
        perdida.estado === 'registrada' && perdida.insigniasNuevas.map((i) => i.nombre),
      ).toEqual(['Primeros pasos']);
      expect(await contarIns01()).toBe(1);
      expect(avisos).toBe(1);
    });

    it('fallo al otorgar la insignia: se revierten la ronda, el evento y la insignia', async () => {
      await dejarInsigniaSinOtorgar();
      const eventosAntes = await contar('evento');
      base.fallo.patron = /INSERT INTO insignia_obtenida/;
      await expect(superarRonda(db, 'EST-01', deps)).rejects.toThrow(/Fallo simulado/);
      base.fallo.patron = null;
      expect(await contar('ronda_quiz')).toBe(0);
      expect(await contarIns01()).toBe(0);
      expect(await contar('evento')).toBe(eventosAntes);
      expect(avisos).toBe(0);
    });
  });

  it('CP-09: tras un cierre forzado se recuperan rondas, plumas y estacion completada', async () => {
    await visitar('EST-01');
    await visitar('EST-02');
    await superarRonda(db, 'EST-01', deps, { plumas: 3, aciertos: 5, errores: 0 });
    await superarRonda(db, 'EST-02', deps, { superada: false, plumas: 0, gotas_restantes: 0 });
    const rondasAntes = await rondasDeSesion(db, sesion.uuid_sesion);
    const estadosAntes = await estadoEstaciones(db, sesion);

    // Otra conexion SIN cerrar la primera (la app murio sin cerrar).
    const reabierta = await base.reabrir();
    expect(await rondasDeSesion(reabierta, sesion.uuid_sesion)).toEqual(rondasAntes);
    expect(await estadoEstaciones(reabierta, sesion)).toEqual(estadosAntes);
    expect(estadosAntes.slice(0, 2).map((e) => [e.estado, e.plumas])).toEqual([
      ['completada', 3],
      ['visitada', 0],
    ]);
    // Y sigue registrando sobre la base reabierta: la siguiente superada ya no «completa ahora».
    expect(await superarRonda(reabierta, 'EST-01', deps)).toMatchObject({
      completadaAhora: false,
      mejoresPlumas: 3,
    });
  });
});
