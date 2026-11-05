import { StyleSheet } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import Bienvenida from '@/app/bienvenida';
import { altoLogo, anchoLogo } from '@/tema';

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
  it('el logo tiene ancho y alto numéricos desde los tokens (no depende de aspectRatio)', async () => {
    await render(<Bienvenida />);
    const logo = screen.getByLabelText('Colbún');
    const estilo = StyleSheet.flatten(logo.props.style);
    expect(estilo.width).toBe(anchoLogo);
    expect(estilo.height).toBe(altoLogo);
    expect(typeof estilo.width).toBe('number');
    expect(typeof estilo.height).toBe('number');
    expect(estilo.aspectRatio).toBeUndefined();
    expect(estilo.maxWidth).toBe('60%');
    expect(logo.props.contentFit).toBe('contain');
  });

  it('muestra título, logo, ilustración provisional y las tres líneas', async () => {
    await render(<Bienvenida />);
    expect(screen.getByRole('header', { name: 'Explora Angostura, sello a sello' })).toBeTruthy();
    const logo = screen.getByLabelText('Colbún');
    expect(logo.props.accessible).toBe(true);
    expect(logo.props.accessibilityRole).toBe('image');
    expect(screen.getByText('Ilustración provisional', { hidden: true })).toBeTruthy();
    expect(screen.getByText(/Sin cuenta/)).toBeTruthy();
    expect(screen.getByText('Funciona sin internet.')).toBeTruthy();
    expect(screen.getByText(/Es gratis y voluntaria/)).toBeTruthy();
    expect(screen.getByText('No te pide datos personales.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Comenzar recorrido' })).toBeTruthy();
  });

  it('«Comenzar recorrido» crea la sesión y refresca; no navega por su cuenta', async () => {
    await render(<Bienvenida />);
    await fireEvent.press(screen.getByRole('button', { name: 'Comenzar recorrido' }));
    await waitFor(() => expect(refrescarSesion).toHaveBeenCalledTimes(1));
    expect(mockIniciarSesion).toHaveBeenCalledWith(db, dependencias);
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('un doble toque crea una sola sesión', async () => {
    await render(<Bienvenida />);
    const boton = screen.getByRole('button', { name: 'Comenzar recorrido' });
    await fireEvent.press(boton);
    await fireEvent.press(boton);
    await waitFor(() => expect(refrescarSesion).toHaveBeenCalledTimes(1));
    expect(mockIniciarSesion).toHaveBeenCalledTimes(1);
  });

  it('si falla muestra el error y permite reintentar', async () => {
    mockIniciarSesion.mockRejectedValueOnce(new Error('falla'));
    await render(<Bienvenida />);
    await fireEvent.press(screen.getByRole('button', { name: 'Comenzar recorrido' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(mockReplace).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(mockIniciarSesion).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(refrescarSesion).toHaveBeenCalledTimes(1));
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
