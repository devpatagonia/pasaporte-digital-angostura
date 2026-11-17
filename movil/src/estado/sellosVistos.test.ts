import { registrarSelloNuevo, reiniciarSellosVistos, sellosPorEstampar } from './sellosVistos';

describe('sellos vistos (estampado una sola vez)', () => {
  beforeEach(() => reiniciarSellosVistos());

  it('al abrir la app no se estampa nada: la primera vista registra lo que ya había', () => {
    expect(sellosPorEstampar('s1', ['EST-01', 'EST-02'])).toEqual([]);
    expect(sellosPorEstampar('s1', ['EST-01', 'EST-02'])).toEqual([]);
  });

  it('un sello que aparece después de la última vista se estampa una sola vez', () => {
    sellosPorEstampar('s1', ['EST-01']);
    expect(sellosPorEstampar('s1', ['EST-01', 'EST-04'])).toEqual(['EST-04']);
    expect(sellosPorEstampar('s1', ['EST-01', 'EST-04'])).toEqual([]);
  });

  it('un sello obtenido en esta ejecución antes de la primera vista sí se estampa', () => {
    registrarSelloNuevo('EST-03');
    expect(sellosPorEstampar('s1', ['EST-01', 'EST-03'])).toEqual(['EST-03']);
    expect(sellosPorEstampar('s1', ['EST-01', 'EST-03'])).toEqual([]);
  });

  it('con otra sesión vuelve a empezar (los sellos de la sesión anterior no cuentan)', () => {
    sellosPorEstampar('s1', ['EST-01', 'EST-02']);
    expect(sellosPorEstampar('s2', ['EST-01'])).toEqual([]);
    expect(sellosPorEstampar('s2', ['EST-01', 'EST-02'])).toEqual(['EST-02']);
  });

  it('reiniciar deja el estado de una app recién abierta', () => {
    sellosPorEstampar('s1', ['EST-01']);
    registrarSelloNuevo('EST-05');
    reiniciarSellosVistos();
    expect(sellosPorEstampar('s1', ['EST-01', 'EST-05'])).toEqual([]);
  });
});
