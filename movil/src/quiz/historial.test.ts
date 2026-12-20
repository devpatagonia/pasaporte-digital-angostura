import type { PreguntaBanco } from '@/dominio/quiz';
import {
  preguntasVistas,
  recientesParaQuiz,
  registrarPreguntasVistas,
  reiniciarHistorialQuiz,
} from './historial';

const pregunta = (n: number): PreguntaBanco => ({
  codigo: `PRG-${String(n).padStart(3, '0')}`,
  estacion: 'EST-01',
  dificultad: 'facil',
  enunciado: `[PRUEBA] ${n}`,
  opciones: [
    { texto: 'a', es_correcta: true },
    { texto: 'b', es_correcta: false },
    { texto: 'c', es_correcta: false },
  ],
  retroalimentacion: '[PRUEBA]',
  fuente: '[PRUEBA]',
  pista: '[PRUEBA]',
});
const veinte = Array.from({ length: 20 }, (_, i) => pregunta(i + 1));
const codigos = (desde: number, hasta: number) =>
  veinte.slice(desde - 1, hasta).map((p) => p.codigo);

describe('historial del quiz (en memoria)', () => {
  beforeEach(reiniciarHistorialQuiz);

  it('empieza vacío y registra los códigos en orden, sin repetir', () => {
    expect(preguntasVistas()).toEqual([]);
    registrarPreguntasVistas(codigos(1, 3));
    registrarPreguntasVistas(codigos(2, 4));
    expect(preguntasVistas()).toEqual(['PRG-001', 'PRG-002', 'PRG-003', 'PRG-004']);
  });

  it('sin historial no evita nada', () => {
    expect(recientesParaQuiz(veinte, 10).size).toBe(0);
  });

  it('evita las vistas más recientes, tantas como sobren (disponibles − cantidad)', () => {
    registrarPreguntasVistas(codigos(1, 10));
    expect([...recientesParaQuiz(veinte, 10)]).toEqual(codigos(1, 10));
    registrarPreguntasVistas(codigos(11, 20));
    // Ya se vieron todas: se evitan las 10 más recientes, así vuelven primero las más antiguas.
    expect([...recientesParaQuiz(veinte, 10)]).toEqual(codigos(11, 20));
  });

  it('si el quiz usa todas las disponibles no evita ninguna; ignora códigos de otro alcance', () => {
    registrarPreguntasVistas(['PRG-999', ...codigos(1, 5)]);
    expect(recientesParaQuiz(veinte.slice(0, 5), 5).size).toBe(0);
    expect([...recientesParaQuiz(veinte.slice(0, 8), 5)]).toEqual(codigos(3, 5));
  });
});
