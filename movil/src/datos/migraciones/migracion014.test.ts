// Migracion 014 (avatar): avatar_local y reconstruccion de visita_estacion, respuesta_desafio e
// insignia_obtenida con `importada`, sobre una base 013 con avance real. Si falla a mitad, queda la 013.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { BaseDatos } from '../baseDatos';
import { cargarContenido } from '../cargaContenido';
import { desafioDeEstacion } from '../consultas';
import { abrirConexionNode } from '../pruebas/conexionNode';
import { dependenciasDePrueba, leerContenidoReal, superarRonda } from '../pruebas/utilidades';
import { responderDesafio } from '../repoDesafios';
import { iniciarSesion } from '../repoSesion';
import { registrarVisita } from '../repoVisitas';
import { aplicarMigraciones, prepararBaseDatos, versionEsquema } from './aplicarMigraciones';
import { MIGRACIONES } from './migraciones.generado';

const COLUMNAS = {
  visita_estacion: 'rowid AS fila, uuid_evento, uuid_sesion, id_estacion, metodo, ocurrido_en',
  respuesta_desafio:
    'rowid AS fila, uuid_evento, uuid_sesion, id_desafio, id_opcion, es_correcta, es_primer_intento, ocurrido_en',
  insignia_obtenida: 'rowid AS fila, uuid_evento, uuid_sesion, id_insignia, ocurrido_en',
} as const;

async function foto(db: BaseDatos) {
  const salida: Record<string, unknown[]> = {};
  for (const [tabla, columnas] of Object.entries(COLUMNAS)) {
    salida[tabla] = await db.consultar(`SELECT ${columnas} FROM ${tabla} ORDER BY rowid`);
  }
  salida.evento = await db.consultar('SELECT * FROM evento ORDER BY uuid_evento');
  return salida;
}

describe('014 · avatar_local y filas importadas', () => {
  let carpeta: string;
  let db: BaseDatos;
  const deps = dependenciasDePrueba();

  beforeEach(async () => {
    carpeta = mkdtempSync(join(tmpdir(), 'pasaporte-013-'));
    db = await prepararBaseDatos(
      abrirConexionNode(join(carpeta, 'vieja013.db')),
      MIGRACIONES.slice(0, 13),
    );
    expect(await versionEsquema(db)).toBe(13);
    await cargarContenido(db, leerContenidoReal(), deps);
    const { sesion } = await iniciarSesion(db, deps);
    for (const codigo of ['EST-01', 'EST-02', 'EST-03']) {
      await registrarVisita(db, { entrada: codigo, metodo: 'qr' }, deps);
    }
    const desafio = await desafioDeEstacion(db, sesion, 'EST-01');
    const opciones = await db.consultar<{ id_opcion: number }>(
      'SELECT id_opcion FROM opcion WHERE id_desafio = ? ORDER BY orden',
      [desafio!.id_desafio],
    );
    for (const opcion of opciones.slice(0, 2)) {
      await responderDesafio(
        db,
        { id_desafio: desafio!.id_desafio, id_opcion: opcion.id_opcion },
        deps,
      );
    }
    await superarRonda(db, 'EST-01', deps);
    const obtenidas = await db.primero<{ n: number }>(
      'SELECT COUNT(*) AS n FROM insignia_obtenida',
    );
    expect(obtenidas?.n).toBeGreaterThan(0);
  });
  afterEach(async () => {
    await db.cerrar().catch(() => undefined);
    rmSync(carpeta, { recursive: true, force: true });
  });

  it('migra conservando filas (mismo rowid), eventos, RN02, RN05 e insignia unica; todo queda importada = 0', async () => {
    const antes = await foto(db);
    expect(await aplicarMigraciones(db)).toBe(MIGRACIONES.length);
    expect(await versionEsquema(db)).toBe(MIGRACIONES.length);
    expect(await foto(db)).toEqual(antes);
    for (const tabla of Object.keys(COLUMNAS)) {
      expect(await db.primero(`SELECT COUNT(*) AS n FROM ${tabla} WHERE importada <> 0`)).toEqual({
        n: 0,
      });
    }
    const objetos = await db.consultar<{ name: string }>(
      `SELECT name FROM sqlite_master
        WHERE name IN ('uq_primer_intento', 'tr_evento_borra_dominio', 'tr_visita_estacion_exige_evento',
                       'tr_respuesta_desafio_exige_evento', 'tr_insignia_obtenida_exige_evento', 'avatar_local')
        ORDER BY name`,
    );
    expect(objetos).toHaveLength(6);
    // Las restricciones siguen: RN02 (visita unica), RN05 (un primer intento), insignia unica.
    const visita = antes.visita_estacion[0] as { uuid_sesion: string; id_estacion: number };
    await db.ejecutar(
      `INSERT INTO evento (uuid_evento, uuid_sesion, tipo, carga, ocurrido_en)
       VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', ?, 'visita_estacion', '{}', 'x')`,
      [visita.uuid_sesion],
    );
    await expect(
      db.ejecutar(
        `INSERT INTO visita_estacion (uuid_evento, uuid_sesion, id_estacion, metodo, ocurrido_en)
         VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', ?, ?, 'qr', 'x')`,
        [visita.uuid_sesion, visita.id_estacion],
      ),
    ).rejects.toThrow(/UNIQUE/);
    const respuesta = antes.respuesta_desafio[0] as Record<string, number | string>;
    await expect(
      db.ejecutar(
        `INSERT INTO respuesta_desafio
           (uuid_evento, uuid_sesion, id_desafio, id_opcion, es_correcta, es_primer_intento, ocurrido_en, importada)
         VALUES ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', ?, ?, ?, 0, 1, 'x', 1)`,
        [respuesta.uuid_sesion, respuesta.id_desafio, respuesta.id_opcion],
      ),
    ).rejects.toThrow(/UNIQUE/);
    const obtenida = antes.insignia_obtenida[0] as Record<string, number | string>;
    await expect(
      db.ejecutar(
        `INSERT INTO insignia_obtenida (uuid_evento, uuid_sesion, id_insignia, ocurrido_en, importada)
         VALUES ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', ?, ?, 'x', 1)`,
        [obtenida.uuid_sesion, obtenida.id_insignia],
      ),
    ).rejects.toThrow(/UNIQUE/);
    // Las claves foraneas hacia contenido y sesion siguen activas.
    await expect(
      db.ejecutar(
        `INSERT INTO visita_estacion (uuid_evento, uuid_sesion, id_estacion, metodo, ocurrido_en, importada)
         VALUES ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', ?, 99999, 'qr', 'x', 1)`,
        [visita.uuid_sesion],
      ),
    ).rejects.toThrow(/FOREIGN KEY constraint failed/);
  });

  it('avatar_local: una fila, icono de la lista, cae con su sesion', async () => {
    await aplicarMigraciones(db);
    const sesion = await db.primero<{ uuid_sesion: string }>('SELECT uuid_sesion FROM sesion');
    const insertar = (id: number, icono: string, uuid = sesion!.uuid_sesion) =>
      db.ejecutar(
        `INSERT INTO avatar_local (id, id_avatar, uuid_sesion, apodo, icono, creado_en)
         VALUES (?, '1', ?, 'Huala del Biobío 1000', ?, 'x')`,
        [id, uuid, icono],
      );
    await expect(insertar(2, 'huala')).rejects.toThrow(/CHECK/);
    await expect(insertar(1, 'pudu')).rejects.toThrow(/CHECK/);
    await expect(insertar(1, 'huala', 'no-existe')).rejects.toThrow(/FOREIGN KEY/);
    await expect(insertar(1, 'yeco')).resolves.toMatchObject({ cambios: 1 });
    await expect(insertar(1, 'garza')).rejects.toThrow(/UNIQUE|PRIMARY/);
    await db.ejecutar('DELETE FROM sesion');
    expect(await db.primero('SELECT COUNT(*) AS n FROM avatar_local')).toEqual({ n: 0 });
  });

  it('si la migracion falla a mitad, la base queda entera en la 013', async () => {
    const antes = await foto(db);
    const sql014 = MIGRACIONES[13].sql;
    const rota = [
      ...MIGRACIONES.slice(0, 13),
      {
        ...MIGRACIONES[13],
        sql: sql014.replace(
          'ALTER TABLE insignia_obtenida_nueva RENAME TO insignia_obtenida;',
          'INSERT INTO tabla_inexistente VALUES (1);',
        ),
      },
    ];
    expect(rota[13].sql).not.toBe(sql014);
    await expect(aplicarMigraciones(db, rota)).rejects.toThrow();
    expect(await versionEsquema(db)).toBe(13);
    expect(await foto(db)).toEqual(antes);
    expect(
      await db.primero("SELECT COUNT(*) AS n FROM sqlite_master WHERE name = 'avatar_local'"),
    ).toEqual({ n: 0 });
    // Y luego migra bien.
    expect(await aplicarMigraciones(db)).toBe(MIGRACIONES.length);
    expect(await foto(db)).toEqual(antes);
  });
});
