// Insignias de rondas y plumas (contenido real version 104, decision del usuario del 19/12/2026; desde
// la Fase B el contenido empaquetado es la 105, que conserva INS-01..INS-15 y agrega INS-16..INS-18).
//   - Extremo a extremo con el contenido real: «Primer vuelo» (rondas_superadas 1) al superar la
//     primera ronda, «Bandada» (rondas_superadas 4) y «Plumaje» (plumas_obtenidas 10), cada una una
//     sola vez, con su evento insignia_obtenida en la misma transaccion que la ronda.
//   - Una ronda superada POSTERIOR en una estacion ya completada que mejora las plumas tambien otorga.
//   - Actualizacion: base en el esquema 011 con la version 103 y una sesion en curso -> migraciones 012
//     y 013 + version 105. La sesion sigue en la 103 (RN01); la siguiente usa la 105.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { BaseDatos, Ejecutor } from './baseDatos';
import type { Dependencias } from './dependencias';
import { insigniasSesion } from './insignias';
import { MIGRACIONES } from './migraciones/migraciones.generado';
import { versionEsquema } from './migraciones/aplicarMigraciones';
import { abrirYCargar, type DatosPreparados } from './prepararDatos';
import { abrirConexionNode } from './pruebas/conexionNode';
import { dependenciasDePrueba, leerContenidoReal, superarRonda } from './pruebas/utilidades';
import { conteosProgreso } from './repoInsignias';
import { registrarRonda } from './repoRondas';
import { cerrarSesion, iniciarSesion, sesionActiva } from './repoSesion';
import { registrarVisita } from './repoVisitas';

type Json = Record<string, any>;

const REAL = leerContenidoReal() as Json;

/** La version 103 tal como se publico: la 105 sin INS-05..INS-18 (comprobado contra git). */
function contenido103(): Json {
  const copia = JSON.parse(JSON.stringify(REAL)) as Json;
  copia.version.numero = 103;
  copia.insignias = copia.insignias.slice(0, 4);
  return copia;
}

/** Codigos de insignia (con su evento) que obtuvo la sesion, en orden de obtencion. */
async function codigosObtenidos(ejecutor: Ejecutor, uuidSesion: string): Promise<string[]> {
  const filas = await ejecutor.consultar<{ codigo: string; carga: string; tipo: string }>(
    `SELECT i.codigo, ev.carga, ev.tipo
       FROM insignia_obtenida io
       JOIN insignia i ON i.id_insignia = io.id_insignia
       JOIN evento ev ON ev.uuid_evento = io.uuid_evento
      WHERE io.uuid_sesion = ?
      ORDER BY io.rowid`,
    [uuidSesion],
  );
  for (const fila of filas) {
    // Cada fila tiene su evento, con la clave estable de la insignia (05_api.md C1).
    expect(fila.tipo).toBe('insignia_obtenida');
    expect(JSON.parse(fila.carga)).toEqual({
      tipo: 'insignia_obtenida',
      codigo_insignia: fila.codigo,
    });
  }
  return filas.map((fila) => fila.codigo);
}

/**
 * Lo que dejaba la app anterior (esquema 011, contenido 103) tras visitar EST-01..EST-03 y superar una
 * ronda de EST-01 con 3 plumas: visitas con su evento, la ronda (solo local) y las insignias INS-01
 * (3 visitas) e INS-02 (especies de esas estaciones) con su evento.
 */
async function actividadAppAnterior(db: BaseDatos, uuidSesion: string): Promise<void> {
  const deps = dependenciasDePrueba();
  const estacion = async (codigo: string) =>
    (await db.primero<{ id_estacion: number }>(
      `SELECT e.id_estacion FROM estacion e JOIN sesion s ON s.id_version = e.id_version
        WHERE s.uuid_sesion = ? AND e.codigo = ?`,
      [uuidSesion, codigo],
    ))!.id_estacion;
  const evento = async (carga: object) => {
    const uuid = deps.generarUuid();
    await db.ejecutar(
      'INSERT INTO evento (uuid_evento, uuid_sesion, tipo, carga, ocurrido_en) VALUES (?, ?, ?, ?, ?)',
      [uuid, uuidSesion, (carga as { tipo: string }).tipo, JSON.stringify(carga), deps.ahora()],
    );
    return uuid;
  };
  for (const codigo of ['EST-01', 'EST-02', 'EST-03']) {
    const uuid = await evento({
      tipo: 'visita_estacion',
      codigo_estacion: codigo,
      metodo: 'manual',
    });
    await db.ejecutar(
      `INSERT INTO visita_estacion (uuid_evento, uuid_sesion, id_estacion, metodo, ocurrido_en)
       VALUES (?, ?, ?, 'manual', ?)`,
      [uuid, uuidSesion, await estacion(codigo), deps.ahora()],
    );
  }
  await db.ejecutar(
    `INSERT INTO ronda_quiz (id, uuid_sesion, id_estacion, modo, cantidad, aciertos, errores,
                             gotas_restantes, plumas, superada, ocurrido_en)
     VALUES (?, ?, ?, 'explorador', 5, 5, 0, 5, 3, 1, ?)`,
    [deps.generarUuid(), uuidSesion, await estacion('EST-01'), deps.ahora()],
  );
  for (const codigo of ['INS-01', 'INS-02']) {
    const uuid = await evento({ tipo: 'insignia_obtenida', codigo_insignia: codigo });
    await db.ejecutar(
      `INSERT INTO insignia_obtenida (uuid_evento, uuid_sesion, id_insignia, ocurrido_en)
       SELECT ?, s.uuid_sesion, i.id_insignia, ?
         FROM sesion s JOIN insignia i ON i.id_version = s.id_version
        WHERE s.uuid_sesion = ? AND i.codigo = ?`,
      [uuid, deps.ahora(), uuidSesion, codigo],
    );
  }
}

describe('insignias de rondas y plumas (version 104, contenido 105)', () => {
  let carpeta: string;
  let ruta: string;
  let deps: Dependencias;
  const abiertas: BaseDatos[] = [];

  const arrancar = async (
    contenido: unknown,
    migraciones = MIGRACIONES,
  ): Promise<DatosPreparados> => {
    const datos = await abrirYCargar({
      abrirConexion: async () => abrirConexionNode(ruta),
      contenido,
      dependencias: deps,
      migraciones,
    });
    abiertas.push(datos.db);
    return datos;
  };

  const visitar = async (db: BaseDatos, entrada: string) =>
    expect(await registrarVisita(db, { entrada, metodo: 'manual' }, deps)).toMatchObject({
      estado: 'registrada',
    });

  const nombres = (resultado: Awaited<ReturnType<typeof registrarRonda>>) =>
    resultado.estado === 'registrada' ? resultado.insigniasNuevas.map((i) => i.nombre) : null;

  beforeEach(() => {
    carpeta = mkdtempSync(join(tmpdir(), 'pasaporte-v104-'));
    ruta = join(carpeta, 'pasaporte.db');
    deps = dependenciasDePrueba();
  });

  afterEach(async () => {
    for (const db of abiertas.splice(0)) {
      await db.cerrar().catch(() => undefined);
    }
    rmSync(carpeta, { recursive: true, force: true });
  });

  it('el contenido real empaquetado es la version 105 con 18 insignias', () => {
    expect(REAL.version.numero).toBe(105);
    expect(REAL.insignias).toHaveLength(18);
  });

  it('extremo a extremo: Primer vuelo, Bandada y Plumaje una sola vez, con su evento', async () => {
    const { db, carga } = await arrancar(REAL);
    expect(carga).toMatchObject({ estado: 'instalada', numero: 105 });
    const { sesion } = await iniciarSesion(db, deps);

    await visitar(db, '1');
    const antesDeRondas = await codigosObtenidos(db, sesion.uuid_sesion);
    expect(antesDeRondas).toEqual(['INS-05']); // Primera huella (visita 1)

    // Primera ronda superada (1 pluma): Primer vuelo.
    const primera = await superarRonda(db, 'EST-01', deps, { plumas: 1 });
    expect(primera).toMatchObject({
      estado: 'registrada',
      completadaAhora: true,
      mejoresPlumas: 1,
    });
    expect(nombres(primera)).toEqual(['Primer vuelo']);

    // Otra ronda igual en la misma estacion: nada nuevo (cada insignia una sola vez).
    expect(nombres(await superarRonda(db, 'EST-01', deps, { plumas: 1 }))).toEqual([]);
    // Una ronda NO superada no otorga nada.
    expect(
      nombres(
        await superarRonda(db, 'EST-01', deps, { superada: false, plumas: 0, gotas_restantes: 0 }),
      ),
    ).toEqual([]);

    // Tres estaciones mas: 1 + 3 + 3 + 2 = 9 plumas; la cuarta estacion da Bandada, aun sin Plumaje.
    for (const codigo of ['2', '3', '4']) await visitar(db, codigo);
    expect(nombres(await superarRonda(db, 'EST-02', deps, { plumas: 3 }))).toEqual([]);
    expect(nombres(await superarRonda(db, 'EST-03', deps, { plumas: 3 }))).toEqual([]);
    expect(nombres(await superarRonda(db, 'EST-04', deps, { plumas: 2 }))).toEqual(['Bandada']);
    expect(await conteosProgreso(db, sesion.uuid_sesion, sesion.id_version)).toMatchObject({
      rondasSuperadas: 4,
      plumasObtenidas: 9,
    });
    const plumajeAntes = (await insigniasSesion(db, sesion)).insignias.find(
      (i) => i.nombre === 'Plumaje',
    );
    expect(plumajeAntes).toMatchObject({
      tipo_regla: 'plumas_obtenidas',
      condicion: 'Reúne 10 plumas',
      progreso: 9,
      umbral: 10,
      obtenida: false,
    });

    // Ronda posterior en EST-01 (ya completada) que mejora 1 -> 2 plumas: llega a 10 y da Plumaje.
    const mejora = await superarRonda(db, 'EST-01', deps, { plumas: 2 });
    expect(mejora).toMatchObject({
      estado: 'registrada',
      completadaAhora: false,
      mejoresPlumas: 2,
    });
    expect(nombres(mejora)).toEqual(['Plumaje']);
    // Mas plumas despues: nada repetido.
    expect(nombres(await superarRonda(db, 'EST-01', deps, { plumas: 3 }))).toEqual([]);

    const obtenidas = await codigosObtenidos(db, sesion.uuid_sesion);
    for (const codigo of ['INS-11', 'INS-12', 'INS-14']) {
      expect(obtenidas.filter((c) => c === codigo)).toHaveLength(1);
    }
    expect(obtenidas.indexOf('INS-11')).toBeLessThan(obtenidas.indexOf('INS-12'));
    expect(obtenidas.indexOf('INS-12')).toBeLessThan(obtenidas.indexOf('INS-14'));
    // Las de 7 rondas y 21 plumas aun no.
    expect(obtenidas).not.toContain('INS-13');
    expect(obtenidas).not.toContain('INS-15');
    // Toda insignia_obtenida tiene su evento y no hay eventos de insignia huerfanos.
    expect(
      await db.primero(
        "SELECT COUNT(*) AS n FROM evento WHERE tipo = 'insignia_obtenida' AND uuid_sesion = ?",
        [sesion.uuid_sesion],
      ),
    ).toEqual({ n: obtenidas.length });

    // Cierre forzado: todo se recupera (RNF01) y la vista coincide.
    await db.cerrar();
    const reabierta = await arrancar(REAL);
    expect(reabierta.carga).toMatchObject({ estado: 'ya_instalada', numero: 105 });
    expect(await codigosObtenidos(reabierta.db, sesion.uuid_sesion)).toEqual(obtenidas);
    const vista = await insigniasSesion(reabierta.db, sesion);
    expect(vista.total).toBe(18);
    expect(vista.insignias.find((i) => i.nombre === 'Plumaje')).toMatchObject({
      obtenida: true,
      progreso: 10,
    });
    expect(vista.insignias.find((i) => i.nombre === 'Travesía completa')).toMatchObject({
      condicion: 'Supera las rondas de 7 estaciones',
      progreso: 4,
      umbral: 7,
      obtenida: false,
    });
  });

  it('si otorgar falla, no queda ni la ronda ni la insignia (misma transaccion)', async () => {
    const { db } = await arrancar(REAL);
    const { sesion } = await iniciarSesion(db, deps);
    await visitar(db, '1');
    const rondasAntes = await db.primero<{ n: number }>('SELECT COUNT(*) AS n FROM ronda_quiz');
    // Una insignia por otorgar con codigo danado hace lanzar a otorgarInsigniasNuevas.
    await db.ejecutar("UPDATE insignia SET codigo = 'X' WHERE codigo = 'INS-11'");
    await expect(superarRonda(db, 'EST-01', deps, { plumas: 1 })).rejects.toThrow();
    expect(await db.primero('SELECT COUNT(*) AS n FROM ronda_quiz')).toEqual(rondasAntes);
    expect(await codigosObtenidos(db, sesion.uuid_sesion)).toEqual(['INS-05']);
  });

  it('base 011 con la 103 y sesion en curso: migra a 013, conserva la 103 para la sesion y la siguiente usa la 105', async () => {
    // Telefono con la app anterior: esquema 011 y contenido 103.
    const antigua = await arrancar(contenido103(), MIGRACIONES.slice(0, 11));
    expect(antigua.carga).toMatchObject({ estado: 'instalada', numero: 103 });
    expect(await versionEsquema(antigua.db)).toBe(11);
    const { sesion } = await iniciarSesion(antigua.db, deps);
    // El codigo actual ya lee tablas de la 013 (conteosProgreso): lo que hizo la app anterior se
    // escribe con SQL, igual que lo dejaba ella (accion + evento).
    await actividadAppAnterior(antigua.db, sesion.uuid_sesion);
    const obtenidasAntes = await codigosObtenidos(antigua.db, sesion.uuid_sesion);
    // Primeros pasos (3 visitas) y Naturalista (especies de esas estaciones); solo las 4 de la 103.
    expect([...obtenidasAntes].sort()).toEqual(['INS-01', 'INS-02']);
    const eventosAntes = await antigua.db.consultar('SELECT * FROM evento ORDER BY rowid');
    const rondasAntes = await antigua.db.consultar('SELECT * FROM ronda_quiz ORDER BY rowid');
    await antigua.db.cerrar();

    // App actualizada: migraciones 012 y 013 y contenido 105.
    const { db, carga } = await arrancar(REAL);
    expect(await versionEsquema(db)).toBe(MIGRACIONES.length);
    expect(carga).toMatchObject({ estado: 'instalada', numero: 105, conservadas: [103] });
    expect(await db.consultar('PRAGMA foreign_key_check')).toEqual([]);
    expect(await db.consultar('SELECT * FROM evento ORDER BY rowid')).toEqual(eventosAntes);
    // La 013 agrega mejor_racha: las rondas previas quedan en 0 y lo demas no cambia.
    expect(await db.consultar('SELECT * FROM ronda_quiz ORDER BY rowid')).toEqual(
      rondasAntes.map((ronda) => ({ ...(ronda as object), mejor_racha: 0 })),
    );

    // RN01: la sesion sigue en la 103 con sus 4 insignias; los tipos nuevos no existen para ella.
    expect(await sesionActiva(db)).toEqual(sesion);
    const vista103 = await insigniasSesion(db, sesion);
    expect(vista103.total).toBe(4);
    expect(vista103.obtenidas).toBe(obtenidasAntes.length);
    await visitar(db, '4');
    expect(nombres(await superarRonda(db, 'EST-02', deps, { plumas: 3 }))).toEqual([]);
    expect(nombres(await superarRonda(db, 'EST-03', deps, { plumas: 3 }))).toEqual([]);
    expect(await codigosObtenidos(db, sesion.uuid_sesion)).toEqual(obtenidasAntes);
    expect(
      await db.primero(
        `SELECT COUNT(*) AS n FROM insignia_obtenida io JOIN insignia i ON i.id_insignia = io.id_insignia
          WHERE io.uuid_sesion = ? AND i.id_version <> ?`,
        [sesion.uuid_sesion, sesion.id_version],
      ),
    ).toEqual({ n: 0 });

    // Al cerrarla, la sesion nueva toma la 105 y gana Primer vuelo con su primera ronda.
    expect(await cerrarSesion(db, sesion.uuid_sesion, deps)).toBe(true);
    const { sesion: nueva } = await iniciarSesion(db, deps);
    expect(nueva.id_version).toBe(carga.id_version);
    expect((await insigniasSesion(db, nueva)).total).toBe(18);
    await visitar(db, '1');
    expect(nombres(await superarRonda(db, 'EST-01', deps, { plumas: 1 }))).toEqual([
      'Primer vuelo',
    ]);
    await db.cerrar();

    // Reabrir: nada que migrar ni instalar; 103 sigue conservada por la sesion cerrada.
    const reabierta = await arrancar(REAL);
    expect(reabierta.carga).toMatchObject({ estado: 'ya_instalada', numero: 105 });
    expect(
      (
        await reabierta.db.consultar<{ numero: number }>(
          'SELECT numero FROM version_recorrido ORDER BY numero',
        )
      ).map((fila) => fila.numero),
    ).toEqual([103, 105]);
    expect(await codigosObtenidos(reabierta.db, nueva.uuid_sesion)).toEqual(['INS-05', 'INS-11']);
  });
});
