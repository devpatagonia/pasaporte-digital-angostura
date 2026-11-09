import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import IngresarCodigo from '@/app/ingresar-codigo';
import { cargarContenido } from '@/datos/cargaContenido';
import type { BaseDatos } from '@/datos/baseDatos';
import type { Dependencias } from '@/datos/dependencias';
import { eventosDeSesion } from '@/datos/eventos';
import {
  crearBaseDePrueba,
  dependenciasDePrueba,
  leerContenidoPrueba,
  type BaseDePrueba,
} from '@/datos/pruebas/utilidades';
import { iniciarSesion, type Sesion } from '@/datos/repoSesion';
import { consumirAviso, vaciarAvisos } from '@/estado/avisosEstacion';

const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockBack = jest.fn();
const mockCanGoBack = jest.fn();
const mockDatos: { db: unknown; dependencias: unknown; sesion: unknown } = {
  db: null,
  dependencias: null,
  sesion: null,
};

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View };
});
jest.mock('expo-router', () => ({
  useRouter: () => ({
    replace: mockReplace,
    push: mockPush,
    back: mockBack,
    canGoBack: mockCanGoBack,
  }),
  Redirect: () => null,
}));
jest.mock('@/datos/expo/ProveedorDatos', () => ({ useDatos: () => mockDatos }));

const MENSAJE = 'Ese código no corresponde a una estación del recorrido';

describe('Ingresar código (CP-03, CP-04)', () => {
  let base: BaseDePrueba;
  let db: BaseDatos;
  let deps: Dependencias;
  let sesion: Sesion;

  beforeEach(async () => {
    jest.clearAllMocks();
    vaciarAvisos();
    base = await crearBaseDePrueba();
    db = base.db;
    deps = dependenciasDePrueba();
    await cargarContenido(db, leerContenidoPrueba(), deps);
    sesion = (await iniciarSesion(db, deps)).sesion;
    Object.assign(mockDatos, { db, dependencias: deps, sesion });
  });
  afterEach(() => base.limpiar());

  const contar = async (tabla: string) =>
    (await db.primero<{ n: number }>(`SELECT COUNT(*) AS n FROM ${tabla}`))?.n;

  const escribirYAbrir = async (texto: string) => {
    await fireEvent.changeText(screen.getByLabelText('Código de la estación'), texto);
    await fireEvent.press(screen.getByRole('button', { name: 'Abrir' }));
  };

  it.each(['EST-99', 'abc', ''])(
    'CP-03: «%s» muestra el mensaje y no registra nada',
    async (texto) => {
      await render(<IngresarCodigo />);
      await escribirYAbrir(texto);
      expect(await screen.findByText(MENSAJE)).toBeTruthy();
      expect(mockReplace).not.toHaveBeenCalled();
      expect(await contar('visita_estacion')).toBe(0);
      expect(await contar('evento')).toBe(0);
    },
  );

  it('el mensaje se borra al volver a escribir', async () => {
    await render(<IngresarCodigo />);
    await escribirYAbrir('EST-99');
    await screen.findByText(MENSAJE);
    await fireEvent.changeText(screen.getByLabelText('Código de la estación'), 'EST-9');
    expect(screen.queryByText(MENSAJE)).toBeNull();
  });

  it('CP-04: el código 2 registra la visita (método manual) y reemplaza esta pantalla por la estación', async () => {
    await render(<IngresarCodigo />);
    await escribirYAbrir('2');
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/estacion/EST-02'));
    expect(mockPush).not.toHaveBeenCalled();

    const visitas = await db.consultar<{ metodo: string; codigo: string }>(
      `SELECT v.metodo, e.codigo FROM visita_estacion v JOIN estacion e ON e.id_estacion = v.id_estacion`,
    );
    expect(visitas).toEqual([{ metodo: 'manual', codigo: 'EST-02' }]);
    const eventos = await eventosDeSesion(db, sesion.uuid_sesion);
    expect(eventos).toHaveLength(1);
    expect(eventos[0].tipo).toBe('visita_estacion');
    expect(consumirAviso('EST-02')).toEqual({ sello: true, insignias: [] });
  });

  it('acepta «est-3» y la estación ya visitada abre igual, sin nuevo sello ni aviso', async () => {
    await render(<IngresarCodigo />);
    await escribirYAbrir('est-3');
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/estacion/EST-03'));
    consumirAviso('EST-03');
    await escribirYAbrir('3');
    await waitFor(() => expect(mockReplace).toHaveBeenCalledTimes(2));
    expect(await contar('visita_estacion')).toBe(1);
    expect(consumirAviso('EST-03')).toBeNull();
  });

  it('un doble toque en «Abrir» registra una sola visita', async () => {
    await render(<IngresarCodigo />);
    await fireEvent.changeText(screen.getByLabelText('Código de la estación'), '1');
    const abrir = screen.getByRole('button', { name: 'Abrir' });
    await fireEvent.press(abrir);
    await fireEvent.press(abrir);
    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
    expect(await contar('visita_estacion')).toBe(1);
    expect(await contar('evento')).toBe(1);
  });

  it('«Volver» regresa a Escanear (o lo reemplaza si se entró directo)', async () => {
    await render(<IngresarCodigo />);
    mockCanGoBack.mockReturnValue(true);
    await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));
    expect(mockBack).toHaveBeenCalled();

    mockCanGoBack.mockReturnValue(false);
    await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));
    expect(mockReplace).toHaveBeenCalledWith('/escanear');
  });
});
