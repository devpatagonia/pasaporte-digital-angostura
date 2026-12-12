import { createHash } from 'node:crypto';

import { crearAlmacenImagenesExpo } from './almacenImagenesExpo';

const mockArchivo = {
  exists: true,
  size: 3,
  digest: jest.fn<Promise<string>, [string]>(),
};

jest.mock('expo-file-system', () => ({
  Directory: jest.fn(),
  File: jest.fn(() => mockArchivo),
  Paths: { document: 'file:///documentos' },
}));

it('el almacén de Expo comprueba la huella al reutilizar un archivo del mismo tamaño', async () => {
  const sha256 = (datos: Uint8Array) => createHash('sha256').update(datos).digest('hex');
  const esperado = sha256(Uint8Array.of(1, 2, 3));
  mockArchivo.digest
    .mockResolvedValueOnce(sha256(Uint8Array.of(1, 2, 4)))
    .mockResolvedValueOnce(esperado);

  const almacen = crearAlmacenImagenesExpo();
  expect(await almacen.existeIntegro('prueba.png', 3, esperado)).toBe(false);
  expect(await almacen.existeIntegro('prueba.png', 3, esperado)).toBe(true);
  expect(mockArchivo.digest).toHaveBeenCalledWith('SHA-256');
});
