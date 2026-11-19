// Ajustes → Desarrollo: muestra la escala de letra actual (solo __DEV__) y se actualiza en vivo.
import { render, screen } from '@testing-library/react-native';

import Ajustes from '@/app/(tabs)/ajustes';

let mockDimensiones = { width: 360, height: 640, scale: 2, fontScale: 1 };
const mockDatos = {
  db: null,
  dependencias: null,
  sesion: { uuid_sesion: 'sesion-1', id_version: 1 },
  refrescarSesion: jest.fn(),
  reiniciar: jest.fn(),
};

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View };
});
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockDimensiones,
}));
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    useRouter: () => ({ replace: jest.fn() }),
    Redirect: ({ href }: { href: string }) => <Text testID="redireccion">{href}</Text>,
  };
});
jest.mock('@/datos/expo/ProveedorDatos', () => ({ useDatos: () => mockDatos }));
jest.mock('@/sincronizacion/useSincronizacion', () => {
  const real = jest.requireActual('@/sincronizacion/useSincronizacion');
  return { ...real, useSincronizacion: () => real.VALOR_SIN_SINCRONIZADOR };
});

const globalDev = globalThis as unknown as { __DEV__: boolean };
const devOriginal = globalDev.__DEV__;

describe('Ajustes · Desarrollo', () => {
  beforeEach(() => {
    mockDimensiones = { width: 360, height: 640, scale: 2, fontScale: 1 };
    globalDev.__DEV__ = true;
  });
  afterEach(() => {
    globalDev.__DEV__ = devOriginal;
  });

  it('muestra la escala de letra con 4 decimales y la actualiza en vivo', async () => {
    const vista = await render(<Ajustes />);
    expect(screen.getByTestId('escala-letra').props.accessibilityLabel).toBe(
      'Escala de letra: 1.0000',
    );
    expect(screen.getByText(/Escala de letra: 1\.0000/)).toBeTruthy();

    mockDimensiones = { ...mockDimensiones, fontScale: 1.3456 };
    await vista.rerender(<Ajustes />);
    expect(screen.getByTestId('escala-letra').props.accessibilityLabel).toBe(
      'Escala de letra: 1.3456',
    );
  });

  it('fuera de desarrollo no se muestra', async () => {
    globalDev.__DEV__ = false;
    await render(<Ajustes />);
    expect(screen.queryByTestId('escala-letra')).toBeNull();
    expect(screen.queryByTestId('seccion-desarrollo')).toBeNull();
    // «Envío de datos» es para el visitante: se ve igual fuera de desarrollo.
    expect(screen.getByTestId('seccion-envio-datos')).toBeTruthy();
  });
});
