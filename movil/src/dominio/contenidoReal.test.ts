// contenido/contenido_real.json: validaciones de 03_contenido.md y alcance de la demostracion.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { validarContenido, type ContenidoRecorrido } from './contenido';

function leer(nombre: string): unknown {
  return JSON.parse(readFileSync(resolve(__dirname, '../../../contenido', nombre), 'utf8'));
}

describe('contenido_real.json', () => {
  const real = leer('contenido_real.json') as ContenidoRecorrido;
  const prueba = leer('contenido_prueba.json') as ContenidoRecorrido;

  it('cumple las validaciones de la app', () => {
    const resultado = validarContenido(real);
    expect(resultado.valido ? [] : resultado.errores).toEqual([]);
  });

  it('tiene 8 estaciones, 14 especies, 7 desafios y 4 insignias', () => {
    expect(real.estaciones).toHaveLength(8);
    expect(real.especies).toHaveLength(14);
    expect(real.estaciones.filter((estacion) => estacion.desafio !== null)).toHaveLength(7);
    expect(real.insignias).toHaveLength(4);
    expect(real.estaciones[7]).toMatchObject({ autoguiada: false, desafio: null, especies: [] });
  });

  it('tiene una version mayor que la de prueba y no lleva marcas [PRUEBA]', () => {
    expect(real.version.numero).toBeGreaterThan(prueba.version.numero);
    expect(JSON.stringify(real)).not.toContain('[PRUEBA]');
    expect(real.aviso).toContain('pendiente de validación');
  });
});
