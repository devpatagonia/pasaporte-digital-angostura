import { fireEvent, render, screen } from '@testing-library/react-native';

import Estacion from '@/app/estacion/[codigo]';

const mockBack = jest.fn();
const mockReplace = jest.fn();
const mockCanGoBack = jest.fn();

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View };
});
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ codigo: 'EST-03' }),
  useRouter: () => ({ back: mockBack, replace: mockReplace, canGoBack: mockCanGoBack }),
}));

beforeEach(() => jest.clearAllMocks());

describe('Estación (stub de la parte 3c)', () => {
  it('muestra el código recibido y el texto provisional', async () => {
    await render(<Estacion />);
    expect(screen.getByRole('header', { name: 'EST-03' })).toBeTruthy();
    expect(screen.getByText('[PRUEBA] Aquí irá la estación; es la parte 3c.')).toBeTruthy();
  });

  it('«Volver al mapa» vuelve atrás o, si se entró directo, reemplaza por el mapa', async () => {
    mockCanGoBack.mockReturnValue(true);
    await render(<Estacion />);
    await fireEvent.press(screen.getByRole('button', { name: 'Volver al mapa' }));
    expect(mockBack).toHaveBeenCalled();

    mockCanGoBack.mockReturnValue(false);
    await fireEvent.press(screen.getByRole('button', { name: 'Volver al mapa' }));
    expect(mockReplace).toHaveBeenCalledWith('/mapa');
  });
});
