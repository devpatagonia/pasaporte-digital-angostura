// CP-06 / HU06 / HU07 / RN06 contra SQLite real.
import type { BaseDatos } from './baseDatos';
import { cargarContenido } from './cargaContenido';
import { coleccionSesion, fichaEspecie, type EspecieColeccion } from './coleccion';
import { avanceSesion } from './consultas';
import type { Dependencias } from './dependencias';
import {
  crearBaseDePrueba,
  dependenciasDePrueba,
  leerContenidoPrueba,
  type BaseDePrueba,
} from './pruebas/utilidades';
import { iniciarSesion, type Sesion } from './repoSesion';
import { registrarVisita } from './repoVisitas';

type Json = Record<string, any>;

/** Campos que una especie NO descubierta nunca debe exponer. */
const CAMPOS_FICHA = [
  'nombre_comun',
  'nombre_cientifico',
  'descripcion',
  'lugar_observacion',
  'estado_conservacion',
  'imagen',
  'imagen_sha256',
  'tipo_mime',
  'licencia_imagen',
  'origen_imagen',
  'texto_alternativo',
];

/** Contenido de prueba con ESP-01 tambien en EST-02 (especie repetida en dos estaciones). */
function contenidoConRepetida(): Json {
  const contenido = leerContenidoPrueba() as Json;
  contenido.estaciones[1].especies.push('ESP-01');
  contenido.especies[0].descripcion = '[PRUEBA] Descripcion secreta de la especie 1.';
  contenido.especies[0].lugar_observacion = '[PRUEBA] Lugar secreto';
  return contenido;
}

describe('coleccion de especies (HU06, HU07, CP-06)', () => {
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
  const idDe = async (nombreComun: string): Promise<number> => {
    const fila = await db.primero<{ id_especie: number }>(
      'SELECT id_especie FROM especie WHERE nombre_comun = ? AND id_version = ?',
      [nombreComun, sesion.id_version],
    );
    if (fila === null) throw new Error(`sin especie ${nombreComun}`);
    return fila.id_especie;
  };
  const descubiertas = (especies: EspecieColeccion[]) =>
    especies.filter((e) => e.descubierta).map((e) => (e.descubierta ? e.nombre_comun : ''));

  describe('con el contenido de prueba', () => {
    beforeEach(() => preparar());

    it('sin visitas: 14 por descubrir, sin ningun dato de ficha, con su estacion', async () => {
      const coleccion = await coleccionSesion(db, sesion);
      expect(coleccion.conteo).toEqual({ descubiertas: 0, total: 14 });
      expect(coleccion.porGrupo).toEqual({
        flora: { descubiertas: 0, total: 7 },
        fauna: { descubiertas: 0, total: 7 },
      });
      expect(coleccion.especies).toHaveLength(14);
      for (const especie of coleccion.especies) {
        expect(especie.descubierta).toBe(false);
        expect(Object.keys(especie).sort()).toEqual([
          'descubierta',
          'estaciones',
          'grupo',
          'id_especie',
        ]);
        expect(especie.estaciones).toHaveLength(1);
        expect(especie.estaciones[0].visitada).toBe(false);
      }
      // «Por descubrir · Visita la estacion 0N»: ordenadas por la primera estacion donde aparecen.
      expect(coleccion.especies.map((e) => e.estaciones[0].codigo)).toEqual(
        [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7].map((n) => `EST-0${n}`),
      );
      expect(coleccion.especies[0].estaciones[0]).toEqual({
        id_estacion: expect.any(Number),
        codigo: 'EST-01',
        nombre: 'Ciclo de la vida',
        orden: 1,
        visitada: false,
      });
    });

    it('CP-06: visitar una estacion descubre sus dos especies, una sola vez aunque se visite de nuevo', async () => {
      await visitar('EST-03');
      await visitar('EST-03'); // ya_visitada: no cambia nada
      const coleccion = await coleccionSesion(db, sesion);
      expect(coleccion.conteo).toEqual({ descubiertas: 2, total: 14 });
      expect(descubiertas(coleccion.especies)).toEqual([
        '[PRUEBA] Especie 5',
        '[PRUEBA] Especie 6',
      ]);
      expect(coleccion.porGrupo.fauna).toEqual({ descubiertas: 2, total: 7 });
      const especie5 = coleccion.especies.find((e) => e.descubierta);
      expect(especie5).toEqual({
        id_especie: await idDe('[PRUEBA] Especie 5'),
        descubierta: true,
        grupo: 'fauna',
        nombre_comun: '[PRUEBA] Especie 5',
        nombre_cientifico: 'Genus species5',
        imagen: null,
        imagen_sha256: null,
        tipo_mime: null,
        licencia_imagen: null,
        origen_imagen: null,
        texto_alternativo: null,
        estaciones: [
          {
            id_estacion: expect.any(Number),
            codigo: 'EST-03',
            nombre: 'Fauna local',
            orden: 3,
            visitada: true,
          },
        ],
      });
      // Coherente con el pasaporte y la regla de insignias.
      expect((await avanceSesion(db, sesion)).especiesDescubiertas).toBe(2);
    });

    it('orden: primero las descubiertas y luego las por descubrir; en cada bloque, por primera estacion e id', async () => {
      await visitar('EST-03'); // se visita antes que la 1: el orden no depende del momento
      await visitar('EST-01');
      const { especies } = await coleccionSesion(db, sesion);
      expect(especies.map((e) => e.descubierta)).toEqual([
        ...Array<boolean>(4).fill(true),
        ...Array<boolean>(10).fill(false),
      ]);
      expect(descubiertas(especies)).toEqual([
        '[PRUEBA] Especie 1',
        '[PRUEBA] Especie 2',
        '[PRUEBA] Especie 5',
        '[PRUEBA] Especie 6',
      ]);
      // Por descubrir: EST-02, EST-04, EST-05, EST-06 y EST-07, dos de cada una, por id.
      expect(especies.slice(4).map((e) => e.estaciones[0].orden)).toEqual([
        2, 2, 4, 4, 5, 5, 6, 6, 7, 7,
      ]);
      const ids = especies.slice(4).map((e) => e.id_especie);
      expect(ids).toEqual([...ids].sort((a, b) => a - b));
    });

    it('filtro por grupo: solo las del grupo; los totales siguen siendo de toda la version', async () => {
      await visitar('EST-01'); // ESP-01 flora, ESP-02 fauna
      await visitar('EST-02'); // ESP-03 y ESP-04 flora
      const flora = await coleccionSesion(db, sesion, { grupo: 'flora' });
      expect(flora.especies).toHaveLength(7);
      expect(flora.especies.every((e) => e.grupo === 'flora')).toBe(true);
      expect(descubiertas(flora.especies)).toEqual([
        '[PRUEBA] Especie 1',
        '[PRUEBA] Especie 3',
        '[PRUEBA] Especie 4',
      ]);
      expect(flora.conteo).toEqual({ descubiertas: 4, total: 14 });
      expect(flora.porGrupo).toEqual({
        flora: { descubiertas: 3, total: 7 },
        fauna: { descubiertas: 1, total: 7 },
      });

      const fauna = await coleccionSesion(db, sesion, { grupo: 'fauna' });
      expect(fauna.especies.every((e) => e.grupo === 'fauna')).toBe(true);
      expect(descubiertas(fauna.especies)).toEqual(['[PRUEBA] Especie 2']);
      expect((await coleccionSesion(db, sesion, {})).especies).toHaveLength(14);
    });

    it('ficha de especie descubierta: todos los datos y la estacion donde se descubrio', async () => {
      await visitar('EST-02');
      expect(await fichaEspecie(db, sesion, await idDe('[PRUEBA] Especie 3'))).toEqual({
        id_especie: await idDe('[PRUEBA] Especie 3'),
        descubierta: true,
        grupo: 'flora',
        nombre_comun: '[PRUEBA] Especie 3',
        nombre_cientifico: 'Genus species3',
        estado_conservacion: '[PRUEBA] Pendiente',
        descripcion: '[PRUEBA] Descripción de la especie 3.',
        lugar_observacion: '[PRUEBA] Pendiente',
        imagen: null,
        imagen_sha256: null,
        tipo_mime: null,
        licencia_imagen: null,
        origen_imagen: null,
        texto_alternativo: null,
        estaciones: [
          {
            id_estacion: expect.any(Number),
            codigo: 'EST-02',
            nombre: 'Flora local',
            orden: 2,
            visitada: true,
          },
        ],
      });
    });

    it('estado_conservacion y lugar_observacion null se devuelven como null', async () => {
      await db.ejecutar(
        "UPDATE especie SET estado_conservacion = NULL, lugar_observacion = NULL WHERE nombre_comun = '[PRUEBA] Especie 3'",
      );
      await visitar('EST-02');
      expect(await fichaEspecie(db, sesion, await idDe('[PRUEBA] Especie 3'))).toMatchObject({
        descubierta: true,
        estado_conservacion: null,
        lugar_observacion: null,
      });
    });

    it('ficha de especie NO descubierta: solo lo minimo, sin descripcion ni lugar', async () => {
      await visitar('EST-01');
      const ficha = await fichaEspecie(db, sesion, await idDe('[PRUEBA] Especie 5'));
      expect(ficha).toEqual({
        id_especie: await idDe('[PRUEBA] Especie 5'),
        descubierta: false,
        grupo: 'fauna',
        estaciones: [
          {
            id_estacion: expect.any(Number),
            codigo: 'EST-03',
            nombre: 'Fauna local',
            orden: 3,
            visitada: false,
          },
        ],
      });
      for (const campo of CAMPOS_FICHA) {
        expect(ficha).not.toHaveProperty(campo);
      }
      expect(JSON.stringify(ficha)).not.toMatch(/Descripción|Genus|Especie 5/);
    });

    it('id inexistente, de otra version o no entero: null', async () => {
      const id = await idDe('[PRUEBA] Especie 1');
      expect(await fichaEspecie(db, sesion, 99999)).toBeNull();
      expect(await fichaEspecie(db, sesion, 1.5)).toBeNull();
      expect(await fichaEspecie(db, sesion, Number.NaN)).toBeNull();
      expect(
        await fichaEspecie(db, { ...sesion, id_version: sesion.id_version + 1 }, id),
      ).toBeNull();
    });

    it('las visitas de otra sesion no descubren especies en esta', async () => {
      await visitar('EST-03');
      const otra = { uuid_sesion: '00000000-0000-4000-8000-000000000000', id_version: 1 };
      expect((await coleccionSesion(db, otra)).conteo).toEqual({ descubiertas: 0, total: 14 });
      expect((await fichaEspecie(db, otra, await idDe('[PRUEBA] Especie 5')))?.descubierta).toBe(
        false,
      );
    });

    it('es solo lectura: no crea visitas ni eventos', async () => {
      await visitar('EST-03');
      const contar = async () =>
        db.primero(
          'SELECT (SELECT COUNT(*) FROM visita_estacion) AS v, (SELECT COUNT(*) FROM evento) AS e',
        );
      const antes = await contar();
      await coleccionSesion(db, sesion);
      await fichaEspecie(db, sesion, await idDe('[PRUEBA] Especie 5'));
      expect(await contar()).toEqual(antes);
    });
  });

  describe('CP-06: especie repetida en dos estaciones (contenido modificado)', () => {
    beforeEach(() => preparar(contenidoConRepetida()));

    it('aparece una sola vez en la coleccion, con sus dos estaciones', async () => {
      const coleccion = await coleccionSesion(db, sesion);
      expect(coleccion.conteo).toEqual({ descubiertas: 0, total: 14 });
      const ids = coleccion.especies.map((e) => e.id_especie);
      expect(new Set(ids).size).toBe(ids.length);
      const id1 = await idDe('[PRUEBA] Especie 1');
      expect(
        coleccion.especies.find((e) => e.id_especie === id1)?.estaciones.map((e) => e.codigo),
      ).toEqual(['EST-01', 'EST-02']);
    });

    it('visitar las dos estaciones la cuenta una vez (RN06); coherente con avance e insignias', async () => {
      await visitar('EST-01'); // ESP-01, ESP-02
      await visitar('EST-02'); // ESP-03, ESP-04, ESP-01 (repetida)
      const coleccion = await coleccionSesion(db, sesion);
      expect(coleccion.conteo).toEqual({ descubiertas: 4, total: 14 });
      expect(descubiertas(coleccion.especies)).toEqual([
        '[PRUEBA] Especie 1',
        '[PRUEBA] Especie 2',
        '[PRUEBA] Especie 3',
        '[PRUEBA] Especie 4',
      ]);
      expect((await avanceSesion(db, sesion)).especiesDescubiertas).toBe(
        coleccion.conteo.descubiertas,
      );

      const id1 = await idDe('[PRUEBA] Especie 1');
      const ficha = await fichaEspecie(db, sesion, id1);
      expect(ficha?.estaciones.map((e) => [e.codigo, e.visitada])).toEqual([
        ['EST-01', true],
        ['EST-02', true],
      ]);
    });

    it('descubierta por la segunda estacion: indica donde se descubrio y expone la ficha', async () => {
      await visitar('EST-02');
      const ficha = await fichaEspecie(db, sesion, await idDe('[PRUEBA] Especie 1'));
      expect(ficha).toMatchObject({
        descubierta: true,
        descripcion: '[PRUEBA] Descripcion secreta de la especie 1.',
        lugar_observacion: '[PRUEBA] Lugar secreto',
      });
      expect(ficha?.estaciones.map((e) => [e.codigo, e.visitada])).toEqual([
        ['EST-01', false],
        ['EST-02', true],
      ]);
    });

    it('sin visitar ninguna de sus estaciones: no expone su descripcion ni su lugar', async () => {
      await visitar('EST-03');
      const id1 = await idDe('[PRUEBA] Especie 1');
      const ficha = await fichaEspecie(db, sesion, id1);
      expect(ficha?.descubierta).toBe(false);
      const enColeccion = (await coleccionSesion(db, sesion)).especies.find(
        (e) => e.id_especie === id1,
      );
      for (const vista of [ficha, enColeccion]) {
        expect(JSON.stringify(vista)).not.toMatch(/secreta|secreto|Especie 1|species1/);
        for (const campo of CAMPOS_FICHA) {
          expect(vista).not.toHaveProperty(campo);
        }
      }
    });
  });
});
