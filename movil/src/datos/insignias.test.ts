// HU10 / RN07 / CP-08: insignias de la sesion para el Pasaporte, contra SQLite real.
import { ErrorDatos, type BaseDatos } from './baseDatos';
import { cargarContenido } from './cargaContenido';
import { avanceSesion, type SesionConsulta } from './consultas';
import type { Dependencias } from './dependencias';
import { eventosDeSesion } from './eventos';
import { insigniasSesion, type InsigniasSesion } from './insignias';
import {
  crearBaseDePrueba,
  dependenciasDePrueba,
  leerContenidoPrueba,
  type BaseDePrueba,
} from './pruebas/utilidades';
import { responderDesafio } from './repoDesafios';
import { insigniasObtenidas } from './repoInsignias';
import { cerrarSesion, iniciarSesion, type Sesion } from './repoSesion';
import { registrarVisita } from './repoVisitas';

type Json = Record<string, any>;

/**
 * Contenido de 5 estaciones (EST-01..EST-04 y la guiada EST-08 con orden 5), sin la insignia
 * «Mente curiosa»: 3 insignias y `recorrido_completo` con umbral 5.
 */
function contenidoReducido(): Json {
  const contenido = leerContenidoPrueba() as Json;
  const guiada = { ...contenido.estaciones[7], orden: 5 };
  contenido.estaciones = [...contenido.estaciones.slice(0, 4), guiada];
  const usadas = new Set<string>(contenido.estaciones.flatMap((e: Json) => e.especies));
  contenido.especies = contenido.especies.filter((e: Json) => usadas.has(e.clave));
  contenido.insignias = contenido.insignias.filter(
    (i: Json) => i.tipo_regla !== 'desafios_respondidos',
  );
  for (const insignia of contenido.insignias) {
    if (insignia.tipo_regla === 'recorrido_completo') insignia.umbral = 5;
  }
  return contenido;
}

describe('insigniasSesion (HU10, RN07, CP-08)', () => {
  let base: BaseDePrueba;
  let db: BaseDatos;
  let deps: Dependencias;
  let sesion: Sesion;

  const preparar = async (contenido: unknown = leerContenidoPrueba()) => {
    base = await crearBaseDePrueba();
    db = base.db;
    deps = dependenciasDePrueba();
    expect((await cargarContenido(db, contenido, deps)).estado).toBe('instalada');
    sesion = (await iniciarSesion(db, deps)).sesion;
  };
  afterEach(() => base.limpiar());

  const visitar = (entrada: string) => registrarVisita(db, { entrada, metodo: 'qr' }, deps);

  const responder = async (codigo: string, correcta: boolean) => {
    const fila = await db.primero<{ id_desafio: number; id_opcion: number }>(
      `SELECT d.id_desafio, o.id_opcion FROM desafio d
         JOIN estacion e ON e.id_estacion = d.id_estacion
         JOIN opcion o ON o.id_desafio = d.id_desafio
        WHERE e.codigo = ? AND e.id_version = ? AND o.es_correcta = ?
        ORDER BY o.id_opcion LIMIT 1`,
      [codigo, sesion.id_version, correcta ? 1 : 0],
    );
    if (fila === null) throw new Error(`sin desafio en ${codigo}`);
    expect((await responderDesafio(db, fila, deps)).estado).toBe('registrada');
  };

  /** Mapa nombre -> [progreso, umbral, obtenida]. */
  const resumen = (r: InsigniasSesion) =>
    Object.fromEntries(r.insignias.map((i) => [i.nombre, [i.progreso, i.umbral, i.obtenida]]));

  const contar = async (sql: string, params: (string | number)[] = []) =>
    (await db.primero<{ n: number }>(sql, params))?.n ?? 0;

  /** Filas insignia_obtenida y eventos insignia_obtenida de una insignia en la sesion. */
  const registrosDe = async (nombre: string) => {
    const fila = await db.primero<{ id_insignia: number; codigo: string }>(
      'SELECT id_insignia, codigo FROM insignia WHERE nombre = ? AND id_version = ?',
      [nombre, sesion.id_version],
    );
    if (fila === null) throw new Error(`sin insignia ${nombre}`);
    const filas = await contar(
      'SELECT COUNT(*) AS n FROM insignia_obtenida WHERE uuid_sesion = ? AND id_insignia = ?',
      [sesion.uuid_sesion, fila.id_insignia],
    );
    const eventos = (await eventosDeSesion(db, sesion.uuid_sesion)).filter(
      // Claves estables (parte 5b): la carga identifica la insignia por su codigo.
      (e) => e.tipo === 'insignia_obtenida' && JSON.parse(e.carga).codigo_insignia === fila.codigo,
    ).length;
    return { filas, eventos };
  };

  /** La consulta coincide con las insignias obtenidas que informa avanceSesion. */
  const esperarCoherencia = async (s: SesionConsulta = sesion) => {
    const r = await insigniasSesion(db, s);
    const avance = await avanceSesion(db, s);
    const obtenidas = r.insignias.filter((i) => i.obtenida);
    expect(r.obtenidas).toBe(obtenidas.length);
    expect(r.total).toBe(r.insignias.length);
    expect(Object.fromEntries(obtenidas.map((i) => [i.id_insignia, i.obtenida_en]))).toEqual(
      Object.fromEntries(avance.insignias.map((i) => [i.id_insignia, i.ocurrido_en])),
    );
    for (const insignia of r.insignias) {
      expect(insignia.progreso).toBeLessThanOrEqual(insignia.umbral);
      expect(insignia.obtenida).toBe(insignia.obtenida_en !== null);
    }
    return r;
  };

  describe('con el contenido de prueba (4 insignias)', () => {
    beforeEach(() => preparar());

    it('sin visitas: las 4 por obtener, progreso 0, en el orden del contenido', async () => {
      const r = await esperarCoherencia();
      expect(r.total).toBe(4);
      expect(r.obtenidas).toBe(0);
      expect(r.insignias.map((i) => i.id_insignia)).toEqual(
        [...r.insignias.map((i) => i.id_insignia)].sort((a, b) => a - b),
      );
      expect(r.insignias).toEqual([
        {
          id_insignia: expect.any(Number),
          nombre: 'Primeros pasos',
          descripcion: 'Visita 3 estaciones',
          tipo_regla: 'estaciones_visitadas',
          condicion: 'Visita 3 estaciones',
          progreso: 0,
          umbral: 3,
          obtenida: false,
          obtenida_en: null,
        },
        expect.objectContaining({
          nombre: 'Naturalista',
          condicion: 'Descubre 6 especies',
          progreso: 0,
          umbral: 6,
          obtenida: false,
          obtenida_en: null,
        }),
        expect.objectContaining({
          nombre: 'Mente curiosa',
          condicion: 'Responde 4 desafíos',
          progreso: 0,
          umbral: 4,
          obtenida: false,
          obtenida_en: null,
        }),
        expect.objectContaining({
          nombre: 'Pasaporte completo',
          tipo_regla: 'recorrido_completo',
          condicion: 'Completa el recorrido: visita las 8 estaciones',
          progreso: 0,
          umbral: 8,
          obtenida: false,
          obtenida_en: null,
        }),
      ]);
    });

    it('progreso parcial de cada regla', async () => {
      await visitar('EST-01'); // 2 especies
      await visitar('EST-08'); // sin especies ni desafio
      await responder('EST-01', false); // responder mal tambien cuenta (RN03)
      await responder('EST-01', true); // reintento: mismo desafio, no suma
      const r = await esperarCoherencia();
      expect(resumen(r)).toEqual({
        'Primeros pasos': [2, 3, false],
        Naturalista: [2, 6, false],
        'Mente curiosa': [1, 4, false],
        'Pasaporte completo': [2, 8, false],
      });
      expect(r.obtenidas).toBe(0);
    });

    it('progreso limitado al umbral y obtenidas con su fecha', async () => {
      for (const codigo of ['EST-01', 'EST-02', 'EST-03', 'EST-04', 'EST-05']) {
        await visitar(codigo);
      }
      const r = await esperarCoherencia();
      // 5 visitas y 10 especies: se muestran 3 de 3 y 6 de 6, nunca mas que el umbral.
      expect(resumen(r)).toEqual({
        'Primeros pasos': [3, 3, true],
        Naturalista: [6, 6, true],
        'Mente curiosa': [0, 4, false],
        'Pasaporte completo': [5, 8, false],
      });
      expect(r.obtenidas).toBe(2);
      // Ambas se otorgaron con la tercera visita (3 estaciones y 6 especies a la vez).
      const obtenidas = await insigniasObtenidas(db, sesion.uuid_sesion);
      const fechas = new Map(obtenidas.map((i) => [i.nombre, i.ocurrido_en]));
      for (const insignia of r.insignias.filter((i) => i.obtenida)) {
        expect(insignia.obtenida_en).toBe(fechas.get(insignia.nombre));
        expect(insignia.obtenida_en).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
      }
      const terceraVisita = await db.primero<{ ocurrido_en: string }>(
        `SELECT v.ocurrido_en FROM visita_estacion v JOIN estacion e ON e.id_estacion = v.id_estacion
          WHERE v.uuid_sesion = ? AND e.codigo = 'EST-03'`,
        [sesion.uuid_sesion],
      );
      expect(fechas.get('Primeros pasos')).toBe(terceraVisita?.ocurrido_en);
    });

    it('CP-08: «tres estaciones» se otorga una sola vez y la consulta cuenta 1 obtenida', async () => {
      // EST-08 no tiene especies: 3 visitas y 4 especies, solo corresponde «Primeros pasos».
      await visitar('EST-08');
      await visitar('EST-01');
      let r = await esperarCoherencia();
      expect(r.obtenidas).toBe(0);
      expect(r.insignias[0]).toMatchObject({ nombre: 'Primeros pasos', progreso: 2 });

      await visitar('EST-02');
      r = await esperarCoherencia();
      expect(r.obtenidas).toBe(1);
      expect(r.insignias.filter((i) => i.obtenida).map((i) => i.nombre)).toEqual([
        'Primeros pasos',
      ]);
      const fecha = r.insignias[0].obtenida_en;
      expect(fecha).not.toBeNull();
      expect(await registrosDe('Primeros pasos')).toEqual({ filas: 1, eventos: 1 });

      // Repetir visitas no registra nada (RN02) ni vuelve a otorgar.
      await visitar('EST-08');
      await visitar('EST-01');
      await visitar('EST-02');
      r = await esperarCoherencia();
      expect(r.obtenidas).toBe(1);
      expect(await registrosDe('Primeros pasos')).toEqual({ filas: 1, eventos: 1 });

      // 4.ª y 5.ª estacion: «Primeros pasos» sigue una vez y con la misma fecha.
      await visitar('EST-03');
      await visitar('EST-04');
      r = await esperarCoherencia();
      expect(r.insignias[0]).toMatchObject({
        nombre: 'Primeros pasos',
        progreso: 3,
        obtenida: true,
        obtenida_en: fecha,
      });
      expect(await registrosDe('Primeros pasos')).toEqual({ filas: 1, eventos: 1 });
      // Con 10 especies llega «Naturalista»: ahora son 2 obtenidas.
      expect(r.obtenidas).toBe(2);
      expect(
        await contar('SELECT COUNT(*) AS n FROM insignia_obtenida WHERE uuid_sesion = ?', [
          sesion.uuid_sesion,
        ]),
      ).toBe(2);
    });

    it('recorrido completo: las 8 estaciones dan «Pasaporte completo»', async () => {
      for (let n = 1; n <= 8; n += 1) await visitar(String(n));
      const r = await esperarCoherencia();
      expect(r.insignias[3]).toMatchObject({
        nombre: 'Pasaporte completo',
        progreso: 8,
        umbral: 8,
        obtenida: true,
      });
      expect(r.obtenidas).toBe(3);
    });

    it('solo usa los datos de la sesion consultada (RN11)', async () => {
      for (const codigo of ['EST-01', 'EST-02', 'EST-03']) await visitar(codigo);
      const primera: SesionConsulta = {
        uuid_sesion: sesion.uuid_sesion,
        id_version: sesion.id_version,
      };
      expect(await cerrarSesion(db, sesion.uuid_sesion, deps)).toBe(true);
      sesion = (await iniciarSesion(db, deps)).sesion;
      await visitar('EST-05');

      expect((await esperarCoherencia(primera)).obtenidas).toBe(2);
      const segunda = await esperarCoherencia(sesion);
      expect(segunda.obtenidas).toBe(0);
      expect(resumen(segunda)['Primeros pasos']).toEqual([1, 3, false]);
    });

    it('RN01: solo insignias de la version de la sesion (otra version: ninguna)', async () => {
      await visitar('EST-01');
      const otraVersion = { ...sesion, id_version: sesion.id_version + 1 };
      expect(await insigniasSesion(db, otraVersion)).toEqual({
        insignias: [],
        obtenidas: 0,
        total: 0,
      });
    });

    describe('insignia sin codigo valido: ErrorDatos y transaccion revertida', () => {
      const TABLAS_VISITANTE = [
        'sesion',
        'visita_estacion',
        'respuesta_desafio',
        'insignia_obtenida',
        'evento',
      ];
      const fotografia = async () => {
        const resultado: Record<string, unknown[]> = {};
        for (const tabla of TABLAS_VISITANTE) {
          resultado[tabla] = await db.consultar(`SELECT * FROM ${tabla} ORDER BY rowid`);
        }
        return resultado;
      };
      // El trigger de la 003 solo actua al insertar: un UPDATE posterior simula la fila danada.
      const danarCodigo = (nombre: string, codigo: string | null) =>
        db.ejecutar('UPDATE insignia SET codigo = ? WHERE nombre = ? AND id_version = ?', [
          codigo,
          nombre,
          sesion.id_version,
        ]);
      const esperarErrorDatos = async (promesa: Promise<unknown>) => {
        const error = await promesa.then(
          () => null,
          (e: unknown) => e,
        );
        expect(error).toBeInstanceOf(ErrorDatos);
        expect(error).toMatchObject({ codigo: 'contenido_invalido' });
        expect((error as ErrorDatos).message).toMatch(/no tiene un codigo valido/);
      };

      it.each([
        ['nulo', null],
        ['vacio', ''],
        ['con otro formato', 'PRIMEROS'],
      ])(
        'codigo %s: la visita que la gatilla falla y no queda visita, insignia ni evento',
        async (_caso, codigo) => {
          await visitar('EST-08');
          await visitar('EST-01');
          await danarCodigo('Primeros pasos', codigo);
          const antes = await fotografia();

          // La 3.ª visita gatilla «Primeros pasos».
          await esperarErrorDatos(visitar('EST-02'));

          expect(await fotografia()).toEqual(antes);
          expect(await registrosDe('Primeros pasos')).toEqual({ filas: 0, eventos: 0 });
          expect(
            (await eventosDeSesion(db, sesion.uuid_sesion)).filter(
              (e) => e.tipo === 'insignia_obtenida',
            ),
          ).toEqual([]);

          // Reparado el contenido, la misma visita se registra una vez con su insignia (sin restos).
          await danarCodigo('Primeros pasos', 'INS-01');
          const resultado = await visitar('EST-02');
          expect(resultado).toMatchObject({
            estado: 'registrada',
            insigniasNuevas: [expect.objectContaining({ nombre: 'Primeros pasos' })],
          });
          expect(await registrosDe('Primeros pasos')).toEqual({ filas: 1, eventos: 1 });
        },
      );

      it('desde una respuesta: la respuesta que la gatilla falla y no queda nada', async () => {
        for (const codigo of ['EST-01', 'EST-02', 'EST-03', 'EST-04']) await visitar(codigo);
        for (const codigo of ['EST-01', 'EST-02', 'EST-03']) await responder(codigo, true);
        await danarCodigo('Mente curiosa', null);
        const antes = await fotografia();

        // La 4.ª respuesta gatilla «Mente curiosa».
        const fila = await db.primero<{ id_desafio: number; id_opcion: number }>(
          `SELECT d.id_desafio, o.id_opcion FROM desafio d
             JOIN estacion e ON e.id_estacion = d.id_estacion
             JOIN opcion o ON o.id_desafio = d.id_desafio
            WHERE e.codigo = 'EST-04' AND e.id_version = ? ORDER BY o.id_opcion LIMIT 1`,
          [sesion.id_version],
        );
        if (fila === null) throw new Error('sin desafio en EST-04');
        await esperarErrorDatos(responderDesafio(db, fila, deps));

        expect(await fotografia()).toEqual(antes);
        expect(await registrosDe('Mente curiosa')).toEqual({ filas: 0, eventos: 0 });
      });
    });

    it('es solo lectura y se recupera igual tras reabrir la base (CP-09)', async () => {
      for (const codigo of ['EST-08', 'EST-01', 'EST-02']) await visitar(codigo);
      await responder('EST-01', false);
      const tablas = ['visita_estacion', 'respuesta_desafio', 'insignia_obtenida', 'evento'];
      const conteo = () => Promise.all(tablas.map((t) => contar(`SELECT COUNT(*) AS n FROM ${t}`)));
      const antes = await conteo();
      const r = await insigniasSesion(db, sesion);
      expect(await conteo()).toEqual(antes);

      await db.cerrar();
      const reabierta = await base.reabrir();
      expect(await insigniasSesion(reabierta, sesion)).toEqual(r);
    });
  });

  describe('total desde el contenido (5 estaciones, 3 insignias)', () => {
    beforeEach(() => preparar(contenidoReducido()));

    it('total 3 y «recorrido completo» con meta 5', async () => {
      let r = await esperarCoherencia();
      expect(r.total).toBe(3);
      expect(r.insignias.map((i) => i.nombre)).toEqual([
        'Primeros pasos',
        'Naturalista',
        'Pasaporte completo',
      ]);
      expect(r.insignias[2]).toMatchObject({
        condicion: 'Completa el recorrido: visita las 5 estaciones',
        progreso: 0,
        umbral: 5,
      });

      for (let n = 1; n <= 4; n += 1) await visitar(String(n));
      await visitar('EST-08');
      r = await esperarCoherencia();
      expect(r.insignias[2]).toMatchObject({ progreso: 5, umbral: 5, obtenida: true });
      expect(r).toMatchObject({ obtenidas: 3, total: 3 });
    });
  });
});
