import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { reproducirAudio } from './reproductor';

const mockArchivos: { write: jest.Mock; delete: jest.Mock; exists: boolean; uri: string }[] = [];
jest.mock('expo-file-system', () => ({
  Paths: { cache: 'cache' },
  File: jest.fn().mockImplementation(() => {
    const archivo = {
      uri: 'file:///cache/voz.wav',
      exists: true,
      write: jest.fn(async () => undefined),
      delete: jest.fn(() => {
        archivo.exists = false;
      }),
    };
    mockArchivos.push(archivo);
    return archivo;
  }),
}));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'id' }));

type Estado = { playing?: boolean; didJustFinish?: boolean };
let mockEmitir: (estado: Estado) => void = () => undefined;
const mockReproductor = {
  play: jest.fn(),
  pause: jest.fn(),
  remove: jest.fn(),
  addListener: jest.fn((_: string, escuchar: (estado: Estado) => void) => {
    mockEmitir = escuchar;
    return { remove: jest.fn() };
  }),
};
jest.mock('expo-audio', () => ({
  createAudioPlayer: jest.fn(() => mockReproductor),
  setAudioModeAsync: jest.fn(async () => undefined),
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockArchivos.length = 0;
});

test('suena por el altavoz hasta terminar y borra el archivo', async () => {
  mockReproductor.play.mockImplementationOnce(() => {
    mockEmitir({ playing: true });
    mockEmitir({ didJustFinish: true });
  });
  await reproducirAudio('UklGRg==', new AbortController().signal);
  expect(setAudioModeAsync).toHaveBeenCalledWith({
    allowsRecording: false,
    playsInSilentMode: true,
  });
  expect(mockArchivos[0].write).toHaveBeenCalledWith('UklGRg==', { encoding: 'base64' });
  expect(createAudioPlayer).toHaveBeenCalledWith('file:///cache/voz.wav');
  expect(mockReproductor.remove).toHaveBeenCalled();
  expect(mockArchivos[0].delete).toHaveBeenCalled();
});

test('interrumpir pausa, termina sin error y borra el archivo', async () => {
  const control = new AbortController();
  mockReproductor.play.mockImplementationOnce(() => {
    mockEmitir({ playing: true });
    control.abort();
  });
  await reproducirAudio('UklGRg==', control.signal);
  expect(mockReproductor.pause).toHaveBeenCalled();
  expect(mockArchivos[0].delete).toHaveBeenCalled();
});

test('si no empieza a sonar, falla para usar la voz del teléfono y borra el archivo', async () => {
  jest.useFakeTimers();
  try {
    const promesa = reproducirAudio('UklGRg==', new AbortController().signal);
    const resultado = expect(promesa).rejects.toThrow('no empezó a sonar');
    await jest.advanceTimersByTimeAsync(4000);
    await resultado;
    expect(mockArchivos[0].delete).toHaveBeenCalled();
    expect(mockReproductor.remove).toHaveBeenCalled();
  } finally {
    jest.useRealTimers();
  }
});
