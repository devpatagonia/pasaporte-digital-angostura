// Punto de entrada de la app a la base local: abre, migra y carga el contenido empaquetado (HU02).
// Se llama una vez al iniciar; devuelve la base lista para los repositorios. La logica (cierre
// ante fallos, contenido invalido como error, memoizacion, reinicio) esta en ../prepararDatos.ts.
//
// El contenido empaquetado es el real (v101, copia de contenido/contenido_real.json hecha por
// `npm run contenido:copiar`). En un telefono con una version anterior, la v101 se instala al
// abrir; una sesion abierta sigue en su version hasta cerrarse (RN01) y las nuevas toman la v101.
import * as SQLite from 'expo-sqlite';

import contenidoEmpaquetado from '../../../assets/contenido/contenido_real.json';
import { crearPreparador, type DatosPreparados } from '../prepararDatos';
import { abrirConexionExpo, NOMBRE_BASE } from './conexionExpo';
import { dependenciasExpo } from './dependenciasExpo';
import { exigirModoDesarrollo } from './modoDesarrollo';

const preparador = crearPreparador({
  abrirConexion: () => abrirConexionExpo(),
  contenido: contenidoEmpaquetado,
  dependencias: dependenciasExpo,
  // Si el JSON empaquetado es invalido o mas antiguo que lo instalado, la app abre con lo
  // instalado; en desarrollo se avisa para no ocultar un error del contenido. Mas antiguo es lo
  // normal tras descargar una version del servidor (5c): solo informativo, sin advertencia.
  alDescartar: (carga) => {
    if (!__DEV__) return;
    if (carga.motivo === 'contenido_invalido') {
      console.warn(
        `Contenido descartado (se conserva la version ${carga.numero}): ${carga.errores.join('; ')}`,
      );
    } else {
      console.info(
        `Contenido empaquetado v${carga.numero_paquete} no se carga: ya esta instalada la v${carga.numero}`,
      );
    }
  },
});

/**
 * Idempotente: llamadas repetidas comparten la misma conexion. Lanza ErrorDatos
 * 'contenido_invalido' si el JSON empaquetado no pasa la validacion; tras un fallo la
 * conexion queda cerrada y la siguiente llamada reintenta desde cero.
 */
export function prepararDatosLocales(): Promise<DatosPreparados> {
  return preparador();
}

/**
 * SOLO DESARROLLO: cierra la conexion, borra el archivo SQLite (con sus -wal/-shm) y vuelve a
 * cargar el contenido. Se pierde TODO el avance local y la cola de eventos.
 * Rechaza sin tocar nada si __DEV__ es false.
 * Mientras dura, prepararDatosLocales() devuelve esta misma promesa.
 */
export function reiniciarBase(): Promise<DatosPreparados> {
  try {
    exigirModoDesarrollo('reiniciarBase');
  } catch (error) {
    return Promise.reject(error);
  }
  return preparador.reiniciar(() => SQLite.deleteDatabaseAsync(NOMBRE_BASE));
}
