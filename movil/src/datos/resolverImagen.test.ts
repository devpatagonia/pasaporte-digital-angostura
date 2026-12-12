import { resolverImagenLocal, type EntornoResolvedorImagen } from './resolverImagen';

const SHA_ESTACION = 'a45bba02080ff5483378470bc26b051dbe30a652e9090612ed3de2f773da7d76';
const SHA_DESCONOCIDA = 'f'.repeat(64);
const RECURSO_FALSO = 101;

describe('resolverImagenLocal (tres ramas, siempre sin red)', () => {
  it('rama 1: prioriza el archivo descargado sobre el recurso empaquetado', () => {
    const buscarDescargada = jest.fn(() => `file:///documentos/imagenes/${SHA_ESTACION}.png`);
    const entorno: EntornoResolvedorImagen = {
      buscarDescargada,
      empaquetadas: { [SHA_ESTACION]: RECURSO_FALSO },
    };

    const resultado = resolverImagenLocal(SHA_ESTACION, 'image/png', entorno);
    expect(buscarDescargada).toHaveBeenCalledWith(`${SHA_ESTACION}.png`);
    expect(resultado).toEqual({
      tipo: 'descargada',
      source: { uri: `file:///documentos/imagenes/${SHA_ESTACION}.png` },
    });
  });

  it('rama 2: usa el recurso empaquetado si no existe archivo descargado (demo sin conexion)', () => {
    const buscarDescargada = jest.fn(() => null);
    const entorno: EntornoResolvedorImagen = {
      buscarDescargada,
      empaquetadas: { [SHA_ESTACION]: RECURSO_FALSO },
    };

    const resultado = resolverImagenLocal(SHA_ESTACION, 'image/png', entorno);
    expect(buscarDescargada).toHaveBeenCalledWith(`${SHA_ESTACION}.png`);
    expect(resultado).toEqual({
      tipo: 'empaquetada',
      source: RECURSO_FALSO,
    });
  });

  it('rama 3: devuelve respaldo si falta en disco y en empaquetadas, o si sha256 es nulo/invalido', () => {
    const entorno: EntornoResolvedorImagen = {
      buscarDescargada: () => null,
      empaquetadas: { [SHA_ESTACION]: RECURSO_FALSO },
    };

    expect(resolverImagenLocal(SHA_DESCONOCIDA, 'image/webp', entorno)).toEqual({
      tipo: 'respaldo',
    });
    expect(resolverImagenLocal(null, null, entorno)).toEqual({ tipo: 'respaldo' });
    expect(resolverImagenLocal('no-es-sha', 'image/png', entorno)).toEqual({ tipo: 'respaldo' });
  });

  it('si falla la lectura del sistema de archivos cae al recurso empaquetado sin lanzar', () => {
    const entorno: EntornoResolvedorImagen = {
      buscarDescargada: () => {
        throw new Error('Error de disco');
      },
      empaquetadas: { [SHA_ESTACION]: RECURSO_FALSO },
    };

    expect(resolverImagenLocal(SHA_ESTACION, 'image/png', entorno)).toEqual({
      tipo: 'empaquetada',
      source: RECURSO_FALSO,
    });
  });
});
