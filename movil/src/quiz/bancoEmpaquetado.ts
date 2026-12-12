// Banco de preguntas del Quiz de práctica empaquetado con la app (assets/contenido/banco_preguntas.json).
// Solo lectura y sin red: funciona sin conexión. No escribe en SQLite ni genera eventos.
import { validarBanco, type ResultadoValidacionBanco } from '@/dominio/quiz';

import bancoJson from '../../assets/contenido/banco_preguntas.json';

/**
 * Valida el banco empaquetado. Con `codigosEstacion` (las estaciones de la versión de la sesión) además
 * exige que cada pregunta pertenezca a una de ellas. Si es inválido o vacío, la pantalla muestra el error
 * «No pudimos cargar las preguntas del quiz» en vez de romperse.
 */
export function cargarBancoQuiz(codigosEstacion?: readonly string[]): ResultadoValidacionBanco {
  return validarBanco(bancoJson as unknown, codigosEstacion);
}
