import * as Speech from 'expo-speech';
import { leer } from './lector';
jest.mock('expo-speech', () => ({
  getAvailableVoicesAsync: jest.fn(),
  speak: jest.fn(),
  stop: jest.fn(async () => {}),
}));
beforeEach(() => {
  jest.clearAllMocks();
});
test('lee solo texto, con la voz escogida, hasta onDone', async () => {
  (Speech.getAvailableVoicesAsync as jest.Mock).mockResolvedValue([
    { language: 'es-CL', identifier: 'local' },
  ]);
  (Speech.speak as jest.Mock).mockImplementationOnce((_, opciones) => opciones.onDone());
  await leer('**Río** https://sitio.cl', 'es', new AbortController().signal);
  expect(Speech.speak).toHaveBeenCalledWith(
    'Río',
    expect.objectContaining({ language: 'es-CL', voice: 'local' }),
  );
});
test('usa el idioma de respaldo y espera a que se detenga la lectura', async () => {
  const control = new AbortController();
  (Speech.getAvailableVoicesAsync as jest.Mock).mockRejectedValue(new Error());
  (Speech.speak as jest.Mock).mockImplementationOnce(() => control.abort());
  await leer('River', 'en', control.signal);
  expect(Speech.speak).toHaveBeenCalledWith(
    'River',
    expect.objectContaining({ language: 'en-US' }),
  );
  expect(Speech.stop).toHaveBeenCalledTimes(1);
});
test('propaga el error del sintetizador', async () => {
  (Speech.getAvailableVoicesAsync as jest.Mock).mockResolvedValue([]);
  (Speech.speak as jest.Mock).mockImplementationOnce((_, opciones) =>
    opciones.onError(new Error('lectura')),
  );
  await expect(leer('Río', 'es', new AbortController().signal)).rejects.toThrow('lectura');
});
