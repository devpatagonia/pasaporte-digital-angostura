import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';

import { IMAGENES_EMPAQUETADAS } from './imagenesEmpaquetadas.generado';

const EXTENSIONES = new Set(['.jpg', '.jpeg', '.webp', '.png']);

// La app carga la copia de assets/contenido y assets/imagenes; esta prueba falla si se desincroniza
// del original. Si falla: `npm run contenido:copiar`.
describe('copia del contenido y las imagenes de prueba', () => {
  it('contenido_prueba.json es identico a contenido/contenido_prueba.json', () => {
    const original = readFileSync(resolve(__dirname, '../../../contenido/contenido_prueba.json'));
    const copia = readFileSync(resolve(__dirname, '../../assets/contenido/contenido_prueba.json'));
    expect(copia.equals(original)).toBe(true);
  });

  it('las imagenes en assets/imagenes/ coinciden con contenido/imagenes/ y con el mapa estatico', () => {
    const dirOrigen = resolve(__dirname, '../../../contenido/imagenes');
    const dirCopia = resolve(__dirname, '../../assets/imagenes');
    const listar = (dir: string) =>
      readdirSync(dir)
        .filter((n) => EXTENSIONES.has(extname(n).toLowerCase()))
        .sort();

    const originales = listar(dirOrigen);
    const copias = listar(dirCopia);
    expect(copias).toEqual(originales);
    expect(originales.length).toBeGreaterThanOrEqual(2);

    const shasEsperados: string[] = [];
    for (const nombre of originales) {
      const origBytes = readFileSync(resolve(dirOrigen, nombre));
      const copiaBytes = readFileSync(resolve(dirCopia, nombre));
      expect(copiaBytes.equals(origBytes)).toBe(true);
      shasEsperados.push(createHash('sha256').update(origBytes).digest('hex'));
    }
    expect(Object.keys(IMAGENES_EMPAQUETADAS).sort()).toEqual(shasEsperados.sort());
  });
});
