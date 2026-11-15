// Camino unico del visitante hacia una estacion (HU04): QR y codigo escrito a mano comparten esta funcion.
// parser -> registrarVisita (visita + evento en una transaccion) -> aviso para la estacion y marca de tiempo
// de RNF02. La navegacion la decide cada pantalla.
import type { BaseDatos } from '@/datos/baseDatos';
import type { Dependencias } from '@/datos/dependencias';
import { registrarVisita } from '@/datos/repoVisitas';
import type { MetodoVisita } from '@/dominio/eventos';

import { guardarAviso, marcarLectura } from './avisosEstacion';
import { registrarSelloNuevo } from './sellosVistos';

export const MENSAJE_CODIGO_INVALIDO = 'Ese código no corresponde a una estación del recorrido';
export const MENSAJE_FALLO_VISITA = 'No pudimos registrar la visita. Intenta de nuevo.';

export type ResultadoApertura =
  /** El código no es de una estación de la versión de la sesión: no se registró nada (CP-03). */
  | { tipo: 'invalido' }
  /** Visita nueva o ya visitada: la estación se puede abrir. */
  | { tipo: 'abierta'; codigo: string };

/** Lanza si falla el almacenamiento (la pantalla muestra MENSAJE_FALLO_VISITA). */
export async function abrirEstacionPorCodigo(
  db: BaseDatos,
  dependencias: Dependencias,
  entrada: string,
  metodo: MetodoVisita,
): Promise<ResultadoApertura> {
  const inicio = Date.now();
  const resultado = await registrarVisita(db, { entrada, metodo }, dependencias);
  if (resultado.estado === 'codigo_invalido') return { tipo: 'invalido' };
  const codigo = resultado.estacion.codigo;
  if (resultado.estado === 'registrada') {
    guardarAviso(codigo, {
      sello: true,
      insignias: resultado.insigniasNuevas.map((insignia) => insignia.nombre),
    });
    // El Pasaporte estampa este sello la proxima vez que se muestre (solo memoria, no datos).
    registrarSelloNuevo(codigo);
  }
  marcarLectura(codigo, inicio);
  return { tipo: 'abierta', codigo };
}
