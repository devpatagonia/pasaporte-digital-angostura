import {
  contarCompletadas,
  estacionCompletada,
  estadoSello,
  estadoVisita,
  porcentajeAvance,
} from './progreso';

describe('estadoSello (HU09)', () => {
  it.each([
    ['pendiente', false, 'pendiente'],
    ['pendiente', true, 'siguiente'],
    ['visitada', false, 'visitada'],
    ['visitada', true, 'visitada'],
    ['completada', false, 'completada'],
    ['completada', true, 'completada'],
  ] as const)('estado=%s, esSiguiente=%p -> %s', (estado, esSiguiente, esperado) => {
    expect(estadoSello(estado, esSiguiente)).toBe(esperado);
  });
});

describe('estadoVisita (RN03 con rondas, 19/12/2026)', () => {
  it.each([
    [false, false, false, 'pendiente'],
    [false, true, true, 'pendiente'],
    [true, false, false, 'completada'],
    [true, true, false, 'visitada'],
    [true, true, true, 'completada'],
  ] as const)(
    'visitada=%p, tieneDesafio=%p, rondaSuperada=%p -> %s',
    (visitada, tieneDesafio, rondaSuperada, esperado) => {
      expect(estadoVisita({ visitada, tieneDesafio, rondaSuperada })).toBe(esperado);
    },
  );
});

describe('porcentajeAvance', () => {
  it.each([
    [0, 8, 0],
    [1, 8, 13], // 12,5 -> 13
    [2, 8, 25],
    [3, 8, 38], // 37,5 -> 38
    [4, 8, 50],
    [7, 8, 88], // 87,5 -> 88
    [8, 8, 100],
    [1, 3, 33],
    [2, 3, 67],
  ])('%i de %i -> %i %%', (visitadas, total, esperado) => {
    expect(porcentajeAvance(visitadas, total)).toBe(esperado);
  });

  it('casos limite', () => {
    expect(porcentajeAvance(0, 0)).toBe(0);
    expect(porcentajeAvance(3, -1)).toBe(0);
    expect(porcentajeAvance(9, 8)).toBe(100);
    expect(porcentajeAvance(-1, 8)).toBe(0);
    expect(porcentajeAvance(Number.NaN, 8)).toBe(0);
  });
});

describe('estacionCompletada (RN03 con rondas, 19/12/2026)', () => {
  it('sin visita nunca esta completada', () => {
    expect(estacionCompletada({ visitada: false, tieneDesafio: false, rondaSuperada: false })).toBe(
      false,
    );
    expect(estacionCompletada({ visitada: false, tieneDesafio: true, rondaSuperada: true })).toBe(
      false,
    );
  });

  it('sin desafio basta la visita (estacion 8, guiada)', () => {
    expect(estacionCompletada({ visitada: true, tieneDesafio: false, rondaSuperada: false })).toBe(
      true,
    );
  });

  it('con desafio requiere una ronda superada (responder el desafio oficial ya no basta)', () => {
    expect(estacionCompletada({ visitada: true, tieneDesafio: true, rondaSuperada: false })).toBe(
      false,
    );
    expect(estacionCompletada({ visitada: true, tieneDesafio: true, rondaSuperada: true })).toBe(
      true,
    );
  });

  it('contarCompletadas', () => {
    expect(
      contarCompletadas([
        { visitada: true, tieneDesafio: true, rondaSuperada: true },
        { visitada: true, tieneDesafio: true, rondaSuperada: false },
        { visitada: true, tieneDesafio: false, rondaSuperada: false },
        { visitada: false, tieneDesafio: false, rondaSuperada: false },
      ]),
    ).toBe(2);
  });
});
