import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import Bienvenida from '@/app/bienvenida';

const mockReplace = jest.fn();
const mockUseDatos = jest.fn();
const mockIniciarSesion = jest.fn();

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    useRouter: () => ({ replace: mockReplace }),
    Redirect: ({ href }: { href: string }) => <Text testID="redireccion">{href}</Text>,
  };
});
jest.mock('@/datos/expo/ProveedorDatos', () => ({ useDatos: () => mockUseDatos() }));
jest.mock('@/datos/repoSesion', () => ({
  iniciarSesion: (...args: unknown[]) => mockIniciarSesion(...args),
}));

const db = { id: 'db' };
const dependencias = { id: 'dep' };
const refrescarSesion = jest.fn();

function datos(sesion: unknown = null) {
  mockUseDatos.mockReturnValue({ db, dependencias, sesion, refrescarSesion });
}

beforeEach(() => {
  jest.clearAllMocks();
  refrescarSesion.mockResolvedValue(null);
  mockIniciarSesion.mockResolvedValue({ sesion: {}, nueva: true });
  datos();
});

describe('Bienvenida', () => {
  it('muestra título, logo, marcador [PRUEBA] y las tres líneas', async () => {
    await render(<Bienvenida />);
    expect(screen.getByRole('header', { name: 'Pasaporte Digital Angostura' })).toBeTruthy();
    expect(screen.getByLabelText('Colbún')).toBeTruthy();
    expect(screen.getByText(/\[PRUEBA\]/)).toBeTruthy();
    expect(screen.getByText('Funciona sin internet.')).toBeTruthy();
    expect(screen.getByText(/Es voluntaria/)).toBeTruthy();
    expect(screen.getByText('No te pide datos personales.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Comenzar recorrido' })).toBeTruthy();
  });

  it('«Comenzar recorrido» crea la sesión, refresca y va al aviso', async () => {
    await render(<Bienvenida />);
    await fireEvent.press(screen.getByRole('button', { name: 'Comenzar recorrido' }));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/aviso-datos'));
    expect(mockIniciarSesion).toHaveBeenCalledWith(db, dependencias);
    expect(refrescarSesion).toHaveBeenCalledTimes(1);
  });

  it('un doble toque crea una sola sesión', async () => {
    await render(<Bienvenida />);
    const boton = screen.getByRole('button', { name: 'Comenzar recorrido' });
    await fireEvent.press(boton);
    await fireEvent.press(boton);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledTimes(1));
    expect(mockIniciarSesion).toHaveBeenCalledTimes(1);
  });

  it('si falla muestra el error y permite reintentar', async () => {
    mockIniciarSesion.mockRejectedValueOnce(new Error('falla'));
    await render(<Bienvenida />);
    await fireEvent.press(screen.getByRole('button', { name: 'Comenzar recorrido' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(mockReplace).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/aviso-datos'));
    expect(mockIniciarSesion).toHaveBeenCalledTimes(2);
  });

  it('con sesión activa redirige en vez de mostrarse', async () => {
    datos({ uuid_sesion: 'x', consentimiento: null });
    await render(<Bienvenida />);
    expect(screen.getByTestId('redireccion')).toHaveTextContent('/aviso-datos');
    expect(screen.queryByText('Comenzar recorrido')).toBeNull();
  });

  it('con sesión y decisión redirige al mapa', async () => {
    datos({ uuid_sesion: 'x', consentimiento: 'aceptado' });
    await render(<Bienvenida />);
    expect(screen.getByTestId('redireccion')).toHaveTextContent('/mapa');
  });
});
