// Punto de entrada de la app a la base local: abre, migra y carga el contenido de prueba (HU02).
// Se llama una vez al iniciar; devuelve la base lista para los repositorios. La logica (cierre
// ante fallos, contenido invalido como error, memoizacion) esta en ../prepararDatos.ts.
import contenidoPrueba from '../../../assets/contenido/contenido_prueba.json';
import { crearPreparador, type DatosPreparados } from '../prepararDatos';
import { abrirConexionExpo } from './conexionExpo';
import { dependenciasExpo } from './dependenciasExpo';

const preparador = crearPreparador({
  abrirConexion: () => abrirConexionExpo(),
  contenido: contenidoPrueba,
  dependencias: dependenciasExpo,
});

/**
 * Idempotente: llamadas repetidas comparten la misma conexion. Lanza ErrorDatos
 * 'contenido_invalido' si el JSON empaquetado no pasa la validacion; tras un fallo la
 * conexion queda cerrada y la siguiente llamada reintenta desde cero.
 */
export function prepararDatosLocales(): Promise<DatosPreparados> {
  return preparador();
}
