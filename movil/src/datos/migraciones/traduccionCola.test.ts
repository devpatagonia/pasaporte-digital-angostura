// Migracion 004: traduccion de la cola antigua (ids) a claves estables, con dos versiones de
// contenido que conviven (RN01): cada evento se traduce con la version de SU sesion.
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { BaseDatos } from '../baseDatos';
import { abrirConexionNode } from '../pruebas/conexionNode';
import { instalarContenidoAntiguo, type ContenidoAntiguo } from '../pruebas/contenidoAntiguo';
import { aplicarMigraciones, prepararBaseDatos, versionEsquema } from './aplicarMigraciones';
import { MIGRACIONES } from './migraciones.generado';

const VERSION_ANTES = MIGRACIONES.findIndex((m) => m.nombre === '004_traducir_cola');

interface EventoCola {
  uuid_evento: string;
  estado: string;
  carga: string;
  motivo_rechazo: string | null;
  intentos: number;
}

describe('migracion 004: traduce la cola antigua a claves estables', () => {
  let carpeta: string;
  let db: BaseDatos;
  let v1: ContenidoAntiguo;
  let v2: ContenidoAntiguo;
  const S1 = randomUUID(); // sesion cerrada, version 1
  const S2 = randomUUID(); // sesion activa, version 2
  let hora = Date.parse('2026-11-10T10:00:00.000Z');

  const insertarSesion = (uuid: string, idVersion: number, cerrada: boolean) =>
    db.ejecutar(
      `INSERT INTO sesion (uuid_sesion, id_version, creada_en, consentimiento, version_aviso, cerrada_en)
       VALUES (?, ?, ?, 'aceptado', 'v1', ?)`,
      [uuid, idVersion, '2026-11-10T09:00:00.000Z', cerrada ? '2026-11-10T09:30:00.000Z' : null],
    );

  /** Inserta un evento con la carga TAL CUAL (formato antiguo) y devuelve su uuid. */
  const evento = async (
    sesion: string,
    tipo: string,
    carga: string,
    estado = 'pendiente',
    motivo: string | null = null,
  ): Promise<string> => {
    const uuid = randomUUID();
    hora += 1000;
    await db.ejecutar(
      `INSERT INTO evento (uuid_evento, uuid_sesion, tipo, carga, ocurrido_en, estado, motivo_rechazo, intentos)
       VALUES (?, ?, ?, ?, ?, ?, ?, 2)`,
      [uuid, sesion, tipo, carga, new Date(hora).toISOString(), estado, motivo],
    );
    return uuid;
  };

  const leer = async (uuid: string): Promise<EventoCola> => {
    const fila = await db.primero<EventoCola>(
      'SELECT uuid_evento, estado, carga, motivo_rechazo, intentos FROM evento WHERE uuid_evento = ?',
      [uuid],
    );
    if (fila === null) throw new Error('evento borrado');
    return fila;
  };

  beforeEach(async () => {
    carpeta = mkdtempSync(join(tmpdir(), 'pasaporte-cola-'));
    db = await prepararBaseDatos(
      abrirConexionNode(join(carpeta, 'cola.db')),
      MIGRACIONES.slice(0, VERSION_ANTES),
    );
    expect(await versionEsquema(db)).toBe(VERSION_ANTES);
  });

  afterEach(async () => {
    await db.cerrar();
    rmSync(carpeta, { recursive: true, force: true });
  });

  /** Base con esquema 001-002 (sin orden ni codigo): migra 003 y 004 juntas, como un telefono real. */
  async function prepararDosVersiones(desde = 2) {
    await db.cerrar();
    db = await prepararBaseDatos(
      abrirConexionNode(join(carpeta, `cola-${desde}.db`)),
      MIGRACIONES.slice(0, desde),
    );
    const conClaves = desde >= 3;
    v1 = await instalarContenidoAntiguo(db, 1, { conClaves });
    v2 = await instalarContenidoAntiguo(db, 2, { conClaves });
    await insertarSesion(S1, v1.id_version, true);
    await insertarSesion(S2, v2.id_version, false);
  }

  it('traduce con la version de cada sesion; rechaza lo intraducible; no toca confirmados ni rechazados', async () => {
    await prepararDosVersiones();
    const antiguaRespuesta = (desafio: number, opcion: number, primero: boolean) =>
      JSON.stringify({
        tipo: 'respuesta_desafio',
        id_desafio: desafio,
        id_opcion: opcion,
        es_primer_intento: primero,
      });
    const antiguaInsignia = (id: number) =>
      JSON.stringify({ tipo: 'insignia_obtenida', id_insignia: id });
    const visita = JSON.stringify({
      tipo: 'visita_estacion',
      codigo_estacion: 'EST-01',
      metodo: 'qr',
    });

    // Sesion 1 (version 1, cerrada).
    const s1Visita = await evento(S1, 'visita_estacion', visita);
    const s1Respuesta = await evento(
      S1,
      'respuesta_desafio',
      antiguaRespuesta(v1.id_desafio, v1.opciones[2], true),
    );
    const s1Insignia = await evento(S1, 'insignia_obtenida', antiguaInsignia(v1.insignias[1]));
    const confirmadoAntiguo = antiguaRespuesta(v1.id_desafio, v1.opciones[0], false);
    const s1Confirmado = await evento(S1, 'respuesta_desafio', confirmadoAntiguo, 'confirmado');
    const rechazadoAntiguo = antiguaInsignia(v1.insignias[0]);
    const s1Rechazado = await evento(
      S1,
      'insignia_obtenida',
      rechazadoAntiguo,
      'rechazado',
      'motivo del servidor',
    );

    // Sesion 2 (version 2, activa): mismos codigos, otros ids.
    const s2Respuesta = await evento(
      S2,
      'respuesta_desafio',
      antiguaRespuesta(v2.id_desafio, v2.opciones[0], false),
    );
    const s2Insignia = await evento(S2, 'insignia_obtenida', antiguaInsignia(v2.insignias[0]));
    // Ids de la OTRA version: no pertenecen al contenido de esta sesion.
    const s2RespuestaAjena = await evento(
      S2,
      'respuesta_desafio',
      antiguaRespuesta(v1.id_desafio, v1.opciones[1], true),
    );
    const s2InsigniaAjena = await evento(S2, 'insignia_obtenida', antiguaInsignia(v1.insignias[1]));
    // Opcion que no es de ese desafio, carga ilegible y carga sin es_primer_intento.
    const s2OpcionCruzada = await evento(
      S2,
      'respuesta_desafio',
      antiguaRespuesta(v2.id_desafio, v1.opciones[0], true),
    );
    const s2Ilegible = await evento(S2, 'respuesta_desafio', '{no es json');
    const s2Incompleta = await evento(
      S2,
      'respuesta_desafio',
      JSON.stringify({
        tipo: 'respuesta_desafio',
        id_desafio: v2.id_desafio,
        id_opcion: v2.opciones[1],
      }),
    );
    const s2Cierre = await evento(S2, 'cierre_sesion', JSON.stringify({ tipo: 'cierre_sesion' }));
    const total = (await db.primero<{ n: number }>('SELECT COUNT(*) AS n FROM evento'))?.n;

    await aplicarMigraciones(db);
    expect(await versionEsquema(db)).toBe(MIGRACIONES.length);

    const carga = async (uuid: string) => JSON.parse((await leer(uuid)).carga) as unknown;

    // Traducidos, cada uno con SU version.
    expect(await carga(s1Respuesta)).toEqual({
      tipo: 'respuesta_desafio',
      codigo_estacion: 'EST-01',
      orden_opcion: 3,
      es_primer_intento: true,
    });
    expect(await carga(s1Insignia)).toEqual({
      tipo: 'insignia_obtenida',
      codigo_insignia: 'INS-02',
    });
    expect(await carga(s2Respuesta)).toEqual({
      tipo: 'respuesta_desafio',
      codigo_estacion: 'EST-01',
      orden_opcion: 1,
      es_primer_intento: false,
    });
    expect(await carga(s2Insignia)).toEqual({
      tipo: 'insignia_obtenida',
      codigo_insignia: 'INS-01',
    });
    for (const uuid of [s1Respuesta, s1Insignia, s2Respuesta, s2Insignia]) {
      expect(await leer(uuid)).toMatchObject({
        estado: 'pendiente',
        motivo_rechazo: null,
        intentos: 2,
      });
    }

    // Ya estaban en claves estables: sin cambios.
    expect((await leer(s1Visita)).carga).toBe(visita);
    expect(await leer(s2Cierre)).toMatchObject({ estado: 'pendiente' });

    // Intraducibles: rechazados localmente con motivo, sin borrar y con su carga original.
    for (const uuid of [
      s2RespuestaAjena,
      s2InsigniaAjena,
      s2OpcionCruzada,
      s2Ilegible,
      s2Incompleta,
    ]) {
      const fila = await leer(uuid);
      expect(fila.estado).toBe('rechazado');
      expect(fila.motivo_rechazo).toMatch(/No se pudo traducir a claves estables/);
    }
    expect((await leer(s2Ilegible)).carga).toBe('{no es json');

    // Confirmados y rechazados previos: intactos.
    expect(await leer(s1Confirmado)).toMatchObject({
      estado: 'confirmado',
      carga: confirmadoAntiguo,
      motivo_rechazo: null,
    });
    expect(await leer(s1Rechazado)).toMatchObject({
      estado: 'rechazado',
      carga: rechazadoAntiguo,
      motivo_rechazo: 'motivo del servidor',
    });

    // Nada se borra.
    expect((await db.primero<{ n: number }>('SELECT COUNT(*) AS n FROM evento'))?.n).toBe(total);
    // La tabla temporal no queda.
    expect(
      await db.primero("SELECT name FROM sqlite_temp_master WHERE name = 'traduccion_evento'"),
    ).toBeNull();
  });

  it('desde una base con la 003 ya aplicada tambien traduce (ids y orden de esa base)', async () => {
    await prepararDosVersiones(3);
    const uuid = await evento(
      S2,
      'respuesta_desafio',
      JSON.stringify({
        tipo: 'respuesta_desafio',
        id_desafio: v2.id_desafio,
        id_opcion: v2.opciones[1],
        es_primer_intento: true,
      }),
    );
    await aplicarMigraciones(db);
    expect(JSON.parse((await leer(uuid)).carga)).toEqual({
      tipo: 'respuesta_desafio',
      codigo_estacion: 'EST-01',
      orden_opcion: 2,
      es_primer_intento: true,
    });
  });

  it('una base sin eventos migra sin cambios', async () => {
    await expect(aplicarMigraciones(db)).resolves.toBe(MIGRACIONES.length);
    expect(await db.primero<{ n: number }>('SELECT COUNT(*) AS n FROM evento')).toEqual({ n: 0 });
  });
});
