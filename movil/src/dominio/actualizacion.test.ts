// Logica pura de la actualizacion de contenido (sin red ni SQLite).
import {
  bytesUtf8,
  clavePaquete,
  debeConsultar,
  INTERVALO_CONSULTA_MS,
  interpretarVersionPublicada,
  numeroDeclarado,
  TAMANO_MAXIMO_PAQUETE,
} from './actualizacion';

const HEX = 'a'.repeat(64);

describe('interpretarVersionPublicada', () => {
  it('acepta el contrato y normaliza la huella a minusculas', () => {
    expect(interpretarVersionPublicada({ numero: 4, tamano_bytes: 120, sha256: HEX })).toEqual({
      numero: 4,
      tamano_bytes: 120,
      sha256: HEX,
    });
    expect(
      interpretarVersionPublicada({ numero: 4, tamano_bytes: 1, sha256: 'ABCDEF'.padEnd(64, '0') }),
    ).toMatchObject({ sha256: 'abcdef'.padEnd(64, '0') });
  });

  it.each([
    null,
    'texto',
    [],
    {},
    { numero: 0, tamano_bytes: 1, sha256: HEX },
    { numero: 1.5, tamano_bytes: 1, sha256: HEX },
    { numero: '4', tamano_bytes: 1, sha256: HEX },
    { numero: 4, tamano_bytes: 0, sha256: HEX },
    { numero: 4, tamano_bytes: -3, sha256: HEX },
    { numero: 4, tamano_bytes: 1, sha256: 'a'.repeat(63) },
    { numero: 4, tamano_bytes: 1, sha256: 'g'.repeat(64) },
    { numero: 4, tamano_bytes: 1 },
  ])('rechaza %p', (cuerpo) => {
    expect(interpretarVersionPublicada(cuerpo)).toBeNull();
  });
});

describe('bytesUtf8', () => {
  it.each([
    '',
    'EST-03',
    'Ñandú, coigüe y pehuén',
    '€ 3 ° — “citas”',
    'emoji \u{1F33F}\u{1F985} y más',
    '\u0000\u007f\u0080߿ࠀ￿',
  ])('coincide con Buffer.byteLength para %p', (texto) => {
    expect(bytesUtf8(texto)).toBe(Buffer.byteLength(texto, 'utf8'));
  });

  it('un caracter fuera del plano basico (par sustituto) cuenta 4 bytes', () => {
    // Valor fijo, no comparado con Buffer: si el caracter dejara de ser de 4 bytes, falla.
    expect(bytesUtf8('\u{1F33F}')).toBe(4);
    expect(bytesUtf8('\u{1F985}')).toBe(4);
    expect(bytesUtf8('emoji \u{1F33F}\u{1F985} y más')).toBe(21);
  });

  it('un sustituto suelto cuenta 3 bytes (como U+FFFD)', () => {
    expect(bytesUtf8('\ud83c')).toBe(3);
    expect(bytesUtf8('\ud83cx')).toBe(4);
    expect(bytesUtf8('\udf3f')).toBe(3);
    expect(bytesUtf8('\ud83c')).toBe(Buffer.byteLength('\ud83c', 'utf8'));
  });
});

describe('debeConsultar', () => {
  const T = '2026-11-21T10:00:00.000Z';
  const mas = (ms: number) => new Date(Date.parse(T) + ms).toISOString();

  it('sin consulta previa o con una hora ilegible: consulta', () => {
    expect(debeConsultar(null, T)).toBe(true);
    expect(debeConsultar('ayer', T)).toBe(true);
    expect(debeConsultar(T, 'no es fecha')).toBe(true);
  });

  it('respeta el intervalo de 1 hora (por omision)', () => {
    expect(INTERVALO_CONSULTA_MS).toBe(3_600_000);
    expect(debeConsultar(T, T)).toBe(false);
    expect(debeConsultar(T, mas(INTERVALO_CONSULTA_MS - 1))).toBe(false);
    expect(debeConsultar(T, mas(INTERVALO_CONSULTA_MS))).toBe(true);
  });

  it('acepta otro intervalo', () => {
    expect(debeConsultar(T, mas(1000), 1000)).toBe(true);
    expect(debeConsultar(T, mas(999), 1000)).toBe(false);
  });

  it('si el reloj retrocedio, consulta', () => {
    expect(debeConsultar(T, mas(-1))).toBe(true);
  });
});

describe('numeroDeclarado y clavePaquete', () => {
  it('lee version.numero si es entero', () => {
    expect(numeroDeclarado({ version: { numero: 7 } })).toBe(7);
    expect(numeroDeclarado({ version: { numero: '7' } })).toBeNull();
    expect(numeroDeclarado({ version: null })).toBeNull();
    expect(numeroDeclarado({})).toBeNull();
    expect(numeroDeclarado(null)).toBeNull();
  });

  it('clave = numero:sha256', () => {
    expect(clavePaquete({ numero: 4, sha256: HEX })).toBe(`4:${HEX}`);
  });

  it('tamano maximo 80 MB (RNF12)', () => {
    expect(TAMANO_MAXIMO_PAQUETE).toBe(80 * 1024 * 1024);
  });
});
