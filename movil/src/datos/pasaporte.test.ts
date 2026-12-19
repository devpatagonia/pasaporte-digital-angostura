// HU09 / CU-09: pasaporte de la sesion (sellos, estado, hora de visita y avance) contra SQLite real.
import type { BaseDatos } from './baseDatos';
import { cargarContenido } from './cargaContenido';
import {
  avanceSesion,
  estadoRecorrido,
  pasaporteSesion,
  visitasDeSesion,
  type PasaporteSesion,
  type SesionConsulta,
} from './consultas';
import type { Dependencias } from './dependencias';
import {
  crearBaseDePrueba,
  dependenciasDePrueba,
  leerContenidoPrueba,
  superarRonda,
  type BaseDePrueba,
} from './pruebas/utilidades';
import { responderDesafio } from './repoDesafios';
import { cerrarSesion, iniciarSesion, type Sesion } from './repoSesion';
import { registrarVisita } from './repoVisitas';

type Json = Record<string, any>;

/**
 * Contenido de 5 estaciones: EST-01..EST-04 y la guiada sin desafio (EST-08) con orden 5. Solo
 * quedan las especies que aparecen en alguna estacion y `recorrido_completo` pasa a umbral 5.
 */
function contenidoCincoEstaciones(): Json {
  const contenido = leerContenidoPrueba() as Json;
  const guiada = { ...contenido.estaciones[7], orden: 5 };
  contenido.estaciones = [...contenido.estaciones.slice(0, 4), guiada];
  const usadas = new Set<string>(contenido.estaciones.flatMap((e: Json) => e.especies));
  contenido.especies = contenido.especies.filter((e: Json) => usadas.has(e.clave));
  for (const insignia of contenido.insignias) {
    if (insignia.tipo_regla === 'recorrido_completo') insignia.umbral = 5;
  }
  return contenido;
}

describe('pasaporteSesion (HU09, CU-09)', () => {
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

  /** Responde el desafio de la estacion con una opcion correcta o incorrecta. */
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

  /** Mapa codigo -> estado de los sellos. */
  const estados = (pasaporte: PasaporteSesion) =>
    Object.fromEntries(pasaporte.sellos.map((s) => [s.codigo, s.estado]));

  /** Hora de visita esperada de cada codigo, leida de visita_estacion. */
  const horasDeVisita = async (s: SesionConsulta = sesion) =>
    new Map((await visitasDeSesion(db, s.uuid_sesion)).map((v) => [v.codigo, v.ocurrido_en]));

  /** El pasaporte coincide con lo que muestra el mapa y con el avance de la sesion. */
  const esperarCoherencia = async (s: SesionConsulta = sesion) => {
    const pasaporte = await pasaporteSesion(db, s);
    const recorrido = await estadoRecorrido(db, s);
    const avance = await avanceSesion(db, s);

    expect(pasaporte.sellos.map((x) => x.id_estacion)).toEqual(
      recorrido.estaciones.map((e) => e.id_estacion),
    );
    pasaporte.sellos.forEach((sello, i) => {
      const estacion = recorrido.estaciones[i];
      const esSiguiente = estacion.id_estacion === recorrido.siguiente?.id_estacion;
      expect(sello.estado).toBe(esSiguiente ? 'siguiente' : estacion.estado);
    });
    const siguientes = pasaporte.sellos.filter((x) => x.estado === 'siguiente');
    expect(siguientes.map((x) => x.id_estacion)).toEqual(
      recorrido.siguiente === null ? [] : [recorrido.siguiente.id_estacion],
    );
    expect(pasaporte.avance).toEqual({
      sellos: recorrido.conteo.visitadas,
      total: recorrido.conteo.total,
      porcentaje: avance.porcentaje,
    });
    expect(pasaporte.avance.sellos).toBe(avance.visitadas);
    expect(pasaporte.avance.total).toBe(avance.totalEstaciones);
    return pasaporte;
  };

  describe('con el contenido de prueba (8 estaciones)', () => {
    beforeEach(() => preparar());

    it('sin visitas: 8 sellos en orden, todos pendientes salvo EST-01 «siguiente», 0 de 8', async () => {
      const pasaporte = await esperarCoherencia();
      expect(pasaporte.sellos.map((s) => s.orden)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
      expect(pasaporte.sellos[0]).toEqual({
        id_estacion: expect.any(Number),
        orden: 1,
        codigo: 'EST-01',
        nombre: 'Ciclo de la vida',
        estado: 'siguiente',
        visitada_en: null,
        tiene_desafio: true,
        plumas: 0,
      });
      expect(pasaporte.sellos.slice(1).every((s) => s.estado === 'pendiente')).toBe(true);
      expect(pasaporte.sellos.every((s) => s.visitada_en === null)).toBe(true);
      expect(pasaporte.avance).toEqual({ sellos: 0, total: 8, porcentaje: 0 });
    });

    it('con visitas: hora de cada visita, «siguiente» se mueve y el avance sube', async () => {
      await visitar('EST-01');
      let pasaporte = await esperarCoherencia();
      expect(estados(pasaporte)).toMatchObject({ 'EST-01': 'visitada', 'EST-02': 'siguiente' });
      expect(pasaporte.avance).toEqual({ sellos: 1, total: 8, porcentaje: 13 });

      await visitar('EST-02');
      await visitar('EST-04'); // salta EST-03: sigue siendo la sugerida
      pasaporte = await esperarCoherencia();
      expect(estados(pasaporte)).toEqual({
        'EST-01': 'visitada',
        'EST-02': 'visitada',
        'EST-03': 'siguiente',
        'EST-04': 'visitada',
        'EST-05': 'pendiente',
        'EST-06': 'pendiente',
        'EST-07': 'pendiente',
        'EST-08': 'pendiente',
      });
      expect(pasaporte.avance).toEqual({ sellos: 3, total: 8, porcentaje: 38 });

      const horas = await horasDeVisita();
      expect(horas.size).toBe(3);
      for (const sello of pasaporte.sellos) {
        expect(sello.visitada_en).toBe(horas.get(sello.codigo) ?? null);
      }
      // Cada visita conserva su propia hora (el reloj de prueba avanza 1 s por llamada).
      const [h1, h2, , h4] = pasaporte.sellos.map((s) => s.visitada_en);
      expect(h1 !== null && h2 !== null && h4 !== null && h1 < h2 && h2 < h4).toBe(true);
    });

    it('visitar de nuevo no cambia la hora del sello (RN02)', async () => {
      await visitar('EST-03');
      const antes = (await pasaporteSesion(db, sesion)).sellos[2].visitada_en;
      await visitar('EST-03');
      const despues = await esperarCoherencia();
      expect(despues.sellos[2].visitada_en).toBe(antes);
      expect(despues.avance.sellos).toBe(1);
    });

    it('19/12/2026: con desafio queda «visitada» aunque responda; «completada» al superar una ronda', async () => {
      await visitar('EST-03');
      expect(estados(await esperarCoherencia())['EST-03']).toBe('visitada');

      await responder('EST-03', false);
      expect(estados(await esperarCoherencia())['EST-03']).toBe('visitada');

      await superarRonda(db, 'EST-03', deps, { plumas: 2 });
      const pasaporte = await esperarCoherencia();
      expect(pasaporte.sellos[2]).toMatchObject({
        codigo: 'EST-03',
        estado: 'completada',
        plumas: 2,
      });
      // Los demas sellos no tienen plumas.
      expect(pasaporte.sellos.filter((s) => s.plumas > 0).map((s) => s.codigo)).toEqual(['EST-03']);
      // La hora del sello es la de la visita, no la de la respuesta ni la de la ronda.
      expect(pasaporte.sellos[2].visitada_en).toBe((await horasDeVisita()).get('EST-03'));
      // Una completada cuenta como un sello, igual que una visitada.
      expect(pasaporte.avance).toEqual({ sellos: 1, total: 8, porcentaje: 13 });
    });

    it('RN03: EST-08 (guiada, sin desafio) queda «completada» al visitarla', async () => {
      await visitar('EST-08');
      const pasaporte = await esperarCoherencia();
      expect(pasaporte.sellos[7]).toMatchObject({
        orden: 8,
        codigo: 'EST-08',
        tiene_desafio: false,
        plumas: 0,
        estado: 'completada',
        visitada_en: (await horasDeVisita()).get('EST-08'),
      });
      expect(estados(pasaporte)['EST-01']).toBe('siguiente');
      expect(pasaporte.avance).toEqual({ sellos: 1, total: 8, porcentaje: 13 });
    });

    it('todas visitadas: ninguna «siguiente» y 8 de 8 (100 %)', async () => {
      for (let n = 1; n <= 8; n += 1) await visitar(String(n));
      const pasaporte = await esperarCoherencia();
      expect(
        pasaporte.sellos.some((s) => s.estado === 'siguiente' || s.estado === 'pendiente'),
      ).toBe(false);
      expect(pasaporte.sellos.every((s) => s.visitada_en !== null)).toBe(true);
      expect(pasaporte.avance).toEqual({ sellos: 8, total: 8, porcentaje: 100 });
    });

    it('solo usa los datos de la sesion consultada', async () => {
      await visitar('EST-01');
      await visitar('EST-02');
      await responder('EST-01', true);
      await superarRonda(db, 'EST-01', deps);
      const primera: SesionConsulta = {
        uuid_sesion: sesion.uuid_sesion,
        id_version: sesion.id_version,
      };
      expect(await cerrarSesion(db, sesion.uuid_sesion, deps)).toBe(true);

      // Segunda sesion en el mismo dispositivo (RN11) con otras visitas.
      const segunda = (await iniciarSesion(db, deps)).sesion;
      expect(segunda.uuid_sesion).not.toBe(primera.uuid_sesion);
      sesion = segunda;
      await visitar('EST-05');

      const p1 = await esperarCoherencia(primera);
      expect(estados(p1)).toMatchObject({
        'EST-01': 'completada',
        'EST-02': 'visitada',
        'EST-03': 'siguiente',
        'EST-05': 'pendiente',
      });
      expect(p1.avance).toEqual({ sellos: 2, total: 8, porcentaje: 25 });

      const p2 = await esperarCoherencia(segunda);
      expect(estados(p2)).toMatchObject({
        'EST-01': 'siguiente',
        'EST-02': 'pendiente',
        'EST-05': 'visitada',
      });
      expect(p2.sellos[4].visitada_en).toBe((await horasDeVisita(segunda)).get('EST-05'));
      expect(p2.sellos.filter((s) => s.visitada_en !== null)).toHaveLength(1);
      expect(p2.avance).toEqual({ sellos: 1, total: 8, porcentaje: 13 });

      // Una sesion sin filas ve todo pendiente.
      const inexistente = {
        uuid_sesion: '00000000-0000-4000-8000-000000000000',
        id_version: sesion.id_version,
      };
      expect((await pasaporteSesion(db, inexistente)).avance).toEqual({
        sellos: 0,
        total: 8,
        porcentaje: 0,
      });
    });

    it('RN01: solo estaciones de la version de la sesion (otra version: sin sellos)', async () => {
      await visitar('EST-01');
      const otraVersion = { ...sesion, id_version: sesion.id_version + 1 };
      expect(await pasaporteSesion(db, otraVersion)).toEqual({
        sellos: [],
        avance: { sellos: 0, total: 0, porcentaje: 0 },
      });
    });

    it('es solo lectura y se recupera igual tras reabrir la base (CP-09)', async () => {
      await visitar('EST-01');
      await visitar('EST-08');
      await responder('EST-01', false);
      await superarRonda(db, 'EST-01', deps, { plumas: 3, aciertos: 5, errores: 0 });
      const contar = async (bd: BaseDatos, tabla: string) =>
        (await bd.primero<{ n: number }>(`SELECT COUNT(*) AS n FROM ${tabla}`))?.n;
      const tablas = [
        'visita_estacion',
        'respuesta_desafio',
        'insignia_obtenida',
        'evento',
        'ronda_quiz',
      ];
      const antes = await Promise.all(tablas.map((t) => contar(db, t)));
      const pasaporte = await pasaporteSesion(db, sesion);
      expect(await Promise.all(tablas.map((t) => contar(db, t)))).toEqual(antes);

      await db.cerrar();
      const reabierta = await base.reabrir();
      expect(await pasaporteSesion(reabierta, sesion)).toEqual(pasaporte);
      expect(pasaporte.sellos[0]).toMatchObject({ estado: 'completada', plumas: 3 });
    });
  });

  describe('total desde el contenido (5 estaciones)', () => {
    beforeEach(() => preparar(contenidoCincoEstaciones()));

    it('5 sellos ordenados, total 5 y porcentaje sobre 5', async () => {
      let pasaporte = await esperarCoherencia();
      expect(pasaporte.sellos.map((s) => [s.orden, s.codigo])).toEqual([
        [1, 'EST-01'],
        [2, 'EST-02'],
        [3, 'EST-03'],
        [4, 'EST-04'],
        [5, 'EST-08'],
      ]);
      expect(pasaporte.avance).toEqual({ sellos: 0, total: 5, porcentaje: 0 });

      await visitar('EST-01');
      await visitar('EST-08');
      pasaporte = await esperarCoherencia();
      expect(estados(pasaporte)).toEqual({
        'EST-01': 'visitada',
        'EST-02': 'siguiente',
        'EST-03': 'pendiente',
        'EST-04': 'pendiente',
        'EST-08': 'completada',
      });
      expect(pasaporte.avance).toEqual({ sellos: 2, total: 5, porcentaje: 40 });
    });
  });
});
