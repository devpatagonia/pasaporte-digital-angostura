import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { abrirConexionNode } from '../pruebas/conexionNode';
import { instalarContenidoAntiguo } from '../pruebas/contenidoAntiguo';
import { crearBaseDePrueba, type BaseDePrueba } from '../pruebas/utilidades';
import { aplicarMigraciones, prepararBaseDatos, versionEsquema } from './aplicarMigraciones';
import { MIGRACIONES } from './migraciones.generado';

describe('migraciones: un solo esquema para la app y las pruebas', () => {
  it('migraciones.generado.ts coincide con los archivos .sql (si falla: npm run migraciones:generar)', () => {
    const archivos = readdirSync(__dirname)
      .filter((nombre) => /^\d{3}_[a-z0-9_]+\.sql$/.test(nombre))
      .sort();
    expect(MIGRACIONES.map((m) => `${m.nombre}.sql`)).toEqual(archivos);
    archivos.forEach((archivo, indice) => {
      const sql = readFileSync(join(__dirname, archivo), 'utf8').replace(/\r\n/g, '\n');
      expect(MIGRACIONES[indice].sql).toBe(sql);
      expect(MIGRACIONES[indice].version).toBe(indice + 1);
    });
  });
});

describe('prepararBaseDatos', () => {
  let base: BaseDePrueba;
  beforeEach(async () => {
    base = await crearBaseDePrueba();
  });
  afterEach(() => base.limpiar());

  it('activa WAL y claves foraneas y deja user_version en la ultima migracion', async () => {
    const { db } = base;
    expect(await db.primero('PRAGMA journal_mode')).toEqual({ journal_mode: 'wal' });
    expect(await db.primero('PRAGMA foreign_keys')).toEqual({ foreign_keys: 1 });
    expect(await versionEsquema(db)).toBe(MIGRACIONES.length);
  });

  it('crea todas las tablas del esquema de 02_datos_locales.md', async () => {
    const tablas = await base.db.consultar<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
    );
    expect(tablas.map((t) => t.name)).toEqual([
      'ajuste',
      'borrado_pendiente',
      'desafio',
      'especie',
      'estacion',
      'estacion_especie',
      'evento',
      'insignia',
      'insignia_obtenida',
      'opcion',
      'respuesta_desafio',
      'sesion',
      'version_recorrido',
      'visita_estacion',
    ]);
  });

  it('reabrir no vuelve a aplicar migraciones ya instaladas', async () => {
    await base.db.ejecutar("INSERT INTO ajuste (clave, valor) VALUES ('marca', 'x')");
    const otra = await base.reabrir();
    expect(await versionEsquema(otra)).toBe(MIGRACIONES.length);
    expect(await otra.primero('SELECT valor FROM ajuste')).toEqual({ valor: 'x' });
  });

  it('una migracion que falla no cambia user_version ni deja tablas a medias', async () => {
    const rota = [
      ...MIGRACIONES,
      {
        version: MIGRACIONES.length + 1,
        nombre: '999_rota',
        sql: 'CREATE TABLE nueva (a INTEGER); INSERT INTO tabla_inexistente VALUES (1);',
      },
    ];
    await expect(aplicarMigraciones(base.db, rota)).rejects.toThrow();
    expect(await versionEsquema(base.db)).toBe(MIGRACIONES.length);
    expect(await base.db.primero("SELECT name FROM sqlite_master WHERE name = 'nueva'")).toBeNull();
  });

  it('002 agrega especie.grupo a una base existente sin perder filas (las previas quedan en NULL)', async () => {
    const carpeta = mkdtempSync(join(tmpdir(), 'pasaporte-mig-'));
    const db = await prepararBaseDatos(
      abrirConexionNode(join(carpeta, 'vieja.db')),
      MIGRACIONES.slice(0, 1),
    );
    try {
      expect(await versionEsquema(db)).toBe(1);
      await db.ejecutar(
        "INSERT INTO version_recorrido (numero, instalada_en) VALUES (1, '2026-11-01T10:00:00.000Z')",
      );
      await db.ejecutar(
        `INSERT INTO especie (id_version, nombre_comun, nombre_cientifico, descripcion)
         VALUES (1, 'Vieja', 'Genus vetus', 'Descripcion')`,
      );

      expect(await aplicarMigraciones(db)).toBe(MIGRACIONES.length);
      expect(
        await db.primero('SELECT id_especie, nombre_comun, nombre_cientifico, grupo FROM especie'),
      ).toEqual({
        id_especie: 1,
        nombre_comun: 'Vieja',
        nombre_cientifico: 'Genus vetus',
        grupo: null,
      });

      const insertar = (grupo: string | null) =>
        db.ejecutar(
          `INSERT INTO especie (id_version, nombre_comun, nombre_cientifico, descripcion, grupo)
           VALUES (1, 'Nueva', 'Genus novus', 'Descripcion', ?)`,
          [grupo],
        );
      // Toda fila nueva exige grupo valido.
      await expect(insertar(null)).rejects.toThrow(/grupo es obligatorio/);
      await expect(insertar('hongo')).rejects.toThrow(/CHECK/);
      await expect(insertar('flora')).resolves.toMatchObject({ cambios: 1 });
    } finally {
      await db.cerrar();
      rmSync(carpeta, { recursive: true, force: true });
    }
  });

  it('003 rellena opcion.orden e insignia.codigo de versiones ya instaladas, por posicion', async () => {
    const carpeta = mkdtempSync(join(tmpdir(), 'pasaporte-mig-'));
    const db = await prepararBaseDatos(
      abrirConexionNode(join(carpeta, 'vieja.db')),
      MIGRACIONES.slice(0, 2),
    );
    try {
      const v1 = await instalarContenidoAntiguo(db, 1);
      const v2 = await instalarContenidoAntiguo(db, 2);
      expect(v2.opciones[0]).toBeGreaterThan(1);

      await aplicarMigraciones(db);
      for (const version of [v1, v2]) {
        expect(
          await db.consultar(
            'SELECT id_opcion, orden FROM opcion WHERE id_desafio = ? ORDER BY id_opcion',
            [version.id_desafio],
          ),
        ).toEqual(version.opciones.map((id, i) => ({ id_opcion: id, orden: i + 1 })));
        expect(
          await db.consultar(
            'SELECT id_insignia, codigo FROM insignia WHERE id_version = ? ORDER BY id_insignia',
            [version.id_version],
          ),
        ).toEqual([
          { id_insignia: version.insignias[0], codigo: 'INS-01' },
          { id_insignia: version.insignias[1], codigo: 'INS-02' },
        ]);
      }
    } finally {
      await db.cerrar();
      rmSync(carpeta, { recursive: true, force: true });
    }
  });

  it('exige migraciones correlativas', async () => {
    const salto = [{ version: MIGRACIONES.length + 2, nombre: 'salto', sql: 'SELECT 1;' }];
    await expect(aplicarMigraciones(base.db, salto)).rejects.toThrow(/Falta la migracion/);
  });
});
