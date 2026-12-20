// Preguntas del banco falladas por la sesion (Fase B del juego, 19/12/2026; migracion 013).
//
// Cada ronda (registrarRonda) y cada Gran Travesia (registrarGranTravesia) entrega los codigos PRG-NNN
// del banco que se fallaron en ella; aqui se suma 1 a `veces` por codigo, en la MISMA transaccion que
// guarda la ronda. Solo local: no genera evento. Sin datos personales (RNF09).
import type { Ejecutor } from './baseDatos';

/** Mismo formato que el banco (src/dominio/quiz.ts) y que el CHECK de pregunta_fallada. */
export const PATRON_CODIGO_PREGUNTA = /^PRG-\d{3}$/;

/**
 * Normaliza la lista de falladas de una ronda: quita repetidos (una pregunta fallada dos veces en la
 * misma ronda, p. ej. en su repaso, cuenta una vez) y conserva el orden. Devuelve null si la entrada no
 * es una lista de codigos PRG-NNN (p. ej. el codigo 'DESAFIO' del desafio oficial): la ronda es invalida.
 */
export function normalizarFalladas(falladas: unknown): string[] | null {
  if (!Array.isArray(falladas)) return null;
  const unicas: string[] = [];
  for (const codigo of falladas) {
    if (typeof codigo !== 'string' || !PATRON_CODIGO_PREGUNTA.test(codigo)) return null;
    if (!unicas.includes(codigo)) unicas.push(codigo);
  }
  return unicas;
}

/** Suma 1 a `veces` de cada codigo (UPSERT). Llamar con el `tx` de la ronda. */
export async function sumarFalladas(
  tx: Ejecutor,
  uuidSesion: string,
  codigos: readonly string[],
): Promise<void> {
  for (const codigo of codigos) {
    await tx.ejecutar(
      `INSERT INTO pregunta_fallada (uuid_sesion, codigo, veces) VALUES (?, ?, 1)
       ON CONFLICT (uuid_sesion, codigo) DO UPDATE SET veces = veces + 1`,
      [uuidSesion, codigo],
    );
  }
}

/** Veces que la sesion fallo cada pregunta del banco (codigo -> veces >= 1). Solo lee. */
export async function preguntasFalladas(
  ejecutor: Ejecutor,
  uuidSesion: string,
): Promise<Map<string, number>> {
  const filas = await ejecutor.consultar<{ codigo: string; veces: number }>(
    'SELECT codigo, veces FROM pregunta_fallada WHERE uuid_sesion = ? ORDER BY codigo',
    [uuidSesion],
  );
  return new Map(filas.map((fila) => [fila.codigo, fila.veces]));
}
