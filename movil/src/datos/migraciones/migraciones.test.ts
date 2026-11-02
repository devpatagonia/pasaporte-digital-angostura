import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { crearBaseDePrueba, type BaseDePrueba } from '../pruebas/utilidades';
import { aplicarMigraciones, versionEsquema } from './aplicarMigraciones';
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

  it('exige migraciones correlativas', async () => {
    const salto = [{ version: MIGRACIONES.length + 2, nombre: 'salto', sql: 'SELECT 1;' }];
    await expect(aplicarMigraciones(base.db, salto)).rejects.toThrow(/Falta la migracion/);
  });
});
