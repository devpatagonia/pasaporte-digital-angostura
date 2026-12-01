import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { TAMANO_MAXIMO_PAQUETE } from '@/dominio/actualizacion';
import { validarContenido } from '@/dominio/contenido';
import { TAMANO_MAXIMO_IMAGEN } from '@/dominio/imagenes';

import { ErrorDatos, type ConexionSqlite } from './baseDatos';
import { prepararBaseDatos } from './migraciones/aplicarMigraciones';
import { abrirYCargar, crearPreparador, type FuentesArranque } from './prepararDatos';
import { abrirConexionNode } from './pruebas/conexionNode';
import { dependenciasDePrueba, leerContenidoPrueba } from './pruebas/utilidades';
import { iniciarSesion } from './repoSesion';
import { registrarVisita } from './repoVisitas';

// Fabrica de conexiones node:sqlite al mismo archivo que cuenta aperturas y cierres,
// para verificar la regla de una sola conexion viva.
interface Fabrica {
  abrir: () => Promise<ConexionSqlite>;
  abiertas: number;
  cerradas: number;
  /** Patron de escritura que falla (null = sin fallo). */
  fallo: { patron: RegExp | null };
  /** Falla la proxima apertura. */
  fallarApertura: boolean;
  pendientes: ConexionSqlite[];
}

function crearFabrica(ruta: string): Fabrica {
  const fabrica: Fabrica = {
    abiertas: 0,
    cerradas: 0,
    fallo: { patron: null },
    fallarApertura: false,
    pendientes: [],
    abrir: async () => {
      if (fabrica.fallarApertura) {
        fabrica.fallarApertura = false;
        throw new Error('Fallo simulado al abrir');
      }
      const cruda = abrirConexionNode(ruta, {
        fallarSi: (sql) => fabrica.fallo.patron !== null && fabrica.fallo.patron.test(sql),
      });
      fabrica.abiertas += 1;
      let cerrada = false;
      const conexion: ConexionSqlite = {
        ...cruda,
        cerrar: async () => {
          if (!cerrada) {
            cerrada = true;
            fabrica.cerradas += 1;
            fabrica.pendientes = fabrica.pendientes.filter((c) => c !== conexion);
            await cruda.cerrar();
          }
        },
      };
      fabrica.pendientes.push(conexion);
      return conexion;
    },
  };
  return fabrica;
}

const vivas = (f: Fabrica) => f.abiertas - f.cerradas;

function contenidoValido() {
  const resultado = validarContenido(leerContenidoPrueba());
  if (!resultado.valido) throw new Error(resultado.errores.join(', '));
  return resultado.contenido;
}

describe('prepararDatos: arranque de la base local (HU02)', () => {
  let carpeta: string;
  let ruta: string;
  let fabrica: Fabrica;

  const fuentes = (contenido: unknown = leerContenidoPrueba()): FuentesArranque => ({
    abrirConexion: fabrica.abrir,
    contenido,
    dependencias: dependenciasDePrueba(),
  });

  const contenidoInvalido = () => {
    const c = leerContenidoPrueba() as { estaciones: { codigo: string }[] };
    c.estaciones[1].codigo = 'EST-01';
    return c;
  };

  /** Cuenta versiones instaladas abriendo una conexion independiente. */
  const versionesInstaladas = async (): Promise<number> => {
    const db = await prepararBaseDatos(abrirConexionNode(ruta));
    try {
      const fila = await db.primero<{ n: number }>('SELECT COUNT(*) AS n FROM version_recorrido');
      return fila?.n ?? -1;
    } finally {
      await db.cerrar();
    }
  };

  beforeEach(() => {
    carpeta = mkdtempSync(join(tmpdir(), 'pasaporte-arranque-'));
    ruta = join(carpeta, 'pasaporte.db');
    fabrica = crearFabrica(ruta);
  });

  afterEach(async () => {
    for (const conexion of [...fabrica.pendientes]) {
      await conexion.cerrar().catch(() => undefined);
    }
    rmSync(carpeta, { recursive: true, force: true });
  });

  describe('abrirYCargar', () => {
    it('instala el contenido valido y deja una sola conexion abierta', async () => {
      const { db, carga } = await abrirYCargar(fuentes());
      expect(carga.estado).toBe('instalada');
      expect(vivas(fabrica)).toBe(1);
      const fila = await db.primero<{ n: number }>('SELECT COUNT(*) AS n FROM estacion');
      expect(fila?.n).toBe(8);
      await db.cerrar();
      expect(vivas(fabrica)).toBe(0);
    });

    it('completa las imágenes en la v3 empaquetada existente y conserva la sesión', async () => {
      const paquete = contenidoValido();
      const anterior = contenidoValido();
      anterior.imagenes = [];
      for (const elemento of [...anterior.estaciones, ...anterior.especies]) {
        elemento.imagen = null;
        elemento.licencia_imagen = null;
        elemento.origen_imagen = null;
        elemento.texto_alternativo = null;
      }
      const { db } = await abrirYCargar(fuentes(anterior));
      const deps = dependenciasDePrueba();
      const { sesion } = await iniciarSesion(db, deps);
      await registrarVisita(db, { entrada: 'EST-01', metodo: 'qr' }, deps);
      await db.cerrar();

      const inicio = await abrirYCargar(fuentes(paquete));
      expect(inicio.carga).toEqual({
        estado: 'ya_instalada',
        numero: 3,
        id_version: sesion.id_version,
      });
      const estacion = await inicio.db.primero(
        'SELECT imagen_sha256, texto_alternativo FROM estacion WHERE id_version = ? AND codigo = ?',
        [sesion.id_version, 'EST-01'],
      );
      expect(estacion).toEqual({
        imagen_sha256: paquete.estaciones[0].imagen,
        texto_alternativo: paquete.estaciones[0].texto_alternativo,
      });
      const especie = await inicio.db.primero(
        'SELECT imagen_sha256, licencia_imagen FROM especie WHERE id_version = ? AND nombre_comun = ?',
        [sesion.id_version, paquete.especies[0].nombre_comun],
      );
      expect(especie).toEqual({
        imagen_sha256: paquete.especies[0].imagen,
        licencia_imagen: paquete.especies[0].licencia_imagen,
      });
      expect((await iniciarSesion(inicio.db, deps)).sesion.uuid_sesion).toBe(sesion.uuid_sesion);
      expect(await inicio.db.primero('SELECT count(*) AS n FROM visita_estacion')).toEqual({
        n: 1,
      });
    });

    it('rechaza en el arranque un total mayor a 80 MiB aunque las imágenes solas quepan', async () => {
      const paquete = contenidoValido();
      const base = paquete.especies[0];
      const imagenes = paquete.imagenes ?? [];
      for (let i = imagenes.length; i < 273; i += 1) {
        const sha256 = i.toString(16).padStart(64, '0');
        const clave = `prueba-${i}`;
        paquete.especies.push({ ...base, clave, imagen: sha256 });
        paquete.estaciones[0].especies.push(clave);
        imagenes.push({ sha256, tipo_mime: 'image/png', tamano_bytes: TAMANO_MAXIMO_IMAGEN });
      }
      for (const imagen of imagenes) imagen.tamano_bytes = TAMANO_MAXIMO_IMAGEN;
      expect(imagenes.length * TAMANO_MAXIMO_IMAGEN).toBeLessThan(TAMANO_MAXIMO_PAQUETE);
      await expect(abrirYCargar(fuentes(paquete))).rejects.toThrow('supera 80 MiB');
      expect(await versionesInstaladas()).toBe(0);
    });

    it('contenido invalido: lanza ErrorDatos contenido_invalido con el detalle y cierra', async () => {
      const promesa = abrirYCargar(fuentes(contenidoInvalido()));
      await expect(promesa).rejects.toBeInstanceOf(ErrorDatos);
      await expect(promesa).rejects.toMatchObject({
        codigo: 'contenido_invalido',
        message: expect.stringContaining('Estacion 2: codigo "EST-01" repetido'),
      });
      expect(fabrica.abiertas).toBe(1);
      expect(vivas(fabrica)).toBe(0);
      expect(await versionesInstaladas()).toBe(0);
    });

    it('el mensaje incluye todos los errores de validacion', async () => {
      const c = contenidoInvalido() as { estaciones: { codigo: string; pos_x: number }[] };
      c.estaciones[2].pos_x = 200;
      await expect(abrirYCargar(fuentes(c))).rejects.toThrow(
        /codigo "EST-01" repetido; Estacion 3: "pos_x" debe estar entre 0 y 100/,
      );
    });

    it('falla prepararBaseDatos (migracion rota): cierra la conexion y propaga el error', async () => {
      const rota = { version: 1, nombre: '001_rota', sql: 'CREATE TABLE (' };
      await expect(abrirYCargar({ ...fuentes(), migraciones: [rota] })).rejects.toThrow();
      expect(fabrica.abiertas).toBe(1);
      expect(vivas(fabrica)).toBe(0);
    });

    it('falla cargarContenido a mitad: revierte, cierra y propaga el error original', async () => {
      fabrica.fallo.patron = /INSERT INTO insignia/;
      await expect(abrirYCargar(fuentes())).rejects.toThrow(/Fallo simulado en: INSERT INTO/);
      expect(vivas(fabrica)).toBe(0);
      expect(await versionesInstaladas()).toBe(0);
    });

    it('con una version instalada, un paquete invalido se descarta, avisa y la app abre igual', async () => {
      const primera = await abrirYCargar(fuentes());
      await primera.db.cerrar();
      const alDescartar = jest.fn(() => {
        throw new Error('el aviso falla');
      });
      const { db, carga } = await abrirYCargar({ ...fuentes(contenidoInvalido()), alDescartar });
      expect(carga).toMatchObject({
        estado: 'descartada',
        motivo: 'contenido_invalido',
        numero: 3,
      });
      expect(alDescartar).toHaveBeenCalledWith(carga);
      expect(vivas(fabrica)).toBe(1);
      expect(await db.primero('SELECT COUNT(*) AS n FROM estacion')).toEqual({ n: 8 });
      await db.cerrar();
    });

    it('si cerrar tambien falla, se conserva el error original', async () => {
      const abrirOriginal = fabrica.abrir;
      const fuentesRotas: FuentesArranque = {
        ...fuentes(contenidoInvalido()),
        abrirConexion: async () => {
          const conexion = await abrirOriginal();
          return {
            ...conexion,
            cerrar: async () => {
              await conexion.cerrar();
              throw new Error('Fallo al cerrar');
            },
          };
        },
      };
      await expect(abrirYCargar(fuentesRotas)).rejects.toMatchObject({
        codigo: 'contenido_invalido',
      });
      expect(vivas(fabrica)).toBe(0);
    });

    it('si falla la apertura no hay nada que cerrar', async () => {
      fabrica.fallarApertura = true;
      await expect(abrirYCargar(fuentes())).rejects.toThrow('Fallo simulado al abrir');
      expect(fabrica.abiertas).toBe(0);
    });
  });

  describe('crearPreparador (memoizacion y reintento)', () => {
    it('llamadas repetidas comparten la misma promesa y la misma conexion', async () => {
      const preparar = crearPreparador(fuentes());
      const a = preparar();
      const b = preparar();
      expect(a).toBe(b);
      const [ra, rb] = await Promise.all([a, b]);
      expect(ra.db).toBe(rb.db);
      expect(preparar()).toBe(a);
      expect(fabrica.abiertas).toBe(1);
      await ra.db.cerrar();
    });

    it('tras un fallo de carga, el reintento abre una conexion nueva y nunca hay dos vivas', async () => {
      const preparar = crearPreparador(fuentes());
      fabrica.fallo.patron = /INSERT INTO especie/;
      await expect(preparar()).rejects.toThrow(/Fallo simulado/);
      expect(vivas(fabrica)).toBe(0);

      fabrica.fallo.patron = null;
      const { db, carga } = await preparar();
      expect(carga.estado).toBe('instalada');
      expect(fabrica.abiertas).toBe(2);
      expect(vivas(fabrica)).toBe(1);
      await db.cerrar();
    });

    it('un reintento hecho dentro del catch del llamador ya no reutiliza la promesa fallida', async () => {
      const preparar = crearPreparador(fuentes());
      fabrica.fallarApertura = true;
      const primera = preparar();
      const segunda = await primera.catch(() => preparar());
      expect(segunda.carga.estado).toBe('instalada');
      expect(vivas(fabrica)).toBe(1);
      await segunda.db.cerrar();
    });

    it('contenido invalido falla en cada intento sin acumular conexiones', async () => {
      const preparar = crearPreparador(fuentes(contenidoInvalido()));
      for (let i = 0; i < 3; i += 1) {
        await expect(preparar()).rejects.toMatchObject({ codigo: 'contenido_invalido' });
      }
      expect(fabrica.abiertas).toBe(3);
      expect(vivas(fabrica)).toBe(0);
    });

    it('con una version ya instalada, reabrir devuelve ya_instalada (recuperacion tras reinicio)', async () => {
      const primera = await crearPreparador(fuentes())();
      await primera.db.cerrar();
      const segunda = await crearPreparador(fuentes())();
      expect(segunda.carga.estado).toBe('ya_instalada');
      expect(vivas(fabrica)).toBe(1);
      await segunda.db.cerrar();
    });
  });

  describe('crearPreparador.reiniciar (solo desarrollo)', () => {
    /** Borra el archivo y sus companeros, como deleteDatabaseAsync de expo-sqlite. */
    const borrarArchivo = jest.fn(async () => {
      // Si quedara una conexion viva, en Windows el borrado fallaria; se exige explicitamente.
      expect(vivas(fabrica)).toBe(0);
      for (const sufijo of ['', '-wal', '-shm', '-journal']) {
        rmSync(ruta + sufijo, { force: true });
      }
    });

    beforeEach(() => borrarArchivo.mockClear());

    const contar = async (db: { primero: <T>(sql: string) => Promise<T | null> }, tabla: string) =>
      (await db.primero<{ n: number }>(`SELECT COUNT(*) AS n FROM ${tabla}`))?.n;

    it('cierra la conexion vigente ANTES de borrar, elimina el avance y recarga el contenido', async () => {
      const preparar = crearPreparador(fuentes());
      const { db } = await preparar();
      const deps = dependenciasDePrueba();
      await iniciarSesion(db, deps);
      await registrarVisita(db, { entrada: '1', metodo: 'qr' }, deps);
      expect(await contar(db, 'evento')).toBe(1);

      const nueva = await preparar.reiniciar(borrarArchivo);
      expect(borrarArchivo).toHaveBeenCalledTimes(1);
      expect(nueva.carga.estado).toBe('instalada');
      expect(nueva.db).not.toBe(db);
      await expect(db.primero('SELECT 1')).rejects.toThrow(/cerrada/);
      expect(await contar(nueva.db, 'sesion')).toBe(0);
      expect(await contar(nueva.db, 'visita_estacion')).toBe(0);
      expect(await contar(nueva.db, 'evento')).toBe(0);
      expect(await contar(nueva.db, 'estacion')).toBe(8);
      expect(fabrica.abiertas).toBe(2);
      expect(vivas(fabrica)).toBe(1);
      // Despues del reinicio el preparador entrega la base nueva.
      expect((await preparar()).db).toBe(nueva.db);
      await nueva.db.cerrar();
    });

    it('las llamadas al preparador durante el reinicio reciben la misma promesa', async () => {
      const preparar = crearPreparador(fuentes());
      await preparar();
      const reinicio = preparar.reiniciar(borrarArchivo);
      expect(preparar()).toBe(reinicio);
      const { db } = await reinicio;
      expect(vivas(fabrica)).toBe(1);
      await db.cerrar();
    });

    it('espera una preparacion aun en curso antes de cerrarla', async () => {
      const preparar = crearPreparador(fuentes());
      void preparar();
      const { db } = await preparar.reiniciar(borrarArchivo);
      expect(fabrica.abiertas).toBe(2);
      expect(vivas(fabrica)).toBe(1);
      await db.cerrar();
    });

    it('sin preparacion previa o tras una fallida: borra y prepara', async () => {
      const preparar = crearPreparador(fuentes());
      fabrica.fallarApertura = true;
      await expect(preparar()).rejects.toThrow('Fallo simulado al abrir');
      const { db, carga } = await preparar.reiniciar(borrarArchivo);
      expect(carga.estado).toBe('instalada');
      expect(vivas(fabrica)).toBe(1);
      await db.cerrar();

      const otro = crearPreparador(fuentes());
      const segunda = await otro.reiniciar(borrarArchivo);
      expect(segunda.carga.estado).toBe('instalada');
      await segunda.db.cerrar();
    });

    it('si borrar falla: rechaza, no deja conexiones y el siguiente intento abre lo que hay en disco', async () => {
      const preparar = crearPreparador(fuentes());
      const { db } = await preparar();
      const deps = dependenciasDePrueba();
      await iniciarSesion(db, deps);
      await registrarVisita(db, { entrada: '1', metodo: 'qr' }, deps);

      await expect(
        preparar.reiniciar(async () => {
          throw new Error('No se pudo borrar');
        }),
      ).rejects.toThrow('No se pudo borrar');
      expect(vivas(fabrica)).toBe(0);
      expect(existsSync(ruta)).toBe(true);

      // El avance sigue intacto (no se perdio nada por un reinicio fallido).
      const reabierta = await preparar();
      expect(reabierta.carga.estado).toBe('ya_instalada');
      expect(await contar(reabierta.db, 'visita_estacion')).toBe(1);
      expect(await contar(reabierta.db, 'evento')).toBe(1);
      expect(vivas(fabrica)).toBe(1);
      await reabierta.db.cerrar();
    });
  });
});
