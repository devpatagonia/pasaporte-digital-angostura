import {
  asistenteActivo,
  preguntar,
  recortarConversacion,
  servidorAlcanzable,
  type DependenciasAsistente,
  type MensajeAsistente,
} from './clienteAsistente';
import { rutaConAsistente, rutaConBarraInferior, rutaConPieFijo } from './visibilidad';

const ID = '5f1b6c0e-3b1c-4c6e-9b5e-2f6f6f6f6f6f';

function deps(
  fetchFalso: jest.Mock,
  urlBase: string | null = 'https://servidor.local',
): DependenciasAsistente {
  return { urlBase, fetch: fetchFalso as unknown as typeof fetch, idCliente: ID };
}

function respuesta(estado: number, cuerpo: unknown, cabeceras: Record<string, string> = {}) {
  return {
    status: estado,
    ok: estado >= 200 && estado < 300,
    headers: { get: (n: string) => cabeceras[n] ?? null },
    json: async () => cuerpo,
  };
}

const PREGUNTA: MensajeAsistente[] = [{ rol: 'usuario', texto: '¿Cuántas estaciones hay?' }];

describe('asistenteActivo', () => {
  it('solo se activa con EXPO_PUBLIC_CHAT_ACTIVO=1', () => {
    expect(asistenteActivo('1')).toBe(true);
    expect(asistenteActivo(' 1 ')).toBe(true);
    expect(asistenteActivo(undefined)).toBe(false);
    expect(asistenteActivo('0')).toBe(false);
    expect(asistenteActivo('true')).toBe(false);
  });
});

describe('servidorAlcanzable', () => {
  it('es verdadero si /salud responde', async () => {
    const f = jest.fn().mockResolvedValue(respuesta(200, {}));
    expect(await servidorAlcanzable(deps(f))).toBe(true);
    expect(f.mock.calls[0]?.[0]).toBe('https://servidor.local/api/v1/salud');
  });

  it('es falso sin URL, con error de red o con error del servidor', async () => {
    expect(await servidorAlcanzable(deps(jest.fn(), null))).toBe(false);
    expect(
      await servidorAlcanzable(
        deps(jest.fn().mockRejectedValue(new TypeError('Network request failed'))),
      ),
    ).toBe(false);
    expect(await servidorAlcanzable(deps(jest.fn().mockResolvedValue(respuesta(503, {}))))).toBe(
      false,
    );
  });

  it('es falso si el servidor no contesta a tiempo', async () => {
    jest.useFakeTimers();
    const f = jest.fn().mockImplementation(() => new Promise(() => undefined));
    const resultado = servidorAlcanzable(deps(f));
    await jest.advanceTimersByTimeAsync(6000);
    expect(await resultado).toBe(false);
    jest.useRealTimers();
  });
});

describe('preguntar', () => {
  it('envía el id del chat y la conversación, y devuelve la respuesta', async () => {
    const f = jest.fn().mockResolvedValue(respuesta(200, { respuesta: '  Hay 8 estaciones. ' }));
    expect(await preguntar(deps(f), PREGUNTA)).toEqual({
      tipo: 'ok',
      respuesta: 'Hay 8 estaciones.',
    });
    const [url, init] = f.mock.calls[0] as [string, { method: string; body: string }];
    expect(url).toBe('https://servidor.local/api/v1/chat');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ cliente: ID, mensajes: PREGUNTA });
  });

  it('sin conexión (error de red, sin URL o tiempo vencido) no es un error: es «sin_conexion»', async () => {
    expect(
      await preguntar(deps(jest.fn().mockRejectedValue(new TypeError('x'))), PREGUNTA),
    ).toEqual({ tipo: 'sin_conexion' });
    expect(await preguntar(deps(jest.fn(), null), PREGUNTA)).toEqual({ tipo: 'sin_conexion' });
  });

  it('429 trae la espera; 503, 500 o cuerpo inválido son «no_disponible»', async () => {
    expect(
      await preguntar(
        deps(jest.fn().mockResolvedValue(respuesta(429, {}, { 'Retry-After': '30' }))),
        PREGUNTA,
      ),
    ).toEqual({
      tipo: 'limite',
      esperaSegundos: 30,
    });
    expect(
      await preguntar(deps(jest.fn().mockResolvedValue(respuesta(429, {}))), PREGUNTA),
    ).toEqual({
      tipo: 'limite',
      esperaSegundos: null,
    });
    for (const estado of [500, 503, 422]) {
      expect(
        await preguntar(
          deps(jest.fn().mockResolvedValue(respuesta(estado, { detalle: 'x' }))),
          PREGUNTA,
        ),
      ).toEqual({
        tipo: 'no_disponible',
      });
    }
    expect(
      await preguntar(
        deps(jest.fn().mockResolvedValue(respuesta(200, { respuesta: '' }))),
        PREGUNTA,
      ),
    ).toEqual({ tipo: 'no_disponible' });
    expect(
      await preguntar(deps(jest.fn().mockResolvedValue(respuesta(200, null))), PREGUNTA),
    ).toEqual({ tipo: 'no_disponible' });
  });
});

describe('recortarConversacion', () => {
  it('conserva los últimos 12 mensajes y empieza por uno del usuario', () => {
    const largo: MensajeAsistente[] = Array.from({ length: 20 }, (_, i) => ({
      rol: i % 2 === 0 ? 'usuario' : 'asistente',
      texto: `m${i}`,
    }));
    largo.push({ rol: 'usuario', texto: 'última' });
    const enviado = recortarConversacion(largo);
    expect(enviado.length).toBeLessThanOrEqual(12);
    expect(enviado[0]?.rol).toBe('usuario');
    expect(enviado[enviado.length - 1]?.texto).toBe('última');
  });
});

describe('visibilidad de la burbuja', () => {
  it('aparece en las pestañas de consulta y en estación y especie', () => {
    for (const r of [
      '/mapa',
      '/coleccion',
      '/pasaporte',
      '/estacion/EST-03',
      '/especie/ESP-01',
      '/mapa/',
    ]) {
      expect(rutaConAsistente(r)).toBe(true);
    }
  });

  it('no aparece en el lector, el desafío, el quiz, el diploma, ajustes ni la bienvenida', () => {
    for (const r of [
      '/',
      '/escanear',
      '/ingresar-codigo',
      '/desafio/EST-01',
      '/quiz',
      '/diploma',
      '/ajustes',
      '/bienvenida',
      '/aviso-datos',
      '/guia-servicios',
      '/acceso-personal',
      '/reiniciar-dispositivo',
    ]) {
      expect(rutaConAsistente(r)).toBe(false);
    }
  });

  it('en la estación la burbuja se sube porque hay un pie fijo con el botón principal', () => {
    expect(rutaConPieFijo('/estacion/EST-03')).toBe(true);
    expect(rutaConPieFijo('/mapa')).toBe(false);
    expect(rutaConPieFijo('/especie/ESP-01')).toBe(false);
  });

  it('solo las pestañas tienen barra inferior', () => {
    expect(rutaConBarraInferior('/mapa')).toBe(true);
    expect(rutaConBarraInferior('/estacion/EST-03')).toBe(false);
  });
});
