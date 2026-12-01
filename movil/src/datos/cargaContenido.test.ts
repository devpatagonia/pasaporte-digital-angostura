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
    expect(resultado).toEqual({ estado: 'instalada', id_version: 1, numero: 3, conservadas: [] });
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
      numero: 3,
    });
    expect(await conteos(base.db)).toEqual(antes);
  });

  it('versionVigente: null sin contenido; luego la de mayor numero', async () => {
    const deps = dependenciasDePrueba();
    expect(await versionVigente(base.db)).toBeNull();
    await cargarContenido(base.db, leerContenidoPrueba(), deps);
    expect(await versionVigente(base.db)).toEqual({ id_version: 1, numero: 3 });
    const masReciente = leerContenidoPrueba() as { version: { numero: number } };
    masReciente.version.numero = 4;
    await cargarContenido(base.db, masReciente, deps);
    expect(await versionVigente(base.db)).toEqual({ id_version: 2, numero: 4 });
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

  describe('claves estables: opcion.orden e insignia.codigo (parte 5b)', () => {
    type Json = Record<string, any>;

    it('guarda el orden de cada opcion y el codigo de cada insignia tal como vienen', async () => {
      const contenido = leerContenidoPrueba() as Json;
      // El orden no tiene que ser la posicion: se guarda el del JSON.
      const [a, b] = contenido.estaciones[0].desafio.opciones;
      [a.orden, b.orden] = [2, 1];
      await cargarContenido(base.db, contenido, dependenciasDePrueba());
      expect(
        await base.db.consultar(
          `SELECT o.orden, o.texto FROM opcion o JOIN desafio d ON d.id_desafio = o.id_desafio
             JOIN estacion e ON e.id_estacion = d.id_estacion
            WHERE e.codigo = 'EST-01' ORDER BY o.id_opcion`,
        ),
      ).toEqual([
        { orden: 2, texto: a.texto },
        { orden: 1, texto: b.texto },
        { orden: 3, texto: contenido.estaciones[0].desafio.opciones[2].texto },
      ]);
      expect(
        await base.db.consultar('SELECT codigo, nombre FROM insignia ORDER BY id_insignia'),
      ).toEqual(
        (contenido.insignias as Json[]).map((i) => ({ codigo: i.codigo, nombre: i.nombre })),
      );
    });

    it.each<[string, (c: Json) => void]>([
      ['opcion sin orden', (c) => delete c.estaciones[3].desafio.opciones[0].orden],
      ['orden repetido', (c) => (c.estaciones[3].desafio.opciones[0].orden = 2)],
      ['insignia sin codigo', (c) => delete c.insignias[2].codigo],
      ['codigo repetido', (c) => (c.insignias[2].codigo = 'INS-02')],
    ])('%s → la version no se instala', async (_caso, romper) => {
      const invalido = leerContenidoPrueba() as Json;
      romper(invalido);
      const resultado = await cargarContenido(base.db, invalido, dependenciasDePrueba());
      expect(resultado.estado).toBe('invalido');
      expect(await conteos(base.db)).toEqual(VACIO);
    });

    it('con una version instalada, una nueva sin codigo se descarta y la sesion sigue igual', async () => {
      const deps = dependenciasDePrueba();
      await cargarContenido(base.db, leerContenidoPrueba(), deps);
      const antes = await conteos(base.db);
      const invalido = leerContenidoPrueba() as Json;
      invalido.version.numero = 4;
      delete invalido.insignias[0].codigo;
      expect(await cargarContenido(base.db, invalido, deps)).toMatchObject({
        estado: 'descartada',
        motivo: 'contenido_invalido',
        numero: 3,
      });
      expect(await conteos(base.db)).toEqual(antes);
    });

    it('la base exige orden y codigo en toda fila nueva (triggers de la migracion 003)', async () => {
      await cargarContenido(base.db, leerContenidoPrueba(), dependenciasDePrueba());
      await expect(
        base.db.ejecutar("INSERT INTO opcion (id_desafio, texto, es_correcta) VALUES (1, 'x', 0)"),
      ).rejects.toThrow(/opcion.orden es obligatorio/);
      await expect(
        base.db.ejecutar(
          "INSERT INTO opcion (id_desafio, orden, texto, es_correcta) VALUES (1, 1, 'x', 0)",
        ),
      ).rejects.toThrow(/UNIQUE/);
      await expect(
        base.db.ejecutar(
          `INSERT INTO insignia (id_version, codigo, nombre, descripcion, tipo_regla, umbral)
           VALUES (1, 'INS-1', 'x', 'x', 'estaciones_visitadas', 1)`,
        ),
      ).rejects.toThrow(/insignia.codigo es obligatorio/);
      await expect(
        base.db.ejecutar(
          `INSERT INTO insignia (id_version, codigo, nombre, descripcion, tipo_regla, umbral)
           VALUES (1, 'INS-01', 'x', 'x', 'estaciones_visitadas', 1)`,
        ),
      ).rejects.toThrow(/UNIQUE/);
    });
  });

  describe('imagen y metadatos de estacion', () => {
    const SHA_EST = 'a45bba02080ff5483378470bc26b051dbe30a652e9090612ed3de2f773da7d76';
    type EstacionJson = {
      codigo: string;
      imagen: string | null;
      licencia_imagen?: string | null;
      origen_imagen?: string | null;
      texto_alternativo?: string | null;
    };
    const conEstaciones = () =>
      leerContenidoPrueba() as {
        estaciones: EstacionJson[];
        imagenes?: { sha256: string; tamano_bytes: number; tipo_mime: string }[];
      };
    const leerEstacion = (codigo: string) =>
      base.db.primero<{
        imagen: string | null;
        imagen_sha256: string | null;
        tipo_mime: string | null;
        licencia_imagen: string | null;
        origen_imagen: string | null;
        texto_alternativo: string | null;
      }>(
        `SELECT imagen, imagen_sha256, tipo_mime, licencia_imagen, origen_imagen, texto_alternativo
           FROM estacion WHERE codigo = ?`,
        [codigo],
      );

    it('con imagen y sin metadatos completos se rechaza y no instala nada', async () => {
      const invalido = conEstaciones();
      invalido.imagenes = [{ sha256: SHA_EST, tamano_bytes: 7062, tipo_mime: 'image/png' }];
      invalido.estaciones[2].imagen = SHA_EST;
      const resultado = await cargarContenido(base.db, invalido, dependenciasDePrueba());
      expect(resultado).toEqual({
        estado: 'invalido',
        errores: [
          'Estacion 3: tiene imagen pero no "licencia_imagen"',
          'Estacion 3: tiene imagen pero no "origen_imagen"',
          'Estacion 3: tiene imagen pero no "texto_alternativo"',
        ],
      });
      expect(await conteos(base.db)).toEqual(VACIO);
    });

    it('con imagen, manifiesto y metadatos completos se carga y guarda todo', async () => {
      const contenido = conEstaciones();
      contenido.imagenes = [{ sha256: SHA_EST, tamano_bytes: 7062, tipo_mime: 'image/png' }];
      contenido.estaciones[2].imagen = SHA_EST;
      contenido.estaciones[2].licencia_imagen = '[PRUEBA] CC BY 4.0';
      contenido.estaciones[2].origen_imagen = '[PRUEBA] Equipo Angostura';
      contenido.estaciones[2].texto_alternativo = '[PRUEBA] Vista de la estacion 3';
      const resultado = await cargarContenido(base.db, contenido, dependenciasDePrueba());
      expect(resultado.estado).toBe('instalada');
      expect(await leerEstacion('EST-03')).toEqual({
        imagen: SHA_EST,
        imagen_sha256: SHA_EST,
        tipo_mime: 'image/png',
        licencia_imagen: '[PRUEBA] CC BY 4.0',
        origen_imagen: '[PRUEBA] Equipo Angostura',
        texto_alternativo: '[PRUEBA] Vista de la estacion 3',
      });
    });

    it('sin imagen se carga con campos de imagen en null, vengan null u omitidos', async () => {
      const contenido = conEstaciones();
      delete contenido.estaciones[1].licencia_imagen;
      expect((await cargarContenido(base.db, contenido, dependenciasDePrueba())).estado).toBe(
        'instalada',
      );
      const nulo = {
        imagen: null,
        imagen_sha256: null,
        tipo_mime: null,
        licencia_imagen: null,
        origen_imagen: null,
        texto_alternativo: null,
      };
      expect(await leerEstacion('EST-01')).toEqual(nulo);
      expect(await leerEstacion('EST-02')).toEqual(nulo);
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
