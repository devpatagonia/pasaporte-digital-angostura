// Punto de entrada de la app a la base local: abre, migra y carga el contenido de prueba (HU02).
// Se llama una vez al iniciar; devuelve la base lista para los repositorios.
import contenidoPrueba from '../../../assets/contenido/contenido_prueba.json';
import type { BaseDatos } from '../baseDatos';
import { cargarContenido, type ResultadoCarga } from '../cargaContenido';
import { prepararBaseDatos } from '../migraciones/aplicarMigraciones';
import { abrirConexionExpo } from './conexionExpo';
import { dependenciasExpo } from './dependenciasExpo';

let preparada: Promise<{ db: BaseDatos; carga: ResultadoCarga }> | null = null;

/** Idempotente: llamadas repetidas comparten la misma conexion. */
export function prepararDatosLocales(): Promise<{ db: BaseDatos; carga: ResultadoCarga }> {
  if (preparada === null) {
    preparada = (async () => {
      const db = await prepararBaseDatos(await abrirConexionExpo());
      const carga = await cargarContenido(db, contenidoPrueba, dependenciasExpo);
      return { db, carga };
    })();
    // Si falla, se permite reintentar en la siguiente llamada.
    preparada.catch(() => {
      preparada = null;
    });
  }
  return preparada;
}
