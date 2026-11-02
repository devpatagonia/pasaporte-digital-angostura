import { Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { ProveedorDatos, useDatos } from '@/datos/expo/ProveedorDatos';

const mockPrepararDatosLocales = jest.fn();
const mockSesionActiva = jest.fn();

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('@/datos/expo/prepararDatosLocales', () => ({
  prepararDatosLocales: () => mockPrepararDatosLocales(),
}));
jest.mock('@/datos/expo/dependenciasExpo', () => ({ dependenciasExpo: { id: 'dep' } }));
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
});
