import {
  condicionInsignia,
  cumpleRegla,
  esTipoRegla,
  insigniasPorOtorgar,
  progresoRegla,
  type ConteosProgreso,
  type ReglaInsignia,
} from './insignias';

const REGLAS: ReglaInsignia[] = [
  { id_insignia: 1, tipo_regla: 'estaciones_visitadas', umbral: 3 },
  { id_insignia: 2, tipo_regla: 'especies_descubiertas', umbral: 6 },
  { id_insignia: 3, tipo_regla: 'desafios_respondidos', umbral: 4 },
  { id_insignia: 4, tipo_regla: 'recorrido_completo', umbral: 8 },
];

const conteos = (parcial: Partial<ConteosProgreso>): ConteosProgreso => ({
  estacionesVisitadas: 0,
  totalEstaciones: 8,
  especiesDescubiertas: 0,
  desafiosRespondidos: 0,
  rondasSuperadas: 0,
  plumasObtenidas: 0,
  ...parcial,
});

describe('reglas de insignias (RN07)', () => {
  it('estaciones_visitadas se cumple al llegar al umbral', () => {
    expect(cumpleRegla(REGLAS[0], conteos({ estacionesVisitadas: 2 }))).toBe(false);
    expect(cumpleRegla(REGLAS[0], conteos({ estacionesVisitadas: 3 }))).toBe(true);
  });

  it('especies_descubiertas', () => {
    expect(cumpleRegla(REGLAS[1], conteos({ especiesDescubiertas: 5 }))).toBe(false);
    expect(cumpleRegla(REGLAS[1], conteos({ especiesDescubiertas: 6 }))).toBe(true);
  });

  it('desafios_respondidos', () => {
    expect(cumpleRegla(REGLAS[2], conteos({ desafiosRespondidos: 3 }))).toBe(false);
    expect(cumpleRegla(REGLAS[2], conteos({ desafiosRespondidos: 4 }))).toBe(true);
  });

  it('recorrido_completo exige todas las estaciones de la version', () => {
    expect(cumpleRegla(REGLAS[3], conteos({ estacionesVisitadas: 7 }))).toBe(false);
    expect(cumpleRegla(REGLAS[3], conteos({ estacionesVisitadas: 8 }))).toBe(true);
    // Sin estaciones no hay recorrido que completar.
    expect(cumpleRegla(REGLAS[3], conteos({ estacionesVisitadas: 0, totalEstaciones: 0 }))).toBe(
      false,
    );
  });

  it('progresoRegla informa avance acotado a la meta', () => {
    expect(progresoRegla(REGLAS[0], conteos({ estacionesVisitadas: 5 }))).toEqual({
      actual: 3,
      meta: 3,
      cumplida: true,
    });
    expect(progresoRegla(REGLAS[3], conteos({ estacionesVisitadas: 2 }))).toEqual({
      actual: 2,
      meta: 8,
      cumplida: false,
    });
  });

  it('insigniasPorOtorgar excluye las ya obtenidas y ordena por id', () => {
    const c = conteos({ estacionesVisitadas: 3, especiesDescubiertas: 6 });
    expect(insigniasPorOtorgar(REGLAS, c, []).map((r) => r.id_insignia)).toEqual([1, 2]);
    expect(insigniasPorOtorgar(REGLAS, c, [1]).map((r) => r.id_insignia)).toEqual([2]);
    expect(insigniasPorOtorgar(REGLAS, c, new Set([1, 2]))).toEqual([]);
    expect(insigniasPorOtorgar([...REGLAS].reverse(), c, []).map((r) => r.id_insignia)).toEqual([
      1, 2,
    ]);
  });

  it('condicionInsignia: texto por tipo de regla, en plural', () => {
    expect(REGLAS.map(condicionInsignia)).toEqual([
      'Visita 3 estaciones',
      'Descubre 6 especies',
      'Responde 4 desafíos',
      'Completa el recorrido: visita las 8 estaciones',
    ]);
  });

  it('condicionInsignia: singular con umbral 1', () => {
    expect(condicionInsignia({ tipo_regla: 'estaciones_visitadas', umbral: 1 })).toBe(
      'Visita 1 estación',
    );
    expect(condicionInsignia({ tipo_regla: 'especies_descubiertas', umbral: 1 })).toBe(
      'Descubre 1 especie',
    );
    expect(condicionInsignia({ tipo_regla: 'desafios_respondidos', umbral: 1 })).toBe(
      'Responde 1 desafío',
    );
    expect(condicionInsignia({ tipo_regla: 'recorrido_completo', umbral: 1 })).toBe(
      'Completa el recorrido: visita su estación',
    );
  });

  describe('tipos de la version 104: rondas_superadas y plumas_obtenidas', () => {
    const rondas: ReglaInsignia = { id_insignia: 11, tipo_regla: 'rondas_superadas', umbral: 4 };
    const plumas: ReglaInsignia = { id_insignia: 14, tipo_regla: 'plumas_obtenidas', umbral: 10 };

    it('rondas_superadas cuenta estaciones con ronda superada y no mira otros conteos', () => {
      expect(cumpleRegla(rondas, conteos({ rondasSuperadas: 3, plumasObtenidas: 9 }))).toBe(false);
      expect(cumpleRegla(rondas, conteos({ rondasSuperadas: 4 }))).toBe(true);
      expect(cumpleRegla(rondas, conteos({ estacionesVisitadas: 8, desafiosRespondidos: 7 }))).toBe(
        false,
      );
      expect(progresoRegla(rondas, conteos({ rondasSuperadas: 6 }))).toEqual({
        actual: 4,
        meta: 4,
        cumplida: true,
      });
    });

    it('plumas_obtenidas compara la suma de mejores plumas con el umbral', () => {
      expect(cumpleRegla(plumas, conteos({ plumasObtenidas: 9, rondasSuperadas: 7 }))).toBe(false);
      expect(cumpleRegla(plumas, conteos({ plumasObtenidas: 10 }))).toBe(true);
      expect(progresoRegla(plumas, conteos({ plumasObtenidas: 7 }))).toEqual({
        actual: 7,
        meta: 10,
        cumplida: false,
      });
    });

    it('insigniasPorOtorgar las incluye y respeta las ya obtenidas', () => {
      const c = conteos({ rondasSuperadas: 4, plumasObtenidas: 10 });
      expect(insigniasPorOtorgar([plumas, rondas], c, []).map((r) => r.id_insignia)).toEqual([
        11, 14,
      ]);
      expect(insigniasPorOtorgar([plumas, rondas], c, [11, 14])).toEqual([]);
    });

    it('condicionInsignia en singular y plural', () => {
      expect(condicionInsignia({ tipo_regla: 'rondas_superadas', umbral: 1 })).toBe(
        'Supera la ronda de 1 estación',
      );
      expect(condicionInsignia(rondas)).toBe('Supera las rondas de 4 estaciones');
      expect(condicionInsignia({ tipo_regla: 'plumas_obtenidas', umbral: 1 })).toBe(
        'Reúne 1 pluma',
      );
      expect(condicionInsignia(plumas)).toBe('Reúne 10 plumas');
    });
  });

  it('esTipoRegla', () => {
    expect(esTipoRegla('rondas_superadas')).toBe(true);
    expect(esTipoRegla('plumas_obtenidas')).toBe(true);
    expect(esTipoRegla('recorrido_completo')).toBe(true);
    expect(esTipoRegla('ranking')).toBe(false);
    expect(esTipoRegla(3)).toBe(false);
  });
});
