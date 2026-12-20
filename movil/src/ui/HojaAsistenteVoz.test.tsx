import { fireEvent, render, screen } from '@testing-library/react-native';

import { ProveedorIdioma } from '@/idiomas/Idioma';
import { HojaAsistente, vozActiva, type PropsHojaAsistente } from './HojaAsistente';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View };
});

function propsBase(sobreescritura: Partial<PropsHojaAsistente> = {}): PropsHojaAsistente {
  return {
    abierta: true,
    fase: 'chat',
    chats: [{ id: 1, titulo: 'Chat nuevo' }],
    idActivo: 1,
    onElegirChat: jest.fn(),
    onNuevoChat: jest.fn(),
    onLimpiar: jest.fn(),
    texto: '',
    onCambiarTexto: jest.fn(),
    mensajes: [],
    escribiendo: false,
    aviso: null,
    onCerrar: jest.fn(),
    onAceptar: jest.fn(),
    onReintentar: jest.fn(),
    onEnviar: jest.fn(),
    preparando: false,
    onElegirImagen: jest.fn(),
    onQuitarImagen: jest.fn(),
    busquedaWeb: false,
    onCambiarBusquedaWeb: jest.fn(),
    onAbrirFuente: jest.fn(),
    onAbrirVoz: jest.fn(),
    ...sobreescritura,
  };
}

describe('HojaAsistente: botón Conversar por voz', () => {
  const valorOriginal = process.env.EXPO_PUBLIC_VOZ_ACTIVO;

  afterEach(() => {
    if (valorOriginal === undefined) delete process.env.EXPO_PUBLIC_VOZ_ACTIVO;
    else process.env.EXPO_PUBLIC_VOZ_ACTIVO = valorOriginal;
  });

  it('vozActiva solo devuelve true con EXPO_PUBLIC_VOZ_ACTIVO=1', () => {
    expect(vozActiva('1')).toBe(true);
    expect(vozActiva(' 1 ')).toBe(true);
    expect(vozActiva('0')).toBe(false);
    expect(vozActiva('')).toBe(false);
    expect(vozActiva(undefined)).toBe(false);
  });

  it('no se muestra cuando EXPO_PUBLIC_VOZ_ACTIVO no es 1', async () => {
    delete process.env.EXPO_PUBLIC_VOZ_ACTIVO;
    await render(<HojaAsistente {...propsBase()} />);
    expect(screen.queryByTestId('asistente-voz')).toBeNull();
  });

  it('se muestra en fase chat con EXPO_PUBLIC_VOZ_ACTIVO=1 y llama a onAbrirVoz', async () => {
    process.env.EXPO_PUBLIC_VOZ_ACTIVO = '1';
    const onAbrirVoz = jest.fn();
    await render(<HojaAsistente {...propsBase({ onAbrirVoz })} />);
    const boton = screen.getByTestId('asistente-voz');
    expect(boton.props.accessibilityRole).toBe('button');
    expect(boton.props.accessibilityLabel).toBe('Conversar por voz');
    await fireEvent.press(boton);
    expect(onAbrirVoz).toHaveBeenCalledTimes(1);
  });

  it.each(['consentimiento', 'comprobando', 'sin_conexion'] as const)(
    'no se muestra en fase %s aunque EXPO_PUBLIC_VOZ_ACTIVO=1',
    async (fase) => {
      process.env.EXPO_PUBLIC_VOZ_ACTIVO = '1';
      await render(<HojaAsistente {...propsBase({ fase })} />);
      expect(screen.queryByTestId('asistente-voz')).toBeNull();
    },
  );

  it('se traduce al inglés', async () => {
    process.env.EXPO_PUBLIC_VOZ_ACTIVO = '1';
    await render(
      <ProveedorIdioma inicial="en">
        <HojaAsistente {...propsBase()} />
      </ProveedorIdioma>,
    );
    expect(screen.getByText('Talk by voice')).toBeTruthy();
  });
});
