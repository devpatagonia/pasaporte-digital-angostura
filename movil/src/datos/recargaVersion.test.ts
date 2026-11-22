// Recarga del contenido por version (Informe 2 SP2.4, RN01) contra SQLite real.
// - Version mas reciente: se instala en una transaccion sin tocar los datos del visitante.
// - Misma version: no se escribe nada.
// - Fallo a mitad: queda la version anterior completa.
import type { BaseDatos, Ejecutor } from './baseDatos';
import { cargarContenido } from './cargaContenido';
import { coleccionSesion } from './coleccion';
import { avanceSesion, detalleEstacion } from './consultas';
import type { Dependencias } from './dependencias';
import {
  crearBaseDePrueba,
  dependenciasDePrueba,
  leerContenidoPrueba,
  type BaseDePrueba,
} from './pruebas/utilidades';
import { responderDesafio } from './repoDesafios';
import { cerrarSesion, iniciarSesion, sesionActiva, type Sesion } from './repoSesion';
import { registrarVisita } from './repoVisitas';

type Json = Record<string, any>;

const TABLAS_CONTENIDO = [
  'version_recorrido',
  'estacion',
  'especie',
  'estacion_especie',
  'desafio',
  'opcion',
  'insignia',
] as const;
const TABLAS_VISITANTE = [
  'sesion',
  'visita_estacion',
  'respuesta_desafio',
  'insignia_obtenida',
  'evento',
] as const;

/** Copia del contenido de prueba con otro numero de version y cambios opcionales. */
function contenidoVersion(numero: number, cambiar: (c: Json) => void = () => undefined): Json {
  const contenido = leerContenidoPrueba() as Json;
  contenido.version = { numero, estado: 'PRUEBA' };
  cambiar(contenido);
  return contenido;
}

/** Todas las filas de las tablas pedidas, en orden fisico (para comparar "identico"). */
async function fotografia(
  ejecutor: Ejecutor,
  tablas: readonly string[],
): Promise<Record<string, unknown[]>> {
  const resultado: Record<string, unknown[]> = {};
  for (const tabla of tablas) {
    resultado[tabla] = await ejecutor.consultar(`SELECT * FROM ${tabla} ORDER BY rowid`);
  }
  return resultado;
}

async function conteos(ejecutor: Ejecutor): Promise<Record<string, number>> {
  const resultado: Record<string, number> = {};
  for (const tabla of TABLAS_CONTENIDO) {
    resultado[tabla] =
      (await ejecutor.primero<{ n: number }>(`SELECT COUNT(*) AS n FROM ${tabla}`))?.n ?? -1;
  }
  return resultado;
}

/** Conteos de UNA version del contenido de prueba. */
const UNA_VERSION = {
  version_recorrido: 1,
  estacion: 8,
  especie: 14,
  estacion_especie: 14,
  desafio: 7,
  opcion: 21,
  insignia: 4,
};

const numerosInstalados = async (db: Ejecutor) =>
  (
    await db.consultar<{ numero: number }>('SELECT numero FROM version_recorrido ORDER BY numero')
  ).map((fila) => fila.numero);

describe('recarga del contenido por version (RN01, SP2.4)', () => {
  let base: BaseDePrueba;
  let db: BaseDatos;
  let deps: Dependencias;

  beforeEach(async () => {
    base = await crearBaseDePrueba();
    db = base.db;
    deps = dependenciasDePrueba();
    expect((await cargarContenido(db, contenidoVersion(2), deps)).estado).toBe('instalada');
  });
  afterEach(() => base.limpiar());

  const visitar = (entrada: string) => registrarVisita(db, { entrada, metodo: 'manual' }, deps);

  const responderMal = async (codigo: string, sesion: Sesion) => {
    const fila = await db.primero<{ id_desafio: number; id_opcion: number }>(
      `SELECT d.id_desafio, o.id_opcion FROM desafio d
         JOIN estacion e ON e.id_estacion = d.id_estacion
         JOIN opcion o ON o.id_desafio = d.id_desafio
        WHERE e.codigo = ? AND e.id_version = ? AND o.es_correcta = 0 LIMIT 1`,
      [codigo, sesion.id_version],
    );
    if (fila === null) throw new Error(`sin desafio en ${codigo}`);
    return responderDesafio(db, fila, deps);
  };

  /** Sesion en la v2 con 3 visitas, una respuesta y dos insignias obtenidas. */
  const sesionConAvance = async (): Promise<Sesion> => {
    const { sesion } = await iniciarSesion(db, deps);
    await visitar('1');
    await visitar('2');
    const tercera = await visitar('3');
    expect(tercera).toMatchObject({ estado: 'registrada' });
    expect(tercera.estado === 'registrada' && tercera.insigniasNuevas.map((i) => i.nombre)).toEqual(
      ['Primeros pasos', 'Naturalista'],
    );
    expect(await responderMal('EST-01', sesion)).toMatchObject({ estado: 'registrada' });
    return sesion;
  };

  describe('misma version', () => {
    it('no recarga ni escribe nada (ni contenido ni datos del visitante)', async () => {
      await sesionConAvance();
      const antes = await fotografia(db, [...TABLAS_CONTENIDO, ...TABLAS_VISITANTE]);
      expect(await cargarContenido(db, contenidoVersion(2), deps)).toEqual({
        estado: 'ya_instalada',
        id_version: 1,
        numero: 2,
      });
      // Aunque el JSON cambie, sin subir el numero no se recarga.
      const cambiado = contenidoVersion(2, (c) => (c.estaciones[0].nombre = '[PRUEBA] Otro'));
      expect((await cargarContenido(db, cambiado, deps)).estado).toBe('ya_instalada');
      expect(await fotografia(db, [...TABLAS_CONTENIDO, ...TABLAS_VISITANTE])).toEqual(antes);
    });
  });

  describe('version mas reciente', () => {
    it('sin sesiones: reemplaza la version anterior completa en una transaccion', async () => {
      const v3 = contenidoVersion(3, (c) => (c.estaciones[0].nombre = '[PRUEBA] Ciclo v3'));
      expect(await cargarContenido(db, v3, deps)).toEqual({
        estado: 'instalada',
        id_version: 2,
        numero: 3,
        conservadas: [],
      });
      expect(await numerosInstalados(db)).toEqual([3]);
      expect(await conteos(db)).toEqual(UNA_VERSION);
      expect(await db.primero("SELECT nombre FROM estacion WHERE codigo = 'EST-01'")).toEqual({
        nombre: '[PRUEBA] Ciclo v3',
      });
      // Ninguna fila huerfana: todo el contenido pertenece a la v3.
      expect(
        await db.primero<{ n: number }>(
          `SELECT (SELECT COUNT(*) FROM estacion WHERE id_version <> 2)
                + (SELECT COUNT(*) FROM especie WHERE id_version <> 2)
                + (SELECT COUNT(*) FROM insignia WHERE id_version <> 2) AS n`,
        ),
      ).toEqual({ n: 0 });
      expect(await db.consultar('PRAGMA foreign_key_check')).toEqual([]);
    });

    it('con sesion activa: conserva visitas, respuestas, insignias y eventos; la sesion sigue en su version', async () => {
      const sesion = await sesionConAvance();
      const visitanteAntes = await fotografia(db, TABLAS_VISITANTE);
      const avanceAntes = await avanceSesion(db, sesion);
      const coleccionAntes = await coleccionSesion(db, sesion);

      // La v3 ya no tiene ESP-14 y renombra EST-01.
      const v3 = contenidoVersion(3, (c) => {
        c.estaciones[0].nombre = '[PRUEBA] Ciclo v3';
        c.especies.pop();
        c.estaciones[6].especies = ['ESP-13'];
      });
      expect(await cargarContenido(db, v3, deps)).toEqual({
        estado: 'instalada',
        id_version: 2,
        numero: 3,
        conservadas: [2],
      });

      // Datos del visitante intactos y sin claves foraneas rotas.
      expect(await fotografia(db, TABLAS_VISITANTE)).toEqual(visitanteAntes);
      expect(await db.consultar('PRAGMA foreign_key_check')).toEqual([]);
      // La sesion activa sigue en la v2 (RN01): mismo avance, misma coleccion, mismos textos.
      expect((await sesionActiva(db))?.id_version).toBe(sesion.id_version);
      expect(await avanceSesion(db, sesion)).toEqual(avanceAntes);
      expect(await coleccionSesion(db, sesion)).toEqual(coleccionAntes);
      expect((await detalleEstacion(db, sesion, 'EST-01'))?.nombre).toBe('Ciclo de la vida');

      // Y sigue registrando contra la v2: EST-07 aun tiene ESP-14 para esta sesion.
      expect(await visitar('7')).toMatchObject({ estado: 'registrada' });
      expect((await coleccionSesion(db, sesion)).conteo).toEqual({ descubiertas: 8, total: 14 });

      // Al cerrar, la sesion nueva toma la v3 (13 especies, EST-01 renombrada).
      expect(await cerrarSesion(db, sesion.uuid_sesion, deps)).toBe(true);
      const nueva = (await iniciarSesion(db, deps)).sesion;
      expect(nueva.id_version).toBe(2);
      expect((await coleccionSesion(db, nueva)).conteo).toEqual({ descubiertas: 0, total: 13 });
      await visitar('1');
      expect((await detalleEstacion(db, nueva, 'EST-01'))?.nombre).toBe('[PRUEBA] Ciclo v3');

      // v4: se conservan la v2 (sesion cerrada, eventos por enviar) y la v3 (sesion activa).
      expect(await cargarContenido(db, contenidoVersion(4), deps)).toMatchObject({
        estado: 'instalada',
        numero: 4,
        conservadas: [2, 3],
      });
      expect(await db.consultar('PRAGMA foreign_key_check')).toEqual([]);

      // Al borrar las sesiones (HU14, en cascada), la siguiente version purga todo lo anterior.
      await db.ejecutar('DELETE FROM sesion');
      expect(await cargarContenido(db, contenidoVersion(5), deps)).toMatchObject({
        estado: 'instalada',
        numero: 5,
        conservadas: [],
      });
      expect(await numerosInstalados(db)).toEqual([5]);
      expect(await conteos(db)).toEqual(UNA_VERSION);
    });

    it('una sesion sin visitas tambien retiene su version (RN01)', async () => {
      const { sesion } = await iniciarSesion(db, deps);
      expect(await cargarContenido(db, contenidoVersion(3), deps)).toMatchObject({
        conservadas: [2],
      });
      expect((await coleccionSesion(db, sesion)).conteo).toEqual({ descubiertas: 0, total: 14 });
      expect(await visitar('1')).toMatchObject({ estado: 'registrada' });
    });
  });

  describe('paquete descartado (se conserva lo instalado)', () => {
    it('version mas antigua: no se instala', async () => {
      await sesionConAvance();
      const antes = await fotografia(db, [...TABLAS_CONTENIDO, ...TABLAS_VISITANTE]);
      expect(await cargarContenido(db, contenidoVersion(1), deps)).toEqual({
        estado: 'descartada',
        motivo: 'version_anterior',
        id_version: 1,
        numero: 2,
        numero_paquete: 1,
      });
      expect(await fotografia(db, [...TABLAS_CONTENIDO, ...TABLAS_VISITANTE])).toEqual(antes);
    });

    it('contenido invalido con una version instalada: no se instala y devuelve los errores', async () => {
      const antes = await fotografia(db, TABLAS_CONTENIDO);
      const invalido = contenidoVersion(3, (c) => (c.especies[0].grupo = 'hongo'));
      expect(await cargarContenido(db, invalido, deps)).toEqual({
        estado: 'descartada',
        motivo: 'contenido_invalido',
        id_version: 1,
        numero: 2,
        errores: ['Especie 1: "grupo" debe ser "flora" o "fauna" (se recibio "hongo")'],
      });
      expect(await fotografia(db, TABLAS_CONTENIDO)).toEqual(antes);
    });
  });

  describe('fallo a mitad de la recarga: queda la version anterior completa', () => {
    it.each([
      ['al insertar la version nueva', /INSERT INTO insignia /],
      ['al insertar especies', /INSERT INTO especie/],
    ])('con sesion activa, fallo %s', async (_caso, patron) => {
      const sesion = await sesionConAvance();
      const antes = await fotografia(db, [...TABLAS_CONTENIDO, ...TABLAS_VISITANTE]);
      const avanceAntes = await avanceSesion(db, sesion);

      base.fallo.patron = patron;
      await expect(cargarContenido(db, contenidoVersion(3), deps)).rejects.toThrow(
        /Fallo simulado/,
      );
      expect(await fotografia(db, [...TABLAS_CONTENIDO, ...TABLAS_VISITANTE])).toEqual(antes);
      expect(await numerosInstalados(db)).toEqual([2]);
      expect(await avanceSesion(db, sesion)).toEqual(avanceAntes);

      // Sin fallo, el reintento instala normalmente.
      base.fallo.patron = null;
      expect(await cargarContenido(db, contenidoVersion(3), deps)).toMatchObject({
        estado: 'instalada',
        numero: 3,
        conservadas: [2],
      });
    });

    it.each([
      ['opciones', /DELETE FROM opcion/],
      ['especies', /DELETE FROM especie/],
      ['la version', /DELETE FROM version_recorrido/],
    ])('sin sesiones, fallo al purgar %s', async (_caso, patron) => {
      const antes = await fotografia(db, TABLAS_CONTENIDO);
      base.fallo.patron = patron;
      await expect(cargarContenido(db, contenidoVersion(3), deps)).rejects.toThrow(
        /Fallo simulado/,
      );
      expect(await fotografia(db, TABLAS_CONTENIDO)).toEqual(antes);
      expect(await conteos(db)).toEqual(UNA_VERSION);
      expect(await numerosInstalados(db)).toEqual([2]);
    });

    it('tras un fallo, reabrir la base (cierre forzado) muestra la version anterior completa', async () => {
      await sesionConAvance();
      const antes = await fotografia(db, [...TABLAS_CONTENIDO, ...TABLAS_VISITANTE]);
      base.fallo.patron = /INSERT INTO opcion/;
      await expect(cargarContenido(db, contenidoVersion(3), deps)).rejects.toThrow();
      const reabierta = await base.reabrir();
      expect(await fotografia(reabierta, [...TABLAS_CONTENIDO, ...TABLAS_VISITANTE])).toEqual(
        antes,
      );
    });
  });
});

describe('contenido instalado antes de la migracion 002 (grupo NULL)', () => {
  it('la sesion vieja conserva su version; la coleccion muestra grupo null y el filtro lo excluye', async () => {
    const base = await crearBaseDePrueba();
    try {
      const deps = dependenciasDePrueba();
      await cargarContenido(base.db, contenidoVersion(1), deps);
      // Simula filas cargadas antes de 002: el trigger solo actua en INSERT.
      await base.db.ejecutar('UPDATE especie SET grupo = NULL');
      const { sesion } = await iniciarSesion(base.db, deps);
      await registrarVisita(base.db, { entrada: '2', metodo: 'qr' }, deps);

      expect(await cargarContenido(base.db, leerContenidoPrueba(), deps)).toMatchObject({
        estado: 'instalada',
        numero: 3,
        conservadas: [1],
      });
      const coleccion = await coleccionSesion(base.db, sesion);
      expect(coleccion.conteo).toEqual({ descubiertas: 2, total: 14 });
      expect(coleccion.especies.every((e) => e.grupo === null)).toBe(true);
      expect((await coleccionSesion(base.db, sesion, { grupo: 'flora' })).especies).toEqual([]);

      // La version nueva si trae grupo.
      await cerrarSesion(base.db, sesion.uuid_sesion, deps);
      const nueva = (await iniciarSesion(base.db, deps)).sesion;
      expect((await coleccionSesion(base.db, nueva)).porGrupo).toEqual({
        flora: { descubiertas: 0, total: 7 },
        fauna: { descubiertas: 0, total: 7 },
      });
    } finally {
      await base.limpiar();
    }
  });
});
