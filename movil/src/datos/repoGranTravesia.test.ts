// Fase B del juego (contenido real version 106, migracion 013, decision del usuario del 19/12/2026):
//   - registrarRonda guarda mejor_racha y suma preguntas falladas en la misma transaccion;
//   - Gran Travesia: bloqueada hasta superar una ronda en cada estacion con desafio; superarla da
//     «Guardian del Biobio» (INS-18) una sola vez con su evento y el diploma con honores;
//   - «Corriente imparable» (racha_maxima 10) aun en una ronda perdida; «Vuelo perfecto» (experto, 3);
//   - CP-09 tras cierre forzado; borrado HU14 y reinicio HU20.
import type { BaseDatos } from './baseDatos';
import { cargarContenido } from './cargaContenido';
import { aciertosPrimerIntento } from './consultas';
import type { Dependencias } from './dependencias';
import { eventosDeSesion } from './eventos';
import { insigniasSesion } from './insignias';
import { preguntasFalladas } from './preguntasFalladas';
import {
  crearBaseDePrueba,
  dependenciasDePrueba,
  leerContenidoReal,
  superarRonda,
  type BaseDePrueba,
} from './pruebas/utilidades';
import { borrarVisitaLocal, reiniciarDispositivoLocal } from './repoBorrado';
import {
  estadoGranTravesia,
  estadoGranTravesiaSesion,
  granTravesiaCoherente,
  granTravesiasDeSesion,
  preguntasFalladasSesion,
  registrarGranTravesia,
  type EntradaGranTravesia,
  type ResultadoGranTravesia,
} from './repoGranTravesia';
import { rondasDeSesion, type ResultadoRonda } from './repoRondas';
import { cerrarSesion, iniciarSesion, type Sesion } from './repoSesion';
import { registrarVisita } from './repoVisitas';

const CON_DESAFIO = ['EST-01', 'EST-02', 'EST-03', 'EST-04', 'EST-05', 'EST-06', 'EST-07'];

const TRAVESIA: EntradaGranTravesia = {
  modo: 'guardaparques',
  aciertos: 18,
  errores: 2,
  gotas_restantes: 1,
  mejor_racha: 9,
  plumas: 2,
  superada: true,
  falladas: ['PRG-001', 'PRG-002'],
};

const PERDIDA: EntradaGranTravesia = {
  ...TRAVESIA,
  aciertos: 7,
  errores: 3,
  gotas_restantes: 0,
  mejor_racha: 4,
  plumas: 0,
  superada: false,
};

const nombres = (resultado: ResultadoRonda | ResultadoGranTravesia) =>
  resultado.estado === 'registrada' ? resultado.insigniasNuevas.map((i) => i.nombre) : null;

describe('Fase B del juego (contenido 106)', () => {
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
    expect(await cargarContenido(db, leerContenidoReal(), deps)).toMatchObject({
      estado: 'instalada',
      numero: 106,
    });
    sesion = (await iniciarSesion(db, deps)).sesion;
  });
  afterEach(() => base.limpiar());

  const visitar = async (codigo: string) =>
    expect(await registrarVisita(db, { entrada: codigo, metodo: 'qr' }, deps)).toMatchObject({
      estado: 'registrada',
    });
  const contar = async (tabla: string) =>
    (await db.primero<{ n: number }>(`SELECT COUNT(*) AS n FROM ${tabla}`))?.n ?? 0;
  /** Veces que la sesion obtuvo la insignia `codigo`, comprobando que cada una tiene su evento. */
  const vecesInsignia = async (codigo: string) => {
    const eventos = (await eventosDeSesion(db, sesion.uuid_sesion)).filter(
      (e) => e.tipo === 'insignia_obtenida' && JSON.parse(e.carga).codigo_insignia === codigo,
    );
    const filas = await db.primero<{ n: number }>(
      `SELECT COUNT(*) AS n FROM insignia_obtenida io
         JOIN insignia i ON i.id_insignia = io.id_insignia
         JOIN evento e ON e.uuid_evento = io.uuid_evento
        WHERE io.uuid_sesion = ? AND i.codigo = ?`,
      [sesion.uuid_sesion, codigo],
    );
    expect(filas?.n).toBe(eventos.length);
    return eventos.length;
  };
  /** Visita las 7 estaciones con desafio y supera una ronda en cada una (explorador, 2 plumas). */
  const desbloquear = async () => {
    for (const codigo of CON_DESAFIO) {
      await visitar(codigo);
      expect(await superarRonda(db, codigo, deps)).toMatchObject({ estado: 'registrada' });
    }
  };

  describe('registrarRonda: mejor_racha y preguntas falladas', () => {
    it('guarda mejor_racha y suma cada fallada una vez por ronda (repetidas en la ronda no suman)', async () => {
      await visitar('EST-01');
      await superarRonda(db, 'EST-01', deps, {
        mejor_racha: 4,
        falladas: ['PRG-003', 'PRG-001', 'PRG-003'],
      });
      expect(await preguntasFalladas(db, sesion.uuid_sesion)).toEqual(
        new Map([
          ['PRG-001', 1],
          ['PRG-003', 1],
        ]),
      );
      await superarRonda(db, 'EST-01', deps, {
        superada: false,
        plumas: 0,
        gotas_restantes: 0,
        mejor_racha: 0,
        falladas: ['PRG-003'],
      });
      expect(await preguntasFalladasSesion(db, sesion)).toEqual(
        new Map([
          ['PRG-001', 1],
          ['PRG-003', 2],
        ]),
      );
      expect((await rondasDeSesion(db, sesion.uuid_sesion)).map((r) => r.mejor_racha)).toEqual([
        4, 0,
      ]);
      // Solo locales: ni la ronda ni las falladas generan eventos.
      expect(
        (await eventosDeSesion(db, sesion.uuid_sesion)).filter(
          (e) => e.tipo !== 'visita_estacion' && e.tipo !== 'insignia_obtenida',
        ),
      ).toEqual([]);
    });

    it.each([
      ['falladas con el codigo del desafio oficial', { falladas: ['DESAFIO'] }],
      ['falladas con formato distinto', { falladas: ['prg-001'] }],
      ['falladas que no es lista', { falladas: 'PRG-001' as unknown as string[] }],
      ['mejor_racha mayor que la cantidad', { mejor_racha: 6 }],
      ['mejor_racha negativa', { mejor_racha: -1 }],
      ['mejor_racha no entera', { mejor_racha: 2.5 }],
    ])('invalida (%s): no guarda ronda, falladas ni insignias', async (_caso, cambios) => {
      await visitar('EST-01');
      const eventos = await contar('evento');
      expect(await superarRonda(db, 'EST-01', deps, cambios)).toEqual({ estado: 'invalida' });
      expect(await contar('ronda_quiz')).toBe(0);
      expect(await contar('pregunta_fallada')).toBe(0);
      expect(await contar('evento')).toBe(eventos);
    });

    it('fallo simulado al sumar falladas: se revierte la ronda entera', async () => {
      await visitar('EST-01');
      base.fallo.patron = /INSERT INTO pregunta_fallada/;
      await expect(superarRonda(db, 'EST-01', deps, { falladas: ['PRG-001'] })).rejects.toThrow(
        /Fallo simulado/,
      );
      base.fallo.patron = null;
      expect(await contar('ronda_quiz')).toBe(0);
      expect(await contar('pregunta_fallada')).toBe(0);
      expect(await vecesInsignia('INS-11')).toBe(0);
    });

    it('«Corriente imparable» al registrar una ronda PERDIDA con mejor_racha 10, una sola vez y con evento', async () => {
      await visitar('EST-02');
      expect(
        nombres(
          await superarRonda(db, 'EST-02', deps, {
            cantidad: 10,
            superada: false,
            plumas: 0,
            mejor_racha: 9,
            gotas_restantes: 0,
          }),
        ),
      ).toEqual([]);
      avisos = 0;
      const perdida = await superarRonda(db, 'EST-02', deps, {
        cantidad: 10,
        aciertos: 10,
        errores: 0,
        superada: false,
        plumas: 0,
        gotas_restantes: 0,
        mejor_racha: 10,
      });
      expect(perdida).toMatchObject({ estado: 'registrada', completadaAhora: false });
      expect(nombres(perdida)).toEqual(['Corriente imparable']);
      expect(avisos).toBe(1);
      expect(
        nombres(await superarRonda(db, 'EST-02', deps, { cantidad: 15, mejor_racha: 15 })),
      ).toEqual(['Primer vuelo']);
      expect(await vecesInsignia('INS-17')).toBe(1);
      const vista = await insigniasSesion(db, sesion);
      expect(vista.insignias.find((i) => i.nombre === 'Corriente imparable')).toMatchObject({
        condicion: 'Logra 10 aciertos seguidos',
        obtenida: true,
      });
    });

    it('«Vuelo perfecto» solo con 3 plumas en modo experto', async () => {
      await visitar('EST-03');
      expect(
        nombres(await superarRonda(db, 'EST-03', deps, { modo: 'guardaparques', plumas: 3 })),
      ).not.toContain('Vuelo perfecto');
      expect(
        nombres(await superarRonda(db, 'EST-03', deps, { modo: 'experto', plumas: 2 })),
      ).not.toContain('Vuelo perfecto');
      expect(
        nombres(await superarRonda(db, 'EST-03', deps, { modo: 'experto', plumas: 3 })),
      ).toEqual(['Vuelo perfecto']);
      expect(await superarRonda(db, 'EST-03', deps, { modo: 'experto', plumas: 3 })).toMatchObject({
        insigniasNuevas: [],
      });
      expect(await vecesInsignia('INS-16')).toBe(1);
      expect(
        (await insigniasSesion(db, sesion)).insignias.find((i) => i.nombre === 'Vuelo perfecto'),
      ).toMatchObject({ condicion: 'Consigue 3 plumas en modo Experto en 1 estación' });
    });
  });

  describe('Gran Travesia', () => {
    it('coherencia: 20 preguntas, racha 0..20, plumas segun superada y falladas PRG-NNN', () => {
      expect(granTravesiaCoherente(TRAVESIA)).toBe(true);
      expect(granTravesiaCoherente(PERDIDA)).toBe(true);
      expect(
        granTravesiaCoherente({ ...TRAVESIA, aciertos: 20, errores: 0, mejor_racha: 20 }),
      ).toBe(true);
      for (const cambios of [
        { aciertos: 19, errores: 2 },
        { mejor_racha: 21 },
        { mejor_racha: -1 },
        { gotas_restantes: 1.5 },
        { plumas: 0 as const },
        { superada: false },
        { modo: 'facil' as never },
        { falladas: ['DESAFIO'] },
      ]) {
        expect(granTravesiaCoherente({ ...TRAVESIA, ...cambios })).toBe(false);
      }
    });

    it('bloqueada sin rondas y con 6 de 7 estaciones; una ronda perdida no desbloquea', async () => {
      expect(await registrarGranTravesia(db, TRAVESIA, deps)).toEqual({ estado: 'bloqueada' });
      for (const codigo of CON_DESAFIO.slice(0, 6)) {
        await visitar(codigo);
        await superarRonda(db, codigo, deps);
      }
      await visitar('EST-07');
      await superarRonda(db, 'EST-07', deps, { superada: false, plumas: 0, gotas_restantes: 0 });
      expect(await estadoGranTravesia(db, sesion.uuid_sesion)).toEqual({
        desbloqueada: false,
        estacionesSuperadas: 6,
        totalEstaciones: 7,
        superada: false,
        mejoresPlumas: 0,
      });
      const eventos = await contar('evento');
      expect(await registrarGranTravesia(db, TRAVESIA, deps)).toEqual({ estado: 'bloqueada' });
      expect(await contar('gran_travesia')).toBe(0);
      expect(await contar('pregunta_fallada')).toBe(0);
      expect(await contar('evento')).toBe(eventos);
    });

    it('invalida no guarda nada; sin sesion activa lanza', async () => {
      await desbloquear();
      expect(await registrarGranTravesia(db, { ...TRAVESIA, mejor_racha: 21 }, deps)).toEqual({
        estado: 'invalida',
      });
      expect(await registrarGranTravesia(db, { ...TRAVESIA, falladas: ['DESAFIO'] }, deps)).toEqual(
        { estado: 'invalida' },
      );
      expect(await contar('gran_travesia')).toBe(0);
      await cerrarSesion(db, sesion.uuid_sesion, deps);
      await expect(registrarGranTravesia(db, TRAVESIA, deps)).rejects.toMatchObject({
        codigo: 'sin_sesion_activa',
      });
      expect(await contar('gran_travesia')).toBe(0);
    });

    it('desbloqueada: perdida, superada («Guardian del Biobio» una vez, con evento) y mejora de plumas', async () => {
      await desbloquear();
      expect(await estadoGranTravesiaSesion(db, sesion)).toEqual({
        desbloqueada: true,
        estacionesSuperadas: 7,
        totalEstaciones: 7,
        superada: false,
        mejoresPlumas: 0,
      });
      expect((await aciertosPrimerIntento(db, sesion)).conHonores).toBe(false);

      const perdida = await registrarGranTravesia(db, PERDIDA, deps);
      expect(perdida).toEqual({
        estado: 'registrada',
        superadaAhora: false,
        mejoresPlumas: 0,
        insigniasNuevas: [],
      });
      expect((await aciertosPrimerIntento(db, sesion)).conHonores).toBe(false);

      avisos = 0;
      const tiposAntes = (await eventosDeSesion(db, sesion.uuid_sesion)).length;
      const superada = await registrarGranTravesia(db, TRAVESIA, deps);
      expect(superada).toMatchObject({
        estado: 'registrada',
        superadaAhora: true,
        mejoresPlumas: 2,
      });
      expect(nombres(superada)).toEqual(['Guardián del Biobío']);
      expect(avisos).toBe(1);
      // La travesia no tiene evento propio: solo el de la insignia.
      const nuevos = (await eventosDeSesion(db, sesion.uuid_sesion)).slice(tiposAntes);
      expect(nuevos.map((e) => JSON.parse(e.carga))).toEqual([
        { tipo: 'insignia_obtenida', codigo_insignia: 'INS-18' },
      ]);
      const [, guardada] = await granTravesiasDeSesion(db, sesion.uuid_sesion);
      expect(nuevos[0].ocurrido_en).toBe(guardada.ocurrido_en);
      expect(guardada).toMatchObject({
        superada: true,
        plumas: 2,
        mejor_racha: 9,
        modo: 'guardaparques',
      });

      const otra = await registrarGranTravesia(
        db,
        { ...TRAVESIA, modo: 'experto', plumas: 3, falladas: ['PRG-002'] },
        deps,
      );
      expect(otra).toEqual({
        estado: 'registrada',
        superadaAhora: false,
        mejoresPlumas: 3,
        insigniasNuevas: [],
      });
      expect(await vecesInsignia('INS-18')).toBe(1);
      expect(await preguntasFalladas(db, sesion.uuid_sesion)).toEqual(
        new Map([
          ['PRG-001', 2],
          ['PRG-002', 3],
        ]),
      );
      expect(await estadoGranTravesia(db, sesion.uuid_sesion)).toMatchObject({
        superada: true,
        mejoresPlumas: 3,
      });
      expect(await aciertosPrimerIntento(db, sesion)).toMatchObject({ conHonores: true });
      expect(
        (await insigniasSesion(db, sesion)).insignias.find(
          (i) => i.nombre === 'Guardián del Biobío',
        ),
      ).toMatchObject({ condicion: 'Supera la Gran Travesía', obtenida: true });
    });

    it('una travesia perdida con mejor_racha 10 da «Corriente imparable»', async () => {
      await desbloquear();
      const perdida = await registrarGranTravesia(
        db,
        { ...PERDIDA, aciertos: 12, mejor_racha: 10 },
        deps,
      );
      expect(nombres(perdida)).toEqual(['Corriente imparable']);
      expect(await vecesInsignia('INS-17')).toBe(1);
      expect(await vecesInsignia('INS-18')).toBe(0);
    });

    it('fallo al otorgar la insignia: no queda travesia, falladas, evento ni insignia', async () => {
      await desbloquear();
      const eventos = await contar('evento');
      avisos = 0;
      base.fallo.patron = /INSERT INTO insignia_obtenida/;
      await expect(registrarGranTravesia(db, TRAVESIA, deps)).rejects.toThrow(/Fallo simulado/);
      base.fallo.patron = null;
      expect(await contar('gran_travesia')).toBe(0);
      expect(await contar('pregunta_fallada')).toBe(0);
      expect(await contar('evento')).toBe(eventos);
      expect(avisos).toBe(0);
    });

    it('CP-09: tras un cierre forzado se recuperan travesias, falladas, insignias y honores', async () => {
      await desbloquear();
      await registrarGranTravesia(db, PERDIDA, deps);
      await registrarGranTravesia(db, TRAVESIA, deps);
      const antes = {
        travesias: await granTravesiasDeSesion(db, sesion.uuid_sesion),
        estado: await estadoGranTravesia(db, sesion.uuid_sesion),
        falladas: await preguntasFalladas(db, sesion.uuid_sesion),
        rondas: await rondasDeSesion(db, sesion.uuid_sesion),
        insignias: await insigniasSesion(db, sesion),
        diploma: await aciertosPrimerIntento(db, sesion),
      };
      // Otra conexion SIN cerrar la primera (la app murio sin cerrar).
      const reabierta = await base.reabrir();
      expect({
        travesias: await granTravesiasDeSesion(reabierta, sesion.uuid_sesion),
        estado: await estadoGranTravesia(reabierta, sesion.uuid_sesion),
        falladas: await preguntasFalladas(reabierta, sesion.uuid_sesion),
        rondas: await rondasDeSesion(reabierta, sesion.uuid_sesion),
        insignias: await insigniasSesion(reabierta, sesion),
        diploma: await aciertosPrimerIntento(reabierta, sesion),
      }).toEqual(antes);
      expect(antes.travesias).toHaveLength(2);
      expect(antes.diploma.conHonores).toBe(true);
      // Y sigue registrando: la siguiente superada ya no es «superadaAhora» ni repite la insignia.
      expect(await registrarGranTravesia(reabierta, TRAVESIA, deps)).toMatchObject({
        superadaAhora: false,
        insigniasNuevas: [],
      });
    });

    it('estado de una sesion inexistente: bloqueada y en cero', async () => {
      expect(await estadoGranTravesia(db, '00000000-0000-4000-8000-000000000000')).toEqual({
        desbloqueada: false,
        estacionesSuperadas: 0,
        totalEstaciones: 0,
        superada: false,
        mejoresPlumas: 0,
      });
    });
  });

  describe('borrado (HU14) y reinicio (HU20)', () => {
    const conDatos = async () => {
      await desbloquear();
      await registrarGranTravesia(db, TRAVESIA, deps);
      expect(await contar('gran_travesia')).toBe(1);
      expect(await contar('pregunta_fallada')).toBe(2);
    };

    it('HU14: borrar la visita limpia gran_travesia y pregunta_fallada', async () => {
      await conDatos();
      expect(await borrarVisitaLocal(db, sesion.uuid_sesion)).toBe(true);
      expect(await contar('gran_travesia')).toBe(0);
      expect(await contar('pregunta_fallada')).toBe(0);
      expect(await contar('ronda_quiz')).toBe(0);
    });

    it('HU20: el reinicio del dispositivo limpia gran_travesia y pregunta_fallada', async () => {
      await conDatos();
      expect(await reiniciarDispositivoLocal(db)).toEqual([sesion.uuid_sesion]);
      expect(await contar('gran_travesia')).toBe(0);
      expect(await contar('pregunta_fallada')).toBe(0);
    });
  });
});
