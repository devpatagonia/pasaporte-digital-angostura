import { render, screen } from '@testing-library/react-native';

import Inicio from '@/app/index';

const mockUseDatos = jest.fn();

jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native');
  return { Redirect: ({ href }: { href: string }) => <Text testID="redireccion">{href}</Text> };
});
jest.mock('@/datos/expo/ProveedorDatos', () => ({ useDatos: () => mockUseDatos() }));

describe('Inicio (index)', () => {
  it('sin sesión va a /bienvenida', async () => {
    mockUseDatos.mockReturnValue({ sesion: null });
    await render(<Inicio />);
    expect(screen.getByTestId('redireccion')).toHaveTextContent('/bienvenida');
  });

  it('con sesión sin decisión de datos va a /aviso-datos', async () => {
    mockUseDatos.mockReturnValue({ sesion: { uuid_sesion: 'x', consentimiento: null } });
    await render(<Inicio />);
    expect(screen.getByTestId('redireccion')).toHaveTextContent('/aviso-datos');
  });

  it.each(['aceptado', 'rechazado'])('con decisión «%s» va a /mapa', async (decision) => {
    mockUseDatos.mockReturnValue({ sesion: { uuid_sesion: 'x', consentimiento: decision } });
    await render(<Inicio />);
    expect(screen.getByTestId('redireccion')).toHaveTextContent('/mapa');
  });
});
