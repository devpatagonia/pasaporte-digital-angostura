// Fase 4b, M3: vibraciones (hapticos.ts), estampado con giro y rebote, celebración del aviso de logros y
// confeti. Las vibraciones se simulan con un doble de expo-haptics.
import { AccessibilityInfo, Animated, StyleSheet } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';

import { confeti, duracion, escalaEstampado, pausaVibracion, rotacionEstampado } from '@/tema';
import { AvisoLogros } from './AvisoLogros';
import { Confeti, trayectoriaPieza } from './Confeti';
import { vibrar } from './hapticos';
import { SelloPasaporte } from './SelloPasaporte';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

const impacto = Haptics.impactAsync as jest.Mock;
const notificacion = Haptics.notificationAsync as jest.Mock;
const oculto = { includeHiddenElements: true };

beforeEach(() => {
  jest.clearAllMocks();
  impacto.mockImplementation(() => Promise.resolve());
  notificacion.mockImplementation(() => Promise.resolve());
});

describe('vibrar (hapticos.ts)', () => {
  afterEach(() => jest.useRealTimers());

  it('cada momento tiene su patrón: sello, acierto, error e insignia son distintos', () => {
    jest.useFakeTimers();
    vibrar('sello');
    expect(impacto).toHaveBeenLastCalledWith(Haptics.ImpactFeedbackStyle.Medium);
    vibrar('acierto');
    expect(notificacion).toHaveBeenLastCalledWith(Haptics.NotificationFeedbackType.Success);
    vibrar('error');
    expect(notificacion).toHaveBeenLastCalledWith(Haptics.NotificationFeedbackType.Warning);

    impacto.mockClear();
    vibrar('insignia');
    // Dos golpes: fuerte ahora y suave tras la pausa.
    expect(impacto).toHaveBeenCalledTimes(1);
    expect(impacto).toHaveBeenLastCalledWith(Haptics.ImpactFeedbackStyle.Heavy);
    jest.advanceTimersByTime(pausaVibracion);
    expect(impacto).toHaveBeenCalledTimes(2);
    expect(impacto).toHaveBeenLastCalledWith(Haptics.ImpactFeedbackStyle.Light);
  });

  it('corriente: una ola que crece (suave, medio y fuerte) separada por la pausa', () => {
    jest.useFakeTimers();
    vibrar('corriente');
    expect(impacto).toHaveBeenCalledTimes(1);
    expect(impacto).toHaveBeenLastCalledWith(Haptics.ImpactFeedbackStyle.Light);
    jest.advanceTimersByTime(pausaVibracion);
    expect(impacto).toHaveBeenLastCalledWith(Haptics.ImpactFeedbackStyle.Medium);
    jest.advanceTimersByTime(pausaVibracion);
    expect(impacto).toHaveBeenCalledTimes(3);
    expect(impacto).toHaveBeenLastCalledWith(Haptics.ImpactFeedbackStyle.Heavy);
    expect(notificacion).not.toHaveBeenCalled();
  });

  it('falla en silencio: una promesa rechazada o un error síncrono no salen de vibrar', async () => {
    impacto.mockImplementation(() => Promise.reject(new Error('sin motor de vibración')));
    notificacion.mockImplementation(() => {
      throw new Error('módulo no disponible');
    });
    expect(() => vibrar('sello')).not.toThrow();
    expect(() => vibrar('acierto')).not.toThrow();
    expect(() => vibrar('error')).not.toThrow();
    // Deja correr el rechazo: no queda ninguna promesa sin capturar.
    await act(async () => {});
  });
});

describe('estampado con giro leve y rebote', () => {
  let timing: jest.SpyInstance;
  beforeEach(() => {
    timing = jest.spyOn(Animated, 'timing');
  });
  afterEach(() => timing.mockRestore());

  it('la escala baja con rebote (Easing.back) y el sello gira y se endereza', async () => {
    await render(
      <SelloPasaporte testID="s" numero={2} estado="visitada" ancho={100} conTexto estampar />,
    );
    // Siguen siendo dos animaciones (escala y opacidad): el giro sale de la escala.
    expect(timing).toHaveBeenCalledTimes(2);
    const [, escala] = timing.mock.calls[0];
    expect(escala).toMatchObject({
      toValue: 1,
      duration: duracion.estampado,
      useNativeDriver: true,
    });
    // Easing.back pasa de 1 a mitad de camino: el sello baja de su tamaño y vuelve (rebote).
    const curva = escala.easing as (t: number) => number;
    expect(Math.max(...[0.6, 0.7, 0.8, 0.9].map(curva))).toBeGreaterThan(1);

    const estilo = StyleSheet.flatten(screen.getByTestId('s-estampado').props.style) as {
      transform: Record<string, unknown>[];
    };
    expect(estilo.transform.map((t) => Object.keys(t)[0])).toEqual(['scale', 'rotate']);
    expect(escalaEstampado).toBeGreaterThan(1);
    expect(rotacionEstampado).toBeGreaterThan(0);
  });
});

describe('AvisoLogros: celebración (Fase 4b, M3)', () => {
  let timing: jest.SpyInstance;
  beforeEach(() => {
    jest.useFakeTimers();
    timing = jest.spyOn(Animated, 'timing');
  });
  afterEach(() => {
    timing.mockRestore();
    jest.useRealTimers();
  });

  const aviso = { sello: true, insignias: ['Explorador'] };

  it('sin «celebrar» no vibra ni anima (como antes)', async () => {
    await render(<AvisoLogros aviso={aviso} reducirMovimiento={false} />);
    jest.advanceTimersByTime(duracion.celebracion * 2);
    expect(impacto).not.toHaveBeenCalled();
    expect(notificacion).not.toHaveBeenCalled();
    expect(timing).not.toHaveBeenCalled();
    expect(screen.queryByTestId('aviso-logros-insignia-0-confeti', oculto)).toBeNull();
  });

  it('celebra: vibra el sello al montarse y la insignia tras `duracion.celebracion`; estampa y lanza confeti', async () => {
    await render(<AvisoLogros aviso={aviso} celebrar reducirMovimiento={false} />);
    expect(impacto).toHaveBeenCalledWith(Haptics.ImpactFeedbackStyle.Medium);
    expect(impacto).not.toHaveBeenCalledWith(Haptics.ImpactFeedbackStyle.Heavy);
    await act(async () => {
      jest.advanceTimersByTime(duracion.celebracion);
    });
    expect(impacto).toHaveBeenCalledWith(Haptics.ImpactFeedbackStyle.Heavy);

    // Estampado del sello (2) + halo de la insignia (1) + confeti (1), todo con el driver nativo.
    expect(timing.mock.calls.length).toBeGreaterThanOrEqual(4);
    for (const [, config] of timing.mock.calls) {
      expect(config).toMatchObject({ useNativeDriver: true });
    }
    // El texto del logro sigue escrito: la animación nunca es la única señal.
    expect(screen.getByText('¡Sello obtenido!')).toBeTruthy();
    expect(screen.getByText('Nueva insignia: Explorador')).toBeTruthy();
  });

  it('con «reducir movimiento» no hay movimiento ni confeti, pero sí vibración y el texto', async () => {
    await render(<AvisoLogros aviso={aviso} celebrar reducirMovimiento />);
    expect(timing).not.toHaveBeenCalled();
    expect(screen.queryByTestId('aviso-logros-insignia-0-confeti', oculto)).toBeNull();
    expect(screen.queryByTestId('aviso-logros-insignia-0-brillo', oculto)).toBeNull();
    expect(impacto).toHaveBeenCalledWith(Haptics.ImpactFeedbackStyle.Medium);
    expect(screen.getByText('Nueva insignia: Explorador')).toBeTruthy();
  });

  it('mientras no se sabe si reducir movimiento (null) no anima', async () => {
    await render(<AvisoLogros aviso={aviso} celebrar reducirMovimiento={null} />);
    expect(timing).not.toHaveBeenCalled();
  });

  it('consulta «reducir movimiento» por su cuenta si la pantalla no lo pasa', async () => {
    const consulta = jest
      .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
      .mockResolvedValueOnce(true);
    await render(<AvisoLogros aviso={aviso} celebrar />);
    await act(async () => {});
    expect(consulta).toHaveBeenCalled();
    expect(timing).not.toHaveBeenCalled();
  });

  it('cerrar el aviso antes de tiempo cancela la vibración de la insignia', async () => {
    const vista = await render(<AvisoLogros aviso={aviso} celebrar reducirMovimiento />);
    await vista.unmount();
    jest.advanceTimersByTime(duracion.celebracion);
    expect(impacto).not.toHaveBeenCalledWith(Haptics.ImpactFeedbackStyle.Heavy);
  });
});

describe('Confeti', () => {
  it('inactivo no dibuja nada', async () => {
    await render(<Confeti activo={false} />);
    expect(screen.queryByTestId('confeti', oculto)).toBeNull();
  });

  it('activo: decorativo, oculto al lector y sin toques; una pieza por token', async () => {
    jest.useFakeTimers();
    await render(<Confeti activo />);
    const capa = screen.getByTestId('confeti', oculto);
    expect(capa.props.pointerEvents).toBe('none');
    expect(capa.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(capa.props.accessibilityElementsHidden).toBe(true);
    expect(screen.getByTestId('confeti-origen', oculto).children).toHaveLength(confeti.piezas);
    jest.useRealTimers();
  });

  it('sale del centro del padre: capa con bordes en 0 que centra un origen sin tamaño, sin porcentajes', async () => {
    // Con `left`/`top: '50%'` Yoga usaba el ancho disponible del padre y no su ancho final: la ráfaga del
    // diploma salía a la derecha del trofeo (docs/capturas/etapa-7/fase-4b/13b-diploma-confeti-letra-1.0.png).
    jest.useFakeTimers();
    await render(<Confeti activo />);
    const capa = StyleSheet.flatten(screen.getByTestId('confeti', oculto).props.style);
    expect(capa).toMatchObject({
      position: 'absolute',
      left: 0,
      right: 0,
      top: 0,
      bottom: 0,
      alignItems: 'center',
      justifyContent: 'center',
    });
    const origen = screen.getByTestId('confeti-origen', oculto);
    expect(StyleSheet.flatten(origen.props.style)).toMatchObject({ width: 0, height: 0 });
    expect(StyleSheet.flatten(origen.props.style).position).toBeUndefined();
    // Ningún estilo del confeti (capa, origen ni piezas) se posiciona con porcentajes.
    const estilos = [
      capa,
      StyleSheet.flatten(origen.props.style),
      ...origen.children.map((pieza) =>
        typeof pieza === 'string' ? {} : StyleSheet.flatten(pieza.props.style),
      ),
    ];
    for (const estilo of estilos) {
      for (const valor of Object.values(estilo ?? {})) {
        expect(typeof valor === 'string' && valor.endsWith('%')).toBe(false);
      }
    }
    jest.useRealTimers();
  });

  it('las piezas se reparten en círculo con colores de la paleta (sin azar)', () => {
    const piezas = Array.from({ length: confeti.piezas }, (_, i) =>
      trayectoriaPieza(i, confeti.piezas),
    );
    expect(new Set(piezas.map((p) => p.color)).size).toBeGreaterThan(1);
    for (const p of piezas)
      expect(Math.hypot(p.x, p.y)).toBeLessThanOrEqual(confeti.alcance + 0.001);
    expect(trayectoriaPieza(3, confeti.piezas)).toEqual(trayectoriaPieza(3, confeti.piezas));
  });
});
