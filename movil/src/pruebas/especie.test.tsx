// Ficha de especie (HU07) contra SQLite real: pantalla + fichaEspecie + contenido de prueba.
import { StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

import Especie from '@/app/especie/[id]';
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
import { colores, tactilMinimo } from '@/tema';

const mockBack = jest.fn();
const mockReplace = jest.fn();
const mockPush = jest.fn();
let mockPuedeVolver = true;
let mockId: string | undefined = '1';
let mockEnfocar: (() => void) | null = null;
const mockDatos: { db: unknown; dependencias: unknown; sesion: unknown } = {
  db: null,
  dependencias: null,
  sesion: null,
};

// Íconos visibles en el árbol con su nombre y color, para verificar forma + color.
jest.mock('@expo/vector-icons', () => {
  const { View } = jest.requireActual('react-native');
  return {
    Ionicons: ({ name, color, testID }: { name: string; color: string; testID?: string }) => (
      <View testID={testID ?? `icono-${name}`} accessibilityHint={color} />
    ),
  };
});
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View };
});
jest.mock('expo-image', () => {
  const { View } = jest.requireActual('react-native');
  return { Image: (props: Record<string, unknown>) => <View {...props} /> };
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
  const { useEffect } = jest.requireActual('react');
  return {
    useLocalSearchParams: () => ({ id: mockId }),
    useRouter: () => ({
      back: mockBack,
      replace: mockReplace,
      push: mockPush,
      canGoBack: () => mockPuedeVolver,
    }),
    Redirect: ({ href }: { href: string }) => <Text testID="redireccion">{href}</Text>,
    useFocusEffect: (efecto: () => void | (() => void)) => {
      mockEnfocar = () => {
        efecto();
      };
      useEffect(() => efecto(), [efecto]);
    },
  };
});
jest.mock('@/datos/expo/ProveedorDatos', () => ({ useDatos: () => mockDatos }));
// La app empaqueta contenido_real.json y ya no lleva las imagenes de prueba. Esta prueba carga
// contenido_prueba.json (v3), asi que el mapa generado se reemplaza por el que tendria la v3: sus
// dos imagenes como recursos empaquetados (en React Native, require(...) de un asset es un numero).
// El resolvedor real (resolverImagenLocal) sigue en uso.
jest.mock('@/datos/imagenesEmpaquetadas.generado', () => ({
  IMAGENES_EMPAQUETADAS: {
    a45bba02080ff5483378470bc26b051dbe30a652e9090612ed3de2f773da7d76: 1,
    e715a860703a4ec1ab28eac223f7bfe63d3354088c79b80a1e858835ccb49356: 2,
  },
}));

const oculto = { includeHiddenElements: true } as const;
const estilo = (el: { props: Record<string, unknown> }) =>
  StyleSheet.flatten(el.props.style as never) as Record<string, unknown>;

describe('Ficha de especie (HU07)', () => {
  let base: BaseDePrueba;

  beforeEach(async () => {
    jest.clearAllMocks();
    jest.restoreAllMocks();
    mockPuedeVolver = true;
    mockEnfocar = null;
    base = await crearBaseDePrueba();
    const deps = dependenciasDePrueba();
    await cargarContenido(base.db, leerContenidoPrueba(), deps);
    const { sesion } = await iniciarSesion(base.db, deps);
    Object.assign(mockDatos, { db: base.db, dependencias: deps, sesion });
  });
  afterEach(() => base.limpiar());

  const visitar = (codigo: string) =>
    registrarVisita(base.db, { entrada: codigo, metodo: 'qr' }, mockDatos.dependencias as never);

  /** id_especie de «[PRUEBA] Especie N» en la base de prueba. */
  async function idDe(n: number): Promise<number> {
    const fila = await base.db.primero<{ id_especie: number }>(
      'SELECT id_especie FROM especie WHERE nombre_comun = ?',
      [`[PRUEBA] Especie ${n}`],
    );
    return fila!.id_especie;
  }

  async function abrir(id: string) {
    mockId = id;
    await render(<Especie />);
    // Espera a que termine la carga (cualquiera de los estados finales).
    await screen.findByTestId(/^(ficha-chips|ficha-por-descubrir|especie-inexistente)$/);
  }

  it('sin sesión redirige a Bienvenida', async () => {
    mockDatos.sesion = null;
    mockId = '1';
    await render(<Especie />);
    expect(screen.getByTestId('redireccion').props.children).toBe('/bienvenida');
  });

  it('descubierta: hexágono con hoja, chips, nombres, «Dónde verla», «Hábitat», descripción y estado', async () => {
    await visitar('EST-02');
    await abrir(String(await idDe(3)));

    // Hexágono grande con el ícono del grupo (hoja oscura sobre verde, nunca blanco sobre verde).
    expect(screen.getByTestId('ficha-hex-icono', oculto)).toBeTruthy();
    expect(screen.getByTestId('ficha-icono-grupo', oculto).props.accessibilityHint).toBe(
      colores.texto,
    );
    expect(screen.queryByTestId('ficha-licencia')).toBeNull(); // sin imagen no hay licencia

    const chips = screen.getByTestId('ficha-chips');
    expect(within(chips).getByLabelText('Flora')).toBeTruthy();
    expect(within(chips).getByText('Flora', oculto)).toBeTruthy();
    expect(within(chips).getByLabelText('Descubierta')).toBeTruthy();
    expect(within(chips).getByTestId('chip-icono', oculto)).toBeTruthy(); // ✓ + texto

    expect(screen.getByRole('header', { name: '[PRUEBA] Especie 3' })).toBeTruthy();
    expect(estilo(screen.getByText('Genus species3')).fontStyle).toBe('italic');

    expect(screen.getByTestId('ficha-donde').props.accessibilityLabel).toBe(
      'Dónde verla: Estación 02 · Flora local',
    );
    expect(screen.getByText('Estación 02 · Flora local', oculto)).toBeTruthy();
    expect(screen.getByTestId('ficha-habitat').props.accessibilityLabel).toBe(
      'Hábitat: [PRUEBA] Pendiente',
    );
    expect(screen.getByText('[PRUEBA] Descripción de la especie 3.')).toBeTruthy();
    expect(screen.getByTestId('ficha-conservacion').props.accessibilityLabel).toBe(
      'Estado de conservación: [PRUEBA] Pendiente',
    );
    // Estado con ícono + texto.
    expect(
      within(screen.getByTestId('ficha-conservacion')).getByTestId(
        'icono-information-circle-outline',
        oculto,
      ),
    ).toBeTruthy();
    // Una especie descubierta no ofrece ir a Escanear.
    expect(screen.queryByTestId('ficha-escanear')).toBeNull();
  });

  it('fauna: huella blanca sobre azul y chip «Fauna»', async () => {
    await visitar('EST-03');
    await abrir(String(await idDe(5)));
    expect(screen.getByTestId('ficha-icono-grupo', oculto).props.accessibilityHint).toBe(
      colores.primarioTexto,
    );
    expect(screen.getByText('Fauna', oculto)).toBeTruthy();
  });

  it('estado de conservación null → «Por validar con fuente oficial» con ícono', async () => {
    await base.db.ejecutar(
      "UPDATE especie SET estado_conservacion = NULL WHERE nombre_comun = '[PRUEBA] Especie 3'",
    );
    await visitar('EST-02');
    await abrir(String(await idDe(3)));
    const estado = screen.getByTestId('ficha-conservacion');
    expect(estado.props.accessibilityLabel).toBe(
      'Estado de conservación: Por validar con fuente oficial',
    );
    expect(within(estado).getByText('Por validar con fuente oficial', oculto)).toBeTruthy();
    expect(within(estado).getByTestId('icono-help-circle-outline', oculto)).toBeTruthy();
  });

  it('hábitat null → no se muestra la ficha «Hábitat»', async () => {
    await base.db.ejecutar(
      "UPDATE especie SET lugar_observacion = NULL WHERE nombre_comun = '[PRUEBA] Especie 3'",
    );
    await visitar('EST-02');
    await abrir(String(await idDe(3)));
    expect(screen.queryByTestId('ficha-habitat')).toBeNull();
    expect(screen.queryByText('Hábitat', oculto)).toBeNull();
    expect(screen.getByTestId('ficha-donde')).toBeTruthy();
  });

  it('sin grupo (contenido antiguo) omite el chip de grupo', async () => {
    await base.db.ejecutar(
      "UPDATE especie SET grupo = NULL WHERE nombre_comun = '[PRUEBA] Especie 3'",
    );
    await visitar('EST-02');
    await abrir(String(await idDe(3)));
    expect(screen.queryByTestId('ficha-chip-grupo')).toBeNull();
    expect(screen.getByLabelText('Descubierta')).toBeTruthy();
  });

  it('en dos estaciones: «Dónde verla» muestra una línea por estación, en orden', async () => {
    const id = await idDe(3);
    await base.db.ejecutar(
      `INSERT INTO estacion_especie (id_estacion, id_especie)
         SELECT id_estacion, ? FROM estacion WHERE codigo = 'EST-05' AND id_version = ?`,
      [id, (mockDatos.sesion as { id_version: number }).id_version],
    );
    await visitar('EST-05');
    await abrir(String(id));
    expect(screen.getByTestId('ficha-donde').props.accessibilityLabel).toBe(
      'Dónde verla: Estación 02 · Flora local, Estación 05 · Comuna de Quilaco',
    );
    expect(screen.getByText('Estación 02 · Flora local', oculto)).toBeTruthy();
    expect(screen.getByText('Estación 05 · Comuna de Quilaco', oculto)).toBeTruthy();
  });

  it('no descubierta: ningún dato de la especie, la estación que hay que visitar y botón a Escanear', async () => {
    await abrir(String(await idDe(6)));
    expect(screen.getByRole('header', { name: 'Aún no descubres esta especie' })).toBeTruthy();
    expect(screen.getByText('Visita la estación 03 para descubrirla.')).toBeTruthy();
    // Ni nombre, ni científico, ni descripción, ni hábitat, ni estado, ni grupo.
    expect(screen.queryByText(/Especie 6|species6|Descripción|Pendiente/, oculto)).toBeNull();
    expect(screen.queryByText(/^(FLORA|FAUNA|Flora|Fauna)$/, oculto)).toBeNull();
    expect(screen.queryByTestId('ficha-conservacion')).toBeNull();
    expect(screen.queryByTestId('ficha-chips')).toBeNull();
    expect(screen.queryByTestId('icono-paw', oculto)).toBeNull();
    expect(screen.queryByTestId('icono-leaf', oculto)).toBeNull();
    expect(screen.getByTestId('ficha-hex-por-descubrir', oculto)).toBeTruthy();

    const escanear = screen.getByRole('button', { name: 'Ir a Escanear' });
    await fireEvent.press(escanear);
    expect(mockPush).toHaveBeenCalledWith('/escanear');
  });

  it('no descubierta: al volver de Escanear con la estación visitada, relee y muestra la ficha', async () => {
    await abrir(String(await idDe(6)));
    expect(screen.getByTestId('ficha-por-descubrir')).toBeTruthy();
    await visitar('EST-03');
    await act(async () => {
      mockEnfocar?.();
    });
    expect(await screen.findByRole('header', { name: '[PRUEBA] Especie 6' })).toBeTruthy();
  });

  it.each([
    ['inexistente', '99999'],
    ['no numérico', 'abc'],
    ['decimal', '3.5'],
    ['vacío', ''],
  ])('id %s → «No encontramos esa especie» con botón para volver', async (_caso, id) => {
    mockPuedeVolver = false;
    const consulta = jest.spyOn(datosColeccion, 'fichaEspecie');
    await abrir(id);
    expect(screen.getByRole('header', { name: 'No encontramos esa especie' })).toBeTruthy();
    if (!/^\d+$/.test(id)) expect(consulta).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));
    expect(mockReplace).toHaveBeenCalledWith('/coleccion');
  });

  it('atrás: «Volver» (≥ 44 pt) vuelve a la pantalla de origen; sin historial va a la Colección', async () => {
    await visitar('EST-02');
    await abrir(String(await idDe(3)));
    const volver = screen.getByRole('button', { name: 'Volver' });
    const e = estilo(volver);
    expect(e.width as number).toBeGreaterThanOrEqual(tactilMinimo);
    expect(e.height as number).toBeGreaterThanOrEqual(tactilMinimo);
    await fireEvent.press(volver);
    expect(mockBack).toHaveBeenCalledTimes(1);
    expect(mockReplace).not.toHaveBeenCalled();

    mockPuedeVolver = false;
    await fireEvent.press(volver);
    expect(mockReplace).toHaveBeenCalledWith('/coleccion');
  });

  it('carga: muestra «Abriendo la ficha…»; si falla, error con «Reintentar» que vuelve a leer', async () => {
    await visitar('EST-02');
    const id = String(await idDe(3));
    jest.spyOn(datosColeccion, 'fichaEspecie').mockRejectedValueOnce(new Error('SQLite'));
    mockId = id;
    await render(<Especie />);
    expect(await screen.findByText('No pudimos abrir la ficha. Intenta de nuevo.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Volver' })).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('header', { name: '[PRUEBA] Especie 3' })).toBeTruthy();
  });

  it('mientras lee muestra «Abriendo la ficha…»', async () => {
    let soltar: () => void = () => undefined;
    jest
      .spyOn(datosColeccion, 'fichaEspecie')
      .mockImplementationOnce(() => new Promise((resolver) => (soltar = () => resolver(null))));
    mockId = '1';
    await render(<Especie />);
    expect(screen.getByText('Abriendo la ficha…')).toBeTruthy();
    await act(async () => soltar());
    expect(await screen.findByText('No encontramos esa especie')).toBeTruthy();
  });

  it('textos sin alto fijo: crecen con la letra al 200 %', async () => {
    await visitar('EST-02');
    await abrir(String(await idDe(3)));
    for (const t of screen.getAllByText(/.+/, oculto)) {
      expect(estilo(t).height).toBeUndefined();
      expect(estilo(t).maxHeight).toBeUndefined();
    }
  });

  it('ESP-01 descubierta: muestra la imagen empaquetada con ImagenContenido, alt y pie sin Hexagono', async () => {
    await visitar('EST-01');
    await abrir(String(await idDe(1)));
    await act(async () => {
      fireEvent(screen.getByTestId('ficha-imagen-imagen', oculto), 'load');
    });
    expect(
      screen.getByRole('image', { name: '[PRUEBA] Ilustración botánica de especie nativa' }),
    ).toBeTruthy();
    expect(
      screen.getByText(
        'Imagen: [PRUEBA] imagen sintética generada por el equipo · [PRUEBA] imagen sintética generada por el equipo',
      ),
    ).toBeTruthy();
    expect(screen.queryByTestId('ficha-hex-icono', oculto)).toBeNull();
  });
});
