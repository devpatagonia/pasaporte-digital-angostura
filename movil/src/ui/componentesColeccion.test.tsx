// Componentes de la Colección (07): Chip, EstadoVacio, TarjetaColeccion y VistaColeccion.
import { StyleSheet } from 'react-native';
import { fireEvent, render, screen, within } from '@testing-library/react-native';

import { colores, tactilMinimo, tipografia } from '@/tema';
import { Chip } from './Chip';
import { EstadoVacio } from './EstadoVacio';
import {
  TarjetaColeccion,
  etiquetaEspecie,
  textoVisitaEstacion,
  type EspecieVista,
} from './TarjetaColeccion';
import { VistaColeccion, filtrarEspecies } from './VistaColeccion';

let mockDimensiones = { width: 360, height: 640, scale: 2, fontScale: 1 };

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
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockDimensiones,
}));

const estilo = (el: { props: Record<string, unknown> }) =>
  StyleSheet.flatten(el.props.style as never) as Record<string, unknown>;
/** Estilo del Pressable (función de `pressed`) sin presionar. */
const estiloPressable = (el: { props: Record<string, unknown> }) => {
  const s = el.props.style as unknown;
  return StyleSheet.flatten(
    (typeof s === 'function' ? s({ pressed: false }) : s) as never,
  ) as Record<string, unknown>;
};

const flora: EspecieVista = {
  id: 3,
  grupo: 'flora',
  descubierta: true,
  nombre: '[PRUEBA] Especie 3',
  cientifico: 'Genus species3',
};
const fauna: EspecieVista = { ...flora, id: 6, grupo: 'fauna', cientifico: 'G s6' };
const porDescubrir: EspecieVista = {
  id: 1,
  grupo: 'flora',
  descubierta: false,
  estacion: 2,
};

beforeEach(() => {
  mockDimensiones = { width: 360, height: 640, scale: 2, fontScale: 1 };
});

describe('Chip', () => {
  it('filtro: rol botón, alto y ancho ≥ 44, estado seleccionado', async () => {
    const onPress = jest.fn();
    await render(<Chip testID="c" texto="Flora 2/7" onPress={onPress} />);
    const chip = screen.getByRole('button', { name: 'Flora 2/7' });
    expect(chip.props.accessibilityState).toEqual({ selected: false });
    const e = estiloPressable(chip);
    expect(e.minHeight).toBeGreaterThanOrEqual(tactilMinimo);
    expect(e.minWidth).toBeGreaterThanOrEqual(tactilMinimo);
    await fireEvent.press(chip);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('el seleccionado se distingue por color, peso de letra, borde e ícono ✓ (no solo color)', async () => {
    await render(
      <>
        <Chip testID="si" texto="Todas" seleccionado onPress={() => {}} />
        <Chip testID="no" texto="Flora" onPress={() => {}} />
      </>,
    );
    const si = screen.getByTestId('si');
    const no = screen.getByTestId('no');
    expect(si.props.accessibilityState).toEqual({ selected: true });

    expect(estiloPressable(si).backgroundColor).toBe(colores.primario);
    expect(estiloPressable(no).backgroundColor).toBe(colores.fondo);
    expect(estiloPressable(si).borderWidth).toBeGreaterThan(
      estiloPressable(no).borderWidth as number,
    );

    const textoSi = within(si).getByText('Todas');
    const textoNo = within(no).getByText('Flora');
    expect(estilo(textoSi).fontWeight).toBe(tipografia.chipSeleccionado.fontWeight);
    expect(estilo(textoNo).fontWeight).toBe(tipografia.chip.fontWeight);
    expect(estilo(textoSi).fontSize).toBe(estilo(textoNo).fontSize); // no salta de tamaño
    // Blanco solo sobre azul; oscuro sobre blanco.
    expect(estilo(textoSi).color).toBe(colores.primarioTexto);
    expect(estilo(textoNo).color).toBe(colores.texto);

    expect(within(si).getByTestId('chip-marca')).toBeTruthy();
    expect(within(no).queryByTestId('chip-marca')).toBeNull();
  });

  it('usa la etiqueta accesible si se entrega', async () => {
    await render(
      <Chip texto="Flora 2/7" accessibilityLabel="Flora, 2 de 7 descubiertas" onPress={() => {}} />,
    );
    expect(screen.getByRole('button', { name: 'Flora, 2 de 7 descubiertas' })).toBeTruthy();
  });

  it('sin onPress es una etiqueta: no es botón', async () => {
    await render(<Chip testID="e" texto="Flora" />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByLabelText('Flora')).toBeTruthy();
  });
});

describe('EstadoVacio', () => {
  it('muestra ícono, título (encabezado), mensaje y la acción', async () => {
    const onPress = jest.fn();
    await render(
      <EstadoVacio
        icono="leaf-outline"
        titulo="Aún no descubres especies"
        mensaje="Escanea tu primera estación."
        accion={{ titulo: 'Ir a Escanear', icono: 'qr-code-outline', onPress }}
      />,
    );
    expect(screen.getByTestId('icono-leaf-outline')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Aún no descubres especies' })).toBeTruthy();
    expect(screen.getByText('Escanea tu primera estación.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Ir a Escanear' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('TarjetaColeccion', () => {
  it('etiquetas accesibles: con y sin grupo, descubierta y por descubrir', () => {
    expect(etiquetaEspecie(flora)).toBe('[PRUEBA] Especie 3, Genus species3, flora, descubierta');
    expect(etiquetaEspecie({ ...flora, grupo: null })).toBe(
      '[PRUEBA] Especie 3, Genus species3, descubierta',
    );
    expect(etiquetaEspecie(porDescubrir)).toBe(
      'Especie por descubrir, flora, visita la estación 2',
    );
    expect(etiquetaEspecie({ ...porDescubrir, grupo: null })).toBe(
      'Especie por descubrir, visita la estación 2',
    );
    expect(etiquetaEspecie({ ...porDescubrir, estacion: null })).toBe(
      'Especie por descubrir, flora',
    );
    expect(textoVisitaEstacion(4)).toBe('Visita la estación\u00A004');
  });

  it('descubierta: hexágono con hoja (ícono oscuro sobre verde), nombre y científico en cursiva', async () => {
    await render(<TarjetaColeccion especie={flora} />);
    const icono = screen.getByTestId('icono-leaf', { includeHiddenElements: true });
    expect(icono.props.accessibilityHint).toBe(colores.texto); // nunca blanco sobre verde
    const cientifico = screen.getByText('Genus species3', { includeHiddenElements: true });
    expect(estilo(cientifico).fontStyle).toBe('italic');
    expect(screen.getByText('[PRUEBA] Especie 3', { includeHiddenElements: true })).toBeTruthy();
    expect(
      screen.getByLabelText('[PRUEBA] Especie 3, Genus species3, flora, descubierta'),
    ).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull(); // sin onAbrir no es tocable
  });

  it('descubierta con onAbrir: botón ≥ 44 pt con la misma etiqueta y «Abre la ficha»', async () => {
    const onAbrir = jest.fn();
    await render(<TarjetaColeccion testID="t" especie={flora} onAbrir={onAbrir} />);
    const boton = screen.getByRole('button', {
      name: '[PRUEBA] Especie 3, Genus species3, flora, descubierta',
    });
    expect(boton.props.accessibilityHint).toBe('Abre la ficha');
    expect(estiloPressable(boton).minHeight as number).toBeGreaterThanOrEqual(tactilMinimo);
    // La etiqueta se lee una sola vez (la lleva el botón, no un bloque interior).
    expect(
      screen.getAllByLabelText('[PRUEBA] Especie 3, Genus species3, flora, descubierta'),
    ).toHaveLength(1);
    await fireEvent.press(boton);
    expect(onAbrir).toHaveBeenCalledTimes(1);
  });

  it('por descubrir nunca es tocable, aunque reciba onAbrir', async () => {
    const onAbrir = jest.fn();
    await render(<TarjetaColeccion especie={porDescubrir} onAbrir={onAbrir} />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(
      screen.getByLabelText('Especie por descubrir, flora, visita la estación 2'),
    ).toBeTruthy();
  });

  it('fauna: huella blanca sobre azul', async () => {
    await render(<TarjetaColeccion especie={fauna} />);
    const icono = screen.getByTestId('icono-paw', { includeHiddenElements: true });
    expect(icono.props.accessibilityHint).toBe(colores.primarioTexto);
  });

  it('por descubrir: «?», «Por descubrir» y la estación, sin ningún nombre', async () => {
    await render(<TarjetaColeccion especie={porDescubrir} />);
    const oculto = { includeHiddenElements: true };
    expect(screen.getByText('?', oculto)).toBeTruthy();
    expect(screen.getByText('Por descubrir', oculto)).toBeTruthy();
    expect(screen.getByText('Visita la estación\u00A002', oculto)).toBeTruthy();
    expect(screen.getByTestId('coleccion-hex-por-descubrir', oculto)).toBeTruthy();
    expect(screen.queryByText(/Especie|Genus/, oculto)).toBeNull();
  });

  it('con foto: miniatura en hexágono grande, sin ícono de grupo y con la misma etiqueta', async () => {
    await render(
      <TarjetaColeccion especie={{ ...flora, imagen: { uri: 'esp.jpg' } }} onAbrir={jest.fn()} />,
    );
    const oculto = { includeHiddenElements: true };
    expect(screen.getByTestId('coleccion-hex-foto', oculto)).toBeTruthy();
    expect(screen.getByTestId('hexagono-imagen', oculto).props.src).toEqual({ uri: 'esp.jpg' });
    expect(screen.queryByTestId('icono-leaf', oculto)).toBeNull();
    expect(screen.queryByTestId('coleccion-hex-descubierta', oculto)).toBeNull();
    // La foto es decorativa: la tarjeta se sigue leyendo por su nombre.
    expect(
      screen.getByRole('button', {
        name: '[PRUEBA] Especie 3, Genus species3, flora, descubierta',
      }),
    ).toBeTruthy();
  });

  it('con imagen null queda el ícono del grupo', async () => {
    await render(<TarjetaColeccion especie={{ ...flora, imagen: null }} />);
    expect(screen.getByTestId('icono-leaf', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByTestId('coleccion-hex-foto', { includeHiddenElements: true })).toBeNull();
  });

  it('sin grupo no muestra la etiqueta de grupo', async () => {
    await render(<TarjetaColeccion especie={{ ...flora, grupo: null }} />);
    expect(screen.queryByText(/^(Flora|Fauna)$/, { includeHiddenElements: true })).toBeNull();
  });
});

describe('VistaColeccion', () => {
  const especies: EspecieVista[] = [porDescubrir, flora, fauna, { ...flora, id: 9, grupo: null }];
  const props = {
    especies,
    conteo: { descubiertas: 3, total: 4 },
    porGrupo: { flora: { descubiertas: 1, total: 2 }, fauna: { descubiertas: 1, total: 1 } },
    onEscanear: jest.fn(),
  };

  it('filtrarEspecies: una especie sin grupo solo queda en «todas»', () => {
    expect(filtrarEspecies(especies, 'todas')).toHaveLength(4);
    expect(filtrarEspecies(especies, 'flora').map((e) => e.id)).toEqual([1, 3]);
    expect(filtrarEspecies(especies, 'fauna').map((e) => e.id)).toEqual([6]);
  });

  it('filtros con su conteo; «Todas» seleccionado al inicio', async () => {
    await render(<VistaColeccion {...props} />);
    expect(screen.getByText('3 de 4 especies descubiertas')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Todas, 3 de 4 descubiertas', selected: true }),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Flora, 1 de 2 descubiertas', selected: false }),
    ).toBeTruthy();
    expect(screen.getByText('Fauna 1/1')).toBeTruthy();
    expect(screen.queryByTestId('coleccion-vacia')).toBeNull();
  });

  it('2 columnas; la última fila impar deja un hueco para no estirar la tarjeta', async () => {
    await render(<VistaColeccion {...props} especies={especies.slice(0, 3)} />);
    const filas = screen.getAllByTestId('coleccion-fila');
    expect(filas).toHaveLength(2);
    expect(filas[1].children).toHaveLength(2); // tarjeta + hueco
  });

  it('con letra grande (fontScale 2) usa 1 columna', async () => {
    mockDimensiones = { ...mockDimensiones, fontScale: 2 };
    await render(<VistaColeccion {...props} />);
    expect(screen.getAllByTestId('coleccion-fila')).toHaveLength(4);
  });

  it('en iPad (820 dp) sigue en 2 columnas dentro del ancho máximo de Pantalla', async () => {
    mockDimensiones = { width: 820, height: 1180, scale: 2, fontScale: 1 };
    await render(<VistaColeccion {...props} />);
    expect(screen.getAllByTestId('coleccion-fila')).toHaveLength(2);
  });

  it('un grupo sin especies muestra un mensaje en lugar de la cuadrícula vacía', async () => {
    await render(
      <VistaColeccion
        {...props}
        especies={[flora]}
        porGrupo={{ ...props.porGrupo, fauna: { descubiertas: 0, total: 0 } }}
      />,
    );
    await fireEvent.press(screen.getByRole('button', { name: /^Fauna, / }));
    expect(screen.getByText('No hay especies de este grupo en el recorrido.')).toBeTruthy();
  });

  it('0 descubiertas: estado vacío con acción a Escanear', async () => {
    const onEscanear = jest.fn();
    await render(
      <VistaColeccion
        {...props}
        especies={[porDescubrir]}
        conteo={{ descubiertas: 0, total: 1 }}
        onEscanear={onEscanear}
      />,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Ir a Escanear' }));
    expect(onEscanear).toHaveBeenCalledTimes(1);
  });
});
