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
      'avatar_local',
      'aviso_borrado',
      'borrado_pendiente',
      'configuracion_local',
      'desafio',
      'especie',
      'estacion',
      'estacion_especie',
      'evento',
      'gran_travesia',
      'insignia',
      'insignia_obtenida',
      'opcion',
      'pregunta_fallada',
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
        expect(await versionEsquema(db)).toBe(MIGRACIONES.length);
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
          'mejor_racha', // migracion 013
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

  describe('012 · tipos de regla rondas_superadas y plumas_obtenidas (version 104)', () => {
    const SESION = '11111111-1111-4111-8111-111111111111';
    const EVENTO_A = '33333333-3333-4333-8333-333333333333';
    const EVENTO_B = '44444444-4444-4444-8444-444444444444';

    /** Base en la 011 con una version, 3 insignias, una sesion y 2 insignias obtenidas. */
    async function base011(carpeta: string) {
      const db = await prepararBaseDatos(
        abrirConexionNode(join(carpeta, 'vieja011.db')),
        MIGRACIONES.slice(0, 11),
      );
      expect(await versionEsquema(db)).toBe(11);
      await db.ejecutar(
        "INSERT INTO version_recorrido (numero, instalada_en) VALUES (103, '2026-12-18T10:00:00.000Z')",
      );
      await db.ejecutar(
        `INSERT INTO insignia (id_version, codigo, nombre, descripcion, tipo_regla, umbral) VALUES
           (1, 'INS-01', 'Primeros pasos', 'Visita 3 estaciones', 'estaciones_visitadas', 3),
           (1, 'INS-02', 'Naturalista', 'Descubre 6 especies', 'especies_descubiertas', 6),
           (1, 'INS-03', 'Mente curiosa', 'Responde 4 desafíos', 'desafios_respondidos', 4)`,
      );
      // En la 011 el CHECK aun no admite los tipos nuevos.
      await expect(
        db.ejecutar(
          `INSERT INTO insignia (id_version, codigo, nombre, descripcion, tipo_regla, umbral)
           VALUES (1, 'INS-09', 'X', 'X', 'rondas_superadas', 1)`,
        ),
      ).rejects.toThrow(/CHECK constraint failed/);
      await db.ejecutar(
        "INSERT INTO sesion (uuid_sesion, id_version, creada_en) VALUES (?, 1, '2026-12-18T10:01:00.000Z')",
        [SESION],
      );
      // Se insertan en orden inverso de id para comprobar que se conserva el rowid (orden de obtencion).
      for (const [uuid, idInsignia, codigo, hora] of [
        [EVENTO_A, 3, 'INS-03', '2026-12-18T10:05:00.000Z'],
        [EVENTO_B, 1, 'INS-01', '2026-12-18T10:06:00.000Z'],
      ] as const) {
        await db.ejecutar(
          `INSERT INTO evento (uuid_evento, uuid_sesion, tipo, carga, ocurrido_en, estado)
           VALUES (?, ?, 'insignia_obtenida', ?, ?, 'pendiente')`,
          [
            uuid,
            SESION,
            JSON.stringify({ tipo: 'insignia_obtenida', codigo_insignia: codigo }),
            hora,
          ],
        );
        await db.ejecutar(
          `INSERT INTO insignia_obtenida (uuid_evento, uuid_sesion, id_insignia, ocurrido_en)
           VALUES (?, ?, ?, ?)`,
          [uuid, SESION, idInsignia, hora],
        );
      }
      return db;
    }

    it('migra desde 011 conservando insignias, obtenidas (con rowid), eventos, indice y trigger', async () => {
      const carpeta = mkdtempSync(join(tmpdir(), 'pasaporte-011-'));
      const db = await base011(carpeta);
      try {
        const insigniasAntes = await db.consultar('SELECT * FROM insignia ORDER BY id_insignia');
        const obtenidasAntes = await db.consultar(
          'SELECT rowid AS fila, uuid_evento, uuid_sesion, id_insignia, ocurrido_en FROM insignia_obtenida ORDER BY rowid',
        );
        const eventosAntes = await db.consultar('SELECT * FROM evento ORDER BY uuid_evento');

        expect(await aplicarMigraciones(db)).toBe(MIGRACIONES.length);
        expect(await versionEsquema(db)).toBe(MIGRACIONES.length);

        expect(await db.consultar('SELECT * FROM insignia ORDER BY id_insignia')).toEqual(
          insigniasAntes,
        );
        expect(
          await db.consultar(
            'SELECT rowid AS fila, uuid_evento, uuid_sesion, id_insignia, ocurrido_en FROM insignia_obtenida ORDER BY rowid',
          ),
        ).toEqual(obtenidasAntes);
        expect(await db.consultar('SELECT * FROM evento ORDER BY uuid_evento')).toEqual(
          eventosAntes,
        );
        expect(await db.consultar('PRAGMA foreign_key_check')).toEqual([]);
        // Sin restos de la reconstruccion.
        expect(
          await db.consultar(
            "SELECT name FROM sqlite_master WHERE name IN ('insignia_nueva') OR name LIKE '%respaldo%'",
          ),
        ).toEqual([]);
        expect(
          await db.consultar("SELECT name FROM sqlite_temp_master WHERE type = 'table'"),
        ).toEqual([]);
        // Las columnas y su orden no cambian.
        const columnas = await db.consultar<{ name: string }>('PRAGMA table_info(insignia)');
        expect(columnas.map((c) => c.name)).toEqual([
          'id_insignia',
          'id_version',
          'nombre',
          'descripcion',
          'tipo_regla',
          'umbral',
          'codigo',
        ]);
        // La clave foranea de insignia_obtenida apunta a la tabla nueva.
        const fks = await db.consultar<{ table: string; from: string; to: string }>(
          'PRAGMA foreign_key_list(insignia_obtenida)',
        );
        expect(fks).toContainEqual(
          expect.objectContaining({ table: 'insignia', from: 'id_insignia', to: 'id_insignia' }),
        );

        const insertar = (codigo: string | null, tipo: string, umbral = 1) =>
          db.ejecutar(
            `INSERT INTO insignia (id_version, codigo, nombre, descripcion, tipo_regla, umbral)
             VALUES (1, ?, 'N', 'D', ?, ?)`,
            [codigo, tipo, umbral],
          );
        await expect(insertar('INS-11', 'rondas_superadas')).resolves.toMatchObject({ cambios: 1 });
        await expect(insertar('INS-14', 'plumas_obtenidas', 10)).resolves.toMatchObject({
          cambios: 1,
        });
        await expect(insertar('INS-15', 'ranking')).rejects.toThrow(/CHECK constraint failed/);
        await expect(insertar('INS-16', 'plumas_obtenidas', 0)).rejects.toThrow(
          /CHECK constraint failed/,
        );
        // uq_insignia_codigo y tr_insignia_codigo_obligatorio siguen vigentes.
        await expect(insertar('INS-11', 'rondas_superadas')).rejects.toThrow(/UNIQUE/);
        await expect(insertar(null, 'rondas_superadas')).rejects.toThrow(/codigo es obligatorio/);
        // Las claves foraneas siguen activas contra la tabla reconstruida.
        await expect(db.ejecutar('DELETE FROM insignia WHERE id_insignia = 1')).rejects.toThrow(
          /FOREIGN KEY constraint failed/,
        );
        await expect(
          db.ejecutar(
            `INSERT INTO insignia_obtenida (uuid_evento, uuid_sesion, id_insignia, ocurrido_en)
             VALUES (?, ?, 999, '2026-12-18T10:07:00.000Z')`,
            [EVENTO_A, SESION],
          ),
        ).rejects.toThrow(/FOREIGN KEY constraint failed|UNIQUE/);
        // UNIQUE (uuid_sesion, id_insignia): sigue otorgandose una sola vez.
        await db.ejecutar(
          `INSERT INTO evento (uuid_evento, uuid_sesion, tipo, carga, ocurrido_en)
           VALUES ('55555555-5555-4555-8555-555555555555', ?, 'insignia_obtenida', '{}', 'x')`,
          [SESION],
        );
        await expect(
          db.ejecutar(
            `INSERT INTO insignia_obtenida (uuid_evento, uuid_sesion, id_insignia, ocurrido_en)
             VALUES ('55555555-5555-4555-8555-555555555555', ?, 1, 'x')`,
            [SESION],
          ),
        ).rejects.toThrow(/UNIQUE/);
        // El borrado en cascada desde la sesion sigue funcionando.
        await db.ejecutar('DELETE FROM sesion WHERE uuid_sesion = ?', [SESION]);
        expect(await db.primero('SELECT COUNT(*) AS n FROM insignia_obtenida')).toEqual({ n: 0 });
      } finally {
        await db.cerrar();
        rmSync(carpeta, { recursive: true, force: true });
      }
    });

    it('si la reconstruccion falla, la base queda entera en la 011', async () => {
      const carpeta = mkdtempSync(join(tmpdir(), 'pasaporte-011-'));
      const db = await base011(carpeta);
      try {
        const obtenidasAntes = await db.consultar(
          'SELECT rowid AS fila, uuid_evento, uuid_sesion, id_insignia, ocurrido_en FROM insignia_obtenida ORDER BY rowid',
        );
        const sql012 = MIGRACIONES[11].sql;
        const rota = [
          ...MIGRACIONES.slice(0, 11),
          {
            ...MIGRACIONES[11],
            // Falla justo despues de borrar insignia y vaciar insignia_obtenida.
            sql: sql012.replace(
              'ALTER TABLE insignia_nueva RENAME TO insignia;',
              'INSERT INTO tabla_inexistente VALUES (1);',
            ),
          },
        ];
        expect(rota[11].sql).not.toBe(sql012);
        await expect(aplicarMigraciones(db, rota)).rejects.toThrow();
        expect(await versionEsquema(db)).toBe(11);
        expect(await db.primero('SELECT COUNT(*) AS n FROM insignia')).toEqual({ n: 3 });
        expect(
          await db.consultar(
            'SELECT rowid AS fila, uuid_evento, uuid_sesion, id_insignia, ocurrido_en FROM insignia_obtenida ORDER BY rowid',
          ),
        ).toEqual(obtenidasAntes);
        expect(
          await db.primero("SELECT name FROM sqlite_master WHERE name = 'insignia_nueva'"),
        ).toBeNull();
        // Y la migracion correcta se aplica despues sin problema.
        expect(await aplicarMigraciones(db)).toBe(MIGRACIONES.length);
        expect(
          await db.consultar(
            'SELECT rowid AS fila, uuid_evento, uuid_sesion, id_insignia, ocurrido_en FROM insignia_obtenida ORDER BY rowid',
          ),
        ).toEqual(obtenidasAntes);
      } finally {
        await db.cerrar();
        rmSync(carpeta, { recursive: true, force: true });
      }
    });
  });

  describe('013 · Gran Travesia, preguntas falladas, mejor_racha y 3 tipos de regla (version 105)', () => {
    const SESION = '11111111-1111-4111-8111-111111111111';
    const EVENTO_A = '33333333-3333-4333-8333-333333333333';
    const EVENTO_B = '44444444-4444-4444-8444-444444444444';
    const RONDA_A = '55555555-5555-4555-8555-555555555555';
    const RONDA_B = '66666666-6666-4666-8666-666666666666';

    /** Base en la 012 con version 104, una estacion, 3 insignias, sesion, 2 obtenidas y 2 rondas. */
    async function base012(carpeta: string) {
      const db = await prepararBaseDatos(
        abrirConexionNode(join(carpeta, 'vieja012.db')),
        MIGRACIONES.slice(0, 12),
      );
      expect(await versionEsquema(db)).toBe(12);
      await db.ejecutar(
        "INSERT INTO version_recorrido (numero, instalada_en) VALUES (104, '2026-12-19T10:00:00.000Z')",
      );
      await db.ejecutar(
        `INSERT INTO estacion (id_version, codigo, nombre, tema, orden, autoguiada, pos_x, pos_y, texto, fuente)
         VALUES (1, 'EST-01', 'Embalse', 'Tema', 1, 1, 10, 20, 'Texto', 'Fuente')`,
      );
      await db.ejecutar(
        `INSERT INTO insignia (id_version, codigo, nombre, descripcion, tipo_regla, umbral) VALUES
           (1, 'INS-01', 'Primeros pasos', 'Visita 3 estaciones', 'estaciones_visitadas', 3),
           (1, 'INS-11', 'Primer vuelo', 'Supera 1 ronda', 'rondas_superadas', 1),
           (1, 'INS-14', 'Plumaje', 'Reune 10 plumas', 'plumas_obtenidas', 10)`,
      );
      // En la 012 el CHECK aun no admite los tipos de la Fase B.
      await expect(
        db.ejecutar(
          `INSERT INTO insignia (id_version, codigo, nombre, descripcion, tipo_regla, umbral)
           VALUES (1, 'INS-17', 'X', 'X', 'racha_maxima', 10)`,
        ),
      ).rejects.toThrow(/CHECK constraint failed/);
      await db.ejecutar(
        "INSERT INTO sesion (uuid_sesion, id_version, creada_en) VALUES (?, 1, '2026-12-19T10:01:00.000Z')",
        [SESION],
      );
      for (const [uuid, idInsignia, codigo, hora] of [
        [EVENTO_A, 2, 'INS-11', '2026-12-19T10:05:00.000Z'],
        [EVENTO_B, 1, 'INS-01', '2026-12-19T10:06:00.000Z'],
      ] as const) {
        await db.ejecutar(
          `INSERT INTO evento (uuid_evento, uuid_sesion, tipo, carga, ocurrido_en, estado)
           VALUES (?, ?, 'insignia_obtenida', ?, ?, 'pendiente')`,
          [
            uuid,
            SESION,
            JSON.stringify({ tipo: 'insignia_obtenida', codigo_insignia: codigo }),
            hora,
          ],
        );
        await db.ejecutar(
          `INSERT INTO insignia_obtenida (uuid_evento, uuid_sesion, id_insignia, ocurrido_en)
           VALUES (?, ?, ?, ?)`,
          [uuid, SESION, idInsignia, hora],
        );
      }
      await db.ejecutar(
        `INSERT INTO ronda_quiz (id, uuid_sesion, id_estacion, modo, cantidad, aciertos, errores,
                                 gotas_restantes, plumas, superada, ocurrido_en) VALUES
           (?, ?, 1, 'experto', 10, 10, 0, 2, 3, 1, '2026-12-19T10:04:00.000Z'),
           (?, ?, 1, 'explorador', 5, 1, 5, 0, 0, 0, '2026-12-19T10:07:00.000Z')`,
        [RONDA_A, SESION, RONDA_B, SESION],
      );
      return db;
    }

    it('migra desde 012 conservando rondas (mejor_racha 0), insignias, obtenidas, eventos, indice y trigger', async () => {
      const carpeta = mkdtempSync(join(tmpdir(), 'pasaporte-012-'));
      const db = await base012(carpeta);
      try {
        const rondasAntes = await db.consultar<Record<string, unknown>>(
          'SELECT * FROM ronda_quiz ORDER BY rowid',
        );
        const insigniasAntes = await db.consultar('SELECT * FROM insignia ORDER BY id_insignia');
        const obtenidasAntes = await db.consultar(
          'SELECT rowid AS fila, uuid_evento, uuid_sesion, id_insignia, ocurrido_en FROM insignia_obtenida ORDER BY rowid',
        );
        const eventosAntes = await db.consultar('SELECT * FROM evento ORDER BY uuid_evento');

        expect(await aplicarMigraciones(db)).toBe(MIGRACIONES.length);
        expect(await versionEsquema(db)).toBe(MIGRACIONES.length);

        expect(await db.consultar('SELECT * FROM ronda_quiz ORDER BY rowid')).toEqual(
          rondasAntes.map((ronda) => ({ ...ronda, mejor_racha: 0 })),
        );
        expect(await db.consultar('SELECT * FROM insignia ORDER BY id_insignia')).toEqual(
          insigniasAntes,
        );
        expect(
          await db.consultar(
            'SELECT rowid AS fila, uuid_evento, uuid_sesion, id_insignia, ocurrido_en FROM insignia_obtenida ORDER BY rowid',
          ),
        ).toEqual(obtenidasAntes);
        expect(await db.consultar('SELECT * FROM evento ORDER BY uuid_evento')).toEqual(
          eventosAntes,
        );
        expect(await db.consultar('PRAGMA foreign_key_check')).toEqual([]);
        expect(
          await db.consultar(
            "SELECT name FROM sqlite_master WHERE name IN ('insignia_nueva') OR name LIKE '%respaldo%'",
          ),
        ).toEqual([]);
        expect(
          await db.consultar("SELECT name FROM sqlite_temp_master WHERE type = 'table'"),
        ).toEqual([]);
        expect(await db.primero('SELECT COUNT(*) AS n FROM gran_travesia')).toEqual({ n: 0 });
        expect(await db.primero('SELECT COUNT(*) AS n FROM pregunta_fallada')).toEqual({ n: 0 });

        // Sin columnas de datos personales (RNF09).
        const columnas = async (tabla: string) =>
          (await db.consultar<{ name: string }>(`PRAGMA table_info(${tabla})`)).map((c) => c.name);
        expect(await columnas('gran_travesia')).toEqual([
          'id',
          'uuid_sesion',
          'modo',
          'aciertos',
          'errores',
          'gotas_restantes',
          'mejor_racha',
          'plumas',
          'superada',
          'ocurrido_en',
        ]);
        expect(await columnas('pregunta_fallada')).toEqual(['uuid_sesion', 'codigo', 'veces']);

        const insertar = (codigo: string | null, tipo: string, umbral = 1) =>
          db.ejecutar(
            `INSERT INTO insignia (id_version, codigo, nombre, descripcion, tipo_regla, umbral)
             VALUES (1, ?, 'N', 'D', ?, ?)`,
            [codigo, tipo, umbral],
          );
        for (const [codigo, tipo, umbral] of [
          ['INS-16', 'vuelo_perfecto', 1],
          ['INS-17', 'racha_maxima', 10],
          ['INS-18', 'gran_travesia', 1],
          ['INS-12', 'rondas_superadas', 4],
        ] as const) {
          await expect(insertar(codigo, tipo, umbral)).resolves.toMatchObject({ cambios: 1 });
        }
        await expect(insertar('INS-19', 'ranking')).rejects.toThrow(/CHECK constraint failed/);
        await expect(insertar('INS-17', 'racha_maxima')).rejects.toThrow(/UNIQUE/);
        await expect(insertar(null, 'gran_travesia')).rejects.toThrow(/codigo es obligatorio/);
        await expect(db.ejecutar('DELETE FROM insignia WHERE id_insignia = 1')).rejects.toThrow(
          /FOREIGN KEY constraint failed/,
        );

        // Todo lo de la sesion cae en cascada.
        await db.ejecutar(
          `INSERT INTO gran_travesia (id, uuid_sesion, modo, aciertos, errores, gotas_restantes,
                                      mejor_racha, plumas, superada, ocurrido_en)
           VALUES ('77777777-7777-4777-8777-777777777777', ?, 'experto', 20, 0, 2, 20, 3, 1, 'x')`,
          [SESION],
        );
        await db.ejecutar(
          "INSERT INTO pregunta_fallada (uuid_sesion, codigo, veces) VALUES (?, 'PRG-001', 2)",
          [SESION],
        );
        await db.ejecutar('DELETE FROM sesion WHERE uuid_sesion = ?', [SESION]);
        for (const tabla of [
          'ronda_quiz',
          'gran_travesia',
          'pregunta_fallada',
          'insignia_obtenida',
        ]) {
          expect(await db.primero(`SELECT COUNT(*) AS n FROM ${tabla}`)).toEqual({ n: 0 });
        }
      } finally {
        await db.cerrar();
        rmSync(carpeta, { recursive: true, force: true });
      }
    });

    it('los CHECK de gran_travesia, pregunta_fallada y ronda_quiz.mejor_racha rechazan valores invalidos', async () => {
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
      const travesia = (
        valores: Partial<{
          sesion: string;
          modo: string;
          aciertos: number;
          errores: number;
          gotas: number;
          racha: number;
          plumas: number;
          superada: number;
        }>,
      ) => {
        n += 1;
        const v = {
          sesion: SESION,
          modo: 'guardaparques',
          aciertos: 18,
          errores: 2,
          gotas: 1,
          racha: 9,
          plumas: 2,
          superada: 1,
          ...valores,
        };
        return base.db.ejecutar(
          `INSERT INTO gran_travesia (id, uuid_sesion, modo, aciertos, errores, gotas_restantes,
                                      mejor_racha, plumas, superada, ocurrido_en)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'x')`,
          [
            `gt-${n}`,
            v.sesion,
            v.modo,
            v.aciertos,
            v.errores,
            v.gotas,
            v.racha,
            v.plumas,
            v.superada,
          ],
        );
      };
      await expect(travesia({ modo: 'facil' })).rejects.toThrow(/CHECK constraint failed/);
      await expect(travesia({ aciertos: 19, errores: 2 })).rejects.toThrow(
        /CHECK constraint failed/,
      );
      await expect(travesia({ racha: 21 })).rejects.toThrow(/CHECK constraint failed/);
      await expect(travesia({ racha: -1 })).rejects.toThrow(/CHECK constraint failed/);
      await expect(travesia({ plumas: 4 })).rejects.toThrow(/CHECK constraint failed/);
      await expect(travesia({ superada: 2 })).rejects.toThrow(/CHECK constraint failed/);
      await expect(travesia({ gotas: -1 })).rejects.toThrow(/CHECK constraint failed/);
      await expect(travesia({ superada: 0, plumas: 1 })).rejects.toThrow(/CHECK constraint failed/);
      await expect(travesia({ sesion: 'otra' })).rejects.toThrow(/FOREIGN KEY constraint failed/);
      await expect(travesia({ superada: 0, plumas: 0, gotas: 0 })).resolves.toMatchObject({
        cambios: 1,
      });
      await expect(travesia({ aciertos: 20, errores: 0, racha: 20 })).resolves.toMatchObject({
        cambios: 1,
      });

      const fallada = (codigo: string, veces: number, sesion = SESION) =>
        base.db.ejecutar(
          'INSERT INTO pregunta_fallada (uuid_sesion, codigo, veces) VALUES (?, ?, ?)',
          [sesion, codigo, veces],
        );
      await expect(fallada('DESAFIO', 1)).rejects.toThrow(/CHECK constraint failed/);
      await expect(fallada('PRG-01', 1)).rejects.toThrow(/CHECK constraint failed/);
      await expect(fallada('PRG-001', 0)).rejects.toThrow(/CHECK constraint failed/);
      await expect(fallada('PRG-001', 1, 'otra')).rejects.toThrow(/FOREIGN KEY constraint failed/);
      await expect(fallada('PRG-001', 1)).resolves.toMatchObject({ cambios: 1 });
      await expect(fallada('PRG-001', 1)).rejects.toThrow(/UNIQUE|PRIMARY KEY/);

      const ronda = (racha: number) =>
        base.db.ejecutar(
          `INSERT INTO ronda_quiz (id, uuid_sesion, id_estacion, modo, cantidad, aciertos, errores,
                                   gotas_restantes, plumas, superada, mejor_racha, ocurrido_en)
           VALUES (?, ?, 1, 'explorador', 5, 3, 1, 2, 1, 1, ?, 'x')`,
          [`r-${String(racha)}`, SESION, racha],
        );
      await expect(ronda(-1)).rejects.toThrow(/CHECK constraint failed/);
      await expect(ronda(2.5)).rejects.toThrow(/CHECK constraint failed/);
      await expect(ronda(5)).resolves.toMatchObject({ cambios: 1 });
    });

    it('si la migracion falla a mitad, la base queda entera en la 012', async () => {
      const carpeta = mkdtempSync(join(tmpdir(), 'pasaporte-012-'));
      const db = await base012(carpeta);
      try {
        const obtenidasAntes = await db.consultar(
          'SELECT rowid AS fila, uuid_evento, uuid_sesion, id_insignia, ocurrido_en FROM insignia_obtenida ORDER BY rowid',
        );
        const rondasAntes = await db.consultar('SELECT * FROM ronda_quiz ORDER BY rowid');
        const sql013 = MIGRACIONES[12].sql;
        const rota = [
          ...MIGRACIONES.slice(0, 12),
          {
            ...MIGRACIONES[12],
            sql: sql013.replace(
              'ALTER TABLE insignia_nueva RENAME TO insignia;',
              'INSERT INTO tabla_inexistente VALUES (1);',
            ),
          },
        ];
        expect(rota[12].sql).not.toBe(sql013);
        await expect(aplicarMigraciones(db, rota)).rejects.toThrow();
        expect(await versionEsquema(db)).toBe(12);
        expect(await db.consultar('SELECT * FROM ronda_quiz ORDER BY rowid')).toEqual(rondasAntes);
        expect(
          await db.consultar(
            'SELECT rowid AS fila, uuid_evento, uuid_sesion, id_insignia, ocurrido_en FROM insignia_obtenida ORDER BY rowid',
          ),
        ).toEqual(obtenidasAntes);
        expect(
          await db.consultar(
            "SELECT name FROM sqlite_master WHERE name IN ('gran_travesia', 'pregunta_fallada', 'insignia_nueva')",
          ),
        ).toEqual([]);
        expect(await aplicarMigraciones(db)).toBe(MIGRACIONES.length);
        expect(
          await db.consultar(
            'SELECT rowid AS fila, uuid_evento, uuid_sesion, id_insignia, ocurrido_en FROM insignia_obtenida ORDER BY rowid',
          ),
        ).toEqual(obtenidasAntes);
      } finally {
        await db.cerrar();
        rmSync(carpeta, { recursive: true, force: true });
      }
    });
  });

  it('exige migraciones correlativas', async () => {
    const salto = [{ version: MIGRACIONES.length + 2, nombre: 'salto', sql: 'SELECT 1;' }];
    await expect(aplicarMigraciones(base.db, salto)).rejects.toThrow(/Falta la migracion/);
  });
});
