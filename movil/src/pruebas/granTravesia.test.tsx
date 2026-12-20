import { fireEvent, render, screen } from '@testing-library/react-native';

import GranTravesia, { TEXTO_LOGRO_GRAN_TRAVESIA } from '@/app/gran-travesia';
import { cargarContenido } from '@/datos/cargaContenido';
import { aciertosPrimerIntento } from '@/datos/consultas';
import {
  crearBaseDePrueba,
  dependenciasDePrueba,
  leerContenidoPrueba,
  superarRonda,
  type BaseDePrueba,
} from '@/datos/pruebas/utilidades';
import { iniciarSesion } from '@/datos/repoSesion';
import { registrarVisita } from '@/datos/repoVisitas';

const mockBack = jest.fn();
const mockReplace = jest.fn();
const mockPush = jest.fn();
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
jest.mock('react-native-svg', () => {
  const { View } = jest.requireActual('react-native');
  const componente = ({ children }: { children?: unknown }) => <View>{children as never}</View>;
  return new Proxy(
    { __esModule: true, default: componente },
    { get: (o, k) => (k in o ? (o as never)[k] : componente) },
  );
});
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    useRouter: () => ({
      back: mockBack,
      replace: mockReplace,
      push: mockPush,
      canGoBack: () => true,
    }),
    Redirect: ({ href }: { href: string }) => <Text testID="redireccion">{href}</Text>,
  };
});
jest.mock('@/datos/expo/ProveedorDatos', () => ({ useDatos: () => mockDatos }));

const AUTOGUIADAS = ['EST-01', 'EST-02', 'EST-03', 'EST-04', 'EST-05', 'EST-06', 'EST-07'];

describe('Gran Travesía (Fase B)', () => {
  let base: BaseDePrueba;

  beforeEach(async () => {
    jest.clearAllMocks();
    jest.spyOn(Math, 'random').mockReturnValue(0);
    base = await crearBaseDePrueba();
    const deps = dependenciasDePrueba();
    await cargarContenido(base.db, leerContenidoPrueba(), deps);
    const { sesion } = await iniciarSesion(base.db, deps);
    Object.assign(mockDatos, { db: base.db, dependencias: deps, sesion });
  });
  afterEach(() => {
    jest.restoreAllMocks();
    return base.limpiar();
  });

  const superar = async (codigos: readonly string[]) => {
    for (const codigo of codigos) {
      await registrarVisita(
        base.db,
        { entrada: codigo, metodo: 'manual' },
        mockDatos.dependencias as never,
      );
      await superarRonda(base.db, codigo, mockDatos.dependencias as never);
    }
  };

  it('bloqueada: dice cuántas estaciones faltan y no ofrece jugar', async () => {
    await superar(['EST-01', 'EST-02']);
    await render(<GranTravesia />);
    expect(await screen.findByText(/llevas 2 de 7/)).toBeTruthy();
    expect(screen.queryByTestId('quiz-comenzar')).toBeNull();
  });

  it('superarla sin errores da el diploma con honores y ofrece verlo', async () => {
    await superar(AUTOGUIADAS);
    await render(<GranTravesia />);
    await screen.findByText('GRAN TRAVESÍA');
    await fireEvent.press(screen.getByTestId('quiz-dificultad-explorador'));
    await fireEvent.press(screen.getByTestId('quiz-comenzar'));
    expect(screen.getByText('Pregunta 1 de 20')).toBeTruthy();
    // Con Math.random = 0 la correcta del banco queda al final.
    for (let i = 0; i < 20; i++) {
      const opciones = screen.getAllByRole('radio');
      await fireEvent.press(opciones[opciones.length - 1]);
      await screen.findByTestId('quiz-retroalimentacion');
      await fireEvent.press(screen.getByRole('button', { name: 'Continuar' }));
      await fireEvent.press(screen.getByTestId('quiz-siguiente'));
    }
    expect(await screen.findByText('¡Ronda superada!')).toBeTruthy();
    expect(screen.getByText(TEXTO_LOGRO_GRAN_TRAVESIA)).toBeTruthy();
    const honores = await aciertosPrimerIntento(base.db, mockDatos.sesion as never);
    expect(honores.conHonores).toBe(true);
    await fireEvent.press(screen.getByTestId('ronda-ver-diploma'));
    expect(mockPush).toHaveBeenCalledWith('/diploma');
  });

  it('los comodines de Explorador descartan una opción y muestran la pista', async () => {
    await superar(AUTOGUIADAS);
    await render(<GranTravesia />);
    await screen.findByText('GRAN TRAVESÍA');
    await fireEvent.press(screen.getByTestId('quiz-comenzar'));
    expect(screen.getByLabelText('Comodines: 2 comodines')).toBeTruthy();
    // Ronda compacta: sin la línea de instrucción.
    expect(screen.queryByText('Toca la respuesta que creas correcta.')).toBeNull();
    await fireEvent.press(screen.getByTestId('ronda-binoculares'));
    expect(screen.getAllByText('Descartada con binoculares').length).toBe(1);
    await fireEvent.press(screen.getByTestId('ronda-pista'));
    expect(screen.getByTestId('ronda-pista-texto')).toBeTruthy();
    expect(screen.getByLabelText('Comodines: sin comodines')).toBeTruthy();
    expect(screen.queryByTestId('ronda-binoculares')).toBeNull();
  });
});
