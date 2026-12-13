// Acceso del personal al panel web tras el PIN del centro (fase 4b, P4; HU20, RNF06, RNF09).
import { createHash } from 'node:crypto';
import { AppState, Linking } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import AccesoPersonal, {
  TEXTO_ABRIR_PANEL,
  TEXTO_SIN_PIN_PANEL,
  TEXTO_SIN_URL_PANEL,
} from '@/app/acceso-personal';
import type { BaseDatos } from '@/datos/baseDatos';
import { cargarContenido } from '@/datos/cargaContenido';
import {
  crearBaseDePrueba,
  dependenciasDePrueba,
  leerContenidoPrueba,
  type BaseDePrueba,
} from '@/datos/pruebas/utilidades';
import { guardarPinCentro } from '@/datos/repoPin';
import { iniciarSesion, type Sesion } from '@/datos/repoSesion';
import { urlPanelAdministracion } from '@/sincronizacion/accesoPanel';
import { textoBloqueoPin, textoPinIncorrecto } from '@/ui';

const PIN_CORRECTO = '739154';
const SAL_PRUEBA = '0123456789abcdef0123456789abcdef';
const mockSha256Node = (texto: string) => createHash('sha256').update(texto, 'utf8').digest('hex');
const HASH_PRUEBA = mockSha256Node(`${SAL_PRUEBA}:${PIN_CORRECTO}`);
const mockAhoraPrueba = () => '2026-12-12T12:00:00.000Z';

const mockDatos: { db: BaseDatos | null; sesion: Sesion | null } = { db: null, sesion: null };
const mockRouter = { replace: jest.fn(), push: jest.fn(), back: jest.fn(), canGoBack: () => true };
let oyenteAppState: ((estado: string) => void) | null = null;

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View };
});
jest.mock('expo-router', () => {
  const { useEffect: reactUseEffect } = jest.requireActual('react');
  const { Text } = jest.requireActual('react-native');
  return {
    useRouter: () => mockRouter,
    useFocusEffect: (efecto: () => void | (() => void)) => reactUseEffect(efecto, [efecto]),
    Redirect: ({ href }: { href: string }) => <Text testID="redireccion">{href}</Text>,
  };
});
jest.mock('@/datos/expo/ProveedorDatos', () => ({ useDatos: () => mockDatos }));
const mockActualizarCentro = jest.fn();
jest.mock('@/actualizacion/useActualizacionContenido', () => ({
  useActualizacionContenido: () => ({ actualizarConfiguracionCentro: mockActualizarCentro }),
}));
jest.mock('@/datos/expo/dependenciasPinExpo', () => ({
  dependenciasPinExpo: {
    sha256Hex: async (texto: string) => mockSha256Node(texto),
    ahora: () => mockAhoraPrueba(),
  },
}));

const entornoOriginal = {
  modo: process.env.EXPO_PUBLIC_MODO_EQUIPO_CENTRO,
  url: process.env.EXPO_PUBLIC_URL_API,
};
const restaurar = (clave: string, valor: string | undefined) => {
  if (valor === undefined) delete process.env[clave];
  else process.env[clave] = valor;
};

describe('urlPanelAdministracion', () => {
  it('agrega /admin/ a la URL base válida y rechaza las inválidas', () => {
    expect(urlPanelAdministracion('https://192.168.137.1/')).toBe('https://192.168.137.1/admin/');
    expect(urlPanelAdministracion('http://10.0.2.2:8000')).toBe('http://10.0.2.2:8000/admin/');
    expect(urlPanelAdministracion(undefined)).toBeNull();
    expect(urlPanelAdministracion('')).toBeNull();
    expect(urlPanelAdministracion('ftp://x')).toBeNull();
    expect(urlPanelAdministracion('https://usuario:clave@x')).toBeNull();
  });
});

describe('Acceso del personal (fase 4b, P4)', () => {
  let base: BaseDePrueba;
  let db: BaseDatos;
  let abrirUrl: jest.SpyInstance;

  beforeEach(async () => {
    jest.clearAllMocks();
    process.env.EXPO_PUBLIC_MODO_EQUIPO_CENTRO = '1';
    process.env.EXPO_PUBLIC_URL_API = 'https://192.168.137.1';
    oyenteAppState = null;
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_tipo, oyente) => {
      oyenteAppState = oyente as (estado: string) => void;
      return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>;
    });
    mockActualizarCentro.mockReset().mockResolvedValue({ estado: 'sin_cambios' });
    abrirUrl = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);

    base = await crearBaseDePrueba();
    db = base.db;
    const deps = dependenciasDePrueba();
    await cargarContenido(db, leerContenidoPrueba(), deps);
    mockDatos.db = db;
    mockDatos.sesion = (await iniciarSesion(db, deps)).sesion;
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    restaurar('EXPO_PUBLIC_MODO_EQUIPO_CENTRO', entornoOriginal.modo);
    restaurar('EXPO_PUBLIC_URL_API', entornoOriginal.url);
    await base.limpiar();
  });

  const instalarPin = () =>
    guardarPinCentro(db, { pin_reinicio_hash: HASH_PRUEBA, pin_sal: SAL_PRUEBA }, mockAhoraPrueba);

  const ingresar = async (pin: string) => {
    await fireEvent.changeText(await screen.findByTestId('acceso-campo-pin'), pin);
    await fireEvent.press(screen.getByRole('button', { name: 'Validar PIN' }));
  };

  it('fuera de un equipo del centro redirige a Ajustes', async () => {
    delete process.env.EXPO_PUBLIC_MODO_EQUIPO_CENTRO;
    await render(<AccesoPersonal />);
    expect(await screen.findByTestId('redireccion')).toHaveTextContent('/ajustes');
  });

  it('sin PIN instalado no ofrece el panel', async () => {
    await render(<AccesoPersonal />);
    expect(await screen.findByText(TEXTO_SIN_PIN_PANEL)).toBeTruthy();
    expect(screen.queryByTestId('acceso-campo-pin')).toBeNull();
    expect(screen.queryByText(TEXTO_ABRIR_PANEL)).toBeNull();
  });

  it('al abrir consulta al servidor sin esperar el intervalo y toma un PIN recién cambiado', async () => {
    mockActualizarCentro.mockImplementationOnce(async () => {
      await instalarPin(); // el centro acaba de definir el PIN en el panel
      return { estado: 'actualizado', cambiado: true, bloqueoConservado: false };
    });
    await render(<AccesoPersonal />);
    expect(await screen.findByTestId('acceso-campo-pin')).toBeTruthy();
    expect(mockActualizarCentro).toHaveBeenCalledWith({ ignorarIntervalo: true });
    expect(screen.queryByText(TEXTO_SIN_PIN_PANEL)).toBeNull();
  });

  it('sin conexión con el servidor sigue con el PIN guardado', async () => {
    mockActualizarCentro.mockRejectedValueOnce(new Error('sin red'));
    await instalarPin();
    await render(<AccesoPersonal />);
    await ingresar(PIN_CORRECTO);
    expect(await screen.findByText(TEXTO_ABRIR_PANEL)).toBeTruthy();
  });

  it('una respuesta tardía del servidor no vuelve a pedir el PIN ya validado', async () => {
    let responder: (v: unknown) => void = () => {};
    mockActualizarCentro.mockImplementationOnce(
      () => new Promise((resolver) => (responder = resolver)),
    );
    await instalarPin();
    await render(<AccesoPersonal />);
    await ingresar(PIN_CORRECTO);
    expect(await screen.findByText(TEXTO_ABRIR_PANEL)).toBeTruthy();
    await act(async () =>
      responder({ estado: 'actualizado', cambiado: true, bloqueoConservado: false }),
    );
    expect(screen.getByText(TEXTO_ABRIR_PANEL)).toBeTruthy();
  });

  it('PIN incorrecto: avisa los intentos y no muestra el panel', async () => {
    await instalarPin();
    await render(<AccesoPersonal />);
    await ingresar('111111');
    expect(await screen.findByText(textoPinIncorrecto(4))).toBeTruthy();
    expect(screen.queryByText(TEXTO_ABRIR_PANEL)).toBeNull();
    expect(abrirUrl).not.toHaveBeenCalled();
  });

  it('cinco fallos bloquean el ingreso', async () => {
    await instalarPin();
    await render(<AccesoPersonal />);
    for (let i = 0; i < 5; i += 1) await ingresar('111111');
    expect(await screen.findByText(textoBloqueoPin(5 * 60_000))).toBeTruthy();
    expect(screen.getByTestId('acceso-campo-pin').props.editable).toBe(false);
  });

  it('PIN correcto: abre el panel en el navegador sin enviar el PIN ni credenciales', async () => {
    await instalarPin();
    const vista = await render(<AccesoPersonal />);
    await ingresar(PIN_CORRECTO);
    await fireEvent.press(await screen.findByRole('button', { name: TEXTO_ABRIR_PANEL }));
    expect(abrirUrl).toHaveBeenCalledWith('https://192.168.137.1/admin/');
    const arbol = JSON.stringify(vista.toJSON());
    expect(arbol).not.toContain(PIN_CORRECTO);
    expect(arbol).not.toContain(HASH_PRUEBA);
  });

  it('al pasar a segundo plano vuelve a pedir el PIN', async () => {
    await instalarPin();
    await render(<AccesoPersonal />);
    await ingresar(PIN_CORRECTO);
    expect(await screen.findByText(TEXTO_ABRIR_PANEL)).toBeTruthy();
    await act(async () => oyenteAppState?.('background'));
    expect(screen.queryByText(TEXTO_ABRIR_PANEL)).toBeNull();
    expect(await screen.findByTestId('acceso-campo-pin')).toBeTruthy();
  });

  it('sin URL del servidor explica que no puede abrir el panel', async () => {
    delete process.env.EXPO_PUBLIC_URL_API;
    await instalarPin();
    await render(<AccesoPersonal />);
    await ingresar(PIN_CORRECTO);
    expect(await screen.findByText(TEXTO_SIN_URL_PANEL)).toBeTruthy();
    expect(screen.queryByText(TEXTO_ABRIR_PANEL)).toBeNull();
  });

  it('si el navegador no abre, lo dice con ícono y texto', async () => {
    abrirUrl.mockRejectedValueOnce(new Error('sin navegador'));
    await instalarPin();
    await render(<AccesoPersonal />);
    await ingresar(PIN_CORRECTO);
    await fireEvent.press(await screen.findByRole('button', { name: TEXTO_ABRIR_PANEL }));
    expect(await screen.findByTestId('acceso-error-apertura')).toBeTruthy();
  });
});
