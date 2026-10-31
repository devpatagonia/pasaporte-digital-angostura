import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// La app carga la copia de assets/contenido; esta prueba falla si se desincroniza del original.
// Si falla: `npm run contenido:copiar`.
describe('copia del contenido de prueba', () => {
  it('es idéntica a contenido/contenido_prueba.json', () => {
    const original = readFileSync(resolve(__dirname, '../../../contenido/contenido_prueba.json'));
    const copia = readFileSync(resolve(__dirname, '../../assets/contenido/contenido_prueba.json'));
    expect(copia.equals(original)).toBe(true);
  });
});
