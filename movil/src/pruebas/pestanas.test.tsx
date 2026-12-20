import { Alert, type AlertButton } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import Ajustes from '@/app/(tabs)/ajustes';
import { ProveedorIdioma } from '@/idiomas/Idioma';
import LayoutPestanas from '@/app/(tabs)/_layout';
import { VALOR_SIN_SINCRONIZADOR } from '@/sincronizacion/useSincronizacion';
import { ProveedorNotificaciones } from '@/ui';

const mockReplace = jest.fn();
const mockReset = jest.fn();
const mockUseDatos = jest.fn();
const mockCerrarSesion = jest.fn();
const mockEstadoRecorrido = jest.fn();
const mockRegistrarVisita = jest.fn();
const mockNavigateToTab = jest.fn();
const mockEmit = jest.fn();

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-secure-store', () => ({ setItemAsync: jest.fn().mockResolvedValue(undefined) }));
jest.mock('expo-router', () => {
  const { Text, View } = jest.requireActual('react-native');
  const Tabs = ({
    tabBar,
    children,
  }: {
    tabBar: (props: unknown) => React.ReactNode;
    children: React.ReactNode;
  }) => {
    const nombres = ['mapa', 'coleccion', 'escanear', 'pasaporte', 'ajustes'];
    const routes = nombres.map((name) => ({ key: `${name}-key`, name }));
    return (
      <View>
        {children}
        {tabBar({
          state: { index: 0, routes },
          descriptors: {},
          emitter: { emit: (e: unknown) => mockEmit(e) },
          navigateToTab: (clave: string) => mockNavigateToTab(clave),
          insets: { top: 0, right: 0, bottom: 0, left: 0 },
        })}
      </View>
    );
  };
  Tabs.Screen = function Screen({ name }: { name: string }) {
    return <Text testID={`pantalla-${name}`}>{name}</Text>;
  };
  return {
    Tabs,
    useRouter: () => ({ replace: mockReplace }),
    useNavigation: () => ({ reset: mockReset }),
    Redirect: ({ href }: { href: string }) => <Text testID="redireccion">{href}</Text>,
  };
});
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View };
});
jest.mock('@/datos/expo/ProveedorDatos', () => ({ useDatos: () => mockUseDatos() }));
jest.mock('@/datos/repoSesion', () => ({
  cerrarSesion: (...args: unknown[]) => mockCerrarSesion(...args),
}));
const mockEnviarAhora = jest.fn();
const mockBorrarVisita = jest.fn();
let mockSincronizacion: Record<string, unknown> = {};
jest.mock('@/sincronizacion/useSincronizacion', () => ({
  ...jest.requireActual('@/sincronizacion/useSincronizacion'),
  useSincronizacion: () => mockSincronizacion,
}));

jest.mock('@/actualizacion/useActualizacionContenido', () => {
  const real = jest.requireActual('@/actualizacion/useActualizacionContenido');
  return { ...real, useActualizacionContenido: () => real.VALOR_SIN_ACTUALIZADOR };
});

jest.mock('@/datos/consultas', () => ({
  estadoRecorrido: (...args: unknown[]) => mockEstadoRecorrido(...args),
}));
jest.mock('@/datos/repoVisitas', () => ({
  registrarVisita: (...args: unknown[]) => mockRegistrarVisita(...args),
}));

const globalDev = globalThis as unknown as { __DEV__: boolean };
const devOriginal = globalDev.__DEV__;

const db = { id: 'db' };
const dependencias = { id: 'dependencias' };
const refrescarSesion = jest.fn();
const reiniciar = jest.fn();
const sesion = { uuid_sesion: 'uuid-1', id_version: 1, consentimiento: 'aceptado' };
let alerta: jest.SpyInstance;

/** Pulsa el botón de la última alerta mostrada (por su texto). */
function pulsarEnAlerta(texto: string) {
  const botones = alerta.mock.calls.at(-1)?.[2] as AlertButton[];
  botones.find((b) => b.text === texto)?.onPress?.();
}

beforeEach(() => {
  jest.clearAllMocks();
  globalDev.__DEV__ = true;
  alerta = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  refrescarSesion.mockResolvedValue(null);
  mockCerrarSesion.mockResolvedValue(true);
  mockEstadoRecorrido.mockResolvedValue({ siguiente: { codigo: 'EST-03' } });
  mockRegistrarVisita.mockResolvedValue({ estado: 'registrada' });
  mockEmit.mockReturnValue({ defaultPrevented: false });
  mockUseDatos.mockReturnValue({ db, dependencias, sesion, refrescarSesion, reiniciar });
  mockEnviarAhora.mockResolvedValue(undefined);
  mockBorrarVisita.mockReset().mockResolvedValue(true);
  mockSincronizacion = {
    ...VALOR_SIN_SINCRONIZADOR,
    enviarAhora: mockEnviarAhora,
    borrarVisita: mockBorrarVisita,
  };
});

afterEach(() => {
  globalDev.__DEV__ = devOriginal;
  alerta.mockRestore();
});

describe('(tabs)/_layout', () => {
  it('declara las 5 pestañas y dibuja la barra con ícono + texto', async () => {
    await render(<LayoutPestanas />);
    for (const nombre of ['mapa', 'coleccion', 'escanear', 'pasaporte', 'ajustes']) {
      expect(screen.getByTestId(`pantalla-${nombre}`)).toBeTruthy();
    }
    for (const titulo of ['Mapa', 'Colección', 'Escanear', 'Pasaporte', 'Ajustes']) {
      expect(screen.getByRole('tab', { name: titulo })).toBeTruthy();
    }
  });

  it('tocar una pestaña inactiva navega a ella con la clave de su ruta', async () => {
    await render(<LayoutPestanas />);
    fireEvent.press(screen.getByRole('tab', { name: 'Escanear' }));
    expect(mockEmit).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'tabPress', target: 'escanear-key' }),
    );
    expect(mockNavigateToTab).toHaveBeenCalledWith('escanear-key');
  });

  it('la pestaña activa no vuelve a navegar', async () => {
    await render(<LayoutPestanas />);
    fireEvent.press(screen.getByRole('tab', { name: 'Mapa' }));
    expect(mockNavigateToTab).not.toHaveBeenCalled();
  });
});

// Colección (HU06) y Pasaporte (HU09) ya no son provisionales: se prueban en coleccion.test.tsx y
// pasaporte.test.tsx.

describe('Ajustes', () => {
  it('actualiza Ajustes y la barra al cambiar el idioma sin alterar la visita ni la navegación', async () => {
    globalDev.__DEV__ = false;
    await render(
      <ProveedorIdioma inicial="es">
        <LayoutPestanas />
        <Ajustes />
      </ProveedorIdioma>,
    );
    await fireEvent.press(screen.getByTestId('idioma-abrir'));
    await fireEvent.press(screen.getByTestId('idioma-opciones-en'));
    await fireEvent.press(screen.getByTestId('idioma-aplicar'));
    expect(await screen.findByText('Privacy')).toBeTruthy();
    for (const nombre of ['Map', 'Collection', 'Scan', 'Passport', 'Settings']) {
      expect(screen.getByRole('tab', { name: nombre })).toBeTruthy();
    }
    expect(screen.getByRole('button', { name: 'Change my choice' })).toBeTruthy();
    expect(mockNavigateToTab).not.toHaveBeenCalled();
    expect(mockCerrarSesion).not.toHaveBeenCalled();
    expect(mockBorrarVisita).not.toHaveBeenCalled();
    expect(reiniciar).not.toHaveBeenCalled();
    expect(refrescarSesion).not.toHaveBeenCalled();
  });

  it('permite cancelar o borrar la visita activa y deja la navegación a la redirección', async () => {
    globalDev.__DEV__ = false;
    await render(<Ajustes />);
    const boton = screen.getByRole('button', { name: 'Borrar mis datos de este teléfono' });
    await fireEvent.press(boton);
    expect(alerta).toHaveBeenCalledWith(
      '¿Borrar los datos de esta visita?',
      expect.stringContaining(
        'Si estás sin conexión, vuelve a abrir la app cuando tengas internet.',
      ),
      expect.arrayContaining([expect.objectContaining({ text: 'Cancelar', style: 'cancel' })]),
      expect.anything(),
    );
    pulsarEnAlerta('Cancelar');
    expect(mockBorrarVisita).not.toHaveBeenCalled();
    expect(mockReset).not.toHaveBeenCalled();
    await fireEvent.press(boton);
    await act(async () => {
      pulsarEnAlerta('Borrar esta visita');
    });
    expect(mockBorrarVisita).toHaveBeenCalledWith(sesion.uuid_sesion);
    expect(refrescarSesion).toHaveBeenCalledTimes(1);
    expect(mockReset).not.toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('permanece en Ajustes si el borrado local falla', async () => {
    mockBorrarVisita.mockRejectedValueOnce(new Error('Transacción revertida'));
    await render(<Ajustes />);
    await fireEvent.press(
      screen.getByRole('button', { name: 'Borrar mis datos de este teléfono' }),
    );
    await act(async () => {
      pulsarEnAlerta('Borrar esta visita');
    });
    expect(screen.getByText('No pudimos completar el borrado. Intenta de nuevo.')).toBeTruthy();
    expect(mockReset).not.toHaveBeenCalled();
  });

  it('con __DEV__ muestra la sección Desarrollo con sus tres acciones', async () => {
    await render(<Ajustes />);
    expect(screen.getByTestId('seccion-desarrollo')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Simular visita a la siguiente estación' }),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cerrar sesión (desarrollo)' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Borrar base y recargar contenido' })).toBeTruthy();
  });

  it('con __DEV__ false NO aparece la sección Desarrollo ni sus botones', async () => {
    globalDev.__DEV__ = false;
    await render(<Ajustes />);
    expect(screen.getByRole('header', { name: 'AJUSTES' })).toBeTruthy();
    expect(screen.queryByTestId('seccion-desarrollo')).toBeNull();
    expect(screen.queryByText('Desarrollo')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cerrar sesión (desarrollo)' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Borrar base y recargar contenido' })).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'Simular visita a la siguiente estación' }),
    ).toBeNull();
  });

  describe('Simular visita a la siguiente estación', () => {
    const boton = () =>
      screen.getByRole('button', { name: 'Simular visita a la siguiente estación' });

    it('registra la visita de la estación «siguiente» con registrarVisita (misma transacción real)', async () => {
      await render(
        <ProveedorNotificaciones>
          <Ajustes />
        </ProveedorNotificaciones>,
      );
      await fireEvent.press(boton());
      await waitFor(() => expect(mockRegistrarVisita).toHaveBeenCalledTimes(1));
      expect(mockEstadoRecorrido).toHaveBeenCalledWith(db, sesion);
      expect(mockRegistrarVisita).toHaveBeenCalledWith(
        db,
        { entrada: 'EST-03', metodo: 'manual' },
        dependencias,
      );
      // Confirmación → notificación flotante (toast) con el mismo texto; no queda en línea.
      const toast = await screen.findByRole('alert');
      expect(toast.props.accessibilityLabel).toBe('Visita registrada: EST-03.');
      expect(screen.queryByTestId('mensaje-simulacion')).toBeNull();
    });

    it('sin estaciones pendientes no registra nada y lo avisa', async () => {
      mockEstadoRecorrido.mockResolvedValue({ siguiente: null });
      await render(<Ajustes />);
      await fireEvent.press(boton());
      expect(await screen.findByText('No quedan estaciones pendientes.')).toBeTruthy();
      expect(mockRegistrarVisita).not.toHaveBeenCalled();
    });

    it('si falla muestra el error', async () => {
      mockRegistrarVisita.mockRejectedValue(new Error('fallo'));
      await render(<Ajustes />);
      await fireEvent.press(boton());
      expect(await screen.findByText('No se pudo simular la visita.')).toBeTruthy();
    });

    it('un doble toque (con la primera visita aún en curso) registra una sola visita', async () => {
      let terminar: (r: { estado: string }) => void = () => {};
      mockRegistrarVisita.mockReturnValue(new Promise((resolver) => (terminar = resolver)));
      await render(<Ajustes />);
      await fireEvent.press(boton());
      await waitFor(() => expect(mockRegistrarVisita).toHaveBeenCalledTimes(1));
      await fireEvent.press(boton());
      await act(async () => terminar({ estado: 'registrada' }));
      expect(mockRegistrarVisita).toHaveBeenCalledTimes(1);
      expect(mockEstadoRecorrido).toHaveBeenCalledTimes(1);
    });
  });

  describe('Envío de datos (HU13)', () => {
    it('se ve también fuera de desarrollo, con el estado del hook', async () => {
      globalDev.__DEV__ = false;
      await render(<Ajustes />);
      expect(screen.getByRole('header', { name: 'Envío de datos' })).toBeTruthy();
      expect(screen.getByTestId('envio-estado').props.accessibilityLabel).toMatch(
        /Envío desactivado \(no aceptaste el envío de datos\)/,
      );
      const boton = screen.getByRole('button', { name: 'Enviar ahora' });
      expect(boton.props.accessibilityState).toMatchObject({ disabled: true });
    });

    it('con consentimiento, «Enviar ahora» llama a enviarAhora del hook', async () => {
      mockSincronizacion = {
        ...mockSincronizacion,
        estado: 'sin_conexion',
        pendientes: 3,
        enviados: 5,
      };
      await render(<Ajustes />);
      expect(screen.getByTestId('envio-pendientes').props.accessibilityLabel).toBe('Pendientes: 3');
      expect(screen.getByTestId('envio-enviados').props.accessibilityLabel).toBe('Enviados: 5');
      await fireEvent.press(screen.getByRole('button', { name: 'Enviar ahora' }));
      expect(mockEnviarAhora).toHaveBeenCalledTimes(1);
    });
  });

  it('sin sesión redirige a /bienvenida', async () => {
    mockUseDatos.mockReturnValue({ db, dependencias, sesion: null, refrescarSesion, reiniciar });
    await render(<Ajustes />);
    expect(screen.getByTestId('redireccion')).toHaveTextContent('/bienvenida');
  });

  describe('Cerrar sesión (desarrollo)', () => {
    it('pide confirmación y no cierra nada hasta confirmar', async () => {
      await render(<Ajustes />);
      fireEvent.press(screen.getByRole('button', { name: 'Cerrar sesión (desarrollo)' }));
      expect(alerta).toHaveBeenCalledTimes(1);
      expect(mockCerrarSesion).not.toHaveBeenCalled();
    });

    it('Cancelar no cierra la sesión', async () => {
      await render(<Ajustes />);
      fireEvent.press(screen.getByRole('button', { name: 'Cerrar sesión (desarrollo)' }));
      pulsarEnAlerta('Cancelar');
      expect(mockCerrarSesion).not.toHaveBeenCalled();
      expect(mockReplace).not.toHaveBeenCalled();
    });

    it('confirmar usa cerrarSesion (con su evento), refresca y vuelve a /bienvenida', async () => {
      await render(<Ajustes />);
      await fireEvent.press(screen.getByRole('button', { name: 'Cerrar sesión (desarrollo)' }));
      await act(async () => pulsarEnAlerta('Cerrar sesión'));
      await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/bienvenida'));
      expect(mockCerrarSesion).toHaveBeenCalledWith(db, 'uuid-1', dependencias);
      expect(refrescarSesion).toHaveBeenCalledTimes(1);
      // La sesión se refresca ANTES de navegar: Bienvenida redirige si aún ve una sesión activa.
      expect(refrescarSesion.mock.invocationCallOrder[0]).toBeLessThan(
        mockReplace.mock.invocationCallOrder[0],
      );
    });

    it('si falla el cierre muestra el error y no navega', async () => {
      mockCerrarSesion.mockRejectedValue(new Error('fallo'));
      await render(<Ajustes />);
      await fireEvent.press(screen.getByRole('button', { name: 'Cerrar sesión (desarrollo)' }));
      await act(async () => pulsarEnAlerta('Cerrar sesión'));
      expect(await screen.findByText(/No pudimos cerrar la sesión/)).toBeTruthy();
      expect(mockReplace).not.toHaveBeenCalled();
    });
  });

  describe('Borrar base y recargar contenido', () => {
    it('pide confirmación y no reinicia hasta confirmar', async () => {
      await render(<Ajustes />);
      fireEvent.press(screen.getByRole('button', { name: 'Borrar base y recargar contenido' }));
      expect(alerta).toHaveBeenCalledTimes(1);
      expect(reiniciar).not.toHaveBeenCalled();
    });

    it('Cancelar no borra nada', async () => {
      await render(<Ajustes />);
      fireEvent.press(screen.getByRole('button', { name: 'Borrar base y recargar contenido' }));
      pulsarEnAlerta('Cancelar');
      expect(reiniciar).not.toHaveBeenCalled();
    });

    it('confirmar reinicia la base una vez', async () => {
      await render(<Ajustes />);
      fireEvent.press(screen.getByRole('button', { name: 'Borrar base y recargar contenido' }));
      pulsarEnAlerta('Borrar todo');
      expect(reiniciar).toHaveBeenCalledTimes(1);
    });
  });
});
