// Funciones puras de la sincronizacion: token, espera creciente y configuracion.
import { randomBytes } from 'node:crypto';

import { normalizarUrlBase, normalizarVersionApp } from './configuracion';
import { ESPERA_MAXIMA_MS, esperaReintento } from './espera';
import {
  claveToken,
  codificarBase64Url,
  crearAlmacenTokensMemoria,
  esTokenValido,
  generarToken,
  obtenerOCrearToken,
} from './token';

const UUID = '3b241101-e2bb-4255-8caf-4136c566a962';

describe('token (05_api.md C6)', () => {
  it('base64url sin relleno igual a la de Node para cualquier largo', () => {
    for (let largo = 0; largo <= 40; largo += 1) {
      const bytes = new Uint8Array(randomBytes(largo));
      expect(codificarBase64Url(bytes)).toBe(Buffer.from(bytes).toString('base64url'));
    }
  });

  it('32 bytes → 43 caracteres base64url canonicos', () => {
    for (let i = 0; i < 50; i += 1) {
      const token = generarToken((n) => new Uint8Array(randomBytes(n)));
      expect(token).toHaveLength(43);
      expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(esTokenValido(token)).toBe(true);
      expect(Buffer.from(token, 'base64url')).toHaveLength(32);
    }
    expect(generarToken((n) => new Uint8Array(n))).toBe('A'.repeat(43));
    expect(generarToken((n) => new Uint8Array(n).fill(255))).toBe(`${'_'.repeat(42)}8`);
  });

  it('pide exactamente 32 bytes y falla si el generador entrega otro largo', () => {
    const pedidos: number[] = [];
    generarToken((n) => {
      pedidos.push(n);
      return new Uint8Array(n);
    });
    expect(pedidos).toEqual([32]);
    expect(() => generarToken(() => new Uint8Array(16))).toThrow(/32 bytes/);
  });

  it('esTokenValido rechaza largos, alfabetos y formas no canonicas', () => {
    expect(esTokenValido('A'.repeat(42))).toBe(false);
    expect(esTokenValido('A'.repeat(44))).toBe(false);
    expect(esTokenValido(`${'A'.repeat(42)}+`)).toBe(false);
    expect(esTokenValido(`${'A'.repeat(42)}B`)).toBe(false); // bits sobrantes != 0
    expect(esTokenValido(null)).toBe(false);
  });

  it('clave del almacen: prefijo + uuid, solo [A-Za-z0-9._-]; exige UUID v4', () => {
    expect(claveToken(UUID)).toBe(`pasaporte.token.${UUID}`);
    expect(claveToken(UUID.toUpperCase())).toBe(`pasaporte.token.${UUID}`);
    expect(claveToken(UUID)).toMatch(/^[A-Za-z0-9._-]+$/);
    expect(() => claveToken('../otra')).toThrow(/UUID v4/);
  });

  it('obtenerOCrearToken genera una vez por sesion y luego reutiliza', async () => {
    const almacen = crearAlmacenTokensMemoria();
    const bytes = jest.fn((n: number) => new Uint8Array(randomBytes(n)));
    const primero = await obtenerOCrearToken(almacen, UUID, bytes);
    const segundo = await obtenerOCrearToken(almacen, UUID, bytes);
    expect(segundo).toBe(primero);
    expect(bytes).toHaveBeenCalledTimes(1);
    const otra = await obtenerOCrearToken(almacen, '9b241101-e2bb-4255-8caf-4136c566a962', bytes);
    expect(otra).not.toBe(primero);
    expect(almacen.claves()).toHaveLength(2);
  });

  it('si lo guardado no es un token valido, genera uno nuevo', async () => {
    const almacen = crearAlmacenTokensMemoria();
    await almacen.guardar(claveToken(UUID), 'corrupto');
    const token = await obtenerOCrearToken(almacen, UUID, (n) => new Uint8Array(randomBytes(n)));
    expect(esTokenValido(token)).toBe(true);
    expect(await almacen.leer(claveToken(UUID))).toBe(token);
  });
});

describe('esperaReintento', () => {
  it('5 s, 10 s, 20 s... hasta 5 min; 0 sin fallos', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8].map(esperaReintento)).toEqual([
      0, 5_000, 10_000, 20_000, 40_000, 80_000, 160_000, 300_000, 300_000,
    ]);
    expect(esperaReintento(1_000)).toBe(ESPERA_MAXIMA_MS);
    expect(esperaReintento(-1)).toBe(0);
    expect(esperaReintento(Number.NaN)).toBe(0);
  });
});

describe('configuracion', () => {
  it('normalizarUrlBase acepta http/https con puerto y ruta; quita la barra final', () => {
    expect(normalizarUrlBase('http://127.0.0.1:8000')).toBe('http://127.0.0.1:8000');
    expect(normalizarUrlBase(' https://pasaporte.ejemplo.cl/ ')).toBe(
      'https://pasaporte.ejemplo.cl',
    );
    expect(normalizarUrlBase('http://192.168.1.20:8000/base/')).toBe(
      'http://192.168.1.20:8000/base',
    );
  });

  it.each([
    undefined,
    null,
    '',
    'ftp://x',
    'localhost:8000',
    'http://',
    'http://x:99999',
    'http://u:p@x',
    'http://x/?q=1',
  ])('normalizarUrlBase(%p) = null (sin configurar)', (valor) => {
    expect(normalizarUrlBase(valor)).toBeNull();
  });

  it('normalizarVersionApp: 1 a 20 caracteres', () => {
    expect(normalizarVersionApp('0.1.0')).toBe('0.1.0');
    expect(normalizarVersionApp(undefined)).toBe('0.0.0');
    expect(normalizarVersionApp('x'.repeat(30))).toHaveLength(20);
  });
});
