import { act, renderHook } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';
import { preguntarPorVoz } from '@/asistente/clienteVoz';
import { grabar, pedirPermiso } from './grabadora';
import { leer } from './lector';
import { reproducirAudio } from './reproductor';
import { useConversacionVoz } from './useConversacionVoz';

jest.mock('./grabadora', () => ({ grabar: jest.fn(), pedirPermiso: jest.fn() }));
jest.mock('./lector', () => ({ leer: jest.fn() }));
jest.mock('./reproductor', () => ({ reproducirAudio: jest.fn() }));
jest.mock('@/asistente/clienteVoz', () => ({ preguntarPorVoz: jest.fn() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => String(mockId++) }));
jest.mock('@/idiomas/Idioma', () => ({ useIdioma: () => ({ idioma: 'es' }) }));

let mockId = 1;
let cambiar: (estado: AppStateStatus) => void;
const respuesta = {
  tipo: 'ok',
  idioma: 'en',
  transcripcion: 'Question',
  respuesta: 'Answer',
  fuentes: [],
  audio: null,
} as const;
const grabacion = jest.mocked(grabar);
const consulta = jest.mocked(preguntarPorVoz);
const sintetizar = jest.mocked(leer);
const estadoAnterior = AppState.currentState;

beforeEach(() => {
  jest.resetAllMocks();
  jest.useFakeTimers();
  AppState.currentState = 'active';
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, escuchar) => {
    cambiar = escuchar as typeof cambiar;
    return { remove: jest.fn() };
  });
  jest.mocked(pedirPermiso).mockResolvedValue(true);
  grabacion.mockImplementation(
    (senal) => new Promise((resolver) => senal.addEventListener('abort', () => resolver(null))),
  );
  consulta.mockResolvedValue({ ...respuesta, fuentes: [] });
  sintetizar.mockResolvedValue(undefined);
});
afterEach(() => {
  jest.restoreAllMocks();
  AppState.currentState = estadoAnterior;
  jest.useRealTimers();
});

async function montar() {
  const agregar = jest.fn();
  const gancho = await renderHook(() =>
    useConversacionVoz({
      alAgregarTurnos: agregar,
      dependencias: { idCliente: 'cliente', urlBase: 'https://centro.cl', fetch: jest.fn() },
      mensajes: [
        { rol: 'usuario', texto: 'Antes' },
        { rol: 'asistente', texto: 'Sí' },
      ],
    }),
  );
  await act(async () => {
    await gancho.result.current.iniciar();
  });
  return { ...gancho, agregar };
}
async function avanzar(ms: number) {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
}

test('permiso denegado, sin llamar al micrófono', async () => {
  jest.mocked(pedirPermiso).mockResolvedValue(false);
  const { result } = await montar();
  expect(result.current.estado).toBe('sin_permiso');
  expect(grabacion).not.toHaveBeenCalled();
});
test('historial, idioma detectado, pausa de 300 ms y segunda escucha', async () => {
  grabacion.mockResolvedValueOnce('audio');
  const { result, agregar } = await montar();
  expect(result.current.estado).toBe('hablando');
  expect(result.current.nivel).toBe(0);
  expect(result.current.turnos.map((t) => t.texto)).toEqual(['Question', 'Answer']);
  expect(result.current.turnos[0].id).not.toBe(result.current.turnos[1].id);
  expect(agregar).toHaveBeenCalledWith(result.current.turnos);
  expect(consulta.mock.calls[0][2]).toHaveLength(2);
  expect(sintetizar).toHaveBeenCalledWith('Answer', 'en', expect.anything());
  await avanzar(299);
  expect(grabacion).toHaveBeenCalledTimes(1);
  await avanzar(1);
  expect(result.current.estado).toBe('escuchando');
  expect(grabacion).toHaveBeenCalledTimes(2);
});
test('interrumpir detiene el altavoz y terminar cancela el micrófono', async () => {
  grabacion.mockResolvedValueOnce('audio');
  sintetizar.mockImplementationOnce(
    (_, __, senal) => new Promise((resolver) => senal.addEventListener('abort', () => resolver())),
  );
  const { result } = await montar();
  await avanzar(1000);
  expect(grabacion).toHaveBeenCalledTimes(1);
  await act(async () => result.current.interrumpir());
  expect(sintetizar.mock.calls[0][2].aborted).toBe(true);
  expect(result.current.estado).toBe('escuchando');
  await act(async () => result.current.terminar());
  expect(grabacion.mock.calls[1][0].aborted).toBe(true);
  expect(result.current.estado).toBe('inactivo');
});
test('silenciar, reanudar y desmontar liberan cada grabación', async () => {
  const { result, unmount } = await montar();
  await act(async () => {
    grabacion.mock.calls[0][1]({ nivelDb: -30, tMs: 100 });
  });
  expect(result.current.nivel).toBe(0.5);
  await act(async () => result.current.silenciar());
  expect(result.current).toMatchObject({ estado: 'silenciado', nivel: 0 });
  expect(grabacion.mock.calls[0][0].aborted).toBe(true);
  await act(async () => result.current.reanudar());
  expect(result.current.estado).toBe('escuchando');
  await unmount();
  expect(grabacion.mock.calls[1][0].aborted).toBe(true);
});
test('al salir cancela la consulta e ignora una respuesta tardía', async () => {
  grabacion.mockResolvedValueOnce('audio');
  let resolver!: () => void;
  consulta.mockImplementationOnce(
    () =>
      new Promise((fin) => {
        resolver = () => fin({ ...respuesta, fuentes: [] });
      }),
  );
  const { result } = await montar();
  expect(result.current.estado).toBe('procesando');
  await act(async () => {
    cambiar('background');
    cambiar('active');
    resolver();
  });
  expect(consulta.mock.calls[0][4]?.aborted).toBe(true);
  expect(result.current.estado).toBe('en_pausa');
  expect(sintetizar).not.toHaveBeenCalled();
  expect(grabacion).toHaveBeenCalledTimes(1);
});
test('el silencio reinicia el detector sin extender los 60 segundos', async () => {
  grabacion.mockResolvedValueOnce(null);
  const { result } = await montar();
  expect(grabacion).toHaveBeenCalledTimes(2);
  await avanzar(60000);
  expect(result.current.estado).toBe('inactivo');
  expect(consulta).not.toHaveBeenCalled();
});
test('no corta una intervención iniciada antes de cumplir el minuto', async () => {
  const { result } = await montar();
  await avanzar(59000);
  await act(async () => {
    const medir = grabacion.mock.calls[0][1];
    for (let tMs = 100; tMs <= 900; tMs += 100) {
      medir({ nivelDb: tMs <= 400 ? -70 : -20, tMs });
    }
  });
  await avanzar(1000);
  expect(result.current.estado).toBe('escuchando');
});

test('el desmontaje corta la lectura y evita una escucha posterior', async () => {
  grabacion.mockResolvedValueOnce('audio');
  sintetizar.mockImplementationOnce(
    (_, __, senal) => new Promise((resolver) => senal.addEventListener('abort', () => resolver())),
  );
  const { unmount } = await montar();
  await unmount();
  expect(sintetizar.mock.calls[0][2].aborted).toBe(true);
  await avanzar(500);
  expect(grabacion).toHaveBeenCalledTimes(1);
});

test('expone la espera de la cuota', async () => {
  grabacion.mockResolvedValueOnce('audio');
  consulta.mockResolvedValueOnce({ tipo: 'limite', esperaSegundos: 15 });
  const { result } = await montar();
  expect(result.current).toMatchObject({ estado: 'error', error: 'limite', esperaSegundos: 15 });
});
test('un fallo de lectura conserva el par del chat', async () => {
  grabacion.mockResolvedValueOnce('audio');
  sintetizar.mockRejectedValueOnce(new Error());
  const { result } = await montar();
  expect(result.current.error).toBe('lectura');
  expect(result.current.turnos).toHaveLength(2);
});

test('con voz natural la reproduce y no usa la voz del teléfono', async () => {
  grabacion.mockResolvedValueOnce('audio');
  consulta.mockResolvedValueOnce({ ...respuesta, fuentes: [], audio: 'UklGRg==' });
  jest.mocked(reproducirAudio).mockResolvedValueOnce(undefined);
  await montar();
  expect(reproducirAudio).toHaveBeenCalledWith('UklGRg==', expect.anything());
  expect(sintetizar).not.toHaveBeenCalled();
});
test('si la voz natural falla, lee la respuesta con la voz del teléfono', async () => {
  grabacion.mockResolvedValueOnce('audio');
  consulta.mockResolvedValueOnce({ ...respuesta, fuentes: [], audio: 'UklGRg==' });
  jest.mocked(reproducirAudio).mockRejectedValueOnce(new Error('sin sonido'));
  const { result } = await montar();
  expect(sintetizar).toHaveBeenCalledWith('Answer', 'en', expect.anything());
  expect(result.current.error).toBeNull();
});
test('la voz elegida viaja en la consulta y avisa cuando se usa la del teléfono', async () => {
  grabacion.mockResolvedValueOnce('audio');
  const { result } = await montar();
  expect(consulta.mock.calls[0][5]).toBe('Sulafat');
  expect(result.current.vozRespaldo).toBe(true);
  await act(async () => result.current.elegirVoz?.('telefono'));
  expect(result.current).toMatchObject({ voz: 'telefono', vozRespaldo: false });
});
