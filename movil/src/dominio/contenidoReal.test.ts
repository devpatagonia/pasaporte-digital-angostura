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

  it('tiene 8 estaciones, 14 especies, 7 desafios y 18 insignias (version 105)', () => {
    expect(real.version.numero).toBeGreaterThanOrEqual(105);
    expect(real.estaciones).toHaveLength(8);
    expect(real.especies).toHaveLength(14);
    expect(real.estaciones.filter((estacion) => estacion.desafio !== null)).toHaveLength(7);
    expect(real.insignias).toHaveLength(18);
    expect(real.insignias.map((insignia) => insignia.codigo)).toEqual(
      Array.from({ length: 18 }, (_, i) => `INS-${String(i + 1).padStart(2, '0')}`),
    );
    expect(real.estaciones[7]).toMatchObject({ autoguiada: false, desafio: null, especies: [] });
  });

  it('usa los tipos de regla de rondas y plumas (decision del 19/12/2026)', () => {
    const porTipo = (tipo: string) =>
      real.insignias.filter((i) => i.tipo_regla === tipo).map((i) => [i.codigo, i.umbral]);
    expect(porTipo('rondas_superadas')).toEqual([
      ['INS-11', 1],
      ['INS-12', 4],
      ['INS-13', 7],
    ]);
    expect(porTipo('plumas_obtenidas')).toEqual([
      ['INS-14', 10],
      ['INS-15', 21],
    ]);
    // Fase B del juego (version 105).
    expect(porTipo('vuelo_perfecto')).toEqual([['INS-16', 1]]);
    expect(porTipo('racha_maxima')).toEqual([['INS-17', 10]]);
    expect(porTipo('gran_travesia')).toEqual([['INS-18', 1]]);
  });

  it('tiene una version mayor que la de prueba y no lleva marcas [PRUEBA]', () => {
    expect(real.version.numero).toBeGreaterThan(prueba.version.numero);
    expect(JSON.stringify(real)).not.toContain('[PRUEBA]');
    expect(real.aviso).toContain('pendiente de validación');
  });
});
