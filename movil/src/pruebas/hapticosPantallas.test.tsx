// Vibraciones en las pantallas reales (Fase 4b, M3), contra SQLite real: sello registrado (Estación) y
// respuesta del Desafío (acierto y error con patrones distintos). expo-haptics se simula.
import { AccessibilityInfo } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';

import Desafio from '@/app/desafio/[id]';
import Estacion from '@/app/estacion/[codigo]';
import { cargarContenido } from '@/datos/cargaContenido';
import {
  crearBaseDePrueba,
  dependenciasDePrueba,
  leerContenidoPrueba,
  type BaseDePrueba,
} from '@/datos/pruebas/utilidades';
import { iniciarSesion } from '@/datos/repoSesion';
import { registrarVisita } from '@/datos/repoVisitas';
import { guardarAviso, vaciarAvisos } from '@/estado/avisosEstacion';

const mockDatos: { db: unknown; dependencias: unknown; sesion: unknown } = {
  db: null,
  dependencias: null,
  sesion: null,
};
let mockCodigo = 'EST-03';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-image', () => {
  const { View } = jest.requireActual('react-native');
  return { Image: (props: Record<string, unknown>) => <View {...props} /> };
});
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View };
});
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native');
  const { useEffect } = jest.requireActual('react');
  return {
    useLocalSearchParams: () => ({ codigo: mockCodigo, id: mockCodigo }),
    useRouter: () => ({
      back: jest.fn(),
      replace: jest.fn(),
      push: jest.fn(),
      canGoBack: () => true,
    }),
    Redirect: ({ href }: { href: string }) => <Text testID="redireccion">{href}</Text>,
    useFocusEffect: (efecto: () => void | (() => void)) => {
      useEffect(() => efecto(), [efecto]);
    },
  };
});
jest.mock('@/datos/expo/ProveedorDatos', () => ({ useDatos: () => mockDatos }));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

describe('Vibraciones en pantalla (Fase 4b, M3)', () => {
  let base: BaseDePrueba;

  beforeEach(async () => {
    jest.clearAllMocks();
    vaciarAvisos();
    // Sin movimiento: aquí solo importan las vibraciones (no dependen de «reducir movimiento»).
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    base = await crearBaseDePrueba();
    const deps = dependenciasDePrueba();
    await cargarContenido(base.db, leerContenidoPrueba(), deps);
    const { sesion } = await iniciarSesion(base.db, deps);
    Object.assign(mockDatos, { db: base.db, dependencias: deps, sesion });
  });
  afterEach(() => base.limpiar());

  it('Estación: vibra una vez al mostrar el sello recién registrado; al volver a abrirla, no', async () => {
    mockCodigo = 'EST-01';
    // Lo mismo que deja el lector tras registrar la visita (abrirEstacionPorCodigo).
    await registrarVisita(
      base.db,
      { entrada: 'EST-01', metodo: 'qr' },
      mockDatos.dependencias as never,
    );
    guardarAviso('EST-01', { sello: true, insignias: [] });
    const vista = await render(<Estacion />);
    expect(await screen.findByText('¡Sello obtenido!')).toBeTruthy();
    expect(Haptics.impactAsync).toHaveBeenCalledWith(Haptics.ImpactFeedbackStyle.Medium);
    await vista.unmount();

    jest.clearAllMocks();
    await render(<Estacion />);
    expect((await screen.findAllByText('Ciclo de la vida')).length).toBeGreaterThan(0);
    expect(screen.queryByText('¡Sello obtenido!')).toBeNull();
    await act(async () => {});
    expect(Haptics.impactAsync).not.toHaveBeenCalledWith(Haptics.ImpactFeedbackStyle.Medium);
  });

  it('Desafío: el error vibra con advertencia y el acierto con éxito (patrones distintos)', async () => {
    mockCodigo = 'EST-03';
    await registrarVisita(
      base.db,
      { entrada: 'EST-03', metodo: 'manual' },
      mockDatos.dependencias as never,
    );
    await render(<Desafio />);
    await screen.findByText('DESAFÍO · ESTACIÓN 03');
    await fireEvent.press(screen.getByTestId('quiz-comenzar'));

    // B es incorrecta en el desafío oficial del contenido de prueba.
    await fireEvent.press(screen.getByRole('radio', { name: /^Opción B:/ }));
    await screen.findByText('No es la correcta');
    expect(Haptics.notificationAsync).toHaveBeenLastCalledWith(
      Haptics.NotificationFeedbackType.Warning,
    );

    // Pregunta 2 del banco: con Math.random = 0 la correcta queda al final.
    jest.spyOn(Math, 'random').mockReturnValue(0);
    await fireEvent.press(screen.getByRole('button', { name: 'Continuar' }));
    await fireEvent.press(screen.getByTestId('quiz-siguiente'));
    const opciones = screen.getAllByRole('radio');
    await fireEvent.press(opciones[opciones.length - 1]);
    await screen.findByText('¡Correcto!');
    expect(Haptics.notificationAsync).toHaveBeenLastCalledWith(
      Haptics.NotificationFeedbackType.Success,
    );

    // Dos aciertos más seguidos (3 en total, con una gota perdida): la corriente vibra con la ola.
    for (let i = 0; i < 2; i++) {
      await fireEvent.press(screen.getByRole('button', { name: 'Continuar' }));
      await fireEvent.press(screen.getByTestId('quiz-siguiente'));
      const siguientes = screen.getAllByRole('radio');
      jest.clearAllMocks();
      await fireEvent.press(siguientes[siguientes.length - 1]);
      await screen.findByText('¡Correcto!');
    }
    expect(screen.getByText('¡Corriente! Recuperaste una gota.')).toBeTruthy();
    expect(screen.getByText('¡Corriente! +1 gota')).toBeTruthy();
    expect(Haptics.impactAsync).toHaveBeenCalledWith(Haptics.ImpactFeedbackStyle.Light);
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
  });
});
