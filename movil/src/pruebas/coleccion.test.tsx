// Colección (HU06, CU-08, CP-06) contra SQLite real: pantalla + coleccionSesion + contenido de prueba.
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

import Coleccion from '@/app/(tabs)/coleccion';
import * as datosColeccion from '@/datos/coleccion';
import { cargarContenido } from '@/datos/cargaContenido';
import {
  crearBaseDePrueba,
  dependenciasDePrueba,
  leerContenidoPrueba,
  type BaseDePrueba,
} from '@/datos/pruebas/utilidades';
import { iniciarSesion } from '@/datos/repoSesion';
import { registrarVisita } from '@/datos/repoVisitas';

const mockPush = jest.fn();
// Último callback entregado a useFocusEffect: permite simular que la pestaña vuelve a ganar foco.
let mockEnfocar: (() => void) | null = null;
const mockDatos: { db: unknown; dependencias: unknown; sesion: unknown } = {
  db: null,
  dependencias: null,
  sesion: null,
};
let mockDimensiones = { width: 360, height: 640, scale: 2, fontScale: 1 };

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View };
});
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockDimensiones,
}));
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native');
  const { useEffect } = jest.requireActual('react');
  return {
    useRouter: () => ({ push: mockPush }),
    Redirect: ({ href }: { href: string }) => <Text testID="redireccion">{href}</Text>,
    // Como en Expo Router: corre al enfocar (aquí, al montar) y su limpieza al perder el foco.
    useFocusEffect: (efecto: () => void | (() => void)) => {
      mockEnfocar = () => {
        efecto();
      };
      useEffect(() => efecto(), [efecto]);
    },
  };
});
jest.mock('@/datos/expo/ProveedorDatos', () => ({ useDatos: () => mockDatos }));

describe('Colección (HU06, CP-06)', () => {
  let base: BaseDePrueba;

  beforeEach(async () => {
    jest.clearAllMocks();
    jest.restoreAllMocks();
    mockEnfocar = null;
    mockDimensiones = { width: 360, height: 640, scale: 2, fontScale: 1 };
    base = await crearBaseDePrueba();
    const deps = dependenciasDePrueba();
    await cargarContenido(base.db, leerContenidoPrueba(), deps);
    const { sesion } = await iniciarSesion(base.db, deps);
    Object.assign(mockDatos, { db: base.db, dependencias: deps, sesion });
  });
  afterEach(() => base.limpiar());

  const visitar = (codigo: string) =>
    registrarVisita(base.db, { entrada: codigo, metodo: 'qr' }, mockDatos.dependencias as never);

  async function montar() {
    const vista = await render(<Coleccion />);
    await screen.findByTestId('coleccion-cabecera');
    return vista;
  }

  /** Etiquetas de las tarjetas visibles, en orden de lectura. */
  const tarjetas = () =>
    within(screen.getByTestId('coleccion-cuadricula'))
      .getAllByLabelText(/^(\[PRUEBA\] )?Especie /)
      .map((t) => String(t.props.accessibilityLabel));

  const filtro = (nombre: RegExp) => screen.getByRole('button', { name: nombre });

  it('sin sesión redirige a Bienvenida', async () => {
    mockDatos.sesion = null;
    await render(<Coleccion />);
    expect(screen.getByTestId('redireccion').props.children).toBe('/bienvenida');
  });

  it('ya no es provisional: título «MI COLECCIÓN» y sin marca [PRUEBA] de pantalla', async () => {
    await montar();
    expect(screen.getByRole('header', { name: 'MI COLECCIÓN' })).toBeTruthy();
    expect(screen.queryByText('[PRUEBA]')).toBeNull();
    expect(screen.queryByText('Disponible en una próxima etapa')).toBeNull();
  });

  it('estado vacío: 0 de 14, 14 por descubrir y botón que lleva a Escanear', async () => {
    await montar();
    expect(screen.getByText('0 de 14 especies descubiertas')).toBeTruthy();
    const vacia = screen.getByTestId('coleccion-vacia');
    expect(within(vacia).getByText(/Escanea el código de tu primera estación/)).toBeTruthy();
    expect(tarjetas()).toHaveLength(14);
    expect(tarjetas().every((t) => t.startsWith('Especie por descubrir'))).toBe(true);

    await fireEvent.press(within(vacia).getByRole('button', { name: 'Ir a Escanear' }));
    expect(mockPush).toHaveBeenCalledWith('/escanear');
  });

  it('CP-06: visitar una estación descubre sus dos especies; conteos de la versión en el título y los filtros', async () => {
    await visitar('EST-02');
    await visitar('EST-02'); // segunda lectura: no duplica
    await montar();
    expect(screen.getByText('2 de 14 especies descubiertas')).toBeTruthy();
    expect(screen.queryByTestId('coleccion-vacia')).toBeNull();

    expect(screen.getByText('Todas 2/14')).toBeTruthy();
    expect(screen.getByText('Flora 2/7')).toBeTruthy();
    expect(screen.getByText('Fauna 0/7')).toBeTruthy();
    expect(filtro(/^Todas, 2 de 14 descubiertas$/).props.accessibilityState.selected).toBe(true);

    const etiquetas = tarjetas();
    expect(etiquetas).toHaveLength(14);
    expect(etiquetas.filter((t) => t.endsWith(', descubierta'))).toEqual([
      '[PRUEBA] Especie 3, Genus species3, flora, descubierta',
      '[PRUEBA] Especie 4, Genus species4, flora, descubierta',
    ]);
    expect(screen.getByText('[PRUEBA] Especie 3')).toBeTruthy();
    expect(screen.getByText('Genus species4')).toBeTruthy();
  });

  it('una especie por descubrir no muestra su nombre ni ningún dato: solo «Por descubrir» y la estación', async () => {
    await visitar('EST-02');
    await montar();
    const etiqueta = 'Especie por descubrir, flora, visita la estación 1';
    // Primero las 2 descubiertas (EST-02) y luego las por descubrir, desde la estación 1.
    expect(
      tarjetas()
        .slice(0, 2)
        .every((t) => t.endsWith(', descubierta')),
    ).toBe(true);
    expect(tarjetas()[2]).toBe(etiqueta);
    expect(
      tarjetas()
        .slice(2)
        .every((t) => t.startsWith('Especie por descubrir')),
    ).toBe(true);
    const tarjeta = screen.getByLabelText(etiqueta);
    expect(within(tarjeta).getByText('Por descubrir')).toBeTruthy();
    expect(within(tarjeta).getByText('Visita la estación\u00A001')).toBeTruthy();
    // Ningún nombre de las 12 especies no descubiertas aparece en la pantalla.
    for (const n of [1, 2, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]) {
      expect(screen.queryByText(`[PRUEBA] Especie ${n}`)).toBeNull();
      expect(screen.queryByText(`Genus species${n}`)).toBeNull();
    }
    expect(screen.getAllByText('Por descubrir')).toHaveLength(12);
  });

  it('HU07: las tarjetas descubiertas abren la ficha (/especie/<id>); las por descubrir no son tocables', async () => {
    await visitar('EST-02');
    await montar();
    const botones = within(screen.getByTestId('coleccion-cuadricula')).getAllByRole('button');
    expect(botones.map((b) => b.props.accessibilityLabel)).toEqual([
      '[PRUEBA] Especie 3, Genus species3, flora, descubierta',
      '[PRUEBA] Especie 4, Genus species4, flora, descubierta',
    ]);
    expect(botones.every((b) => b.props.accessibilityHint === 'Abre la ficha')).toBe(true);

    const fila = await base.db.primero<{ id_especie: number }>(
      "SELECT id_especie FROM especie WHERE nombre_comun = '[PRUEBA] Especie 4'",
    );
    await fireEvent.press(botones[1]);
    expect(mockPush).toHaveBeenCalledWith(`/especie/${fila!.id_especie}`);

    // Tocar una por descubrir no hace nada.
    mockPush.mockClear();
    await fireEvent.press(
      screen.getByLabelText('Especie por descubrir, flora, visita la estación 1'),
    );
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('al volver de la ficha la Colección conserva el filtro elegido', async () => {
    await visitar('EST-03');
    await montar();
    await fireEvent.press(filtro(/^Fauna, /));
    await fireEvent.press(
      screen.getByRole('button', {
        name: '[PRUEBA] Especie 5, Genus species5, fauna, descubierta',
      }),
    );
    expect(mockPush).toHaveBeenCalledWith(expect.stringMatching(/^\/especie\/\d+$/));
    // La pestaña sigue montada: al volver gana el foco y relee, sin perder el filtro.
    await act(async () => {
      mockEnfocar?.();
    });
    expect(filtro(/^Fauna, /).props.accessibilityState.selected).toBe(true);
    expect(tarjetas()).toHaveLength(7);
  });

  it('filtros: Flora y Fauna recortan la lista sin volver a leer; el seleccionado se marca', async () => {
    await visitar('EST-02');
    const consulta = jest.spyOn(datosColeccion, 'coleccionSesion');
    await montar();

    await fireEvent.press(filtro(/^Flora, /));
    expect(filtro(/^Flora, /).props.accessibilityState.selected).toBe(true);
    expect(filtro(/^Todas, /).props.accessibilityState.selected).toBe(false);
    expect(tarjetas()).toHaveLength(7);
    expect(tarjetas().every((t) => t.includes(', flora'))).toBe(true);
    expect(tarjetas()).toContain('[PRUEBA] Especie 3, Genus species3, flora, descubierta');

    await fireEvent.press(filtro(/^Fauna, /));
    expect(tarjetas()).toHaveLength(7);
    expect(tarjetas().every((t) => t.includes(', fauna'))).toBe(true);

    await fireEvent.press(filtro(/^Todas, /));
    expect(tarjetas()).toHaveLength(14);
    expect(consulta).toHaveBeenCalledTimes(1);
  });

  it('cuadrícula de 2 columnas; con letra grande (≥ 1,25) pasa a 1 columna', async () => {
    const normal = await montar();
    let filas = screen.getAllByTestId('coleccion-fila');
    expect(filas).toHaveLength(7);
    for (const fila of filas)
      expect(within(fila).getAllByLabelText(/^(\[PRUEBA\] )?Especie /)).toHaveLength(2);
    await normal.unmount();

    mockDimensiones = { width: 360, height: 640, scale: 2, fontScale: 1.3 };
    await montar();
    filas = screen.getAllByTestId('coleccion-fila');
    expect(filas).toHaveLength(14);
    for (const fila of filas)
      expect(within(fila).getAllByLabelText(/^(\[PRUEBA\] )?Especie /)).toHaveLength(1);
  });

  it('Android entrega 1,3f como 1,2999999: también pasa a 1 columna', async () => {
    mockDimensiones = { width: 360, height: 640, scale: 2, fontScale: 1.2999999 };
    await montar();
    expect(screen.getAllByTestId('coleccion-fila')).toHaveLength(14);
  });

  it('con 1,15 (nivel anterior de Android) sigue en 2 columnas', async () => {
    mockDimensiones = { width: 360, height: 640, scale: 2, fontScale: 1.15 };
    await montar();
    expect(screen.getAllByTestId('coleccion-fila')).toHaveLength(7);
  });

  it('al volver a la pestaña relee: aparece la especie recién descubierta, sin parpadeo de «Cargando»', async () => {
    await montar();
    expect(screen.getByText('0 de 14 especies descubiertas')).toBeTruthy();

    await visitar('EST-03');
    await act(async () => {
      mockEnfocar?.();
      // Mientras relee se mantiene lo último mostrado.
      expect(screen.queryByText('Cargando tu colección…')).toBeNull();
    });
    expect(await screen.findByText('2 de 14 especies descubiertas')).toBeTruthy();
    expect(screen.getByText('[PRUEBA] Especie 5')).toBeTruthy();
    expect(
      screen.getByLabelText('[PRUEBA] Especie 5, Genus species5, fauna, descubierta'),
    ).toBeTruthy();
    expect(screen.queryByTestId('coleccion-vacia')).toBeNull();
  });

  it('una especie sin grupo (contenido antiguo) aparece solo en «Todas» y su etiqueta omite el grupo', async () => {
    // Simula una fila instalada antes de la migración 002 (el trigger solo exige grupo al insertar).
    await base.db.ejecutar(
      "UPDATE especie SET grupo = NULL WHERE nombre_comun = '[PRUEBA] Especie 1'",
    );
    await visitar('EST-01');
    await montar();

    const etiqueta = '[PRUEBA] Especie 1, Genus species1, descubierta';
    expect(screen.getByLabelText(etiqueta)).toBeTruthy();
    expect(screen.getByText('Todas 2/14')).toBeTruthy();
    expect(screen.getByText('Flora 0/6')).toBeTruthy();
    expect(screen.getByText('Fauna 1/7')).toBeTruthy();

    await fireEvent.press(filtro(/^Flora, /));
    expect(screen.queryByLabelText(etiqueta)).toBeNull();
    expect(tarjetas()).toHaveLength(6);
    await fireEvent.press(filtro(/^Fauna, /));
    expect(screen.queryByLabelText(etiqueta)).toBeNull();
    await fireEvent.press(filtro(/^Todas, /));
    expect(screen.getByLabelText(etiqueta)).toBeTruthy();
  });

  it('si la lectura falla muestra el error y permite reintentar', async () => {
    jest.spyOn(datosColeccion, 'coleccionSesion').mockRejectedValueOnce(new Error('SQLite'));
    await render(<Coleccion />);
    expect(
      await screen.findByText('No pudimos mostrar tu colección. Intenta de nuevo.'),
    ).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('0 de 14 especies descubiertas')).toBeTruthy();
  });
});
