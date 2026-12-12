import {
  formatearMarcadorRnf02,
  medicionRnf02Habilitada,
  normalizarEtiquetaSerieRnf02,
} from './medicionRnf02';

describe('medicionRnf02', () => {
  it('habilita el marcador en __DEV__ y en producción solo con EXPO_PUBLIC_MEDIR_RNF02="1"', () => {
    expect(medicionRnf02Habilitada(true, undefined)).toBe(true);
    expect(medicionRnf02Habilitada(true, '0')).toBe(true);
    expect(medicionRnf02Habilitada(false, '1')).toBe(true);

    expect(medicionRnf02Habilitada(false, undefined)).toBe(false);
    expect(medicionRnf02Habilitada(false, '')).toBe(false);
    expect(medicionRnf02Habilitada(false, '0')).toBe(false);
    expect(medicionRnf02Habilitada(false, 'true')).toBe(false);
  });

  it('normaliza la etiqueta de serie y descarta valores inseguros o vacíos', () => {
    expect(normalizarEtiquetaSerieRnf02('aceptacion')).toBe('aceptacion');
    expect(normalizarEtiquetaSerieRnf02('  arranque_frio-1  ')).toBe('arranque_frio-1');
    expect(normalizarEtiquetaSerieRnf02(undefined)).toBeNull();
    expect(normalizarEtiquetaSerieRnf02('')).toBeNull();
    expect(normalizarEtiquetaSerieRnf02('   ')).toBeNull();
    expect(normalizarEtiquetaSerieRnf02('serie con espacios')).toBeNull();
    expect(normalizarEtiquetaSerieRnf02('serie,inyeccion')).toBeNull();
    expect(normalizarEtiquetaSerieRnf02('a'.repeat(33))).toBeNull();
  });

  it('formatea solo código de estación, milisegundos y etiqueta de serie opcional', () => {
    expect(formatearMarcadorRnf02('EST-01', 124.6)).toBe('[RNF02] EST-01: 125 ms');
    expect(formatearMarcadorRnf02('EST-03', 88, 'aceptacion')).toBe(
      '[RNF02] EST-03: 88 ms serie=aceptacion',
    );
    expect(formatearMarcadorRnf02('EST-08', -5, null)).toBe('[RNF02] EST-08: 0 ms');
  });
});
