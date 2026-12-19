// Paso del contenido de prueba (v3) al contenido real empaquetado (v100) en un telefono que ya
// tenia la app instalada (RN01, RNF01). Se usa el camino real del arranque (abrirYCargar) contra
// un archivo SQLite que se cierra y reabre, como al actualizar la app:
//   - sin sesiones: la v100 reemplaza a la v3 y la v3 se purga;
//   - con una sesion abierta (con o sin visitas): la v100 se instala, la v3 se conserva y la sesion
//     sigue en la v3 con todo su avance hasta cerrarse; la sesion siguiente toma la v100;
//   - abrir otra vez la app con la v100 ya instalada no escribe nada (ya_instalada).
// La logica general de versiones esta en recargaVersion.test.ts; aqui se fija el caso concreto
// con los dos JSON del repositorio.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { BaseDatos, Ejecutor } from './baseDatos';
import { coleccionSesion } from './coleccion';
import { avanceSesion, detalleEstacion } from './consultas';
import type { Dependencias } from './dependencias';
import { insigniasSesion } from './insignias';
import { abrirYCargar, type DatosPreparados } from './prepararDatos';
import { abrirConexionNode } from './pruebas/conexionNode';
import { dependenciasDePrueba, leerContenidoPrueba, leerContenidoReal } from './pruebas/utilidades';
import { responderDesafio } from './repoDesafios';
import { cerrarSesion, iniciarSesion, sesionActiva, type Sesion } from './repoSesion';
import { registrarVisita } from './repoVisitas';

interface EstacionJson {
  codigo: string;
  texto: string;
  especies: string[];
  desafio: { opciones: unknown[] } | null;
}
interface ContenidoJson {
  version: { numero: number };
  estaciones: EstacionJson[];
  especies: unknown[];
  insignias: unknown[];
}

const PRUEBA = leerContenidoPrueba() as unknown as ContenidoJson;
const REAL = leerContenidoReal() as unknown as ContenidoJson;

const TABLAS_CONTENIDO = [
  'version_recorrido',
  'estacion',
  'especie',
  'estacion_especie',
  'desafio',
  'opcion',
  'insignia',
] as const;
const TABLAS_VISITANTE = [
  'sesion',
  'visita_estacion',
  'respuesta_desafio',
  'insignia_obtenida',
  'evento',
] as const;

/** Filas por tabla de contenido de UNA version del JSON dado. */
function conteosDe(contenido: ContenidoJson): Record<string, number> {
  const conDesafio = contenido.estaciones.filter((e) => e.desafio !== null);
  return {
    version_recorrido: 1,
    estacion: contenido.estaciones.length,
    especie: contenido.especies.length,
    estacion_especie: contenido.estaciones.reduce((n, e) => n + e.especies.length, 0),
    desafio: conDesafio.length,
    opcion: conDesafio.reduce((n, e) => n + (e.desafio?.opciones.length ?? 0), 0),
    insignia: contenido.insignias.length,
  };
}

async function conteos(ejecutor: Ejecutor): Promise<Record<string, number>> {
  const resultado: Record<string, number> = {};
  for (const tabla of TABLAS_CONTENIDO) {
    resultado[tabla] =
      (await ejecutor.primero<{ n: number }>(`SELECT COUNT(*) AS n FROM ${tabla}`))?.n ?? -1;
  }
  return resultado;
}

async function fotografia(ejecutor: Ejecutor, tablas: readonly string[]) {
  const resultado: Record<string, unknown[]> = {};
  for (const tabla of tablas) {
    resultado[tabla] = await ejecutor.consultar(`SELECT * FROM ${tabla} ORDER BY rowid`);
  }
  return resultado;
}

const numerosInstalados = async (db: Ejecutor) =>
  (
    await db.consultar<{ numero: number }>('SELECT numero FROM version_recorrido ORDER BY numero')
  ).map((fila) => fila.numero);

const textoDe = (contenido: ContenidoJson, codigo: string) =>
  contenido.estaciones.find((e) => e.codigo === codigo)?.texto;

describe('arranque con el contenido real (v100) sobre una instalacion con la v3 de prueba', () => {
  let carpeta: string;
  let ruta: string;
  let deps: Dependencias;
  const abiertas: BaseDatos[] = [];

  /** Abre la app: abre el archivo, migra y carga el JSON empaquetado (como prepararDatosLocales). */
  const arrancar = async (contenido: unknown): Promise<DatosPreparados> => {
    const datos = await abrirYCargar({
      abrirConexion: async () => abrirConexionNode(ruta),
      contenido,
      dependencias: deps,
    });
    abiertas.push(datos.db);
    return datos;
  };

  /** Instalacion previa: la app con la v3 empaquetada. */
  const instalarV3 = async (): Promise<BaseDatos> => {
    const { db, carga } = await arrancar(PRUEBA);
    expect(carga).toMatchObject({ estado: 'instalada', numero: 3 });
    return db;
  };

  const visitar = (db: BaseDatos, entrada: string) =>
    registrarVisita(db, { entrada, metodo: 'manual' }, deps);

  const responderMal = async (db: BaseDatos, codigo: string, sesion: Sesion) => {
    const fila = await db.primero<{ id_desafio: number; id_opcion: number }>(
      `SELECT d.id_desafio, o.id_opcion FROM desafio d
         JOIN estacion e ON e.id_estacion = d.id_estacion
         JOIN opcion o ON o.id_desafio = d.id_desafio
        WHERE e.codigo = ? AND e.id_version = ? AND o.es_correcta = 0 LIMIT 1`,
      [codigo, sesion.id_version],
    );
    if (fila === null) throw new Error(`sin desafio en ${codigo}`);
    return responderDesafio(db, fila, deps);
  };

  beforeEach(() => {
    carpeta = mkdtempSync(join(tmpdir(), 'pasaporte-v100-'));
    ruta = join(carpeta, 'pasaporte.db');
    deps = dependenciasDePrueba();
  });

  afterEach(async () => {
    for (const db of abiertas.splice(0)) {
      await db.cerrar().catch(() => undefined);
    }
    rmSync(carpeta, { recursive: true, force: true });
  });

  it('los dos JSON son los esperados: v3 de prueba y v100 real con textos distintos', () => {
    expect(PRUEBA.version.numero).toBe(3);
    expect(REAL.version.numero).toBeGreaterThanOrEqual(100);
    expect(textoDe(REAL, 'EST-01')).not.toBe(textoDe(PRUEBA, 'EST-01'));
  });

  it('sin sesiones: la v100 reemplaza a la v3 completa y la siguiente apertura no escribe nada', async () => {
    const v3 = await instalarV3();
    await v3.cerrar();

    const { db, carga } = await arrancar(REAL);
    expect(carga).toMatchObject({
      estado: 'instalada',
      numero: REAL.version.numero,
      conservadas: [],
    });
    expect(await numerosInstalados(db)).toEqual([REAL.version.numero]);
    expect(await conteos(db)).toEqual(conteosDe(REAL));
    expect(await db.consultar('PRAGMA foreign_key_check')).toEqual([]);

    // La primera sesion ya es de la v100 y ve los textos reales.
    const { sesion } = await iniciarSesion(db, deps);
    expect(sesion.id_version).toBe(carga.id_version);
    expect(await visitar(db, '1')).toMatchObject({ estado: 'registrada' });
    expect((await detalleEstacion(db, sesion, 'EST-01'))?.texto).toBe(textoDe(REAL, 'EST-01'));
    await db.cerrar();

    // Cierre forzado y reapertura: misma version, nada que instalar, avance intacto.
    const reabierta = await arrancar(REAL);
    expect(reabierta.carga).toEqual({
      estado: 'ya_instalada',
      id_version: carga.id_version,
      numero: REAL.version.numero,
    });
    expect((await sesionActiva(reabierta.db))?.uuid_sesion).toBe(sesion.uuid_sesion);
    expect(await reabierta.db.primero('SELECT COUNT(*) AS n FROM visita_estacion')).toEqual({
      n: 1,
    });
  });

  it.each([
    ['sin visitas', 0],
    ['con visitas, respuesta e insignia', 3],
  ])(
    'con una sesion abierta %s: se conserva la v3 y la sesion sigue en ella hasta cerrarse (RN01)',
    async (_caso, visitas) => {
      const v3 = await instalarV3();
      const { sesion } = await iniciarSesion(v3, deps);
      for (let i = 1; i <= visitas; i += 1) {
        expect(await visitar(v3, String(i))).toMatchObject({ estado: 'registrada' });
      }
      if (visitas > 0) {
        expect(await responderMal(v3, 'EST-01', sesion)).toMatchObject({ estado: 'registrada' });
        expect((await insigniasSesion(v3, sesion)).obtenidas).toBeGreaterThan(0);
      }
      const visitanteAntes = await fotografia(v3, TABLAS_VISITANTE);
      const avanceAntes = await avanceSesion(v3, sesion);
      const coleccionAntes = await coleccionSesion(v3, sesion);
      const insigniasAntes = await insigniasSesion(v3, sesion);
      // Cierre forzado con la visita en curso; luego se abre la app actualizada.
      await v3.cerrar();

      const { db, carga } = await arrancar(REAL);
      expect(carga).toMatchObject({
        estado: 'instalada',
        numero: REAL.version.numero,
        conservadas: [3],
      });
      expect(await numerosInstalados(db)).toEqual([3, REAL.version.numero]);
      expect(await db.consultar('PRAGMA foreign_key_check')).toEqual([]);

      // Nada del visitante cambia (RNF01) y la sesion sigue en la v3 con su avance.
      expect(await fotografia(db, TABLAS_VISITANTE)).toEqual(visitanteAntes);
      expect(await sesionActiva(db)).toEqual(sesion);
      expect(await iniciarSesion(db, deps)).toEqual({ sesion, nueva: false });
      expect(await avanceSesion(db, sesion)).toEqual(avanceAntes);
      expect(await coleccionSesion(db, sesion)).toEqual(coleccionAntes);
      expect(await insigniasSesion(db, sesion)).toEqual(insigniasAntes);
      expect(await visitar(db, '4')).toMatchObject({ estado: 'registrada' });
      expect((await detalleEstacion(db, sesion, 'EST-04'))?.texto).toBe(textoDe(PRUEBA, 'EST-04'));
      expect(
        await db.primero(
          `SELECT e.id_version FROM visita_estacion v JOIN estacion e ON e.id_estacion = v.id_estacion
            WHERE v.uuid_sesion = ? AND e.codigo = 'EST-04'`,
          [sesion.uuid_sesion],
        ),
      ).toEqual({ id_version: sesion.id_version });

      // Al cerrarla, la sesion siguiente toma la v100. La v3 se conserva mientras la sesion
      // cerrada exista (sus eventos pueden estar por enviar).
      expect(await cerrarSesion(db, sesion.uuid_sesion, deps)).toBe(true);
      const { sesion: nueva } = await iniciarSesion(db, deps);
      expect(nueva.id_version).toBe(carga.id_version);
      expect(await visitar(db, '1')).toMatchObject({ estado: 'registrada' });
      expect((await detalleEstacion(db, nueva, 'EST-01'))?.texto).toBe(textoDe(REAL, 'EST-01'));
      // Cola: los eventos de antes + visita EST-04 + cierre + visita EST-01 de la sesion nueva + la
      // insignia «Primera huella» (INS-05, estaciones_visitadas umbral 1, desde la version 104), que
      // solo existe en la version real: la visita EST-04 de la sesion en la v3 no la otorga.
      expect(
        await db.primero("SELECT COUNT(*) AS n FROM evento WHERE estado = 'pendiente'"),
      ).toEqual({ n: visitanteAntes.evento.length + 4 });
      expect(
        await db.consultar(
          `SELECT ev.carga FROM insignia_obtenida io JOIN evento ev ON ev.uuid_evento = io.uuid_evento
            WHERE io.uuid_sesion = ?`,
          [nueva.uuid_sesion],
        ),
      ).toEqual([
        { carga: JSON.stringify({ tipo: 'insignia_obtenida', codigo_insignia: 'INS-05' }) },
      ]);
      await db.cerrar();

      const reabierta = await arrancar(REAL);
      expect(reabierta.carga).toMatchObject({
        estado: 'ya_instalada',
        numero: REAL.version.numero,
      });
      expect(await numerosInstalados(reabierta.db)).toEqual([3, REAL.version.numero]);
      expect((await sesionActiva(reabierta.db))?.uuid_sesion).toBe(nueva.uuid_sesion);
    },
  );
});
