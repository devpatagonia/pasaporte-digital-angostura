import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';

import { colores } from '@/tema';
import type { EstadoVoz } from '@/voz/tipos';
import { aparienciaEsfera, EsferaVoz, normalizarNivel } from './EsferaVoz';

const mockWithTiming = jest.fn((valor: number) => valor);
const mockWithSequence = jest.fn((...valores: number[]) => valores[0]);
const mockWithRepeat = jest.fn((valor: number) => valor);
const mockCancelAnimation = jest.fn();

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
    withTiming: (...args: unknown[]) => mockWithTiming(...(args as [number])),
    withSequence: (...args: unknown[]) => mockWithSequence(...(args as number[])),
    withRepeat: (...args: unknown[]) => mockWithRepeat(...(args as [number])),
    cancelAnimation: (...args: unknown[]) => mockCancelAnimation(...args),
  };
});

jest.mock('@expo/vector-icons', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    Ionicons: ({ name, color, testID }: { name: string; color: string; testID?: string }) => (
      <Text testID={testID ?? 'icono'} accessibilityLabel={`${name}:${color}`}>
        {name}
      </Text>
    ),
  };
});

function luminancia(hex: string): number {
  const canales = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * canales[0] + 0.7152 * canales[1] + 0.0722 * canales[2];
}

function contraste(a: string, b: string): number {
  const [claro, oscuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (claro + 0.05) / (oscuro + 0.05);
}

const TODOS_LOS_ESTADOS: EstadoVoz[] = [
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

beforeEach(() => {
  jest.clearAllMocks();
});

describe('EsferaVoz', () => {
  it('usa solo colores de src/tema/ y cumple contraste >= 4,5:1 en todos los estados', () => {
    const paleta = new Set<string>(Object.values(colores));
    for (const estado of TODOS_LOS_ESTADOS) {
      const a = aparienciaEsfera(estado);
      expect(paleta.has(a.nucleo)).toBe(true);
      expect(paleta.has(a.halo)).toBe(true);
      expect(paleta.has(a.borde)).toBe(true);
      expect(paleta.has(a.colorIcono)).toBe(true);
      expect(contraste(a.colorIcono, a.nucleo)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('normaliza nivel al rango [0, 1]', () => {
    expect(normalizarNivel(-0.5)).toBe(0);
    expect(normalizarNivel(0.4)).toBe(0.4);
    expect(normalizarNivel(2)).toBe(1);
    expect(normalizarNivel(Number.NaN)).toBe(0);
    expect(normalizarNivel(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it('es decorativa y se oculta al lector de pantalla', async () => {
    await render(<EsferaVoz estado="escuchando" nivel={0.5} reducirMovimiento={false} />);
    expect(screen.queryByTestId('esfera-voz')).toBeNull();
    const raiz = screen.getByTestId('esfera-voz', { includeHiddenElements: true });
    expect(raiz.props.accessible).toBe(false);
    expect(raiz.props.accessibilityElementsHidden).toBe(true);
    expect(raiz.props.importantForAccessibility).toBe('no-hide-descendants');
  });

  it('reacciona a nivel con Reanimated cuando está escuchando y sin reducir movimiento', async () => {
    const { rerender } = await render(
      <EsferaVoz estado="escuchando" nivel={0} reducirMovimiento={false} />,
    );
    const primeraEscala = mockWithTiming.mock.calls[0]?.[0];
    mockWithTiming.mockClear();

    await rerender(<EsferaVoz estado="escuchando" nivel={0.8} reducirMovimiento={false} />);
    const segundaEscala = mockWithTiming.mock.calls[0]?.[0];
    expect(segundaEscala).toBeGreaterThan(primeraEscala);

    const nucleo = screen.getByTestId('esfera-voz-nucleo', { includeHiddenElements: true });
    const estiloNucleo = StyleSheet.flatten(nucleo.props.style);
    expect(estiloNucleo.backgroundColor).toBe(colores.primario);
  });

  it('anima un pulso continuo al hablar y al procesar cuando no hay reducir movimiento', async () => {
    await render(<EsferaVoz estado="hablando" nivel={0} reducirMovimiento={false} />);
    expect(mockWithRepeat).toHaveBeenCalled();

    jest.clearAllMocks();
    await render(<EsferaVoz estado="procesando" nivel={0} reducirMovimiento={false} />);
    expect(mockWithRepeat).toHaveBeenCalled();
  });

  it('respeta reducir movimiento (true y null) y cancela cualquier animación', async () => {
    const { rerender } = await render(
      <EsferaVoz estado="escuchando" nivel={0.9} reducirMovimiento={true} />,
    );
    expect(mockCancelAnimation).toHaveBeenCalled();
    expect(mockWithTiming).not.toHaveBeenCalled();
    expect(mockWithRepeat).not.toHaveBeenCalled();

    jest.clearAllMocks();
    await rerender(<EsferaVoz estado="hablando" nivel={0} reducirMovimiento={null} />);
    expect(mockCancelAnimation).toHaveBeenCalled();
    expect(mockWithTiming).not.toHaveBeenCalled();
    expect(mockWithRepeat).not.toHaveBeenCalled();
  });

  it('cambia el ícono y color de núcleo según el estado', async () => {
    const { rerender } = await render(
      <EsferaVoz estado="silenciado" nivel={0} reducirMovimiento={true} />,
    );
    expect(
      screen.getByTestId('esfera-voz-icono', { includeHiddenElements: true }).props.children,
    ).toBe('mic-off');
    expect(
      StyleSheet.flatten(
        screen.getByTestId('esfera-voz-nucleo', { includeHiddenElements: true }).props.style,
      ).backgroundColor,
    ).toBe(colores.superficie);

    await rerender(<EsferaVoz estado="error" nivel={0} reducirMovimiento={true} />);
    expect(
      screen.getByTestId('esfera-voz-icono', { includeHiddenElements: true }).props.children,
    ).toBe('alert-circle');
    expect(
      StyleSheet.flatten(
        screen.getByTestId('esfera-voz-nucleo', { includeHiddenElements: true }).props.style,
      ).backgroundColor,
    ).toBe(colores.error);
  });
});
