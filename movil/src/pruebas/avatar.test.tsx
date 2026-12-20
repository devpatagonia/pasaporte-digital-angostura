// Pantallas del avatar del pasaporte (08_avatar.md) con `useAvatar` simulado: tarjeta del Pasaporte, crear,
// código, recuperar, Ajustes y Bienvenida. Sin la bandera (VALOR_SIN_AVATAR) no aparece nada.
import { Alert, type AlertButton } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import CodigoAvatar, { TEXTO_NO_SE_PUDO_GUARDAR } from '@/app/avatar/codigo';
import CrearAvatar from '@/app/avatar/crear';
import RecuperarAvatar, { TEXTO_FOTO_SIN_CODIGO, TEXTO_QR_AJENO } from '@/app/avatar/recuperar';
import Bienvenida from '@/app/bienvenida';
import {
  VALOR_SIN_AVATAR,
  type AvatarRecuperado,
  type EstadoAvatar,
  type ValorAvatar,
} from '@/avatar/useAvatar';
import { DESCRIPCION_VACIA, generarApodo } from '@/dominio/avatar';
import {
  ProveedorNotificaciones,
  SeccionAvatarAjustes,
  TarjetaAvatarPasaporte,
  TEXTO_AVATAR_BORRADO,
  TEXTO_FORMATO_CODIGO,
  TEXTO_NO_ENCONTRADO,
  TEXTO_RESPALDO_LISTO,
  TEXTO_SIN_CONEXION_AVATAR,
} from '@/ui';

const CODIGO = 'ABCD-EFGH-JKMN-PQRS';

const mockRouter = {
  push: jest.fn(),
  replace: jest.fn(),
  back: jest.fn(),
  dismissAll: jest.fn(),
  canGoBack: jest.fn(() => true),
  canDismiss: jest.fn(() => true),
};
let mockParams: Record<string, string> = {};
let mockAvatar: ValorAvatar = VALOR_SIN_AVATAR;
let mockPermisoCamara: { granted: boolean; status: string; canAskAgain: boolean } | null = null;
const mockPedirPermiso = jest.fn();
const mockEscanearImagen = jest.fn();
const mockElegirImagen = jest.fn();
const mockCompartir = jest.fn();
let mockPropsCamara: { onBarcodeScanned: (e: { data: string }) => void } | null = null;
const mockUseDatos = jest.fn();

jest.mock('@expo/vector-icons', () => {
  const { View } = jest.requireActual('react-native');
  return { Ionicons: ({ name }: { name: string }) => <View testID={`icono-${name}`} /> };
});
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View };
});
jest.mock('expo-secure-store', () => ({ setItemAsync: jest.fn().mockResolvedValue(undefined) }));
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    useRouter: () => mockRouter,
    get router() {
      return mockRouter;
    },
    useLocalSearchParams: () => mockParams,
    Redirect: ({ href }: { href: string }) => <Text testID="redireccion">{href}</Text>,
  };
});
jest.mock('expo-camera', () => {
  const { View } = jest.requireActual('react-native');
  return {
    useCameraPermissions: () => [mockPermisoCamara, mockPedirPermiso],
    scanFromURLAsync: (...a: unknown[]) => mockEscanearImagen(...a),
    CameraView: (props: { onBarcodeScanned: (e: { data: string }) => void }) => {
      mockPropsCamara = props;
      return <View testID="recuperar-camara" />;
    },
  };
});
jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: (...a: unknown[]) => mockElegirImagen(...a),
}));
jest.mock('@/ui/compartirImagen', () => ({
  compartirVistaComoImagen: (...a: unknown[]) => mockCompartir(...a),
}));
jest.mock('@/avatar/useAvatar', () => ({
  ...jest.requireActual('@/avatar/useAvatar'),
  useAvatar: () => mockAvatar,
}));
jest.mock('@/datos/expo/ProveedorDatos', () => ({ useDatos: () => mockUseDatos() }));
jest.mock('@/datos/consultas', () => ({
  totalEstacionesInstaladas: () => Promise.resolve(8),
}));
jest.mock('@/datos/repoSesion', () => ({ iniciarSesion: jest.fn() }));

const CON_AVATAR: EstadoAvatar = {
  tipo: 'con_avatar',
  id_avatar: 'a-1',
  apodo: 'Huala del Biobío 4821',
  icono: 'huala',
  respaldado_en: null,
  tieneCodigo: true,
  desplazado: false,
  respaldando: false,
};

function avatarActivo(cambios: Partial<ValorAvatar> = {}): ValorAvatar {
  return {
    ...VALOR_SIN_AVATAR,
    activo: true,
    estado: { tipo: 'sin_avatar' },
    generarApodo: (icono) => generarApodo(icono, () => 0.5),
    crear: jest.fn(),
    respaldarAhora: jest.fn(),
    borrar: jest.fn(),
    leerCodigo: jest.fn().mockResolvedValue(CODIGO),
    recuperar: jest.fn(),
    importar: jest.fn(),
    olvidarEnEsteTelefono: jest.fn().mockResolvedValue(undefined),
    ...cambios,
  };
}

const RECUPERADO: AvatarRecuperado = {
  id_avatar: 'a-9',
  apodo: 'Garza del Biobío 1234',
  icono: 'garza',
  version_contenido: 105,
  respaldo: null,
  actualizado_en: '2026-12-18T15:30:00',
  version_respaldo: 3,
  descripcion: {
    ...DESCRIPCION_VACIA,
    estacionesVisitadas: 5,
    estacionesSuperadas: 3,
    insignias: 7,
    plumas: 9,
    granTravesiaSuperada: true,
  },
  codigo: CODIGO,
};

beforeEach(() => {
  for (const fn of Object.values(mockRouter)) fn.mockClear();
  mockRouter.canGoBack.mockReturnValue(true);
  mockRouter.canDismiss.mockReturnValue(true);
  mockParams = {};
  mockAvatar = VALOR_SIN_AVATAR;
  mockPermisoCamara = { granted: true, status: 'granted', canAskAgain: true };
  mockPedirPermiso.mockClear();
  mockEscanearImagen.mockReset();
  mockElegirImagen.mockReset();
  mockCompartir.mockReset();
  mockPropsCamara = null;
  mockUseDatos.mockReturnValue({
    db: {},
    dependencias: {},
    sesion: null,
    refrescarSesion: jest.fn(),
  });
});

describe('sin la bandera', () => {
  it('no se dibuja la tarjeta, ni la sección de Ajustes, ni el botón de Bienvenida', async () => {
    await render(
      <>
        <TarjetaAvatarPasaporte />
        <SeccionAvatarAjustes />
      </>,
    );
    expect(screen.queryByText('Tu avatar')).toBeNull();
    await render(<Bienvenida />);
    expect(await screen.findByText('Comenzar recorrido')).toBeTruthy();
    expect(screen.queryByText('Ya tengo un pasaporte')).toBeNull();
  });

  it('las pantallas del avatar vuelven al inicio', async () => {
    await render(<CrearAvatar />);
    expect(screen.getByTestId('redireccion').props.children).toBe('/');
    await render(<CodigoAvatar />);
    expect(screen.getByTestId('redireccion').props.children).toBe('/');
    await render(<RecuperarAvatar />);
    expect(screen.getByTestId('redireccion').props.children).toBe('/');
  });
});

describe('Bienvenida con la bandera', () => {
  it('«Ya tengo un pasaporte» abre recuperar', async () => {
    mockAvatar = avatarActivo();
    await render(<Bienvenida />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Ya tengo un pasaporte' }));
    expect(mockRouter.push).toHaveBeenCalledWith('/avatar/recuperar');
  });
});

describe('Tarjeta «Tu avatar» del Pasaporte', () => {
  it('sin avatar invita a crearlo', async () => {
    mockAvatar = avatarActivo();
    await render(<TarjetaAvatarPasaporte />);
    expect(
      screen.getByText('Guarda tu pasaporte en la nube para recuperarlo si cambias de teléfono.'),
    ).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Crear mi avatar' }));
    expect(mockRouter.push).toHaveBeenCalledWith('/avatar/crear');
  });

  it('con avatar muestra apodo, estado con ícono y respalda con aviso', async () => {
    const respaldarAhora = jest.fn().mockResolvedValue({ tipo: 'ok', respaldado_en: 'x' });
    mockAvatar = avatarActivo({ estado: CON_AVATAR, respaldarAhora });
    await render(
      <ProveedorNotificaciones>
        <TarjetaAvatarPasaporte />
      </ProveedorNotificaciones>,
    );
    expect(screen.getByText('Huala del Biobío 4821')).toBeTruthy();
    expect(screen.getByText('Aún sin respaldo')).toBeTruthy();
    expect(screen.getByTestId('icono-cloud-outline')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Respaldar ahora' }));
    expect(respaldarAhora).toHaveBeenCalled();
    expect(await screen.findByText(TEXTO_RESPALDO_LISTO)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Ver mi código' }));
    expect(mockRouter.push).toHaveBeenCalledWith('/avatar/codigo');
  });

  it('muestra «Respaldando…» y el último respaldo', async () => {
    mockAvatar = avatarActivo({ estado: { ...CON_AVATAR, respaldando: true } });
    const vista = await render(<TarjetaAvatarPasaporte />);
    expect(screen.getByText('Respaldando…')).toBeTruthy();
    mockAvatar = avatarActivo({
      estado: { ...CON_AVATAR, respaldado_en: '2026-11-17T09:03:00' },
    });
    await vista.rerender(<TarjetaAvatarPasaporte />);
    expect(screen.getByText('Último respaldo: 17 de noviembre de 2026 a las 09:03')).toBeTruthy();
  });

  it('sin conexión explica el fallo; con el código rechazado olvida el avatar', async () => {
    const respaldarAhora = jest.fn().mockResolvedValue({ tipo: 'sin_conexion' });
    mockAvatar = avatarActivo({ estado: CON_AVATAR, respaldarAhora });
    await render(<TarjetaAvatarPasaporte />);
    await fireEvent.press(screen.getByRole('button', { name: 'Respaldar ahora' }));
    expect(await screen.findByText(TEXTO_SIN_CONEXION_AVATAR.respaldar)).toBeTruthy();

    respaldarAhora.mockResolvedValue({ tipo: 'codigo_invalido' });
    await fireEvent.press(screen.getByRole('button', { name: 'Respaldar ahora' }));
    await waitFor(() => expect(mockAvatar.olvidarEnEsteTelefono).toHaveBeenCalled());
  });

  it('mientras carga no dibuja nada', async () => {
    mockAvatar = avatarActivo({ estado: { tipo: 'cargando' } });
    await render(<TarjetaAvatarPasaporte />);
    expect(screen.queryByText('Tu avatar')).toBeNull();
  });
});

describe('Crear avatar', () => {
  it('elegir ave genera el apodo; «Otro nombre» lo cambia; la casilla habilita crear', async () => {
    let n = 0;
    const generar = jest.fn((icono) => generarApodo(icono, () => [0.1, 0.9][n++ % 2]));
    const crear = jest.fn().mockResolvedValue({ tipo: 'ok', avatar: {}, codigo: CODIGO });
    mockAvatar = avatarActivo({ generarApodo: generar, crear });
    await render(<CrearAvatar />);

    const boton = screen.getByRole('button', { name: 'Crear mi avatar' });
    expect(boton.props.accessibilityState.disabled).toBe(true);
    expect(screen.getByText('Elige un ave para ver tu apodo.')).toBeTruthy();

    const garza = screen.getByRole('radio', { name: 'Garza' });
    await fireEvent.press(garza);
    expect(screen.getByRole('radio', { name: 'Garza' }).props.accessibilityState.checked).toBe(
      true,
    );
    expect(screen.getByText('Elegida')).toBeTruthy();
    expect(screen.getByText('Garza del Biobío 1900')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Otro nombre' }));
    expect(screen.getByText('Garza del Biobío 9100')).toBeTruthy();
    // Sin la casilla sigue deshabilitado.
    expect(
      screen.getByRole('button', { name: 'Crear mi avatar' }).props.accessibilityState.disabled,
    ).toBe(true);

    await fireEvent.press(screen.getByRole('checkbox'));
    const habilitado = screen.getByRole('button', { name: 'Crear mi avatar' });
    expect(habilitado.props.accessibilityState.disabled).toBe(false);
    await fireEvent.press(habilitado);
    expect(crear).toHaveBeenCalledWith('garza', 'Garza del Biobío 9100');
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/avatar/codigo?nuevo=1'));
  });

  it.each([
    [{ tipo: 'sin_conexion' }, TEXTO_SIN_CONEXION_AVATAR.crear],
    [{ tipo: 'limite', esperaSegundos: 150 }, 'Demasiados intentos. Espera 3 minutos.'],
    [{ tipo: 'error' }, 'Algo falló. Intenta de nuevo en un momento.'],
  ])('un fallo %j se explica con texto y no navega', async (fallo, texto) => {
    mockAvatar = avatarActivo({ crear: jest.fn().mockResolvedValue(fallo) });
    await render(<CrearAvatar />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Huala' }));
    await fireEvent.press(screen.getByRole('checkbox'));
    await fireEvent.press(screen.getByRole('button', { name: 'Crear mi avatar' }));
    expect(await screen.findByText(texto)).toBeTruthy();
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });
});

describe('Código de recuperación', () => {
  it('recién creado: código, QR y «Ya guardé» habilita «Listo»', async () => {
    mockParams = { nuevo: '1' };
    mockAvatar = avatarActivo({ estado: CON_AVATAR });
    await render(<CodigoAvatar />);
    expect(await screen.findByText(CODIGO)).toBeTruthy();
    expect(screen.getByTestId('codigo-qr')).toBeTruthy();
    expect(screen.getByTestId('codigo-recuperacion').props.accessibilityLabel).toBe(
      'Código de recuperación: A B C D, E F G H, J K M N, P Q R S',
    );
    const listo = screen.getByRole('button', { name: 'Listo' });
    expect(listo.props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Ya guardé mi código' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Listo' }));
    expect(mockRouter.back).toHaveBeenCalled();
  });

  it('desde Ajustes solo ofrece «Volver»', async () => {
    mockAvatar = avatarActivo({ estado: CON_AVATAR });
    await render(<CodigoAvatar />);
    expect(await screen.findByText(CODIGO)).toBeTruthy();
    expect(screen.queryByRole('checkbox')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));
    expect(mockRouter.back).toHaveBeenCalled();
  });

  it('«Guardar o enviar la imagen» comparte el código; si falla, pide una captura', async () => {
    mockAvatar = avatarActivo({ estado: CON_AVATAR });
    mockCompartir.mockResolvedValueOnce('compartido').mockResolvedValueOnce('error');
    await render(
      <ProveedorNotificaciones>
        <CodigoAvatar />
      </ProveedorNotificaciones>,
    );
    expect(await screen.findByText(CODIGO)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Guardar o enviar la imagen' }));
    await waitFor(() => expect(mockCompartir).toHaveBeenCalledTimes(1));
    expect(mockCompartir.mock.calls[0][1]).toEqual({ titulo: 'Guardar mi código de recuperación' });
    expect(screen.queryByText(TEXTO_NO_SE_PUDO_GUARDAR)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Guardar o enviar la imagen' }));
    expect(await screen.findByText(TEXTO_NO_SE_PUDO_GUARDAR)).toBeTruthy();
  });

  it('sin código en el teléfono lo dice', async () => {
    mockAvatar = avatarActivo({ leerCodigo: jest.fn().mockResolvedValue(null) });
    await render(<CodigoAvatar />);
    expect(await screen.findByText('No encontramos el código en este teléfono.')).toBeTruthy();
  });
});

describe('Recuperar pasaporte', () => {
  async function escribir(texto: string) {
    await fireEvent.changeText(screen.getByLabelText('Código de recuperación'), texto);
    await fireEvent.press(screen.getByRole('button', { name: 'Buscar mi pasaporte' }));
  }

  it('un formato inválido no llama al servidor', async () => {
    mockAvatar = avatarActivo();
    await render(<RecuperarAvatar />);
    await escribir('ABCD-1234');
    expect(screen.getByText(TEXTO_FORMATO_CODIGO)).toBeTruthy();
    expect(mockAvatar.recuperar).not.toHaveBeenCalled();
  });

  it('no encontrado: mensaje claro', async () => {
    mockAvatar = avatarActivo({
      recuperar: jest.fn().mockResolvedValue({ tipo: 'no_encontrado' }),
    });
    await render(<RecuperarAvatar />);
    await escribir('abcd efgh jkmn pqrs');
    expect(mockAvatar.recuperar).toHaveBeenCalledWith(CODIGO);
    expect(await screen.findByText(TEXTO_NO_ENCONTRADO)).toBeTruthy();
  });

  it('confirma con el resumen e importa; vuelve para que Bienvenida siga al aviso', async () => {
    const importar = jest
      .fn()
      .mockResolvedValue({ tipo: 'ok', sesion: {}, importados: 10, omitidos: 0 });
    mockAvatar = avatarActivo({
      recuperar: jest.fn().mockResolvedValue({ tipo: 'ok', avatar: RECUPERADO }),
      importar,
    });
    await render(<RecuperarAvatar />);
    await escribir(CODIGO);
    expect(await screen.findByText('Garza del Biobío 1234')).toBeTruthy();
    expect(
      screen.getByText('5 estaciones visitadas · 3 superadas · 7 insignias · 9 plumas'),
    ).toBeTruthy();
    expect(screen.getByText('Gran Travesía superada')).toBeTruthy();
    expect(screen.getByText('Respaldado el 18 de diciembre de 2026')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Sí, es mi pasaporte' }));
    expect(importar).toHaveBeenCalledWith(RECUPERADO);
    await waitFor(() => expect(mockRouter.dismissAll).toHaveBeenCalled());
  });

  it('escanear el QR del código lo busca solo; un QR ajeno se avisa sin llamar al servidor', async () => {
    mockAvatar = avatarActivo({
      recuperar: jest.fn().mockResolvedValue({ tipo: 'ok', avatar: RECUPERADO }),
    });
    await render(<RecuperarAvatar />);
    await fireEvent.press(screen.getByRole('button', { name: 'Escanear mi código' }));
    expect(screen.getByTestId('recuperar-camara')).toBeTruthy();
    await act(async () => {
      mockPropsCamara!.onBarcodeScanned({ data: 'https://pasaporte.ejemplo.cl/e/EST-01' });
    });
    expect(screen.getByText(TEXTO_QR_AJENO)).toBeTruthy();
    expect(mockAvatar.recuperar).not.toHaveBeenCalled();
    await act(async () => {
      mockPropsCamara!.onBarcodeScanned({ data: 'abcd efgh jkmn pqrs' });
    });
    expect(mockAvatar.recuperar).toHaveBeenCalledWith(CODIGO);
    expect(await screen.findByText('Garza del Biobío 1234')).toBeTruthy();
  });

  it('sin permiso de cámara lo pide; bloqueada ofrece ajustes y volver a escribir', async () => {
    mockAvatar = avatarActivo();
    mockPermisoCamara = { granted: false, status: 'undetermined', canAskAgain: true };
    await render(<RecuperarAvatar />);
    await fireEvent.press(screen.getByRole('button', { name: 'Escanear mi código' }));
    expect(mockPedirPermiso).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Permitir la cámara' })).toBeTruthy();
    expect(screen.queryByTestId('recuperar-camara')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Escribir el código' }));
    mockPermisoCamara = { granted: false, status: 'denied', canAskAgain: false };
    await fireEvent.press(screen.getByRole('button', { name: 'Escanear mi código' }));
    expect(screen.getByRole('button', { name: 'Abrir ajustes del teléfono' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Escribir el código' }));
    expect(screen.getByLabelText('Código de recuperación')).toBeTruthy();
  });

  it('leer desde una foto: busca el código del QR; una foto sin código lo avisa', async () => {
    mockAvatar = avatarActivo({
      recuperar: jest.fn().mockResolvedValue({ tipo: 'ok', avatar: RECUPERADO }),
    });
    mockElegirImagen.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///foto.png' }] });
    mockEscanearImagen.mockResolvedValueOnce([{ data: 'https://pasaporte.ejemplo.cl/e/EST-01' }]);
    await render(<RecuperarAvatar />);
    await fireEvent.press(screen.getByRole('button', { name: 'Leer desde una foto' }));
    expect(await screen.findByText(TEXTO_FOTO_SIN_CODIGO)).toBeTruthy();
    expect(mockAvatar.recuperar).not.toHaveBeenCalled();

    mockEscanearImagen.mockResolvedValueOnce([{ data: 'abcd-efgh-jkmn-pqrs' }]);
    await fireEvent.press(screen.getByRole('button', { name: 'Leer desde una foto' }));
    expect(mockEscanearImagen).toHaveBeenLastCalledWith('file:///foto.png', ['qr']);
    expect(mockAvatar.recuperar).toHaveBeenCalledWith(CODIGO);
    expect(await screen.findByText('Garza del Biobío 1234')).toBeTruthy();
  });

  it('leer desde una foto: cancelar la galería no hace nada', async () => {
    mockAvatar = avatarActivo();
    mockElegirImagen.mockResolvedValue({ canceled: true, assets: null });
    await render(<RecuperarAvatar />);
    await fireEvent.press(screen.getByRole('button', { name: 'Leer desde una foto' }));
    await waitFor(() => expect(mockElegirImagen).toHaveBeenCalled());
    expect(mockEscanearImagen).not.toHaveBeenCalled();
    expect(screen.queryByText(TEXTO_FOTO_SIN_CODIGO)).toBeNull();
  });

  it('«No es el mío» vuelve a escribir el código', async () => {
    mockAvatar = avatarActivo({
      recuperar: jest.fn().mockResolvedValue({ tipo: 'ok', avatar: RECUPERADO }),
    });
    await render(<RecuperarAvatar />);
    await escribir(CODIGO);
    await fireEvent.press(await screen.findByRole('button', { name: 'No es el mío' }));
    expect(screen.getByRole('button', { name: 'Buscar mi pasaporte' })).toBeTruthy();
    expect(mockAvatar.importar).not.toHaveBeenCalled();
  });
});

describe('Ajustes · Tu avatar', () => {
  async function confirmarAlerta(spy: jest.SpyInstance) {
    const botones = spy.mock.calls[0][2] as AlertButton[];
    const borrar = botones.find((b) => b.style === 'destructive')!;
    await act(async () => {
      borrar.onPress?.();
    });
  }

  it('solo con avatar; borrar pide confirmación y avisa', async () => {
    const borrar = jest.fn().mockResolvedValue({ tipo: 'ok' });
    mockAvatar = avatarActivo({ borrar });
    const vista = await render(
      <ProveedorNotificaciones>
        <SeccionAvatarAjustes />
      </ProveedorNotificaciones>,
    );
    expect(screen.queryByTestId('seccion-avatar')).toBeNull();

    mockAvatar = avatarActivo({ estado: CON_AVATAR, borrar });
    await vista.rerender(
      <ProveedorNotificaciones>
        <SeccionAvatarAjustes />
      </ProveedorNotificaciones>,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Ver mi código' }));
    expect(mockRouter.push).toHaveBeenCalledWith('/avatar/codigo');

    const alerta = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await fireEvent.press(screen.getByRole('button', { name: 'Borrar mi avatar de la nube' }));
    expect(alerta).toHaveBeenCalledTimes(1);
    expect(alerta.mock.calls[0][1]).toContain('no se puede deshacer');
    expect(borrar).not.toHaveBeenCalled();
    await confirmarAlerta(alerta);
    await waitFor(() => expect(borrar).toHaveBeenCalled());
    expect(await screen.findByText(TEXTO_AVATAR_BORRADO)).toBeTruthy();
    alerta.mockRestore();
  });

  it('sin conexión lo dice y no borra nada', async () => {
    mockAvatar = avatarActivo({
      estado: CON_AVATAR,
      borrar: jest.fn().mockResolvedValue({ tipo: 'sin_conexion' }),
    });
    await render(<SeccionAvatarAjustes />);
    const alerta = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await fireEvent.press(screen.getByRole('button', { name: 'Borrar mi avatar de la nube' }));
    await confirmarAlerta(alerta);
    expect(await screen.findByText(TEXTO_SIN_CONEXION_AVATAR.borrar)).toBeTruthy();
    expect(mockAvatar.olvidarEnEsteTelefono).not.toHaveBeenCalled();
    alerta.mockRestore();
  });
});
