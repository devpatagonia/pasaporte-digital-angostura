// contenido/banco_preguntas.json (generado por `npm run banco:cargar` desde banco_preguntas.csv): el
// banco que empaqueta la app para el quiz de práctica.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import {
  DIFICULTADES,
  LARGO_MAXIMO_PISTA,
  pistaDesafio,
  preguntasDisponibles,
  validarBanco,
  type BancoPreguntas,
} from './quiz';

const raiz = resolve(__dirname, '../../..');
const leer = (ruta: string) => readFileSync(resolve(raiz, ruta), 'utf8');

describe('banco_preguntas.json', () => {
  const crudo = leer('contenido/banco_preguntas.json');
  const banco = JSON.parse(crudo) as BancoPreguntas;
  const contenido = JSON.parse(leer('contenido/contenido_real.json')) as {
    estaciones: {
      codigo: string;
      autoguiada: boolean;
      desafio: { opciones: { texto: string; es_correcta: boolean }[] } | null;
    }[];
  };
  const normal = (texto: string) => texto.trim().toLocaleLowerCase('es');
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

  describe('pistas (comodín «Pista del guía»)', () => {
    it('cada pregunta tiene pista de hasta 120 caracteres, sin la respuesta ni «prueba»', () => {
      for (const p of banco.preguntas) {
        const correcta = p.opciones.find((o) => o.es_correcta)!.texto;
        expect({ codigo: p.codigo, vacia: p.pista.trim() === '' }).toEqual({
          codigo: p.codigo,
          vacia: false,
        });
        expect(p.pista.length).toBeLessThanOrEqual(LARGO_MAXIMO_PISTA);
        expect(normal(p.pista)).not.toContain(normal(correcta));
        expect(p.pista).not.toMatch(/prueba/i);
      }
    });

    it('las 7 estaciones autoguiadas tienen pista de desafío válida y EST-08 no', () => {
      const autoguiadas = contenido.estaciones.filter((e) => e.autoguiada && e.desafio);
      expect(autoguiadas).toHaveLength(7);
      for (const estacion of autoguiadas) {
        const pista = banco.pistas_desafio?.[estacion.codigo] ?? '';
        const correcta = estacion.desafio!.opciones.find((o) => o.es_correcta)!.texto;
        expect(pista.trim().length).toBeGreaterThan(0);
        expect(pista.length).toBeLessThanOrEqual(LARGO_MAXIMO_PISTA);
        expect(normal(pista)).not.toContain(normal(correcta));
        expect(pista).not.toMatch(/prueba/i);
        expect(pistaDesafio(estacion.codigo)).toBe(pista);
      }
      expect(pistaDesafio('EST-08')).toBeNull();
    });
  });
});
