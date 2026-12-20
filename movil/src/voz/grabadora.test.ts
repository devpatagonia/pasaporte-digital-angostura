import { AudioModule, requestRecordingPermissionsAsync, setAudioModeAsync } from 'expo-audio';
import { grabar, pedirPermiso } from './grabadora';

const mockGrabadora = {
  uri: 'file:///cache/voz.m4a',
  record: jest.fn(),
  prepareToRecordAsync: jest.fn(),
  stop: jest.fn(),
  release: jest.fn(),
  getStatus: jest.fn(() => ({ isRecording: true, metering: -32 })),
};
const mockArchivo = { exists: true, base64: jest.fn(), delete: jest.fn() };
jest.mock('expo-audio', () => ({
  AudioModule: { AudioRecorder: jest.fn(() => mockGrabadora) },
  RecordingPresets: {
    HIGH_QUALITY: {
      android: { outputFormat: 'mpeg4', audioEncoder: 'aac' },
      ios: { outputFormat: 'aac ' },
    },
  },
  requestRecordingPermissionsAsync: jest.fn(),
  setAudioModeAsync: jest.fn(),
}));
jest.mock('expo-file-system', () => ({ File: jest.fn(() => mockArchivo) }));

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  mockArchivo.base64.mockResolvedValue('audio');
});
afterEach(() => {
  jest.useRealTimers();
});
test('pide permiso y mide cada 100 ms antes de liberar y borrar', async () => {
  (requestRecordingPermissionsAsync as jest.Mock).mockResolvedValue({ granted: true });
  expect(await pedirPermiso()).toBe(true);
  const medir = jest.fn().mockReturnValueOnce('seguir').mockReturnValue('enviar');
  const audio = grabar(new AbortController().signal, medir);
  await jest.advanceTimersByTimeAsync(200);
  expect(await audio).toBe('audio');
  const modulo = AudioModule;
  expect(modulo.AudioRecorder).toHaveBeenCalledWith(
    expect.objectContaining({
      extension: '.m4a',
      sampleRate: 16000,
      numberOfChannels: 1,
      bitRate: 32000,
      isMeteringEnabled: true,
      directory: 'cache',
    }),
  );
  expect(medir.mock.calls).toEqual([[{ nivelDb: -32, tMs: 100 }], [{ nivelDb: -32, tMs: 200 }]]);
  expect(mockGrabadora.stop).toHaveBeenCalledTimes(1);
  expect(mockGrabadora.release).toHaveBeenCalledTimes(1);
  expect(mockArchivo.delete).toHaveBeenCalledTimes(1);
  expect(setAudioModeAsync).toHaveBeenLastCalledWith({ allowsRecording: false });
});
test.each(['cancelar', 'descartar'])('%s sin leer el audio', async (accion) => {
  const control = new AbortController();
  const audio = grabar(control.signal, () => 'descartar');
  await jest.advanceTimersByTimeAsync(accion === 'cancelar' ? 50 : 100);
  control.abort();
  expect(await audio).toBeNull();
  expect(mockArchivo.base64).not.toHaveBeenCalled();
  expect(mockArchivo.delete).toHaveBeenCalledTimes(1);
  expect(jest.getTimerCount()).toBe(0);
});
test.each(['base64', 'stop', 'prepareToRecordAsync'] as const)(
  'borra aunque falle %s',
  async (metodo) => {
    const tarea = metodo === 'base64' ? mockArchivo.base64 : mockGrabadora[metodo];
    tarea.mockRejectedValueOnce(new Error('fallo'));
    const fallo = expect(grabar(new AbortController().signal, () => 'enviar')).rejects.toThrow(
      'fallo',
    );
    await jest.advanceTimersByTimeAsync(100);
    await fallo;
    expect(mockArchivo.delete).toHaveBeenCalledTimes(1);
    expect(mockGrabadora.release).toHaveBeenCalledTimes(1);
    expect(setAudioModeAsync).toHaveBeenLastCalledWith({ allowsRecording: false });
  },
);
