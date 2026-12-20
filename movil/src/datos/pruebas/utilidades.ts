// Utilidades compartidas por las pruebas de src/datos (no las usa la app).
import { randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import type { BaseDatos } from '../baseDatos';
import type { Dependencias } from '../dependencias';
import { prepararBaseDatos } from '../migraciones/aplicarMigraciones';
import { registrarRonda, type EntradaRonda, type ResultadoRonda } from '../repoRondas';
import { abrirConexionNode } from './conexionNode';

/**
 * Contenido de prueba v3 (contenido/contenido_prueba.json, todo [PRUEBA]). La app ya no lo
 * empaqueta: es solo el insumo de Jest, pytest y los guiones e2e.
 */
export function leerContenidoPrueba(): Record<string, unknown> {
  const ruta = resolve(__dirname, '../../../../contenido/contenido_prueba.json');
  return JSON.parse(readFileSync(ruta, 'utf8')) as Record<string, unknown>;
}

/** Contenido real que empaqueta la app (copia de contenido/contenido_real.json en assets/). */
export function leerContenidoReal(): Record<string, unknown> {
  const ruta = resolve(__dirname, '../../../assets/contenido/contenido_real.json');
  return JSON.parse(readFileSync(ruta, 'utf8')) as Record<string, unknown>;
}

/** UUID v4 de node:crypto (expo-crypto no corre en Node) y un reloj que avanza 1 s por llamada. */
export function dependenciasDePrueba(
  inicio = Date.parse('2026-11-02T10:00:00.000Z'),
): Dependencias {
  let instante = inicio;
  return {
    generarUuid: () => randomUUID(),
    ahora: () => {
      const valor = new Date(instante).toISOString();
      instante += 1000;
      return valor;
    },
  };
}

/** Control mutable del fallo simulado: se asigna un patron y la siguiente escritura que calce falla. */
export interface ControlFallo {
  patron: RegExp | null;
}

export interface BaseDePrueba {
  db: BaseDatos;
  ruta: string;
  fallo: ControlFallo;
  /** Abre otra conexion al mismo archivo (simula reabrir la app). */
  reabrir: () => Promise<BaseDatos>;
  limpiar: () => Promise<void>;
}

/** Base en un archivo temporal (no en memoria), para poder cerrarla y reabrirla (CP-09). */
export async function crearBaseDePrueba(): Promise<BaseDePrueba> {
  const carpeta = mkdtempSync(join(tmpdir(), 'pasaporte-'));
  const ruta = join(carpeta, 'pasaporte.db');
  const fallo: ControlFallo = { patron: null };
  const abiertas: BaseDatos[] = [];

  const abrir = async (): Promise<BaseDatos> => {
    const conexion = abrirConexionNode(ruta, {
      fallarSi: (sql) => fallo.patron !== null && fallo.patron.test(sql),
    });
    const db = await prepararBaseDatos(conexion);
    abiertas.push(db);
    return db;
  };

  const db = await abrir();
  return {
    db,
    ruta,
    fallo,
    reabrir: abrir,
    limpiar: async () => {
      for (const base of abiertas) {
        await base.cerrar().catch(() => undefined);
      }
      rmSync(carpeta, { recursive: true, force: true });
    },
  };
}

/**
 * Registra una ronda SUPERADA de la estacion (por omision: explorador, 5 preguntas, 4 aciertos,
 * 1 error, 2 gotas, 2 plumas, mejor racha 3, sin falladas). Desde el 19/12/2026 es lo que completa
 * una estacion con desafio.
 */
export function superarRonda(
  db: BaseDatos,
  codigo_estacion: string,
  dependencias: Dependencias,
  cambios: Partial<EntradaRonda> = {},
): Promise<ResultadoRonda> {
  return registrarRonda(
    db,
    {
      codigo_estacion,
      modo: 'explorador',
      cantidad: 5,
      aciertos: 4,
      errores: 1,
      gotas_restantes: 2,
      plumas: 2,
      superada: true,
      mejor_racha: 3,
      falladas: [],
      ...cambios,
    },
    dependencias,
  );
}
