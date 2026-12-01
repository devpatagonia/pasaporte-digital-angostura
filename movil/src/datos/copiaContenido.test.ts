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

import contenido from '../../assets/contenido/contenido_prueba.json';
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

  it('las imágenes copiadas coinciden con el manifiesto y con el mapa estático', () => {
    const dirOrigen = resolve(__dirname, '../../../contenido/imagenes');
    const dirCopia = resolve(__dirname, '../../assets/imagenes');
    const listar = (dir: string) =>
      readdirSync(dir)
        .filter((n) => EXTENSIONES.has(extname(n).toLowerCase()))
        .sort();

    const manifiesto = new Map(contenido.imagenes.map((imagen) => [imagen.sha256, imagen]));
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

  beforeEach(() => {
    carpeta = mkdtempSync(join(tmpdir(), 'pasaporte-empaquetado-'));
    rutaJson = join(carpeta, 'contenido/contenido_prueba.json');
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
