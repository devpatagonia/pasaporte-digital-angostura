import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';

import contenido from '../../assets/contenido/contenido_real.json';
import { IMAGENES_EMPAQUETADAS } from './imagenesEmpaquetadas.generado';

const EXTENSIONES = new Set(['.jpg', '.jpeg', '.webp', '.png']);
const RAIZ_REPO = resolve(__dirname, '../../..');

type EntradaManifiesto = { sha256: string; tamano_bytes: number; tipo_mime: string };

// La app carga la copia de assets/contenido y assets/imagenes; esta prueba falla si se desincroniza
// del original. Si falla: `npm run contenido:copiar`.
describe('copia del contenido real y sus imagenes', () => {
  it('contenido_real.json es identico byte a byte a contenido/contenido_real.json', () => {
    const original = readFileSync(join(RAIZ_REPO, 'contenido/contenido_real.json'));
    const copia = readFileSync(resolve(__dirname, '../../assets/contenido/contenido_real.json'));
    expect(copia.equals(original)).toBe(true);
  });

  it('la app empaqueta el contenido real (v100 o posterior), sin marcas [PRUEBA]', () => {
    expect(contenido.version.numero).toBeGreaterThanOrEqual(100);
    expect(JSON.stringify(contenido)).not.toContain('[PRUEBA]');
  });

  it('las imágenes copiadas coinciden con el manifiesto y con el mapa estático', () => {
    const dirOrigen = join(RAIZ_REPO, 'contenido/imagenes');
    const dirCopia = resolve(__dirname, '../../assets/imagenes');
    const listar = (dir: string) =>
      readdirSync(dir)
        .filter((n) => EXTENSIONES.has(extname(n).toLowerCase()))
        .sort();

    const entradas: EntradaManifiesto[] = contenido.imagenes;
    const manifiesto = new Map(entradas.map((imagen) => [imagen.sha256, imagen]));
    const copiadas: string[] = [];
    for (const nombre of listar(dirCopia)) {
      const copiaBytes = readFileSync(resolve(dirCopia, nombre));
      expect(copiaBytes).toEqual(readFileSync(resolve(dirOrigen, nombre)));
      const sha256 = createHash('sha256').update(copiaBytes).digest('hex');
      expect(manifiesto.get(sha256)?.tamano_bytes).toBe(copiaBytes.length);
      copiadas.push(sha256);
    }
    const esperadas = [...manifiesto.keys()].sort();
    expect(copiadas.sort()).toEqual(esperadas);
    expect(Object.keys(IMAGENES_EMPAQUETADAS).sort()).toEqual(esperadas);
  });

  it('ninguna imagen del contenido de prueba queda en el mapa empaquetado', () => {
    const prueba = JSON.parse(
      readFileSync(join(RAIZ_REPO, 'contenido/contenido_prueba.json'), 'utf8'),
    ) as { imagenes: EntradaManifiesto[] };
    const entradas: EntradaManifiesto[] = contenido.imagenes;
    const reales = new Set(entradas.map((imagen) => imagen.sha256));
    for (const { sha256 } of prueba.imagenes) {
      if (!reales.has(sha256)) {
        expect(IMAGENES_EMPAQUETADAS[sha256]).toBeUndefined();
      }
    }
  });
});

describe('copiar-contenido.mjs', () => {
  let carpeta: string;
  let rutaJson: string;
  let rutaImagen: string;
  const datos = Buffer.from('[PRUEBA] binario');
  const entrada = {
    sha256: createHash('sha256').update(datos).digest('hex'),
    tamano_bytes: datos.length,
    tipo_mime: 'image/png',
  };

  const ejecutar = () =>
    spawnSync(process.execPath, [join(carpeta, 'movil/scripts/copiar-contenido.mjs')], {
      encoding: 'utf8',
    });

  const leerMapa = () =>
    readFileSync(join(carpeta, 'movil/src/datos/imagenesEmpaquetadas.generado.ts'), 'utf8');

  beforeEach(() => {
    carpeta = mkdtempSync(join(tmpdir(), 'pasaporte-empaquetado-'));
    rutaJson = join(carpeta, 'contenido/contenido_real.json');
    rutaImagen = join(carpeta, 'contenido/imagenes/referenciada.png');
    mkdirSync(join(carpeta, 'contenido/imagenes'), { recursive: true });
    mkdirSync(join(carpeta, 'movil/scripts'), { recursive: true });
    copyFileSync(
      resolve(__dirname, '../../scripts/copiar-contenido.mjs'),
      join(carpeta, 'movil/scripts/copiar-contenido.mjs'),
    );
    writeFileSync(rutaJson, JSON.stringify({ imagenes: [entrada] }));
    writeFileSync(rutaImagen, datos);
  });

  afterEach(() => rmSync(carpeta, { recursive: true, force: true }));

  it('ignora la imagen sin referencia aunque su extensión sea válida', () => {
    writeFileSync(join(carpeta, 'contenido/imagenes/sobrante.png'), '[PRUEBA] sin referencia');
    const ejecucion = ejecutar();
    expect(ejecucion.stderr).toBe('');
    expect(ejecucion.status).toBe(0);
    expect(readdirSync(join(carpeta, 'movil/assets/imagenes'))).toEqual(['referenciada.png']);
    expect(leerMapa()).toContain("require('../../assets/imagenes/referenciada.png')");
  });

  it('empaqueta contenido_real.json y no contenido_prueba.json', () => {
    writeFileSync(join(carpeta, 'contenido/contenido_prueba.json'), '{"imagenes":[]}');
    const ejecucion = ejecutar();
    expect(ejecucion.status).toBe(0);
    expect(readdirSync(join(carpeta, 'movil/assets/contenido'))).toEqual(['contenido_real.json']);
    expect(readFileSync(join(carpeta, 'movil/assets/contenido/contenido_real.json'))).toEqual(
      readFileSync(rutaJson),
    );
  });

  it('con el contenido real y las imágenes de prueba presentes, no empaqueta ninguna imagen de prueba', () => {
    // Estado del repositorio: contenido/imagenes/ tiene los PNG de prueba (los usan Jest y
    // pytest) y, cuando existan, las del contenido real; movil/assets/imagenes/ puede tener
    // copias antiguas de la v3.
    copyFileSync(join(RAIZ_REPO, 'contenido/contenido_real.json'), rutaJson);
    rmSync(rutaImagen);
    const dirRepo = join(RAIZ_REPO, 'contenido/imagenes');
    const origenes = readdirSync(dirRepo).filter((n) => EXTENSIONES.has(extname(n).toLowerCase()));
    for (const nombre of origenes) {
      copyFileSync(join(dirRepo, nombre), join(carpeta, 'contenido/imagenes', nombre));
    }
    const destino = join(carpeta, 'movil/assets/imagenes');
    mkdirSync(destino, { recursive: true });
    writeFileSync(join(destino, '.gitkeep'), '');
    const nombresPrueba = ['prueba_estacion_01.png', 'prueba_especie_01.png'];
    for (const nombre of nombresPrueba) {
      copyFileSync(join(dirRepo, nombre), join(destino, nombre));
    }

    const ejecucion = ejecutar();
    expect(ejecucion.stderr).toBe('');
    expect(ejecucion.status).toBe(0);

    // Solo quedan las imagenes del manifiesto real (hoy ninguna) y .gitkeep.
    const real = JSON.parse(readFileSync(rutaJson, 'utf8')) as { imagenes: EntradaManifiesto[] };
    const shaReales = new Set(real.imagenes.map((imagen) => imagen.sha256));
    const sha = (ruta: string) => createHash('sha256').update(readFileSync(ruta)).digest('hex');
    const esperadas = origenes.filter((n) => shaReales.has(sha(join(dirRepo, n))));
    expect(readdirSync(destino).sort()).toEqual(['.gitkeep', ...esperadas].sort());
    for (const nombre of nombresPrueba) {
      expect(readdirSync(destino)).not.toContain(nombre);
      expect(leerMapa()).not.toContain(nombre);
    }
    expect(leerMapa().match(/require\(/g)?.length ?? 0).toBe(real.imagenes.length);
    // Los originales de prueba siguen en contenido/imagenes/ (el script nunca los toca).
    expect(readdirSync(join(carpeta, 'contenido/imagenes'))).toEqual(
      expect.arrayContaining(nombresPrueba),
    );
  });

  it('sin imágenes en el manifiesto genera el mapa vacío ya formateado', () => {
    writeFileSync(rutaJson, JSON.stringify({ imagenes: [] }));
    const ejecucion = ejecutar();
    expect(ejecucion.status).toBe(0);
    expect(leerMapa()).toContain(
      'export const IMAGENES_EMPAQUETADAS: Readonly<Record<string, number>> = {};\n',
    );
  });

  it.each(['SHA-256', 'tamaño'])('falla cuando no coincide %s', (campo) => {
    if (campo === 'SHA-256') {
      const alterada = Buffer.from(datos);
      alterada[0] ^= 0xff;
      writeFileSync(rutaImagen, alterada);
    } else {
      writeFileSync(rutaJson, JSON.stringify({ imagenes: [{ ...entrada, tamano_bytes: 1 }] }));
    }
    const ejecucion = ejecutar();
    expect(ejecucion.status).toBe(1);
    expect(ejecucion.stderr).toContain(campo);
  });

  it('falla cuando el JSON compacto más sus imágenes supera 80 MiB', () => {
    const imagenes = Array.from({ length: 273 }, (_, i) => ({
      ...entrada,
      sha256: i.toString(16).padStart(64, '0'),
      tamano_bytes: 300 * 1024,
    }));
    writeFileSync(rutaJson, JSON.stringify({ imagenes }));
    const ejecucion = ejecutar();
    expect(ejecucion.status).toBe(1);
    expect(ejecucion.stderr).toContain('supera 80 MiB');
  });
});
