import { Pressable, Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { ProveedorDatos, useDatos } from '@/datos/expo/ProveedorDatos';

const mockPrepararDatosLocales = jest.fn();
const mockReiniciarBase = jest.fn();
const mockSesionActiva = jest.fn();

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('@/datos/expo/prepararDatosLocales', () => ({
  prepararDatosLocales: () => mockPrepararDatosLocales(),
  reiniciarBase: () => mockReiniciarBase(),
}));
jest.mock('@/datos/expo/dependenciasExpo', () => ({ dependenciasExpo: { id: 'dep' } }));
// La sincronizacion tiene sus propias pruebas (src/sincronizacion); aqui solo envuelve a los hijos.
jest.mock('@/actualizacion/expo/ProveedorActualizacion', () => ({
  ProveedorActualizacion: ({ children }: { children: unknown }) => children,
}));
jest.mock('@/sincronizacion/expo/ProveedorSincronizacion', () => ({
  ProveedorSincronizacion: ({ children }: { children: unknown }) => children,
}));
jest.mock('@/datos/repoSesion', () => ({
  sesionActiva: (...args: unknown[]) => mockSesionActiva(...args),
}));

function Hijo() {
  const { sesion } = useDatos();
  return <Text>{sesion === null ? 'sin sesión' : 'con sesión'}</Text>;
}

const db = { id: 'db' };

beforeEach(() => {
  jest.clearAllMocks();
  mockSesionActiva.mockResolvedValue(null);
});

describe('ProveedorDatos', () => {
  it('muestra la carga y luego los hijos con el contexto', async () => {
    let resolver: (valor: { db: unknown }) => void = () => {};
    mockPrepararDatosLocales.mockReturnValue(
      new Promise((r) => {
        resolver = r;
      }),
    );
    await render(
      <ProveedorDatos>
        <Hijo />
      </ProveedorDatos>,
    );
    expect(screen.getByText('Preparando tu pasaporte…')).toBeTruthy();
    await act(async () => resolver({ db }));
    expect(await screen.findByText('sin sesión')).toBeTruthy();
    expect(screen.queryByText('Preparando tu pasaporte…')).toBeNull();
  });

  it('si falla muestra el error amigable y «Reintentar» vuelve a intentar', async () => {
    mockPrepararDatosLocales.mockRejectedValueOnce(new Error('contenido inválido'));
    mockPrepararDatosLocales.mockResolvedValueOnce({ db });
    await render(
      <ProveedorDatos>
        <Hijo />
      </ProveedorDatos>,
    );
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText(/No pudimos preparar la app/)).toBeTruthy();
    expect(screen.queryByText(/contenido inválido/)).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('sin sesión')).toBeTruthy();
    expect(mockPrepararDatosLocales).toHaveBeenCalledTimes(2);
  });

  describe('reiniciar (solo desarrollo)', () => {
    const global_ = globalThis as unknown as { __DEV__: boolean };
    const devOriginal = global_.__DEV__;
    afterEach(() => {
      global_.__DEV__ = devOriginal;
    });

    let errorCapturado: unknown = null;
    function HijoConReinicio() {
      const { db: base, reiniciar } = useDatos();
      return (
        <>
          <Text>{(base as unknown) === db ? 'base original' : 'base nueva'}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Reiniciar base"
            onPress={() => {
              try {
                reiniciar();
              } catch (error) {
                errorCapturado = error;
              }
            }}
          />
        </>
      );
    }

    beforeEach(() => {
      errorCapturado = null;
    });

    it('pasa por «cargando», llama a reiniciarBase y vuelve a mostrar los hijos con la base nueva', async () => {
      global_.__DEV__ = true;
      mockPrepararDatosLocales.mockResolvedValue({ db });
      let resolver: (valor: { db: unknown }) => void = () => {};
      mockReiniciarBase.mockReturnValue(
        new Promise((r) => {
          resolver = r;
        }),
      );
      await render(
        <ProveedorDatos>
          <HijoConReinicio />
        </ProveedorDatos>,
      );
      expect(await screen.findByText('base original')).toBeTruthy();

      await fireEvent.press(screen.getByRole('button', { name: 'Reiniciar base' }));
      expect(screen.getByText('Preparando tu pasaporte…')).toBeTruthy();
      expect(screen.queryByText('base original')).toBeNull();
      expect(mockReiniciarBase).toHaveBeenCalledTimes(1);

      await act(async () => resolver({ db: { id: 'db-nueva' } }));
      expect(await screen.findByText('base nueva')).toBeTruthy();
      expect(mockPrepararDatosLocales).toHaveBeenCalledTimes(1);
      expect(mockSesionActiva).toHaveBeenLastCalledWith({ id: 'db-nueva' });
    });

    it('lanza si __DEV__ es false y no toca el estado ni la base', async () => {
      mockPrepararDatosLocales.mockResolvedValue({ db });
      await render(
        <ProveedorDatos>
          <HijoConReinicio />
        </ProveedorDatos>,
      );
      expect(await screen.findByText('base original')).toBeTruthy();

      global_.__DEV__ = false;
      await fireEvent.press(screen.getByRole('button', { name: 'Reiniciar base' }));
      expect(errorCapturado).toEqual(
        expect.objectContaining({ message: expect.stringMatching(/modo desarrollo/) }),
      );
      expect(mockReiniciarBase).not.toHaveBeenCalled();
      expect(screen.getByText('base original')).toBeTruthy();
      expect(screen.queryByText('Preparando tu pasaporte…')).toBeNull();
    });

    it('si el reinicio falla, «Reintentar» prepara sin volver a borrar', async () => {
      global_.__DEV__ = true;
      mockPrepararDatosLocales.mockResolvedValue({ db });
      mockReiniciarBase.mockRejectedValue(new Error('No se pudo borrar'));
      await render(
        <ProveedorDatos>
          <HijoConReinicio />
        </ProveedorDatos>,
      );
      expect(await screen.findByText('base original')).toBeTruthy();

      await fireEvent.press(screen.getByRole('button', { name: 'Reiniciar base' }));
      expect(await screen.findByRole('alert')).toBeTruthy();

      await fireEvent.press(screen.getByRole('button', { name: 'Reintentar' }));
      expect(await screen.findByText('base original')).toBeTruthy();
      expect(mockReiniciarBase).toHaveBeenCalledTimes(1);
      expect(mockPrepararDatosLocales).toHaveBeenCalledTimes(2);
    });
  });
});
