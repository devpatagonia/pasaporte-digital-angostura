// contenido/banco_preguntas.json (generado por `npm run banco:cargar` desde banco_preguntas.csv): el
// banco que empaqueta la app para el quiz de práctica.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { DIFICULTADES, preguntasDisponibles, validarBanco, type BancoPreguntas } from './quiz';

const raiz = resolve(__dirname, '../../..');
const leer = (ruta: string) => readFileSync(resolve(raiz, ruta), 'utf8');

describe('banco_preguntas.json', () => {
  const crudo = leer('contenido/banco_preguntas.json');
  const banco = JSON.parse(crudo) as BancoPreguntas;
  const contenido = JSON.parse(leer('contenido/contenido_real.json')) as {
    estaciones: { codigo: string }[];
  };
  const codigos = contenido.estaciones.map((e) => e.codigo);

  it('la copia de la app es idéntica byte a byte', () => {
    expect(leer('movil/assets/contenido/banco_preguntas.json')).toBe(crudo);
  });

  it('cumple las validaciones del quiz con las estaciones del contenido real', () => {
    const resultado = validarBanco(banco, codigos);
    expect(resultado.valido ? [] : resultado.errores).toEqual([]);
  });

  it('EST-01 a EST-07 tienen al menos 8 preguntas por dificultad y EST-08 al menos 5', () => {
    for (const codigo of codigos) {
      const minimo = codigo === 'EST-08' ? 5 : 8;
      for (const dificultad of DIFICULTADES) {
        expect(preguntasDisponibles(banco, codigo, dificultad).length).toBeGreaterThanOrEqual(
          minimo,
        );
      }
    }
  });

  it('suma 183 preguntas (24 por estación autoguiada y 15 en EST-08)', () => {
    expect(banco.preguntas).toHaveLength(183);
  });

  it('cada pregunta cita su fuente y no lleva la marca [PRUEBA]', () => {
    expect(banco.preguntas.every((p) => p.fuente.trim().length > 0)).toBe(true);
    expect(crudo).not.toContain('[PRUEBA]');
  });

  it('tiene tantas preguntas como filas de datos el CSV', () => {
    const filas = leer('contenido/banco_preguntas.csv')
      .split('\n')
      .filter((linea) => /^PRG-\d{3};/.test(linea));
    expect(banco.preguntas).toHaveLength(filas.length);
  });
});
