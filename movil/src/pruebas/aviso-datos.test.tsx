import { StyleSheet } from 'react-native';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

import AvisoDatos from '@/app/aviso-datos';
import { colores, grosorBorde } from '@/tema';

const mockReplace = jest.fn();
const mockBack = jest.fn();
let mockPuedeVolver = true;
let mockParametros: { desde?: string } = {};
const mockUseDatos = jest.fn();
const mockGuardar = jest.fn();

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    useRouter: () => ({ replace: mockReplace, back: mockBack, canGoBack: () => mockPuedeVolver }),
    useLocalSearchParams: () => mockParametros,
    Redirect: ({ href }: { href: string }) => <Text testID="redireccion">{href}</Text>,
  };
});
jest.mock('@/datos/expo/ProveedorDatos', () => ({ useDatos: () => mockUseDatos() }));
jest.mock('@/datos/repoSesion', () => ({
  guardarConsentimiento: (...args: unknown[]) => mockGuardar(...args),
}));

const db = { id: 'db' };
const refrescarSesion = jest.fn();
const sesion = { uuid_sesion: 'uuid-1', consentimiento: null };

beforeEach(() => {
  jest.clearAllMocks();
  mockParametros = {};
  mockPuedeVolver = true;
  refrescarSesion.mockResolvedValue(null);
  mockGuardar.mockResolvedValue(undefined);
  mockUseDatos.mockReturnValue({ db, dependencias: {}, sesion, refrescarSesion });
});

const estilo = (el: { props: Record<string, unknown> }) =>
  StyleSheet.flatten(el.props.style as never);

describe('AvisoDatos', () => {
  it('muestra los bloques de qué se envía y qué no', async () => {
    await render(<AvisoDatos />);
    expect(screen.getByRole('header', { name: 'Qué se envía' })).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Qué no se envía' })).toBeTruthy();
    expect(screen.getByText('Qué estaciones visitaste')).toBeTruthy();
    expect(screen.getByText('Tus respuestas a los desafíos')).toBeTruthy();
    expect(screen.getByText('Las insignias que obtienes')).toBeTruthy();
    expect(screen.getByText('La plataforma (Android o iOS) y la versión de la app')).toBeTruthy();
    for (const dato of ['Tu nombre', 'Tu RUT', 'Tu correo', 'Tu ubicación', 'Tus fotos']) {
      expect(screen.getByText(dato)).toBeTruthy();
    }
    expect(screen.getByText(/Es opcional/)).toBeTruthy();
    expect(screen.getByRole('header', { name: '¿Nos ayudas a mejorar el centro?' })).toBeTruthy();
  });

  it('los dos botones tienen el mismo peso visual', async () => {
    await render(<AvisoDatos />);
    const a = screen.getByRole('button', { name: 'Acepto enviar datos anónimos' });
    const b = screen.getByRole('button', { name: 'Prefiero no enviar' });
    expect(estilo(a)).toEqual(estilo(b));
    expect(estilo(a).minHeight).toBeGreaterThanOrEqual(44);
  });

  it('el hexágono del encabezado no tiene contorno negro: borde fino suave y sombra de forma', async () => {
    await render(<AvisoDatos />);
    const oculto = { includeHiddenElements: true } as const;
    const forma = screen.getByTestId('hexagono-forma', oculto);
    const trazo = (forma.props.stroke as { payload?: number } | undefined)?.payload;
    expect(trazo).toBe(parseInt(`FF${colores.borde.slice(1)}`, 16));
    expect(trazo).not.toBe(parseInt(`FF${colores.texto.slice(1)}`, 16));
    expect(forma.props.strokeWidth).toBe(grosorBorde.fino);
    expect(screen.getByTestId('hexagono-sombra', oculto)).toBeTruthy();
  });

  it('ningún texto encima de la ilustración: solo su etiqueta', async () => {
    await render(<AvisoDatos />);
    const oculto = { includeHiddenElements: true } as const;
    const ilustracion = screen.getByTestId('encabezado-ilustracion', oculto);
    const textos = within(ilustracion)
      .queryAllByText(/.+/, oculto)
      .map((t) => t.props.children);
    expect(textos).toEqual(['Ilustración provisional']);
  });

  it('el hexágono va superpuesto a la ilustración y sin texto', async () => {
    await render(<AvisoDatos />);
    const oculto = { includeHiddenElements: true } as const;
    const flotante = screen.getByTestId('encabezado-flotante', oculto);
    expect(within(flotante).getByTestId('hexagono-forma', oculto)).toBeTruthy();
    expect(within(flotante).queryAllByText(/.+/, oculto)).toHaveLength(0);
    // Mismo contenedor que la ilustración (superpuesto), no en un bloque aparte sobre el cielo.
    expect(screen.queryByTestId('encabezado-contenido', oculto)).toBeNull();
  });

  it('«Acepto» guarda aceptado y va al mapa', async () => {
    await render(<AvisoDatos />);
    await fireEvent.press(screen.getByRole('button', { name: 'Acepto enviar datos anónimos' }));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/mapa'));
    expect(mockGuardar).toHaveBeenCalledWith(db, 'uuid-1', 'aceptado');
    expect(refrescarSesion).toHaveBeenCalledTimes(1);
  });

  it('«Prefiero no enviar» guarda rechazado y va al mapa', async () => {
    await render(<AvisoDatos />);
    await fireEvent.press(screen.getByRole('button', { name: 'Prefiero no enviar' }));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/mapa'));
    expect(mockGuardar).toHaveBeenCalledWith(db, 'uuid-1', 'rechazado');
  });

  it('abierto desde Ajustes, guarda la nueva decisión y vuelve a Ajustes (no al mapa)', async () => {
    mockParametros = { desde: 'ajustes' };
    await render(<AvisoDatos />);
    await fireEvent.press(screen.getByRole('button', { name: 'Prefiero no enviar' }));
    await waitFor(() => expect(mockBack).toHaveBeenCalledTimes(1));
    expect(mockGuardar).toHaveBeenCalledWith(db, 'uuid-1', 'rechazado');
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('desde Ajustes pero sin pantalla a la que volver, sigue al mapa', async () => {
    mockParametros = { desde: 'ajustes' };
    mockPuedeVolver = false;
    await render(<AvisoDatos />);
    await fireEvent.press(screen.getByRole('button', { name: 'Acepto enviar datos anónimos' }));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/mapa'));
    expect(mockBack).not.toHaveBeenCalled();
  });

  it('un doble toque guarda una sola vez', async () => {
    await render(<AvisoDatos />);
    const boton = screen.getByRole('button', { name: 'Prefiero no enviar' });
    await fireEvent.press(boton);
    await fireEvent.press(boton);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledTimes(1));
    expect(mockGuardar).toHaveBeenCalledTimes(1);
  });

  it('si falla muestra el error y reintenta la misma decisión', async () => {
    mockGuardar.mockRejectedValueOnce(new Error('falla'));
    await render(<AvisoDatos />);
    await fireEvent.press(screen.getByRole('button', { name: 'Acepto enviar datos anónimos' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(mockReplace).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/mapa'));
    expect(mockGuardar).toHaveBeenLastCalledWith(db, 'uuid-1', 'aceptado');
  });

  it('sin sesión redirige a la bienvenida', async () => {
    mockUseDatos.mockReturnValue({ db, dependencias: {}, sesion: null, refrescarSesion });
    await render(<AvisoDatos />);
    expect(screen.getByTestId('redireccion')).toHaveTextContent('/bienvenida');
  });
});
