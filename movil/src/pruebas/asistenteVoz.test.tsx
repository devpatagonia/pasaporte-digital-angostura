import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';

import AsistenteVoz, {
  infoEstadoVoz,
  mensajeErrorVoz,
  PantallaVoz,
  reiniciarAvisoVoz,
  TEXTO_AVISO_VOZ,
} from '@/app/asistente-voz';
import { ProveedorIdioma } from '@/idiomas/Idioma';
import { enIngles } from '@/idiomas/traduccion';
import { tactilMinimo } from '@/tema';
import type { ConversacionVoz, ErrorVoz, EstadoVoz } from '@/voz/tipos';

const mockBack = jest.fn();
const mockReplace = jest.fn();
let mockCanGoBack = true;

jest.mock('expo-router', () => ({
  useRouter: () => ({
    back: mockBack,
    replace: mockReplace,
    canGoBack: () => mockCanGoBack,
  }),
}));

// La ruta por defecto usa el gancho real (micrófono y voz del teléfono); aquí basta una conversación inactiva.
jest.mock('@/voz/useConversacionVoz', () => ({
  useConversacionVoz: () => ({
    estado: 'inactivo',
    nivel: 0,
    turnos: [],
    error: null,
    esperaSegundos: null,
    idioma: 'es',
    iniciar: async () => undefined,
    silenciar: () => undefined,
    reanudar: () => undefined,
    interrumpir: () => undefined,
    terminar: () => undefined,
  }),
}));

jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: { View },
    Easing: {
      quad: (t: number) => t,
      ease: (t: number) => t,
      out: (fn: (t: number) => number) => fn,
      inOut: (fn: (t: number) => number) => fn,
    },
    useSharedValue: (inicial: number) => {
      const { useRef } = jest.requireActual('react');
      return useRef({ value: inicial }).current;
    },
    useAnimatedStyle: (fn: () => Record<string, unknown>) => fn(),
    withTiming: (valor: number) => valor,
    withSequence: (...valores: number[]) => valores[0],
    withRepeat: (valor: number) => valor,
    cancelAnimation: jest.fn(),
  };
});

jest.mock('@expo/vector-icons', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    Ionicons: ({ name, testID }: { name: string; testID?: string }) => (
      <Text testID={testID}>{name}</Text>
    ),
  };
});

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
}));

jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View };
});

function crearConversacion(sobreescritura: Partial<ConversacionVoz> = {}): ConversacionVoz {
  return {
    estado: 'inactivo',
    nivel: 0,
    turnos: [],
    error: null,
    esperaSegundos: null,
    idioma: 'es',
    iniciar: jest.fn(async () => undefined),
    silenciar: jest.fn(),
    reanudar: jest.fn(),
    interrumpir: jest.fn(),
    terminar: jest.fn(),
    ...sobreescritura,
  };
}

async function aceptarAviso(conversacion: ConversacionVoz, props: Record<string, unknown> = {}) {
  const resultado = await render(<PantallaVoz conversacion={conversacion} {...props} />);
  if (screen.queryByTestId('voz-aviso-aceptar')) {
    await fireEvent.press(screen.getByTestId('voz-aviso-aceptar'));
  }
  return resultado;
}

beforeEach(() => {
  reiniciarAvisoVoz();
  mockCanGoBack = true;
  jest.clearAllMocks();
});

describe('PantallaVoz (modo voz del asistente)', () => {
  it('muestra el aviso exacto antes del primer uso y respeta «Prefiero escribir»', async () => {
    const conv = crearConversacion();
    const onEscribir = jest.fn();
    await render(<PantallaVoz conversacion={conv} onEscribir={onEscribir} />);

    expect(screen.getByText(TEXTO_AVISO_VOZ)).toBeTruthy();
    expect(screen.getByText('Aceptar y conversar')).toBeTruthy();
    expect(screen.getByText('Prefiero escribir')).toBeTruthy();
    expect(conv.iniciar).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('voz-aviso-escribir'));
    expect(onEscribir).toHaveBeenCalledTimes(1);
    expect(conv.iniciar).not.toHaveBeenCalled();
  });

  it('acepta el aviso, inicia la conversación y recuerda la decisión al volver a entrar', async () => {
    const conv1 = crearConversacion();
    const { unmount } = await render(<PantallaVoz conversacion={conv1} />);
    await fireEvent.press(screen.getByTestId('voz-aviso-aceptar'));
    expect(conv1.iniciar).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('voz-esfera', { includeHiddenElements: true })).toBeTruthy();
    await unmount();

    const conv2 = crearConversacion();
    await render(<PantallaVoz conversacion={conv2} />);
    expect(screen.queryByTestId('voz-aviso-aceptar')).toBeNull();
    expect(screen.getByTestId('voz-esfera', { includeHiddenElements: true })).toBeTruthy();
    expect(conv2.iniciar).toHaveBeenCalledTimes(1);
  });

  it.each<EstadoVoz>([
    'inactivo',
    'pidiendo_permiso',
    'sin_permiso',
    'escuchando',
    'procesando',
    'hablando',
    'silenciado',
    'en_pausa',
    'error',
  ])('muestra texto e ícono accesibles para el estado %s', async (estado) => {
    const conv = crearConversacion({ estado });
    await aceptarAviso(conv);
    const info = infoEstadoVoz(estado);
    const bloqueEstado = screen.getByTestId('voz-estado');
    expect(bloqueEstado.props.accessibilityLiveRegion).toBe('polite');
    expect(bloqueEstado.props.accessibilityLabel).toBe(info.texto);
    expect(screen.getByText(info.texto)).toBeTruthy();
    expect(screen.getByTestId('voz-estado-icono').props.children).toBe(info.icono);
  });

  it('muestra la última transcripción y la última respuesta con regiones vivas', async () => {
    const conv = crearConversacion({
      estado: 'escuchando',
      nivel: 0.6,
      turnos: [
        { id: '1', rol: 'usuario', texto: 'Primera pregunta' },
        { id: '2', rol: 'asistente', texto: 'Primera respuesta' },
        { id: '3', rol: 'usuario', texto: '¿Dónde queda el embalse?' },
        {
          id: '4',
          rol: 'asistente',
          texto: 'El embalse Angostura está entre Santa Bárbara y Quilaco.',
          fuentes: [{ titulo: 'Angostura del Biobío', url: 'https://ejemplo.cl/embalse' }],
        },
      ],
    });
    const onAbrirFuente = jest.fn();
    await aceptarAviso(conv, { onAbrirFuente });

    expect(screen.queryByText('Primera pregunta')).toBeNull();
    expect(screen.queryByText('Primera respuesta')).toBeNull();
    expect(screen.getByText('¿Dónde queda el embalse?')).toBeTruthy();
    expect(
      screen.getByText('El embalse Angostura está entre Santa Bárbara y Quilaco.'),
    ).toBeTruthy();

    expect(screen.getByLabelText('Dijiste: ¿Dónde queda el embalse?')).toBeTruthy();
    expect(
      screen.getByLabelText('Asistente: El embalse Angostura está entre Santa Bárbara y Quilaco.'),
    ).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Fuente: Angostura del Biobío'));
    expect(onAbrirFuente).toHaveBeenCalledWith({
      titulo: 'Angostura del Biobío',
      url: 'https://ejemplo.cl/embalse',
    });
  });

  it('alterna Silenciar / Activar y solo muestra Interrumpir al hablar', async () => {
    const conv = crearConversacion({ estado: 'escuchando', nivel: 0.4 });
    const { rerender } = await aceptarAviso(conv);

    expect(screen.queryByTestId('voz-interrumpir')).toBeNull();
    await fireEvent.press(screen.getByTestId('voz-alternar-microfono'));
    expect(conv.silenciar).toHaveBeenCalledTimes(1);

    await rerender(<PantallaVoz conversacion={{ ...conv, estado: 'silenciado', nivel: 0 }} />);
    expect(screen.getByText('Activar micrófono')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('voz-alternar-microfono'));
    expect(conv.reanudar).toHaveBeenCalledTimes(1);

    await rerender(<PantallaVoz conversacion={{ ...conv, estado: 'hablando', nivel: 0 }} />);
    const interrumpir = screen.getByTestId('voz-interrumpir');
    expect(interrumpir).toBeTruthy();
    await fireEvent.press(interrumpir);
    expect(conv.interrumpir).toHaveBeenCalledTimes(1);
  });

  it('Terminar detiene la conversación y navega atrás', async () => {
    const conv = crearConversacion({ estado: 'escuchando' });
    await aceptarAviso(conv);
    await fireEvent.press(screen.getByTestId('voz-terminar'));
    expect(conv.terminar).toHaveBeenCalledTimes(1);
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  it('sin permiso de micrófono ofrece «Escribir mi pregunta» y reintentar', async () => {
    const conv = crearConversacion({ estado: 'sin_permiso' });
    const onEscribir = jest.fn();
    await aceptarAviso(conv, { onEscribir });

    expect(screen.getByTestId('voz-sin-permiso')).toBeTruthy();
    expect(screen.getByText('Escribir mi pregunta')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('voz-reintentar-permiso'));
    expect(conv.iniciar).toHaveBeenCalledTimes(2);

    await fireEvent.press(screen.getByTestId('voz-escribir'));
    expect(conv.terminar).toHaveBeenCalledTimes(1);
    expect(onEscribir).toHaveBeenCalledTimes(1);
  });

  it.each<ErrorVoz>([
    'sin_conexion',
    'limite',
    'no_disponible',
    'no_te_escuche',
    'microfono',
    'lectura',
  ])('muestra el aviso de error accesible para %s', async (error) => {
    const conv = crearConversacion({ estado: 'error', error, esperaSegundos: 25 });
    await aceptarAviso(conv);
    const esperado = mensajeErrorVoz(error, 25)!;
    const alerta = screen.getByTestId('voz-error');
    expect(alerta.props.accessibilityRole).toBe('alert');
    expect(screen.getByText(esperado)).toBeTruthy();
  });

  it('cumple tamaños táctiles mínimos y no usa textos que digan «prueba»', async () => {
    const conv = crearConversacion({ estado: 'hablando' });
    await aceptarAviso(conv);

    for (const id of ['voz-volver', 'voz-interrumpir', 'voz-alternar-microfono', 'voz-terminar']) {
      const estilo = StyleSheet.flatten(screen.getByTestId(id).props.style);
      const alto = estilo.minHeight ?? estilo.height;
      expect(alto).toBeGreaterThanOrEqual(tactilMinimo);
    }
    expect(JSON.stringify(screen.toJSON()).toLowerCase()).not.toContain('prueba');
  });

  it('traduce el aviso y los controles al inglés', async () => {
    const conv = crearConversacion({ estado: 'hablando', idioma: 'en' });
    await render(
      <ProveedorIdioma inicial="en">
        <PantallaVoz conversacion={conv} />
      </ProveedorIdioma>,
    );
    expect(screen.getByText('Accept and talk')).toBeTruthy();
    expect(screen.getByText('I prefer to type')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('voz-aviso-aceptar'));
    expect(screen.getByText('Speaking…')).toBeTruthy();
    expect(screen.getByText('Interrupt')).toBeTruthy();
    expect(screen.getByText('Mute microphone')).toBeTruthy();
    expect(screen.getByText('End')).toBeTruthy();
  });

  it('exporta la ruta por defecto AsistenteVoz', async () => {
    await render(<AsistenteVoz />);
    expect(screen.getByTestId('pantalla-asistente-voz-aviso')).toBeTruthy();
  });

  it('traduce al inglés todos los estados y errores del modo voz', () => {
    const estados: EstadoVoz[] = [
      'inactivo',
      'pidiendo_permiso',
      'sin_permiso',
      'escuchando',
      'procesando',
      'hablando',
      'silenciado',
      'en_pausa',
      'error',
    ];
    for (const estado of estados) {
      const texto = infoEstadoVoz(estado).texto;
      expect(enIngles(texto)).not.toBe(texto);
    }

    const errores: ErrorVoz[] = [
      'sin_conexion',
      'limite',
      'no_disponible',
      'no_te_escuche',
      'microfono',
      'lectura',
    ];
    for (const error of errores) {
      const texto = mensajeErrorVoz(error, 15)!;
      expect(enIngles(texto)).not.toBe(texto);
    }
    const sinEspera = mensajeErrorVoz('limite', null)!;
    expect(enIngles(sinEspera)).not.toBe(sinEspera);
  });
});

describe('Selector de voz', () => {
  it('cambia la voz, la recuerda y avisa cuando responde la del teléfono', async () => {
    const Almacen = jest.requireMock('expo-secure-store');
    const elegirVoz = jest.fn();
    const conv = crearConversacion({ voz: 'Sulafat', elegirVoz, vozRespaldo: true });
    await aceptarAviso(conv);
    expect(screen.getByText('Voz de la respuesta')).toBeTruthy();
    expect(screen.getByTestId('voz-opcion-Sulafat').props.accessibilityState).toMatchObject({
      selected: true,
    });
    expect(screen.getByTestId('voz-respaldo')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('voz-opcion-telefono'));
    expect(elegirVoz).toHaveBeenCalledWith('telefono');
    expect(Almacen.setItemAsync).toHaveBeenCalledWith('pasaporte.voz', 'telefono');
  });

  it('sin selector cuando la conversación no ofrece voces', async () => {
    await aceptarAviso(crearConversacion());
    expect(screen.queryByTestId('voz-selector')).toBeNull();
  });
});
