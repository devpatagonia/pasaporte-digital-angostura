import type { Ejecutor } from './baseDatos';
import { cargarContenido, versionVigente } from './cargaContenido';
import { estacionesDeVersion } from './consultas';
import {
  crearBaseDePrueba,
  dependenciasDePrueba,
  leerContenidoPrueba,
  type BaseDePrueba,
} from './pruebas/utilidades';

const TABLAS_CONTENIDO = [
  'version_recorrido',
  'estacion',
  'especie',
  'estacion_especie',
  'desafio',
  'opcion',
  'insignia',
] as const;

async function conteos(ejecutor: Ejecutor): Promise<Record<string, number>> {
  const resultado: Record<string, number> = {};
  for (const tabla of TABLAS_CONTENIDO) {
    const fila = await ejecutor.primero<{ n: number }>(`SELECT COUNT(*) AS n FROM ${tabla}`);
    resultado[tabla] = fila?.n ?? -1;
  }
  return resultado;
}

const VACIO = Object.fromEntries(TABLAS_CONTENIDO.map((t) => [t, 0]));

describe('cargarContenido (HU02)', () => {
  let base: BaseDePrueba;
  beforeEach(async () => {
    base = await crearBaseDePrueba();
  });
  afterEach(() => base.limpiar());

  it('instala el contenido de prueba completo', async () => {
    const resultado = await cargarContenido(base.db, leerContenidoPrueba(), dependenciasDePrueba());
    expect(resultado).toEqual({ estado: 'instalada', id_version: 1, numero: 2, conservadas: [] });
    expect(await conteos(base.db)).toEqual({
      version_recorrido: 1,
      estacion: 8,
      especie: 14,
      estacion_especie: 14,
      desafio: 7,
      opcion: 21,
      insignia: 4,
    });
    const estaciones = await estacionesDeVersion(base.db, 1);
    expect(estaciones.map((e) => e.codigo)).toEqual([
      'EST-01',
      'EST-02',
      'EST-03',
      'EST-04',
      'EST-05',
      'EST-06',
      'EST-07',
      'EST-08',
    ]);
    expect(estaciones[7]).toMatchObject({ autoguiada: false, tiene_desafio: false });
    expect(estaciones[0]).toMatchObject({ autoguiada: true, tiene_desafio: true });
    expect(
      await base.db.consultar(
        'SELECT COUNT(*) AS correctas FROM opcion WHERE es_correcta = 1 GROUP BY id_desafio',
      ),
    ).toEqual(Array(7).fill({ correctas: 1 }));
    // grupo guardado tal como viene en el JSON (7 flora, 7 fauna).
    expect(
      await base.db.consultar(
        'SELECT grupo, COUNT(*) AS n FROM especie GROUP BY grupo ORDER BY grupo',
      ),
    ).toEqual([
      { grupo: 'fauna', n: 7 },
      { grupo: 'flora', n: 7 },
    ]);
  });

  it('con la misma version ya instalada no hace nada', async () => {
    const deps = dependenciasDePrueba();
    await cargarContenido(base.db, leerContenidoPrueba(), deps);
    const antes = await conteos(base.db);
    expect(await cargarContenido(base.db, leerContenidoPrueba(), deps)).toEqual({
      estado: 'ya_instalada',
      id_version: 1,
      numero: 2,
    });
    expect(await conteos(base.db)).toEqual(antes);
  });

  it('versionVigente: null sin contenido; luego la de mayor numero', async () => {
    const deps = dependenciasDePrueba();
    expect(await versionVigente(base.db)).toBeNull();
    await cargarContenido(base.db, leerContenidoPrueba(), deps);
    expect(await versionVigente(base.db)).toEqual({ id_version: 1, numero: 2 });
    const masReciente = leerContenidoPrueba() as { version: { numero: number } };
    masReciente.version.numero = 3;
    await cargarContenido(base.db, masReciente, deps);
    expect(await versionVigente(base.db)).toEqual({ id_version: 2, numero: 3 });
  });

  it('un contenido invalido no deja nada instalado y devuelve los errores', async () => {
    const invalido = leerContenidoPrueba() as { estaciones: { codigo: string }[] };
    invalido.estaciones[1].codigo = 'EST-01';
    const resultado = await cargarContenido(base.db, invalido, dependenciasDePrueba());
    expect(resultado).toEqual({
      estado: 'invalido',
      errores: ['Estacion 2: codigo "EST-01" repetido'],
    });
    expect(await conteos(base.db)).toEqual(VACIO);
  });

  describe('imagen y licencia de estacion', () => {
    type EstacionJson = { codigo: string; imagen: string | null; licencia_imagen?: string | null };
    const conEstaciones = () => leerContenidoPrueba() as { estaciones: EstacionJson[] };
    const leerEstacion = (codigo: string) =>
      base.db.primero<{ imagen: string | null; licencia_imagen: string | null }>(
        'SELECT imagen, licencia_imagen FROM estacion WHERE codigo = ?',
        [codigo],
      );

    it('con imagen y sin licencia se rechaza y no instala nada', async () => {
      const invalido = conEstaciones();
      invalido.estaciones[2].imagen = 'est03.webp';
      const resultado = await cargarContenido(base.db, invalido, dependenciasDePrueba());
      expect(resultado).toEqual({
        estado: 'invalido',
        errores: ['Estacion 3: tiene imagen pero no "licencia_imagen"'],
      });
      expect(await conteos(base.db)).toEqual(VACIO);
    });

    it('con imagen y licencia se carga y guarda ambas', async () => {
      const contenido = conEstaciones();
      contenido.estaciones[2].imagen = 'est03.webp';
      contenido.estaciones[2].licencia_imagen = '[PRUEBA] CC BY 4.0';
      const resultado = await cargarContenido(base.db, contenido, dependenciasDePrueba());
      expect(resultado.estado).toBe('instalada');
      expect(await leerEstacion('EST-03')).toEqual({
        imagen: 'est03.webp',
        licencia_imagen: '[PRUEBA] CC BY 4.0',
      });
    });

    it('sin imagen se carga con licencia null, venga null u omitida', async () => {
      const contenido = conEstaciones();
      delete contenido.estaciones[1].licencia_imagen;
      expect((await cargarContenido(base.db, contenido, dependenciasDePrueba())).estado).toBe(
        'instalada',
      );
      expect(await leerEstacion('EST-01')).toEqual({ imagen: null, licencia_imagen: null });
      expect(await leerEstacion('EST-02')).toEqual({ imagen: null, licencia_imagen: null });
    });
  });

  it('un fallo de SQLite a mitad de la carga revierte todo (nada a medias)', async () => {
    base.fallo.patron = /INSERT INTO insignia /;
    await expect(
      cargarContenido(base.db, leerContenidoPrueba(), dependenciasDePrueba()),
    ).rejects.toThrow(/Fallo simulado/);
    expect(await conteos(base.db)).toEqual(VACIO);

    // Al reintentar sin fallo, se instala normalmente.
    base.fallo.patron = null;
    const resultado = await cargarContenido(base.db, leerContenidoPrueba(), dependenciasDePrueba());
    expect(resultado.estado).toBe('instalada');
  });
});
