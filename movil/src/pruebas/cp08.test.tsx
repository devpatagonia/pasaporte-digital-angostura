import { act, render, screen, waitFor } from '@testing-library/react-native';

import Escanear from '@/app/(tabs)/escanear';
import Estacion from '@/app/estacion/[codigo]';
import { cargarContenido } from '@/datos/cargaContenido';
import type { BaseDatos } from '@/datos/baseDatos';
import {
  crearBaseDePrueba,
  dependenciasDePrueba,
  leerContenidoPrueba,
  type BaseDePrueba,
} from '@/datos/pruebas/utilidades';
import { iniciarSesion } from '@/datos/repoSesion';
import { vaciarAvisos } from '@/estado/avisosEstacion';

// CP-08 por el camino real del visitante: lector QR → tres estaciones → la pantalla Estación avisa
// «Nueva insignia: Primeros pasos» una sola vez, y una cuarta visita no la vuelve a otorgar (modo avión:
// todo es local, no hay red en ningún punto).
const mockPush = jest.fn();
const mockDatos: { db: unknown; dependencias: unknown; sesion: unknown } = {
  db: null,
  dependencias: null,
  sesion: null,
};
let mockCodigo = 'EST-01';
let mockPropsCamara: { onBarcodeScanned: (e: { data: string }) => void } | null = null;

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View };
});
jest.mock('react-native-svg', () => {
  const { View } = jest.requireActual('react-native');
  const componente = ({ children }: { children?: unknown }) => <View>{children as never}</View>;
  return new Proxy(
    { __esModule: true, default: componente },
    { get: (o, k) => (k in o ? (o as never)[k] : componente) },
  );
});
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    useLocalSearchParams: () => ({ codigo: mockCodigo }),
    useRouter: () => ({
      push: mockPush,
      back: jest.fn(),
      replace: jest.fn(),
      canGoBack: () => false,
    }),
    useIsFocused: () => true,
    Redirect: () => null,
    useFocusEffect: (efecto: () => void | (() => void)) => {
      useEffect(() => efecto(), [efecto]);
    },
  };
});
jest.mock('@/datos/expo/ProveedorDatos', () => ({ useDatos: () => mockDatos }));
jest.mock('expo-camera', () => {
  const { View } = jest.requireActual('react-native');
  return {
    useCameraPermissions: () => [
      { granted: true, status: 'granted', canAskAgain: true },
      jest.fn(),
    ],
    CameraView: (props: { onBarcodeScanned: (e: { data: string }) => void }) => {
      mockPropsCamara = props;
      return <View testID="camara" />;
    },
  };
});

const qr = (codigo: string) => `https://pasaporte.ejemplo.cl/e/${codigo}`;
const NUEVA_INSIGNIA = 'Nueva insignia: Primeros pasos';

describe('CP-08 de punta a punta: lector → tres estaciones → aviso en la Estación', () => {
  let base: BaseDePrueba;
  let db: BaseDatos;

  beforeEach(async () => {
    jest.clearAllMocks();
    vaciarAvisos();
    mockPropsCamara = null;
    base = await crearBaseDePrueba();
    db = base.db;
    const deps = dependenciasDePrueba();
    await cargarContenido(db, leerContenidoPrueba(), deps);
    const { sesion } = await iniciarSesion(db, deps);
    Object.assign(mockDatos, { db, dependencias: deps, sesion });
  });
  afterEach(() => base.limpiar());

  const contar = async (sql: string) => (await db.primero<{ n: number }>(sql))?.n;

  // Un escaneo real: monta el lector, entrega el QR a la cámara y espera a que la pantalla navegue.
  const escanearYAbrir = async (codigo: string) => {
    const lector = await render(<Escanear />);
    await act(async () => {
      mockPropsCamara?.onBarcodeScanned({ data: qr(codigo) });
    });
    await waitFor(() => expect(mockPush).toHaveBeenLastCalledWith(`/estacion/${codigo}`));
    await lector.unmount();
    mockCodigo = codigo;
    return render(<Estacion />);
  };

  it('la tercera estación muestra «Nueva insignia: Primeros pasos» una vez y la cuarta no la repite', async () => {
    for (const codigo of ['EST-01', 'EST-02']) {
      const estacion = await escanearYAbrir(codigo);
      await screen.findByText('¡Sello obtenido!');
      expect(screen.queryByText(NUEVA_INSIGNIA)).toBeNull();
      await estacion.unmount();
    }
    expect(await contar('SELECT COUNT(*) AS n FROM insignia_obtenida')).toBe(0);

    const tercera = await escanearYAbrir('EST-03');
    expect(await screen.findByText(NUEVA_INSIGNIA)).toBeTruthy();
    expect(screen.getByText('¡Sello obtenido!')).toBeTruthy();
    await tercera.unmount();

    // Volver a abrir la tercera no repite el aviso (se descartó al mostrarlo) ni otorga nada más.
    mockCodigo = 'EST-03';
    const repetida = await render(<Estacion />);
    await screen.findByText(/ESTACIÓN 03/);
    expect(screen.queryByText(NUEVA_INSIGNIA)).toBeNull();
    await repetida.unmount();

    const insigniasTras3 = await contar('SELECT COUNT(*) AS n FROM insignia_obtenida');
    const cuarta = await escanearYAbrir('EST-04');
    expect(await screen.findByText('¡Sello obtenido!')).toBeTruthy();
    expect(screen.queryByText(NUEVA_INSIGNIA)).toBeNull();
    await cuarta.unmount();

    expect(await contar('SELECT COUNT(*) AS n FROM insignia_obtenida')).toBe(insigniasTras3);
    expect(
      await contar(
        `SELECT COUNT(*) AS n FROM insignia_obtenida io JOIN insignia i ON i.id_insignia = io.id_insignia
          WHERE i.nombre = 'Primeros pasos'`,
      ),
    ).toBe(1);
    expect(await contar("SELECT COUNT(*) AS n FROM evento WHERE tipo = 'insignia_obtenida'")).toBe(
      insigniasTras3,
    );
  });
});
