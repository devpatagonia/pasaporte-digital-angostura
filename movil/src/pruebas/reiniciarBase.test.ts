// reiniciarBase (capa expo): guarda __DEV__ y orden cerrar -> borrar -> preparar.
// expo-sqlite se reemplaza por node:sqlite sobre un archivo temporal.
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import * as SQLite from 'expo-sqlite';

import { prepararDatosLocales, reiniciarBase } from '@/datos/expo/prepararDatosLocales';
import { abrirConexionNode } from '@/datos/pruebas/conexionNode';
import { dependenciasDePrueba } from '@/datos/pruebas/utilidades';
import { iniciarSesion } from '@/datos/repoSesion';
import { registrarVisita } from '@/datos/repoVisitas';

const mockCarpeta = mkdtempSync(join(tmpdir(), 'pasaporte-reinicio-'));
const mockRuta = join(mockCarpeta, 'pasaporte.db');
const mockAbrir = jest.fn();

// Como deleteDatabaseAsync de expo-sqlite: borra el archivo y sus companeros.
jest.mock('expo-sqlite', () => ({
  deleteDatabaseAsync: jest.fn(async () => {
    const fs = jest.requireActual<typeof import('node:fs')>('node:fs');
    for (const sufijo of ['', '-wal', '-shm', '-journal']) {
      fs.rmSync(mockRuta + sufijo, { force: true });
    }
  }),
}));
jest.mock('@/datos/expo/conexionExpo', () => ({
  NOMBRE_BASE: 'pasaporte.db',
  abrirConexionExpo: () => mockAbrir(),
}));
jest.mock('@/datos/expo/dependenciasExpo', () => ({
  dependenciasExpo: jest
    .requireActual<typeof import('@/datos/pruebas/utilidades')>('@/datos/pruebas/utilidades')
    .dependenciasDePrueba(),
}));

const global_ = globalThis as unknown as { __DEV__: boolean };
const devOriginal = global_.__DEV__;

beforeEach(() => {
  mockAbrir.mockImplementation(async () => abrirConexionNode(mockRuta));
  jest.mocked(SQLite.deleteDatabaseAsync).mockClear();
  mockAbrir.mockClear();
});

afterEach(() => {
  global_.__DEV__ = devOriginal;
});

afterAll(async () => {
  global_.__DEV__ = true;
  await (await prepararDatosLocales()).db.cerrar().catch(() => undefined);
  rmSync(mockCarpeta, { recursive: true, force: true });
});

describe('reiniciarBase', () => {
  it('lanza si __DEV__ es false y no cierra, borra ni abre nada', async () => {
    const { db } = await prepararDatosLocales();
    const deps = dependenciasDePrueba();
    await iniciarSesion(db, deps);
    await registrarVisita(db, { entrada: '1', metodo: 'qr' }, deps);
    mockAbrir.mockClear();

    global_.__DEV__ = false;
    await expect(reiniciarBase()).rejects.toThrow(/solo esta disponible en modo desarrollo/);

    expect(SQLite.deleteDatabaseAsync).not.toHaveBeenCalled();
    expect(mockAbrir).not.toHaveBeenCalled();
    expect(existsSync(mockRuta)).toBe(true);
    // La base sigue abierta y con el avance intacto.
    expect((await prepararDatosLocales()).db).toBe(db);
    const fila = await db.primero<{ n: number }>('SELECT COUNT(*) AS n FROM visita_estacion');
    expect(fila?.n).toBe(1);
  });

  it('en desarrollo: cierra la conexion, borra el archivo y vuelve a cargar el contenido', async () => {
    global_.__DEV__ = true;
    const { db: anterior } = await prepararDatosLocales();

    const reinicio = reiniciarBase();
    // Mientras dura, prepararDatosLocales entrega la misma promesa.
    expect(prepararDatosLocales()).toBe(reinicio);
    const { db, carga } = await reinicio;

    expect(SQLite.deleteDatabaseAsync).toHaveBeenCalledWith('pasaporte.db');
    expect(mockAbrir).toHaveBeenCalledTimes(1);
    expect(carga.estado).toBe('instalada');
    await expect(anterior.primero('SELECT 1')).rejects.toThrow(/cerrada/);
    const sesiones = await db.primero<{ n: number }>('SELECT COUNT(*) AS n FROM sesion');
    const estaciones = await db.primero<{ n: number }>('SELECT COUNT(*) AS n FROM estacion');
    expect(sesiones?.n).toBe(0);
    expect(estaciones?.n).toBe(8);
  });
});
