// Ajustes · Desarrollo: atajos para probar el juego sin jugar a mano (solo __DEV__). Usan las transacciones
// reales sobre una base de prueba.
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import Ajustes from '@/app/(tabs)/ajustes';
import { cargarContenido } from '@/datos/cargaContenido';
import {
  crearBaseDePrueba,
  dependenciasDePrueba,
  leerContenidoPrueba,
  type BaseDePrueba,
} from '@/datos/pruebas/utilidades';
import { estadoGranTravesia } from '@/datos/repoGranTravesia';
import { iniciarSesion, sesionActiva } from '@/datos/repoSesion';
import { ProveedorNotificaciones } from '@/ui';

const mockDatos: Record<string, unknown> = {};

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return {
    SafeAreaView: View,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
    useNavigation: () => ({ reset: jest.fn() }),
    Redirect: ({ href }: { href: string }) => <Text testID="redireccion">{href}</Text>,
  };
});
jest.mock('@/datos/expo/ProveedorDatos', () => ({ useDatos: () => mockDatos }));
jest.mock('@/sincronizacion/useSincronizacion', () => {
  const real = jest.requireActual('@/sincronizacion/useSincronizacion');
  return { ...real, useSincronizacion: () => real.VALOR_SIN_SINCRONIZADOR };
});
jest.mock('@/actualizacion/useActualizacionContenido', () => {
  const real = jest.requireActual('@/actualizacion/useActualizacionContenido');
  return {
    ...real,
    useActualizacionContenido: () => ({ ...real.VALOR_SIN_ACTUALIZADOR, versionInstalada: 105 }),
  };
});

const globalDev = globalThis as unknown as { __DEV__: boolean };
const devOriginal = globalDev.__DEV__;

describe('Ajustes · Desarrollo · atajos del juego', () => {
  let base: BaseDePrueba;

  beforeEach(async () => {
    globalDev.__DEV__ = true;
    base = await crearBaseDePrueba();
    const deps = dependenciasDePrueba();
    await cargarContenido(base.db, leerContenidoPrueba(), deps);
    const { sesion } = await iniciarSesion(base.db, deps);
    Object.assign(mockDatos, {
      db: base.db,
      dependencias: deps,
      sesion,
      refrescarSesion: jest.fn().mockResolvedValue(null),
      reiniciar: jest.fn(),
    });
  });
  afterEach(() => {
    globalDev.__DEV__ = devOriginal;
    return base.limpiar();
  });

  const montar = () =>
    render(
      <ProveedorNotificaciones>
        <Ajustes />
      </ProveedorNotificaciones>,
    );

  it('«Desbloquear la Gran Travesía» visita y supera las 7 estaciones con desafío', async () => {
    await montar();
    await fireEvent.press(screen.getByTestId('boton-preparar-gran-travesia'));
    expect(await screen.findByText(/Gran Travesía desbloqueada: 7 estaciones/)).toBeTruthy();
    const sesion = mockDatos.sesion as { uuid_sesion: string };
    const estado = await estadoGranTravesia(base.db, sesion.uuid_sesion);
    expect(estado).toMatchObject({ desbloqueada: true, estacionesSuperadas: 7, superada: false });
  });

  it('«Nueva visita con el contenido vigente» cierra la visita y abre otra', async () => {
    const anterior = (mockDatos.sesion as { uuid_sesion: string }).uuid_sesion;
    await montar();
    await fireEvent.press(screen.getByTestId('boton-nueva-visita'));
    expect(await screen.findByText('Nueva visita con el contenido 105.')).toBeTruthy();
    const activa = await base.db.transaccion((tx) => sesionActiva(tx));
    expect(activa).not.toBeNull();
    expect(activa?.uuid_sesion).not.toBe(anterior);
    await waitFor(() => expect(mockDatos.refrescarSesion).toHaveBeenCalled());
  });
});
