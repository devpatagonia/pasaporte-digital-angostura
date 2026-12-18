import { fireEvent, render, screen } from '@testing-library/react-native';

import type { DependenciasAsistente } from '@/asistente/clienteAsistente';
import { AsistenteFlotante, reiniciarAvisoAsistente, TEXTO_SIN_CONEXION } from '@/ui';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-crypto', () => ({ randomUUID: () => '5f1b6c0e-3b1c-4c6e-9b5e-2f6f6f6f6f6f' }));
jest.mock('expo-router', () => ({ usePathname: () => '/mapa' }));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return {
    SafeAreaView: View,
    useSafeAreaInsets: () => ({ top: 0, bottom: 10, left: 0, right: 0 }),
  };
});

function respuesta(estado: number, cuerpo: unknown, cabeceras: Record<string, string> = {}) {
  return {
    status: estado,
    ok: estado >= 200 && estado < 300,
    headers: { get: (n: string) => cabeceras[n] ?? null },
    json: async () => cuerpo,
  };
}

function montar(fetchFalso: jest.Mock, props: { activo?: boolean; ruta?: string } = {}) {
  const dependencias: DependenciasAsistente = {
    urlBase: 'https://servidor.local',
    fetch: fetchFalso as unknown as typeof fetch,
    idCliente: '5f1b6c0e-3b1c-4c6e-9b5e-2f6f6f6f6f6f',
  };
  return render(<AsistenteFlotante activo dependencias={dependencias} ruta="/mapa" {...props} />);
}

const enLinea = () =>
  jest
    .fn()
    .mockImplementation(async (url: string) =>
      url.endsWith('/salud')
        ? respuesta(200, {})
        : respuesta(200, { respuesta: 'Tiene 8 estaciones.' }),
    );

beforeEach(() => reiniciarAvisoAsistente());

describe('Asistente del Centro (burbuja y chat)', () => {
  it('no se dibuja con la función apagada ni en rutas que no la admiten', async () => {
    await montar(enLinea(), { activo: false });
    expect(screen.queryByTestId('burbuja-asistente')).toBeNull();
  });

  it.each(['/escanear', '/desafio/EST-01', '/quiz', '/diploma', '/ajustes', '/bienvenida'])(
    'no aparece en %s',
    async (ruta) => {
      await montar(enLinea(), { ruta });
      expect(screen.queryByTestId('burbuja-asistente')).toBeNull();
    },
  );

  it('aparece en Mapa con su etiqueta accesible', async () => {
    await montar(enLinea());
    const burbuja = screen.getByTestId('burbuja-asistente');
    expect(burbuja.props.accessibilityLabel).toBe('Asistente del Centro');
    expect(burbuja.props.accessibilityRole).toBe('button');
  });

  it('la primera vez pide aceptar el aviso; «Ahora no» cierra sin llamar a la red', async () => {
    const f = enLinea();
    await montar(f);
    await fireEvent.press(screen.getByTestId('burbuja-asistente'));
    expect(screen.getByText('Aceptar y continuar')).toBeTruthy();
    expect(screen.getByText(/No escribas datos personales/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('asistente-ahora-no'));
    expect(f).not.toHaveBeenCalled();
  });

  it('con conexión: acepta, pregunta y muestra la respuesta', async () => {
    const f = enLinea();
    await montar(f);
    await fireEvent.press(screen.getByTestId('burbuja-asistente'));
    await fireEvent.press(screen.getByTestId('asistente-aceptar'));
    expect(await screen.findByTestId('asistente-campo')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('asistente-campo'), '¿Cuántas estaciones hay?');
    await fireEvent.press(screen.getByTestId('asistente-enviar'));
    expect(await screen.findByText('Tiene 8 estaciones.')).toBeTruthy();
    expect(screen.getByText('¿Cuántas estaciones hay?')).toBeTruthy();
    const llamadaChat = f.mock.calls.find((c) => String(c[0]).endsWith('/chat'));
    expect(JSON.parse(llamadaChat?.[1].body).mensajes).toEqual([
      { rol: 'usuario', texto: '¿Cuántas estaciones hay?' },
    ]);
  });

  it('una sugerencia envía la pregunta', async () => {
    await montar(enLinea());
    await fireEvent.press(screen.getByTestId('burbuja-asistente'));
    await fireEvent.press(screen.getByTestId('asistente-aceptar'));
    await fireEvent.press(await screen.findByText('¿Qué especies puedo ver?'));
    expect(await screen.findByText('Tiene 8 estaciones.')).toBeTruthy();
  });

  it('sin conexión: muestra que no está disponible, sin tocar el resto, y permite reintentar', async () => {
    const f = jest.fn().mockRejectedValue(new TypeError('Network request failed'));
    await montar(f);
    await fireEvent.press(screen.getByTestId('burbuja-asistente'));
    await fireEvent.press(screen.getByTestId('asistente-aceptar'));
    expect(await screen.findByText(TEXTO_SIN_CONEXION)).toBeTruthy();
    expect(screen.queryByTestId('asistente-campo')).toBeNull();
    // Vuelve la conexión.
    f.mockImplementation(async () => respuesta(200, {}));
    await fireEvent.press(screen.getByTestId('asistente-reintentar'));
    expect(await screen.findByTestId('asistente-campo')).toBeTruthy();
  });

  it('si la conexión se cae a mitad de la conversación, vuelve al aviso de no disponible', async () => {
    const f = jest.fn().mockImplementation(async (url: string) => {
      if (url.endsWith('/salud')) return respuesta(200, {});
      throw new TypeError('Network request failed');
    });
    await montar(f);
    await fireEvent.press(screen.getByTestId('burbuja-asistente'));
    await fireEvent.press(screen.getByTestId('asistente-aceptar'));
    await fireEvent.changeText(await screen.findByTestId('asistente-campo'), 'Hola');
    await fireEvent.press(screen.getByTestId('asistente-enviar'));
    expect(await screen.findByText(TEXTO_SIN_CONEXION)).toBeTruthy();
  });

  it('avisa del límite de uso con la espera que indica el servidor', async () => {
    const f = jest
      .fn()
      .mockImplementation(async (url: string) =>
        url.endsWith('/salud') ? respuesta(200, {}) : respuesta(429, {}, { 'Retry-After': '30' }),
      );
    await montar(f);
    await fireEvent.press(screen.getByTestId('burbuja-asistente'));
    await fireEvent.press(screen.getByTestId('asistente-aceptar'));
    await fireEvent.changeText(await screen.findByTestId('asistente-campo'), 'Hola');
    await fireEvent.press(screen.getByTestId('asistente-enviar'));
    expect(await screen.findByText(/Espera 30 segundos/)).toBeTruthy();
  });

  it('al cerrar y volver a abrir conserva la conversación y no repite el aviso', async () => {
    await montar(enLinea());
    await fireEvent.press(screen.getByTestId('burbuja-asistente'));
    await fireEvent.press(screen.getByTestId('asistente-aceptar'));
    await fireEvent.changeText(await screen.findByTestId('asistente-campo'), 'Hola');
    await fireEvent.press(screen.getByTestId('asistente-enviar'));
    await screen.findByText('Tiene 8 estaciones.');
    await fireEvent.press(screen.getByTestId('asistente-cerrar'));
    await fireEvent.press(screen.getByTestId('burbuja-asistente'));
    expect(screen.queryByText('Aceptar y continuar')).toBeNull();
    expect(await screen.findByText('Tiene 8 estaciones.')).toBeTruthy();
  });

  it('no usa textos que digan «prueba»', async () => {
    await montar(enLinea());
    await fireEvent.press(screen.getByTestId('burbuja-asistente'));
    expect(JSON.stringify(screen.toJSON()).toLowerCase()).not.toContain('prueba');
  });
});
