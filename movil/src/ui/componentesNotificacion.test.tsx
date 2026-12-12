import { AccessibilityInfo, Platform, Pressable, StyleSheet, Text } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { colores, duracionMinimaNotificacion, tactilMinimo } from '@/tema';
import {
  Notificacion,
  PISTA_NOTIFICACION,
  ProveedorNotificaciones,
  tiempoVisibleNotificacion,
  useNotificacion,
  type DatosNotificacion,
} from '@/ui';

// El ícono se dibuja como una vista con su nombre: así se comprueba que el estado lleva ícono.
jest.mock('@expo/vector-icons', () => {
  const { View } = jest.requireActual('react-native');
  return {
    Ionicons: ({ name, testID }: { name: string; testID?: string }) => (
      <View testID={testID} accessibilityHint={name} />
    ),
  };
});
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View };
});

const oculto = { includeHiddenElements: true } as const;
const estilo = (el: { props: Record<string, unknown> }) =>
  StyleSheet.flatten(el.props.style as never) as Record<string, unknown>;
const estiloPresionable = (el: { props: Record<string, unknown> }, pressed = false) => {
  const style = el.props.style as unknown;
  return StyleSheet.flatten(
    (typeof style === 'function' ? style({ pressed }) : style) as never,
  ) as Record<string, unknown>;
};

async function conPlataforma(os: 'ios' | 'android', cuerpo: () => Promise<void>) {
  const original = Platform.OS;
  Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
  try {
    await cuerpo();
  } finally {
    Object.defineProperty(Platform, 'OS', { value: original, configurable: true });
  }
}

/** Deja correr las promesas pendientes (consultas de accesibilidad) con temporizadores falsos. */
const vaciarPromesas = () => act(async () => {});

beforeEach(() => {
  jest.clearAllMocks();
  jest.useRealTimers();
  jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValue(false);
  jest.mocked(AccessibilityInfo.getRecommendedTimeoutMillis).mockResolvedValue(false as never);
});
afterEach(() => jest.useRealTimers());

describe('Notificacion', () => {
  const montar = (extra: Partial<DatosNotificacion> = {}, onCerrada = jest.fn()) =>
    render(
      <Notificacion
        texto="[PRUEBA] Datos enviados."
        reducirMovimiento
        onCerrada={onCerrada}
        {...extra}
      />,
    );

  it('ícono + texto oscuro sobre blanco; rol alert, etiqueta y pista; toda la tarjeta ≥ 44 pt y sin alto fijo', async () => {
    await montar();
    const tarjeta = screen.getByRole('alert');
    expect(tarjeta.props.accessibilityLabel).toBe('[PRUEBA] Datos enviados.');
    expect(tarjeta.props.accessibilityHint).toBe(PISTA_NOTIFICACION);
    expect(estiloPresionable(tarjeta).minHeight as number).toBeGreaterThanOrEqual(tactilMinimo);
    expect(estiloPresionable(tarjeta).height).toBeUndefined();
    expect(estiloPresionable(tarjeta).backgroundColor).toBe(colores.fondo);
    expect(estilo(screen.getByText('[PRUEBA] Datos enviados.')).color).toBe(colores.texto);
    // El estado no va solo en el color: ícono ✓ (éxito) o «i» (información).
    expect(screen.getByTestId('notificacion-icono', oculto).props.accessibilityHint).toBe(
      'checkmark',
    );
  });

  it('tipo info: ícono de información', async () => {
    await montar({ tipo: 'info' });
    expect(screen.getByTestId('notificacion-icono', oculto).props.accessibilityHint).toBe(
      'information',
    );
  });

  it('se cierra al tocarla', async () => {
    const onCerrada = jest.fn();
    await montar({}, onCerrada);
    await fireEvent.press(screen.getByRole('alert'));
    expect(onCerrada).toHaveBeenCalledTimes(1);
    // Un segundo toque mientras se cierra no la cierra dos veces.
    await fireEvent.press(screen.getByRole('alert'));
    expect(onCerrada).toHaveBeenCalledTimes(1);
  });

  it('se cierra sola, pero nunca antes de 6 s', async () => {
    jest.useFakeTimers();
    const onCerrada = jest.fn();
    await montar({}, onCerrada);
    await vaciarPromesas();
    await act(async () => {
      jest.advanceTimersByTime(duracionMinimaNotificacion - 1);
    });
    expect(onCerrada).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(2000);
    });
    expect(onCerrada).toHaveBeenCalledTimes(1);
  });

  it('persistente o con lector de pantalla activo: no se cierra sola', async () => {
    jest.useFakeTimers();
    const onCerradaPersistente = jest.fn();
    const primera = await montar({ persistente: true }, onCerradaPersistente);
    await vaciarPromesas();
    await act(async () => {
      jest.advanceTimersByTime(60000);
    });
    expect(onCerradaPersistente).not.toHaveBeenCalled();
    await primera.unmount();

    jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValue(true);
    const onCerradaLector = jest.fn();
    await montar({}, onCerradaLector);
    await vaciarPromesas();
    await act(async () => {
      jest.advanceTimersByTime(60000);
    });
    expect(onCerradaLector).not.toHaveBeenCalled();
  });

  it.each([
    ['ios', 1],
    ['android', 0],
  ] as const)(
    'en %s se anuncia explícitamente %i vez (Android la lee por la región viva)',
    async (os, veces) => {
      await conPlataforma(os, async () => {
        const anunciar = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
        await montar();
        expect(anunciar.mock.calls.filter(([t]) => t === '[PRUEBA] Datos enviados.')).toHaveLength(
          veces,
        );
        anunciar.mockRestore();
      });
    },
  );

  it('con «reducir movimiento» aparece sin desplazamiento ni opacidad animada', async () => {
    await montar();
    const plano = estilo(screen.getByTestId('notificacion-envoltura'));
    expect(plano.transform).toBeUndefined();
    expect(plano.opacity).toBeUndefined();
  });
});

describe('tiempoVisibleNotificacion', () => {
  it('nunca menos de 6 s; en Android respeta un «Tiempo para actuar» mayor', async () => {
    expect(await tiempoVisibleNotificacion()).toBeGreaterThanOrEqual(duracionMinimaNotificacion);
    await conPlataforma('android', async () => {
      jest.mocked(AccessibilityInfo.getRecommendedTimeoutMillis).mockResolvedValue(20000);
      expect(await tiempoVisibleNotificacion()).toBe(20000);
      jest.mocked(AccessibilityInfo.getRecommendedTimeoutMillis).mockResolvedValue(1000);
      expect(await tiempoVisibleNotificacion()).toBeGreaterThanOrEqual(duracionMinimaNotificacion);
    });
  });

  it('con lector de pantalla activo no hay cierre automático (null)', async () => {
    jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValue(true);
    expect(await tiempoVisibleNotificacion()).toBeNull();
  });
});

describe('ProveedorNotificaciones y useNotificacion', () => {
  function Disparador({ datos }: { datos: DatosNotificacion | string }) {
    const { notificar } = useNotificacion();
    return (
      <Pressable accessibilityRole="button" onPress={() => notificar(datos)}>
        <Text>Disparar</Text>
      </Pressable>
    );
  }

  beforeEach(() => {
    // Sin animación: el cierre es inmediato y la prueba no depende de cuadros de animación.
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
  });

  it('muestra la notificación desde cualquier pantalla, dentro de una región viva «polite» siempre montada', async () => {
    await render(
      <ProveedorNotificaciones>
        <Disparador datos="[PRUEBA] Borramos los datos de esta visita." />
      </ProveedorNotificaciones>,
    );
    const region = screen.getByTestId('region-notificaciones');
    expect(region.props.accessibilityLiveRegion).toBe('polite');
    expect(region.props.pointerEvents).toBe('box-none');
    expect(screen.queryByRole('alert')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Disparar' }));
    expect(screen.getByRole('alert').props.accessibilityLabel).toBe(
      '[PRUEBA] Borramos los datos de esta visita.',
    );
    await fireEvent.press(screen.getByRole('alert'));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    expect(screen.getByTestId('region-notificaciones')).toBe(region);
  });

  it('una a la vez: la nueva reemplaza a la anterior', async () => {
    await render(
      <ProveedorNotificaciones>
        <Disparador datos={{ texto: '[PRUEBA] Uno', tipo: 'info' }} />
      </ProveedorNotificaciones>,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Disparar' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Disparar' }));
    expect(screen.getAllByRole('alert')).toHaveLength(1);
  });

  it('sin proveedor no falla (la acción ya se hizo; solo no hay toast)', async () => {
    await render(<Disparador datos="[PRUEBA] Sin proveedor" />);
    await fireEvent.press(screen.getByRole('button', { name: 'Disparar' }));
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
