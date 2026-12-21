import { preguntarPorVoz } from './clienteVoz';

const audio = { formato: 'm4a', datos: 'AAAAAGZ0eXA=' } as const;
const deps = { idCliente: 'cliente', urlBase: 'https://centro.cl', fetch: jest.fn() };
const transcripcion = 'a'.repeat(499) + '…';
function responder(datos: unknown, status = 200) {
  deps.fetch.mockResolvedValueOnce({
    ok: status === 200,
    status,
    headers: { get: () => '12' },
    json: async () => datos,
  });
}
beforeEach(() => deps.fetch.mockReset());
test('respeta la transcripción recortada, el idioma detectado y las fuentes seguras', async () => {
  responder({
    escuchado: true,
    transcripcion,
    idioma: 'en',
    respuesta: 'Shorter please',
    fuentes: [{ url: 'http://a' }, { url: 'https://b', titulo: 'B' }],
  });
  expect(await preguntarPorVoz(deps, audio)).toEqual({
    tipo: 'ok',
    transcripcion,
    idioma: 'en',
    respuesta: 'Shorter please',
    fuentes: [{ url: 'https://b', titulo: 'B' }],
    audio: null,
  });
  expect(deps.fetch).toHaveBeenCalledWith(
    'https://centro.cl/api/v1/chat/voz',
    expect.objectContaining({ method: 'POST' }),
  );
  expect(JSON.parse(deps.fetch.mock.calls[0][1].body)).toEqual({
    cliente: 'cliente',
    mensajes: [],
    idioma: 'es',
    audio,
  });
});
test('solo historial completo y textual, sin audio previo ni adjuntos', async () => {
  const par = [
    { rol: 'usuario', texto: transcripcion, miniatura: 'privada' },
    { rol: 'asistente', texto: 'Sí' },
  ] as const;
  responder({ escuchado: false });
  expect(await preguntarPorVoz(deps, audio, [...Array(7).fill(par).flat(), par[0]], 'en')).toEqual({
    tipo: 'no_te_escuche',
  });
  const cuerpo = JSON.parse(deps.fetch.mock.calls[0][1].body);
  expect(cuerpo.mensajes).toHaveLength(10);
  expect(cuerpo.mensajes[0]).toEqual({ rol: 'usuario', texto: transcripcion });
  expect(cuerpo.idioma).toBe('en');
});
test('cuota, indisponibilidad y datos inválidos', async () => {
  responder(null, 429);
  responder(null, 503);
  responder({});
  expect(await preguntarPorVoz(deps, audio)).toEqual({ tipo: 'limite', esperaSegundos: 12 });
  for (let i = 0; i < 2; i++)
    expect(await preguntarPorVoz(deps, audio)).toEqual({ tipo: 'no_disponible' });
});
test('corta a los 45 segundos aun cuando fetch no reacciona', async () => {
  jest.useFakeTimers();
  try {
    deps.fetch.mockReturnValueOnce(new Promise(() => {}));
    const consulta = preguntarPorVoz(deps, audio);
    jest.advanceTimersByTime(45000);
    expect(await consulta).toEqual({ tipo: 'sin_conexion' });
    expect(deps.fetch.mock.calls[0][1].signal.aborted).toBe(true);
  } finally {
    jest.useRealTimers();
  }
});

test('acepta la voz natural en WAV y descarta formatos o datos inválidos', async () => {
  const base = { escuchado: true, transcripcion: 'Hola', idioma: 'es', respuesta: 'Hola' };
  responder({ ...base, audio: { formato: 'wav', datos: 'UklGRg==' } });
  expect(await preguntarPorVoz(deps, audio)).toMatchObject({ tipo: 'ok', audio: 'UklGRg==' });
  responder({ ...base, audio: { formato: 'mp3', datos: 'UklGRg==' } });
  expect(await preguntarPorVoz(deps, audio)).toMatchObject({ audio: null });
  responder({ ...base, audio: { formato: 'wav', datos: '<script>' } });
  expect(await preguntarPorVoz(deps, audio)).toMatchObject({ audio: null });
  responder({ ...base, audio: null });
  expect(await preguntarPorVoz(deps, audio)).toMatchObject({ tipo: 'ok', audio: null });
});

test('envía la voz elegida solo si hay una', async () => {
  const base = { escuchado: true, transcripcion: 'Hola', idioma: 'es', respuesta: 'Hola' };
  responder(base);
  await preguntarPorVoz(deps, audio, [], 'es', undefined, 'telefono');
  expect(JSON.parse(deps.fetch.mock.calls[0][1].body).voz).toBe('telefono');
  responder(base);
  await preguntarPorVoz(deps, audio);
  expect(JSON.parse(deps.fetch.mock.calls[1][1].body)).not.toHaveProperty('voz');
});
