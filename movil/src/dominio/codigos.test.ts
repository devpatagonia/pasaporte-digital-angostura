import {
  LARGO_MAXIMO_ENTRADA,
  esCodigoEstacion,
  extraerCodigoDeUrl,
  formatearCodigo,
  normalizarCodigo,
} from './codigos';

describe('normalizarCodigo (RN02, ingreso manual y QR)', () => {
  it.each([
    ['EST-03', 'EST-03'],
    ['est-03', 'EST-03'],
    ['  EST-03  ', 'EST-03'],
    ['EST-3', 'EST-03'],
    ['EST 3', 'EST-03'],
    ['est3', 'EST-03'],
    ['3', 'EST-03'],
    ['03', 'EST-03'],
    ['8', 'EST-08'],
    ['12', 'EST-12'],
  ])('ingreso manual %p -> %p', (entrada, esperado) => {
    expect(normalizarCodigo(entrada)).toBe(esperado);
  });

  it.each([
    ['https://pasaporte.ejemplo.cl/e/EST-03', 'EST-03'],
    ['https://pasaporte.angostura.ejemplo.cl/e/EST-01', 'EST-01'],
    ['https://PASAPORTE.ejemplo.cl/e/est-07', 'EST-07'],
    ['https://pasaporte.ejemplo.cl/e/EST-03/', 'EST-03'],
    ['https://pasaporte.ejemplo.cl/e/EST-03?origen=qr', 'EST-03'],
    ['https://pasaporte.ejemplo.cl:8443/e/EST-08#x', 'EST-08'],
  ])('URL de QR %p -> %p (sin abrirla)', (entrada, esperado) => {
    expect(normalizarCodigo(entrada)).toBe(esperado);
  });

  it.each([
    '',
    '   ',
    '0',
    '00',
    'EST-00',
    '100',
    'EST-100',
    'EST-',
    'ABC',
    'EST-03x',
    '3.5',
    '-3',
    'http://pasaporte.ejemplo.cl/e/EST-03', // solo https
    'https://otro.ejemplo.cl/e/EST-03', // host ajeno
    'https://pasaporte.ejemplo.cl/x/EST-03', // ruta distinta
    'https://pasaporte.ejemplo.cl/e/3', // en la URL solo el formato canonico
    'https://pasaporte.ejemplo.cl/e/EST-03/extra',
    'https://pasaporte.ejemplo.cl/e/',
  ])('rechaza %p', (entrada) => {
    expect(normalizarCodigo(entrada)).toBeNull();
  });

  it('rechaza entradas demasiado largas y valores que no son texto', () => {
    const urlLarga = 'https://pasaporte.ejemplo.cl/e/EST-03?' + 'a'.repeat(LARGO_MAXIMO_ENTRADA);
    expect(normalizarCodigo(urlLarga)).toBeNull();
    expect(normalizarCodigo(3 as unknown as string)).toBeNull();
  });
});

describe('utilidades de codigo', () => {
  it('formatearCodigo', () => {
    expect(formatearCodigo(1)).toBe('EST-01');
    expect(formatearCodigo(99)).toBe('EST-99');
    expect(formatearCodigo(0)).toBeNull();
    expect(formatearCodigo(100)).toBeNull();
    expect(formatearCodigo(2.5)).toBeNull();
  });

  it('esCodigoEstacion solo acepta el formato canonico', () => {
    expect(esCodigoEstacion('EST-01')).toBe(true);
    expect(esCodigoEstacion('EST-00')).toBe(false);
    expect(esCodigoEstacion('est-01')).toBe(false);
    expect(esCodigoEstacion('EST-1')).toBe(false);
  });

  it('extraerCodigoDeUrl devuelve null si no es una URL del pasaporte', () => {
    expect(extraerCodigoDeUrl('EST-03')).toBeNull();
    expect(extraerCodigoDeUrl('https://pasaporte.ejemplo.cl/e/EST-03')).toBe('EST-03');
  });
});
