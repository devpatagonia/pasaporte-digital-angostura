// La app arranca con el contenido REAL empaquetado (v100), no con el de prueba (v3).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { crearPreparador } from '../prepararDatos';
// Al cargarse, el modulo crea su preparador una sola vez con el JSON empaquetado (los jest.mock
// se elevan por encima de los import).
import './prepararDatosLocales';

jest.mock('expo-sqlite', () => ({ deleteDatabaseAsync: jest.fn() }));
jest.mock('./conexionExpo', () => ({ abrirConexionExpo: jest.fn(), NOMBRE_BASE: 'pasaporte.db' }));
jest.mock('./dependenciasExpo', () => ({ dependenciasExpo: { ahora: jest.fn() } }));
jest.mock('../prepararDatos', () => ({
  crearPreparador: jest.fn(() => Object.assign(jest.fn(), { reiniciar: jest.fn() })),
}));

const leer = (nombre: string): unknown =>
  JSON.parse(readFileSync(resolve(__dirname, '../../../../contenido', nombre), 'utf8'));

describe('prepararDatosLocales: contenido empaquetado', () => {
  it('entrega al preparador contenido_real.json y no contenido_prueba.json', () => {
    const crear = jest.mocked(crearPreparador);
    expect(crear).toHaveBeenCalledTimes(1);
    const { contenido } = crear.mock.calls[0][0] as { contenido: { version: { numero: number } } };
    expect(contenido).toEqual(leer('contenido_real.json'));
    expect(contenido).not.toEqual(leer('contenido_prueba.json'));
    expect(contenido.version.numero).toBeGreaterThanOrEqual(100);
  });
});
