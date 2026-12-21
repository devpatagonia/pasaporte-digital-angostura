import * as Almacen from 'expo-secure-store';
import { guardarVozElegida, leerVozElegida } from './preferenciaVoz';

jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn() }));
const leer = jest.mocked(Almacen.getItemAsync);

test('recuerda la voz elegida y usa la cálida si no hay o es desconocida', async () => {
  leer.mockResolvedValueOnce('Puck');
  expect(await leerVozElegida()).toBe('Puck');
  leer.mockResolvedValueOnce(null);
  expect(await leerVozElegida()).toBe('Sulafat');
  leer.mockResolvedValueOnce('Otra');
  expect(await leerVozElegida()).toBe('Sulafat');
  leer.mockRejectedValueOnce(new Error());
  expect(await leerVozElegida()).toBe('Sulafat');
});
test('guardar no falla si el almacén falla', async () => {
  jest.mocked(Almacen.setItemAsync).mockRejectedValueOnce(new Error());
  await expect(guardarVozElegida('telefono')).resolves.toBeUndefined();
  expect(Almacen.setItemAsync).toHaveBeenCalledWith('pasaporte.voz', 'telefono');
});
