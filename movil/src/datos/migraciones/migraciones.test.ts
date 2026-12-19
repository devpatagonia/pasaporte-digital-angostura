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
      'aviso_borrado',
      'borrado_pendiente',
      'configuracion_local',
      'desafio',
      'especie',
      'estacion',
      'estacion_especie',
      'evento',
      'insignia',
      'insignia_obtenida',
      'opcion',
      'registro_sesion_despachado',
      'respuesta_desafio',
      'ronda_quiz',
      'sesion',
      'sqlite_sequence',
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

  it('007 migra borrados pendientes de 006 marcando posible despacho en filas pendientes', async () => {
    const carpeta = mkdtempSync(join(tmpdir(), 'pasaporte-mig-'));
    const db = await prepararBaseDatos(
      abrirConexionNode(join(carpeta, 'vieja006.db')),
      MIGRACIONES.slice(0, 6),
    );
    try {
      expect(await versionEsquema(db)).toBe(6);
      await db.ejecutar(
        `INSERT INTO borrado_pendiente (uuid_sesion, evidencia_envio, fase) VALUES
          ('11111111-1111-4111-8111-111111111111', 0, 'pendiente'),
          ('22222222-2222-4222-8222-222222222222', 1, 'pendiente'),
          ('33333333-3333-4333-8333-333333333333', 1, 'limpiar')`,
      );

      expect(await aplicarMigraciones(db)).toBe(MIGRACIONES.length);
      expect(
        await db.consultar(
          `SELECT uuid_sesion, evidencia_envio, registro_posiblemente_despachado,
                  registrada_en, fase, reconfirmar_en
             FROM borrado_pendiente ORDER BY rowid`,
        ),
      ).toEqual([
        {
          uuid_sesion: '11111111-1111-4111-8111-111111111111',
          evidencia_envio: 0,
          registro_posiblemente_despachado: 1,
          registrada_en: null,
          fase: 'pendiente',
          reconfirmar_en: null,
        },
        {
          uuid_sesion: '22222222-2222-4222-8222-222222222222',
          evidencia_envio: 1,
          registro_posiblemente_despachado: 1,
          registrada_en: null,
          fase: 'pendiente',
          reconfirmar_en: null,
        },
        {
          uuid_sesion: '33333333-3333-4333-8333-333333333333',
          evidencia_envio: 1,
          registro_posiblemente_despachado: 1,
          registrada_en: null,
          fase: 'limpiar',
          reconfirmar_en: null,
        },
      ]);
    } finally {
      await db.cerrar();
      rmSync(carpeta, { recursive: true, force: true });
    }
  });

  it('007 deja sin posible despacho una fila de 006 con evidencia 0 en fase limpiar', async () => {
    const carpeta = mkdtempSync(join(tmpdir(), 'pasaporte-mig-'));
    const db = await prepararBaseDatos(
      abrirConexionNode(join(carpeta, 'vieja006.db')),
      MIGRACIONES.slice(0, 6),
    );
    try {
      expect(await versionEsquema(db)).toBe(6);
      await db.ejecutar(
        `INSERT INTO borrado_pendiente (uuid_sesion, evidencia_envio, fase)
         VALUES ('44444444-4444-4444-8444-444444444444', 0, 'limpiar')`,
      );

      expect(await aplicarMigraciones(db)).toBe(MIGRACIONES.length);
      expect(
        await db.consultar(
          `SELECT uuid_sesion, evidencia_envio, registro_posiblemente_despachado,
                  registrada_en, fase, reconfirmar_en
             FROM borrado_pendiente`,
        ),
      ).toEqual([
        {
          uuid_sesion: '44444444-4444-4444-8444-444444444444',
          evidencia_envio: 0,
          registro_posiblemente_despachado: 0,
          registrada_en: null,
          fase: 'limpiar',
          reconfirmar_en: null,
        },
      ]);
    } finally {
      await db.cerrar();
      rmSync(carpeta, { recursive: true, force: true });
    }
  });

  describe('borrado_pendiente: fase reconfirmar exige reconfirmar_en y solo ella lo admite', () => {
    const uuidBorrado = '55555555-5555-4555-8555-555555555555';
    const insertar = (fase: string, reconfirmarEn: string | null) =>
      base.db.ejecutar(
        `INSERT INTO borrado_pendiente
           (uuid_sesion, evidencia_envio, registro_posiblemente_despachado, fase, reconfirmar_en)
         VALUES (?, 1, 1, ?, ?)`,
        [uuidBorrado, fase, reconfirmarEn],
      );

    it.each<[string, string | null]>([
      ['reconfirmar', null],
      ['pendiente', '2026-11-27T14:05:00.000Z'],
      ['limpiar', '2026-11-27T14:05:00.000Z'],
    ])('rechaza insertar fase %s con reconfirmar_en %s', async (fase, reconfirmarEn) => {
      await expect(insertar(fase, reconfirmarEn)).rejects.toThrow(/CHECK constraint failed/);
      expect(await base.db.consultar('SELECT uuid_sesion FROM borrado_pendiente')).toEqual([]);
    });

    it('acepta las combinaciones válidas y rechaza actualizaciones que las rompen', async () => {
      await insertar('reconfirmar', '2026-11-27T14:05:00.000Z');
      await expect(
        base.db.ejecutar('UPDATE borrado_pendiente SET reconfirmar_en = NULL'),
      ).rejects.toThrow(/CHECK constraint failed/);
      await expect(
        base.db.ejecutar("UPDATE borrado_pendiente SET fase = 'limpiar'"),
      ).rejects.toThrow(/CHECK constraint failed/);
      await base.db.ejecutar(
        "UPDATE borrado_pendiente SET fase = 'limpiar', reconfirmar_en = NULL",
      );
      expect(await base.db.consultar('SELECT fase, reconfirmar_en FROM borrado_pendiente')).toEqual(
        [{ fase: 'limpiar', reconfirmar_en: null }],
      );
    });
  });

  describe('008 · aviso_borrado y traslado de privacidad.resultado_borrado', () => {
    it.each(['confirmado', 'fallido'] as const)(
      'traslada %s desde ajuste a aviso_borrado y elimina la clave anterior',
      async (valor) => {
        const carpeta = mkdtempSync(join(tmpdir(), 'pasaporte-007-'));
        const db = await prepararBaseDatos(
          abrirConexionNode(join(carpeta, 'vieja007.db')),
          MIGRACIONES.slice(0, 7),
        );
        try {
          expect(await versionEsquema(db)).toBe(7);
          await db.ejecutar(
            "INSERT INTO ajuste (clave, valor) VALUES ('privacidad.resultado_borrado', ?)",
            [valor],
          );
          await db.ejecutar(
            "INSERT INTO ajuste (clave, valor) VALUES ('sincronizacion.ultimo_envio_correcto', '2026-11-27T12:00:00.000Z')",
          );

          expect(await aplicarMigraciones(db)).toBe(MIGRACIONES.length);
          expect(
            await db.consultar('SELECT id_aviso, resultado FROM aviso_borrado ORDER BY id_aviso'),
          ).toEqual([{ id_aviso: 1, resultado: valor }]);
          expect(
            await db.primero(
              "SELECT valor FROM ajuste WHERE clave = 'privacidad.resultado_borrado'",
            ),
          ).toBeNull();
          expect(
            await db.primero(
              "SELECT valor FROM ajuste WHERE clave = 'sincronizacion.ultimo_envio_correcto'",
            ),
          ).toEqual({ valor: '2026-11-27T12:00:00.000Z' });
        } finally {
          await db.cerrar();
          rmSync(carpeta, { recursive: true, force: true });
        }
      },
    );

    it('descarta valores inválidos de privacidad.resultado_borrado y deja la tabla vacía sin clave previa', async () => {
      const carpeta = mkdtempSync(join(tmpdir(), 'pasaporte-007-'));
      const db = await prepararBaseDatos(
        abrirConexionNode(join(carpeta, 'vieja007.db')),
        MIGRACIONES.slice(0, 7),
      );
      try {
        await db.ejecutar(
          "INSERT INTO ajuste (clave, valor) VALUES ('privacidad.resultado_borrado', 'desconocido')",
        );
        await db.ejecutar(
          "INSERT INTO ajuste (clave, valor) VALUES ('sincronizacion.ultimo_envio_correcto', '2026-11-27T12:00:00.000Z')",
        );
        expect(await aplicarMigraciones(db)).toBe(MIGRACIONES.length);
        expect(await db.consultar('SELECT id_aviso, resultado FROM aviso_borrado')).toEqual([]);
        expect(
          await db.primero("SELECT valor FROM ajuste WHERE clave = 'privacidad.resultado_borrado'"),
        ).toBeNull();
        expect(
          await db.primero(
            "SELECT valor FROM ajuste WHERE clave = 'sincronizacion.ultimo_envio_correcto'",
          ),
        ).toEqual({ valor: '2026-11-27T12:00:00.000Z' });
      } finally {
        await db.cerrar();
        rmSync(carpeta, { recursive: true, force: true });
      }
    });

    it('rechaza valores fuera del CHECK y no reutiliza id_aviso tras vaciar y reabrir', async () => {
      await expect(
        base.db.ejecutar("INSERT INTO aviso_borrado (resultado) VALUES ('pendiente')"),
      ).rejects.toThrow(/CHECK constraint failed/);

      await base.db.ejecutar("INSERT INTO aviso_borrado (resultado) VALUES ('fallido')");
      expect(await base.db.primero('SELECT id_aviso FROM aviso_borrado')).toEqual({ id_aviso: 1 });
      await base.db.ejecutar('DELETE FROM aviso_borrado');
      const reabierta = await base.reabrir();
      await reabierta.ejecutar("INSERT INTO aviso_borrado (resultado) VALUES ('fallido')");
      expect(await reabierta.primero('SELECT id_aviso FROM aviso_borrado')).toEqual({
        id_aviso: 2,
      });
    });
  });

  describe('009 · configuracion_local y borrado_pendiente.avisar', () => {
    const hashValido = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
    const salValida = '0123456789abcdef0123456789abcdef';

    it('migra desde 008 conservando borrado_pendiente con avisar = 1 y creando configuracion_local', async () => {
      const carpeta = mkdtempSync(join(tmpdir(), 'pasaporte-008-'));
      const db = await prepararBaseDatos(
        abrirConexionNode(join(carpeta, 'vieja008.db')),
        MIGRACIONES.slice(0, 8),
      );
      try {
        expect(await versionEsquema(db)).toBe(8);
        await db.ejecutar(
          `INSERT INTO borrado_pendiente
             (uuid_sesion, evidencia_envio, registro_posiblemente_despachado, registrada_en, fase, reconfirmar_en)
           VALUES
             ('11111111-1111-4111-8111-111111111111', 1, 1, '2026-11-29T10:00:00.000Z', 'pendiente', NULL),
             ('22222222-2222-4222-8222-222222222222', 1, 1, NULL, 'reconfirmar', '2026-11-29T10:05:00.000Z'),
             ('33333333-3333-4333-8333-333333333333', 0, 0, NULL, 'limpiar', NULL)`,
        );
        await db.ejecutar("INSERT INTO aviso_borrado (resultado) VALUES ('confirmado')");

        expect(await aplicarMigraciones(db)).toBe(MIGRACIONES.length);
        expect(
          await db.consultar(
            'SELECT uuid_sesion, fase, avisar FROM borrado_pendiente ORDER BY rowid',
          ),
        ).toEqual([
          { uuid_sesion: '11111111-1111-4111-8111-111111111111', fase: 'pendiente', avisar: 1 },
          { uuid_sesion: '22222222-2222-4222-8222-222222222222', fase: 'reconfirmar', avisar: 1 },
          { uuid_sesion: '33333333-3333-4333-8333-333333333333', fase: 'limpiar', avisar: 1 },
        ]);
        expect(await db.consultar('SELECT * FROM configuracion_local')).toEqual([]);
        expect(await db.consultar('SELECT resultado FROM aviso_borrado')).toEqual([
          { resultado: 'confirmado' },
        ]);
      } finally {
        await db.cerrar();
        rmSync(carpeta, { recursive: true, force: true });
      }
    });

    it('impide una segunda fila (id distinto de 1) y aplica todos los CHECK en configuracion_local', async () => {
      await expect(
        base.db.ejecutar('INSERT INTO configuracion_local (id) VALUES (2)'),
      ).rejects.toThrow(/CHECK constraint failed/);

      // Hash sin sal o sal sin hash
      await expect(
        base.db.ejecutar(
          'INSERT INTO configuracion_local (id, pin_reinicio_hash, pin_sal) VALUES (1, ?, NULL)',
          [hashValido],
        ),
      ).rejects.toThrow(/CHECK constraint failed/);
      await expect(
        base.db.ejecutar(
          'INSERT INTO configuracion_local (id, pin_reinicio_hash, pin_sal) VALUES (1, NULL, ?)',
          [salValida],
        ),
      ).rejects.toThrow(/CHECK constraint failed/);

      // Formatos invalidos de hash y sal (largo, mayusculas, no hex)
      await expect(
        base.db.ejecutar(
          'INSERT INTO configuracion_local (id, pin_reinicio_hash, pin_sal) VALUES (1, ?, ?)',
          [hashValido.toUpperCase(), salValida],
        ),
      ).rejects.toThrow(/CHECK constraint failed/);
      await expect(
        base.db.ejecutar(
          'INSERT INTO configuracion_local (id, pin_reinicio_hash, pin_sal) VALUES (1, ?, ?)',
          [hashValido.slice(0, 63), salValida],
        ),
      ).rejects.toThrow(/CHECK constraint failed/);
      await expect(
        base.db.ejecutar(
          'INSERT INTO configuracion_local (id, pin_reinicio_hash, pin_sal) VALUES (1, ?, ?)',
          [hashValido, `g${salValida.slice(1)}`],
        ),
      ).rejects.toThrow(/CHECK constraint failed/);

      // Intentos negativos y bloqueo incompleto
      await expect(
        base.db.ejecutar('INSERT INTO configuracion_local (id, intentos_fallidos) VALUES (1, -1)'),
      ).rejects.toThrow(/CHECK constraint failed/);
      await expect(
        base.db.ejecutar(
          "INSERT INTO configuracion_local (id, bloqueado_hasta, bloqueado_desde) VALUES (1, '2026-11-29T16:05:00.000Z', NULL)",
        ),
      ).rejects.toThrow(/CHECK constraint failed/);
      await expect(
        base.db.ejecutar(
          "INSERT INTO configuracion_local (id, bloqueado_hasta, bloqueado_desde) VALUES (1, NULL, '2026-11-29T16:00:00.000Z')",
        ),
      ).rejects.toThrow(/CHECK constraint failed/);

      // Fila valida completa
      await base.db.ejecutar(
        `INSERT INTO configuracion_local
           (id, pin_reinicio_hash, pin_sal, intentos_fallidos, bloqueado_hasta, bloqueado_desde)
         VALUES (1, ?, ?, 5, '2026-11-29T16:05:00.000Z', '2026-11-29T16:00:00.000Z')`,
        [hashValido, salValida],
      );
      expect(await base.db.primero('SELECT * FROM configuracion_local')).toEqual({
        id: 1,
        pin_reinicio_hash: hashValido,
        pin_sal: salValida,
        intentos_fallidos: 5,
        bloqueado_hasta: '2026-11-29T16:05:00.000Z',
        bloqueado_desde: '2026-11-29T16:00:00.000Z',
      });
    });

    it('borrado_pendiente.avisar toma 1 por defecto y rechaza valores fuera de 0 y 1', async () => {
      await base.db.ejecutar(
        `INSERT INTO borrado_pendiente
           (uuid_sesion, evidencia_envio, registro_posiblemente_despachado, fase)
         VALUES ('66666666-6666-4666-8666-666666666666', 0, 0, 'limpiar')`,
      );
      expect(
        await base.db.primero(
          "SELECT avisar FROM borrado_pendiente WHERE uuid_sesion = '66666666-6666-4666-8666-666666666666'",
        ),
      ).toEqual({ avisar: 1 });

      await base.db.ejecutar(
        "UPDATE borrado_pendiente SET avisar = 0 WHERE uuid_sesion = '66666666-6666-4666-8666-666666666666'",
      );
      expect(
        await base.db.primero(
          "SELECT avisar FROM borrado_pendiente WHERE uuid_sesion = '66666666-6666-4666-8666-666666666666'",
        ),
      ).toEqual({ avisar: 0 });

      await expect(
        base.db.ejecutar(
          "UPDATE borrado_pendiente SET avisar = 2 WHERE uuid_sesion = '66666666-6666-4666-8666-666666666666'",
        ),
      ).rejects.toThrow(/CHECK constraint failed/);
      await expect(
        base.db.ejecutar(
          "UPDATE borrado_pendiente SET avisar = NULL WHERE uuid_sesion = '66666666-6666-4666-8666-666666666666'",
        ),
      ).rejects.toThrow(/NOT NULL constraint failed/);
    });
  });

  describe('010 · imagenes de contenido en estacion y especie', () => {
    const shaValido = 'a45bba02080ff5483378470bc26b051dbe30a652e9090612ed3de2f773da7d76';

    it('migra desde 009 conservando versiones, estaciones, especies y sesiones existentes', async () => {
      const carpeta = mkdtempSync(join(tmpdir(), 'pasaporte-009-'));
      const db = await prepararBaseDatos(
        abrirConexionNode(join(carpeta, 'vieja009.db')),
        MIGRACIONES.slice(0, 9),
      );
      try {
        expect(await versionEsquema(db)).toBe(9);
        await db.ejecutar(
          "INSERT INTO version_recorrido (numero, instalada_en) VALUES (3, '2026-11-30T10:00:00.000Z')",
        );
        await db.ejecutar(
          `INSERT INTO estacion (id_version, codigo, nombre, tema, orden, autoguiada, pos_x, pos_y, texto, fuente)
           VALUES (1, 'EST-01', 'Embalse', 'Tema', 1, 1, 10, 20, 'Texto', 'Fuente')`,
        );
        await db.ejecutar(
          `INSERT INTO especie (id_version, nombre_comun, nombre_cientifico, grupo, descripcion)
           VALUES (1, 'Roble', 'Nothofagus obliqua', 'flora', 'Arbol nativo')`,
        );
        await db.ejecutar(
          `INSERT INTO sesion (uuid_sesion, id_version, creada_en)
           VALUES ('11111111-1111-4111-8111-111111111111', 1, '2026-11-30T10:01:00.000Z')`,
        );

        expect(await aplicarMigraciones(db)).toBe(MIGRACIONES.length);
        expect(await versionEsquema(db)).toBe(MIGRACIONES.length);
        expect(
          await db.primero(
            'SELECT codigo, nombre, imagen_sha256, tipo_mime, origen_imagen, texto_alternativo FROM estacion',
          ),
        ).toEqual({
          codigo: 'EST-01',
          nombre: 'Embalse',
          imagen_sha256: null,
          tipo_mime: null,
          origen_imagen: null,
          texto_alternativo: null,
        });
        expect(
          await db.primero(
            'SELECT nombre_comun, imagen_sha256, tipo_mime, origen_imagen, texto_alternativo FROM especie',
          ),
        ).toEqual({
          nombre_comun: 'Roble',
          imagen_sha256: null,
          tipo_mime: null,
          origen_imagen: null,
          texto_alternativo: null,
        });
        expect(await db.primero('SELECT uuid_sesion, id_version FROM sesion')).toEqual({
          uuid_sesion: '11111111-1111-4111-8111-111111111111',
          id_version: 1,
        });
      } finally {
        await db.cerrar();
        rmSync(carpeta, { recursive: true, force: true });
      }
    });

    it('rechaza SHA-256 invalido, tipo_mime prohibido y metadatos incompletos', async () => {
      await base.db.ejecutar(
        "INSERT INTO version_recorrido (numero, instalada_en) VALUES (1, '2026-11-30T10:00:00.000Z')",
      );
      const insertarEstacion = (
        codigo: string,
        orden: number,
        sha: string | null,
        mime: string | null,
        licencia: string | null,
        origen: string | null,
        alt: string | null,
      ) =>
        base.db.ejecutar(
          `INSERT INTO estacion
             (id_version, codigo, nombre, tema, orden, autoguiada, pos_x, pos_y, texto, fuente,
              imagen_sha256, tipo_mime, licencia_imagen, origen_imagen, texto_alternativo)
           VALUES (1, ?, 'N', 'T', ?, 1, 10, 20, 'X', 'F', ?, ?, ?, ?, ?)`,
          [codigo, orden, sha, mime, licencia, origen, alt],
        );

      await expect(
        insertarEstacion('EST-01', 1, 'no-es-sha', 'image/png', 'CC', 'Orig', 'Alt'),
      ).rejects.toThrow(/CHECK constraint failed/);
      await expect(
        insertarEstacion('EST-01', 1, shaValido, 'image/svg+xml', 'CC', 'Orig', 'Alt'),
      ).rejects.toThrow(/CHECK constraint failed/);
      await expect(
        insertarEstacion('EST-01', 1, shaValido, 'image/png', 'CC', null, 'Alt'),
      ).rejects.toThrow(/metadatos de imagen incompletos/);
      await expect(
        insertarEstacion('EST-01', 1, null, null, null, 'Orig sin imagen', null),
      ).rejects.toThrow(/metadatos de imagen incompletos/);

      await expect(
        insertarEstacion('EST-01', 1, shaValido, 'image/png', 'CC BY 4.0', 'Equipo', 'Vista'),
      ).resolves.toMatchObject({ cambios: 1 });
    });
  });

  describe('011 · rondas de quiz (19/12/2026)', () => {
    const SESION = '11111111-1111-4111-8111-111111111111';
    const RONDA = '22222222-2222-4222-8222-222222222222';

    it('migra desde 010 conservando sesion y visitas; la tabla nueva queda vacia y usable', async () => {
      const carpeta = mkdtempSync(join(tmpdir(), 'pasaporte-010-'));
      const db = await prepararBaseDatos(
        abrirConexionNode(join(carpeta, 'vieja010.db')),
        MIGRACIONES.slice(0, 10),
      );
      try {
        expect(await versionEsquema(db)).toBe(10);
        await db.ejecutar(
          "INSERT INTO version_recorrido (numero, instalada_en) VALUES (3, '2026-12-01T10:00:00.000Z')",
        );
        await db.ejecutar(
          `INSERT INTO estacion (id_version, codigo, nombre, tema, orden, autoguiada, pos_x, pos_y, texto, fuente)
           VALUES (1, 'EST-01', 'Embalse', 'Tema', 1, 1, 10, 20, 'Texto', 'Fuente')`,
        );
        await db.ejecutar(
          `INSERT INTO sesion (uuid_sesion, id_version, creada_en)
           VALUES (?, 1, '2026-12-01T10:01:00.000Z')`,
          [SESION],
        );
        await db.ejecutar(
          `INSERT INTO evento (uuid_evento, uuid_sesion, tipo, carga, ocurrido_en)
           VALUES ('33333333-3333-4333-8333-333333333333', ?, 'visita_estacion',
                   '{"tipo":"visita_estacion","codigo_estacion":"EST-01","metodo":"qr"}',
                   '2026-12-01T10:02:00.000Z')`,
          [SESION],
        );
        await db.ejecutar(
          `INSERT INTO visita_estacion (uuid_evento, uuid_sesion, id_estacion, metodo, ocurrido_en)
           VALUES ('33333333-3333-4333-8333-333333333333', ?, 1, 'qr', '2026-12-01T10:02:00.000Z')`,
          [SESION],
        );

        expect(await aplicarMigraciones(db)).toBe(MIGRACIONES.length);
        expect(await versionEsquema(db)).toBe(11);
        expect(await db.primero('SELECT COUNT(*) AS n FROM visita_estacion')).toEqual({ n: 1 });
        expect(await db.primero('SELECT COUNT(*) AS n FROM evento')).toEqual({ n: 1 });
        expect(await db.primero('SELECT COUNT(*) AS n FROM ronda_quiz')).toEqual({ n: 0 });
        expect(
          await db.primero(
            "SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'ix_ronda_quiz_sesion_estacion'",
          ),
        ).toEqual({ name: 'ix_ronda_quiz_sesion_estacion' });
        await db.ejecutar(
          `INSERT INTO ronda_quiz (id, uuid_sesion, id_estacion, modo, cantidad, aciertos, errores,
                                   gotas_restantes, plumas, superada, ocurrido_en)
           VALUES (?, ?, 1, 'experto', 20, 18, 2, 1, 3, 1, '2026-12-01T10:05:00.000Z')`,
          [RONDA, SESION],
        );
        // Sin columnas de datos personales (RNF09).
        const columnas = await db.consultar<{ name: string }>('PRAGMA table_info(ronda_quiz)');
        expect(columnas.map((c) => c.name)).toEqual([
          'id',
          'uuid_sesion',
          'id_estacion',
          'modo',
          'cantidad',
          'aciertos',
          'errores',
          'gotas_restantes',
          'plumas',
          'superada',
          'ocurrido_en',
        ]);
        // La ronda cae en cascada con su sesion.
        await db.ejecutar('DELETE FROM sesion WHERE uuid_sesion = ?', [SESION]);
        expect(await db.primero('SELECT COUNT(*) AS n FROM ronda_quiz')).toEqual({ n: 0 });
      } finally {
        await db.cerrar();
        rmSync(carpeta, { recursive: true, force: true });
      }
    });

    it('los CHECK rechazan modo, cantidad, plumas, superada y conteos invalidos', async () => {
      await base.db.ejecutar(
        "INSERT INTO version_recorrido (numero, instalada_en) VALUES (1, '2026-12-01T10:00:00.000Z')",
      );
      await base.db.ejecutar(
        `INSERT INTO estacion (id_version, codigo, nombre, tema, orden, autoguiada, pos_x, pos_y, texto, fuente)
         VALUES (1, 'EST-01', 'N', 'T', 1, 1, 10, 20, 'X', 'F')`,
      );
      await base.db.ejecutar(
        "INSERT INTO sesion (uuid_sesion, id_version, creada_en) VALUES (?, 1, '2026-12-01T10:01:00.000Z')",
        [SESION],
      );
      let n = 0;
      const insertar = (
        valores: Partial<{
          modo: string;
          cantidad: number;
          aciertos: number;
          errores: number;
          gotas: number;
          plumas: number;
          superada: number;
          estacion: number;
        }>,
      ) => {
        n += 1;
        const v = {
          modo: 'explorador',
          cantidad: 5,
          aciertos: 3,
          errores: 1,
          gotas: 2,
          plumas: 1,
          superada: 1,
          estacion: 1,
          ...valores,
        };
        return base.db.ejecutar(
          `INSERT INTO ronda_quiz (id, uuid_sesion, id_estacion, modo, cantidad, aciertos, errores,
                                   gotas_restantes, plumas, superada, ocurrido_en)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '2026-12-01T10:05:00.000Z')`,
          [
            `ronda-${n}`,
            SESION,
            v.estacion,
            v.modo,
            v.cantidad,
            v.aciertos,
            v.errores,
            v.gotas,
            v.plumas,
            v.superada,
          ],
        );
      };
      await expect(insertar({ modo: 'facil' })).rejects.toThrow(/CHECK constraint failed/);
      await expect(insertar({ cantidad: 6 })).rejects.toThrow(/CHECK constraint failed/);
      await expect(insertar({ plumas: 4 })).rejects.toThrow(/CHECK constraint failed/);
      await expect(insertar({ superada: 2 })).rejects.toThrow(/CHECK constraint failed/);
      await expect(insertar({ aciertos: -1 })).rejects.toThrow(/CHECK constraint failed/);
      await expect(insertar({ gotas: -1 })).rejects.toThrow(/CHECK constraint failed/);
      // Una ronda no superada no da plumas.
      await expect(insertar({ superada: 0, plumas: 1 })).rejects.toThrow(/CHECK constraint failed/);
      // Clave foranea a estacion.
      await expect(insertar({ estacion: 999 })).rejects.toThrow(/FOREIGN KEY constraint failed/);
      await expect(insertar({ superada: 0, plumas: 0, gotas: 0 })).resolves.toMatchObject({
        cambios: 1,
      });
      await expect(insertar({})).resolves.toMatchObject({ cambios: 1 });
    });
  });

  it('exige migraciones correlativas', async () => {
    const salto = [{ version: MIGRACIONES.length + 2, nombre: 'salto', sql: 'SELECT 1;' }];
    await expect(aplicarMigraciones(base.db, salto)).rejects.toThrow(/Falta la migracion/);
  });
});
