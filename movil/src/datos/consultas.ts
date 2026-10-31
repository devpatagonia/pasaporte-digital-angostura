// Consultas derivadas (no se guardan, se calculan): estaciones de la version, visitas y avance.
import { estacionCompletada, porcentajeAvance } from '@/dominio/progreso';

import type { BaseDatos, Ejecutor } from './baseDatos';
import { conteosProgreso, insigniasObtenidas, type InsigniaOtorgada } from './repoInsignias';

export interface EstacionResumen {
  id_estacion: number;
  codigo: string;
  nombre: string;
  tema: string;
  orden: number;
  autoguiada: boolean;
  pos_x: number;
  pos_y: number;
  tiene_desafio: boolean;
}

export interface EstadoEstacion extends EstacionResumen {
  visitada: boolean;
  completada: boolean;
}

export interface VisitaSesion {
  uuid_evento: string;
  id_estacion: number;
  codigo: string;
  metodo: 'qr' | 'manual';
  ocurrido_en: string;
}

export interface AvanceSesion {
  totalEstaciones: number;
  visitadas: number;
  completadas: number;
  porcentaje: number;
  especiesDescubiertas: number;
  desafiosRespondidos: number;
  insignias: (InsigniaOtorgada & { ocurrido_en: string })[];
}

export function versionInstalada(
  ejecutor: Ejecutor,
): Promise<{ id_version: number; numero: number; instalada_en: string } | null> {
  return ejecutor.primero(
    'SELECT id_version, numero, instalada_en FROM version_recorrido ORDER BY numero DESC LIMIT 1',
  );
}

interface FilaEstacion extends Omit<EstacionResumen, 'autoguiada' | 'tiene_desafio'> {
  autoguiada: number;
  tiene_desafio: number;
}

/** Estaciones de la version ordenadas por `orden`. */
export async function estacionesDeVersion(
  ejecutor: Ejecutor,
  idVersion: number,
): Promise<EstacionResumen[]> {
  const filas = await ejecutor.consultar<FilaEstacion>(
    `SELECT e.id_estacion, e.codigo, e.nombre, e.tema, e.orden, e.autoguiada, e.pos_x, e.pos_y,
            EXISTS (SELECT 1 FROM desafio d WHERE d.id_estacion = e.id_estacion) AS tiene_desafio
       FROM estacion e WHERE e.id_version = ? ORDER BY e.orden`,
    [idVersion],
  );
  return filas.map((fila) => ({
    ...fila,
    autoguiada: fila.autoguiada === 1,
    tiene_desafio: fila.tiene_desafio === 1,
  }));
}

export function visitasDeSesion(ejecutor: Ejecutor, uuidSesion: string): Promise<VisitaSesion[]> {
  return ejecutor.consultar<VisitaSesion>(
    `SELECT v.uuid_evento, v.id_estacion, e.codigo, v.metodo, v.ocurrido_en
       FROM visita_estacion v JOIN estacion e ON e.id_estacion = v.id_estacion
      WHERE v.uuid_sesion = ? ORDER BY v.ocurrido_en, e.orden`,
    [uuidSesion],
  );
}

async function estadoEstacionesCon(
  ejecutor: Ejecutor,
  uuidSesion: string,
  idVersion: number,
): Promise<EstadoEstacion[]> {
  const estaciones = await estacionesDeVersion(ejecutor, idVersion);
  const visitadas = new Set(
    (
      await ejecutor.consultar<{ id_estacion: number }>(
        'SELECT id_estacion FROM visita_estacion WHERE uuid_sesion = ?',
        [uuidSesion],
      )
    ).map((fila) => fila.id_estacion),
  );
  const respondidas = new Set(
    (
      await ejecutor.consultar<{ id_estacion: number }>(
        `SELECT DISTINCT d.id_estacion FROM respuesta_desafio r
           JOIN desafio d ON d.id_desafio = r.id_desafio WHERE r.uuid_sesion = ?`,
        [uuidSesion],
      )
    ).map((fila) => fila.id_estacion),
  );
  return estaciones.map((estacion) => {
    const visitada = visitadas.has(estacion.id_estacion);
    return {
      ...estacion,
      visitada,
      completada: estacionCompletada({
        visitada,
        tieneDesafio: estacion.tiene_desafio,
        desafioRespondido: respondidas.has(estacion.id_estacion),
      }),
    };
  });
}

/** Estado de cada estacion para el mapa (CP-05). Lectura consistente en una transaccion. */
export function estadoEstaciones(
  db: BaseDatos,
  sesion: { uuid_sesion: string; id_version: number },
): Promise<EstadoEstacion[]> {
  return db.transaccion((tx) => estadoEstacionesCon(tx, sesion.uuid_sesion, sesion.id_version));
}

/** Avance del pasaporte (HU09, HU11). Lectura consistente en una transaccion. */
export function avanceSesion(
  db: BaseDatos,
  sesion: { uuid_sesion: string; id_version: number },
): Promise<AvanceSesion> {
  return db.transaccion(async (tx) => {
    const conteos = await conteosProgreso(tx, sesion.uuid_sesion, sesion.id_version);
    const estados = await estadoEstacionesCon(tx, sesion.uuid_sesion, sesion.id_version);
    const insignias = await insigniasObtenidas(tx, sesion.uuid_sesion);
    return {
      totalEstaciones: conteos.totalEstaciones,
      visitadas: conteos.estacionesVisitadas,
      completadas: estados.filter((estado) => estado.completada).length,
      porcentaje: porcentajeAvance(conteos.estacionesVisitadas, conteos.totalEstaciones),
      especiesDescubiertas: conteos.especiesDescubiertas,
      desafiosRespondidos: conteos.desafiosRespondidos,
      insignias,
    };
  });
}
