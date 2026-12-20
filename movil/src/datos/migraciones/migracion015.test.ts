// Migracion 015 (control de version del respaldo del avatar): sobre una base 014 con avatar ya creado y
// respaldado, la fila se conserva con version_respaldo desconocida (NULL) y desplazado = 0; el primer PUT
// va sin version_base y guarda la version que devuelve el servidor.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { guardarCodigoAvatar } from '@/avatar/almacenCodigo';
import {
  reiniciarEstadoRespaldo,
  respaldarAvatarSiCorresponde,
  type DependenciasAvatar,
} from '@/avatar/clienteAvatar';
import { crearAlmacenTokensMemoria } from '@/sincronizacion/token';

import type { BaseDatos } from '../baseDatos';
import { cargarContenido } from '../cargaContenido';
import { abrirConexionNode } from '../pruebas/conexionNode';
import { dependenciasDePrueba, leerContenidoReal } from '../pruebas/utilidades';
import { leerAvatarLocal } from '../repoAvatar';
import { iniciarSesion, type Sesion } from '../repoSesion';
import { registrarVisita } from '../repoVisitas';
import { aplicarMigraciones, prepararBaseDatos, versionEsquema } from './aplicarMigraciones';
import { MIGRACIONES } from './migraciones.generado';

const CODIGO = 'ABCD-EFGH-JKMN-PQRS';

describe('015 · version_respaldo y desplazado en avatar_local', () => {
  let carpeta: string;
  let db: BaseDatos;
  let sesion: Sesion;
  const datos = dependenciasDePrueba();

  beforeEach(async () => {
    carpeta = mkdtempSync(join(tmpdir(), 'pasaporte-014-'));
    db = await prepararBaseDatos(
      abrirConexionNode(join(carpeta, 'vieja014.db')),
      MIGRACIONES.slice(0, 14),
    );
    expect(await versionEsquema(db)).toBe(14);
    await cargarContenido(db, leerContenidoReal(), datos);
    sesion = (await iniciarSesion(db, datos)).sesion;
    await registrarVisita(db, { entrada: 'EST-01', metodo: 'qr' }, datos);
    // Avatar creado y respaldado con la app anterior (columnas de la 014).
    await db.ejecutar(
      `INSERT INTO avatar_local (id, id_avatar, uuid_sesion, apodo, icono, creado_en, respaldado_en)
       VALUES (1, '7', ?, 'Huala del Biobío 4821', 'huala', '2026-12-20T09:00:00.000Z',
               '2026-12-20T09:30:00.000Z')`,
      [sesion.uuid_sesion],
    );
  });
  afterEach(async () => {
    reiniciarEstadoRespaldo(db);
    await db.cerrar().catch(() => undefined);
    rmSync(carpeta, { recursive: true, force: true });
  });

  it('conserva la fila: version desconocida (NULL) y no desplazado', async () => {
    const antes = await db.primero('SELECT * FROM avatar_local');
    expect(await aplicarMigraciones(db)).toBe(MIGRACIONES.length);
    expect(await versionEsquema(db)).toBe(15);
    const despues = await db.primero<Record<string, unknown>>('SELECT * FROM avatar_local');
    expect(despues).toEqual({ ...(antes as object), version_respaldo: null, desplazado: 0 });
    expect(await leerAvatarLocal(db)).toMatchObject({
      id_avatar: '7',
      respaldado_en: '2026-12-20T09:30:00.000Z',
      version_respaldo: null,
      desplazado: false,
    });
  });

  it('CHECK: desplazado solo 0 o 1 y version_respaldo >= 0', async () => {
    await aplicarMigraciones(db);
    await expect(db.ejecutar('UPDATE avatar_local SET desplazado = 2')).rejects.toThrow(/CHECK/);
    await expect(db.ejecutar('UPDATE avatar_local SET version_respaldo = -1')).rejects.toThrow(
      /CHECK/,
    );
    await expect(
      db.ejecutar('UPDATE avatar_local SET version_respaldo = 3, desplazado = 1'),
    ).resolves.toMatchObject({ cambios: 1 });
  });

  it('si falla a mitad, queda en la 014 sin columnas nuevas', async () => {
    const rota = [
      ...MIGRACIONES.slice(0, 14),
      {
        ...MIGRACIONES[14],
        sql: `${MIGRACIONES[14].sql}\nINSERT INTO tabla_inexistente VALUES (1);`,
      },
    ];
    await expect(aplicarMigraciones(db, rota)).rejects.toThrow();
    expect(await versionEsquema(db)).toBe(14);
    const columnas = await db.consultar<{ name: string }>(
      "SELECT name FROM pragma_table_info('avatar_local')",
    );
    expect(columnas.map((c) => c.name)).not.toContain('version_respaldo');
    expect(await aplicarMigraciones(db)).toBe(MIGRACIONES.length);
  });

  it('el primer respaldo tras migrar va sin version_base y guarda la version recibida', async () => {
    await aplicarMigraciones(db);
    const almacen = crearAlmacenTokensMemoria();
    await guardarCodigoAvatar(almacen, '7', CODIGO);
    const fetch = jest.fn().mockResolvedValue({
      status: 200,
      json: async () => ({ version_respaldo: 4, actualizado_en: '2026-12-20T10:00:00Z' }),
    });
    const deps: DependenciasAvatar = {
      fetch,
      almacen,
      urlBase: 'https://pasaporte.ejemplo',
      ahora: () => '2026-12-20T10:00:00.000Z',
      programar: () => () => undefined,
    };
    expect(await respaldarAvatarSiCorresponde(db, sesion, deps)).toMatchObject({ tipo: 'ok' });
    expect(JSON.parse(fetch.mock.calls[0][1].body)).not.toHaveProperty('version_base');
    expect((await leerAvatarLocal(db))?.version_respaldo).toBe(4);
    expect(await respaldarAvatarSiCorresponde(db, sesion, deps, { forzar: true })).toMatchObject({
      tipo: 'ok',
    });
    expect(JSON.parse(fetch.mock.calls[1][1].body).version_base).toBe(4);
  });
});
