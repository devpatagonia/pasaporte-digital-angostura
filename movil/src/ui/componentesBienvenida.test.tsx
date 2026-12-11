import { AccessibilityInfo, Animated, StyleSheet, Text } from 'react-native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import {
  altoMaximoMascota,
  altoMinimoMascota,
  anchoMinimoTableta,
  colores,
  duracion,
  proporcionMascota,
} from '@/tema';
import {
  BandaElastica,
  FONDO_TABLETA,
  FONDO_TELEFONO,
  FondoPaisaje,
  MascotaAsomada,
  Pantalla,
  Texto,
} from '@/ui';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));

let mockDimensiones = { width: 360, height: 640, scale: 2, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockDimensiones,
}));

const oculto = { includeHiddenElements: true } as const;
const estilo = (el: { props: Record<string, unknown> }) =>
  StyleSheet.flatten(el.props.style as never);
/** expo-image entrega la fuente normalizada como lista. */
const fuente = (el: { props: Record<string, unknown> }) => [el.props.source].flat();

beforeEach(() => {
  jest.restoreAllMocks();
  mockDimensiones = { width: 360, height: 640, scale: 2, fontScale: 1 };
});

describe('BandaElastica', () => {
  const medir = (width: number, height: number) =>
    fireEvent(screen.getByTestId('b', oculto), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width, height } },
    });

  it('no pide alto propio, es decorativa y no dibuja nada antes de medirse', async () => {
    const hijo = jest.fn(() => <Text>x</Text>);
    await render(<BandaElastica testID="b">{hijo}</BandaElastica>);
    const banda = screen.getByTestId('b', oculto);
    expect(estilo(banda)).toMatchObject({ flexGrow: 1, flexBasis: 0, minHeight: 0 });
    expect(estilo(banda).height).toBeUndefined();
    expect(banda.props.accessibilityElementsHidden).toBe(true);
    expect(banda.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(banda.props.pointerEvents).toBe('none');
    expect(hijo).not.toHaveBeenCalled();
  });

  it('entrega su medida al contenido solo si alcanza el alto mínimo', async () => {
    const hijo = jest.fn(() => <Text>dibujo</Text>);
    await render(
      <BandaElastica testID="b" altoMinimo={100}>
        {hijo}
      </BandaElastica>,
    );
    await medir(300, 99);
    expect(screen.queryByText('dibujo', oculto)).toBeNull();
    await medir(300, 100);
    expect(screen.getByText('dibujo', oculto)).toBeTruthy();
    expect(hijo).toHaveBeenLastCalledWith({ ancho: 300, alto: 100 });
  });

  it('el contenido va en una capa absoluta: nunca aporta alto a la banda (puede seguir cediendo)', async () => {
    await render(
      <BandaElastica testID="b" style={{ justifyContent: 'flex-end' }}>
        {() => <Text>dibujo</Text>}
      </BandaElastica>,
    );
    await medir(300, 120);
    const banda = screen.getByTestId('b', oculto);
    const capa = screen.getByTestId('b-capa', oculto);
    // La capa es el único hijo de la banda y está fuera del flujo (absoluta, de borde a borde).
    expect(banda.children).toEqual([capa]);
    expect(estilo(capa)).toMatchObject({
      position: 'absolute',
      top: 0,
      bottom: 0,
      left: 0,
      right: 0,
      justifyContent: 'flex-end',
    });
    expect(within(capa).getByText('dibujo', oculto)).toBeTruthy();
    // La alineación pedida va a la capa, no a la banda.
    expect(estilo(banda).justifyContent).toBeUndefined();
  });

  it('usa el menor de sus topes (proporción del ancho y alto absoluto)', async () => {
    await render(
      <BandaElastica testID="b" proporcionMaxima={0.5} altoMaximo={120}>
        {() => null}
      </BandaElastica>,
    );
    // Sin medir: solo el tope absoluto.
    expect(estilo(screen.getByTestId('b', oculto)).maxHeight).toBe(120);
    await medir(200, 80);
    expect(estilo(screen.getByTestId('b', oculto)).maxHeight).toBe(100);
    await medir(400, 80);
    expect(estilo(screen.getByTestId('b', oculto)).maxHeight).toBe(120);
  });
});

describe('FondoPaisaje', () => {
  it('en teléfono usa el fondo 9:16; desde el ancho de tableta, el 3:4', async () => {
    mockDimensiones = { ...mockDimensiones, width: anchoMinimoTableta - 1 };
    const vista = await render(<FondoPaisaje />);
    expect(fuente(screen.getByTestId('fondo-paisaje-telefono', oculto))).toContainEqual(
      FONDO_TELEFONO,
    );
    expect(screen.queryByTestId('fondo-paisaje-tableta', oculto)).toBeNull();

    mockDimensiones = { ...mockDimensiones, width: anchoMinimoTableta };
    await vista.rerender(<FondoPaisaje />);
    expect(fuente(screen.getByTestId('fondo-paisaje-tableta', oculto))).toContainEqual(
      FONDO_TABLETA,
    );
    expect(screen.queryByTestId('fondo-paisaje-telefono', oculto)).toBeNull();
  });

  it('cubre todo sin deformarse, es decorativo y no lleva texto', async () => {
    await render(<FondoPaisaje />);
    const raiz = screen.getByTestId('fondo-paisaje', oculto);
    expect(estilo(raiz)).toMatchObject({
      position: 'absolute',
      top: 0,
      bottom: 0,
      left: 0,
      right: 0,
    });
    // Mientras se decodifica la imagen se ve el cielo claro (sin destello blanco).
    expect(estilo(raiz).backgroundColor).toBe(colores.cieloClaro);
    expect(raiz.props.accessibilityElementsHidden).toBe(true);
    expect(raiz.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(raiz.props.pointerEvents).toBe('none');
    const imagen = screen.getByTestId('fondo-paisaje-telefono', oculto);
    expect(imagen.props.contentFit).toBe('cover');
    expect(imagen.props.accessible).toBe(false);
    expect(within(raiz).queryAllByText(/.+/, oculto)).toHaveLength(0);
    // Solo para el lector: nada del fondo se anuncia.
    expect(screen.queryAllByRole('image')).toHaveLength(0);
  });
});

describe('MascotaAsomada', () => {
  const medirBanda = (width: number, height: number) =>
    fireEvent(screen.getByTestId('m-banda', oculto), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width, height } },
    });

  /** Monta la mascota con «reducir movimiento» ya resuelto (o sin resolver si `valor` es undefined). */
  async function montar(valor?: boolean) {
    const consulta = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled');
    if (valor === undefined) consulta.mockReturnValue(new Promise(() => {}));
    else consulta.mockResolvedValue(valor);
    const vista = await render(<MascotaAsomada testID="m" />);
    await act(async () => {});
    return vista;
  }

  it('es decorativa, se apoya abajo y nunca pasa del alto máximo', async () => {
    await montar(true);
    const banda = screen.getByTestId('m-banda', oculto);
    expect(banda.props.accessibilityElementsHidden).toBe(true);
    expect(banda.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(banda.props.pointerEvents).toBe('none');
    expect(estilo(banda)).toMatchObject({ flexBasis: 0, maxHeight: altoMaximoMascota });
    expect(screen.queryByTestId('m-imagen', oculto)).toBeNull();
    await medirBanda(328, altoMaximoMascota);
    // Apoyada abajo y centrada, en la capa absoluta de la banda.
    expect(estilo(screen.getByTestId('m-banda-capa', oculto))).toMatchObject({
      position: 'absolute',
      justifyContent: 'flex-end',
      alignItems: 'center',
    });
  });

  it('si la banda se achica (otro contenido creció), la mascota se achica con ella o se oculta', async () => {
    await montar(true);
    await medirBanda(328, altoMaximoMascota);
    expect(estilo(screen.getByTestId('m-asomo', oculto)).height).toBe(altoMaximoMascota);
    await medirBanda(328, 150);
    expect(estilo(screen.getByTestId('m-asomo', oculto)).height).toBe(150);
    await medirBanda(328, altoMinimoMascota - 1);
    expect(screen.queryByTestId('m-asomo', oculto)).toBeNull();
  });

  it('bajo el alto mínimo no se dibuja (es lo primero que cede)', async () => {
    await montar(true);
    await medirBanda(328, altoMinimoMascota - 1);
    expect(screen.queryByTestId('m-imagen', oculto)).toBeNull();
    await medirBanda(328, altoMinimoMascota);
    expect(screen.getByTestId('m-imagen', oculto)).toBeTruthy();
  });

  it('toma el mayor tamaño que cabe, con su proporción y sin texto', async () => {
    await montar(true);
    await medirBanda(328, altoMaximoMascota);
    const asomo = estilo(screen.getByTestId('m-asomo', oculto));
    expect(asomo.height).toBe(altoMaximoMascota);
    expect(asomo.width).toBeCloseTo(altoMaximoMascota * proporcionMascota);
    expect(asomo.width).toBeLessThanOrEqual(328);
    // En una banda angosta manda el ancho.
    await medirBanda(200, altoMaximoMascota);
    const angosta = estilo(screen.getByTestId('m-asomo', oculto));
    expect(angosta.width).toBeCloseTo(200);
    expect(angosta.height).toBeCloseTo(200 / proporcionMascota);
    expect(screen.getByTestId('m-imagen', oculto).props.contentFit).toBe('contain');
    expect(screen.queryAllByText(/.+/, oculto)).toHaveLength(0);
  });

  it('con «reducir movimiento» aparece ya asomada, sin animar', async () => {
    const timing = jest.spyOn(Animated, 'timing');
    await montar(true);
    await medirBanda(328, altoMaximoMascota);
    expect(timing).not.toHaveBeenCalled();
    const transform = estilo(screen.getByTestId('m-asomo', oculto)).transform as {
      translateY: number;
    }[];
    expect(transform[0].translateY).toBe(0);
  });

  it('mientras no se sabe si reducir movimiento, tampoco anima', async () => {
    const timing = jest.spyOn(Animated, 'timing');
    await montar(undefined);
    await medirBanda(328, altoMaximoMascota);
    expect(timing).not.toHaveBeenCalled();
  });

  it('sin «reducir movimiento» sube una sola vez desde detrás de la tarjeta, con driver nativo', async () => {
    const timing = jest.spyOn(Animated, 'timing');
    await montar(false);
    await medirBanda(328, altoMaximoMascota);
    expect(timing).toHaveBeenCalledTimes(1);
    expect(timing.mock.calls[0][1]).toMatchObject({
      toValue: 0,
      duration: duracion.asomo,
      useNativeDriver: true,
    });
    // Si la banda cede y vuelve (p. ej. aparece un aviso), no repite la entrada.
    await medirBanda(328, 0);
    expect(screen.queryByTestId('m-imagen', oculto)).toBeNull();
    await medirBanda(328, altoMaximoMascota);
    expect(screen.getByTestId('m-imagen', oculto)).toBeTruthy();
    expect(timing).toHaveBeenCalledTimes(1);
  });
});

describe('Pantalla con fondo', () => {
  async function montar() {
    await render(
      <Pantalla
        testID="p"
        desplazarSoloSiDesborda
        fondo={<Text testID="mi-fondo">decorado</Text>}
        pie={<Texto>Pie</Texto>}
      >
        <Texto>Dentro</Texto>
      </Pantalla>,
    );
  }
  const visor = () => screen.getByTestId('pantalla-desplazable');
  const pie = () => estilo(screen.getByTestId('pantalla-pie'));

  it('dibuja el fondo detrás de todo, a pantalla completa, oculto al lector y sin toques', async () => {
    await montar();
    const raiz = screen.getByTestId('p');
    const capa = screen.getByTestId('pantalla-fondo', oculto);
    // El fondo es el primer hijo de la raíz: queda detrás del contenido.
    expect(within(raiz).getByTestId('mi-fondo', oculto)).toBeTruthy();
    expect(estilo(capa)).toMatchObject({
      position: 'absolute',
      top: 0,
      bottom: 0,
      left: 0,
      right: 0,
    });
    expect(capa.props.accessibilityElementsHidden).toBe(true);
    expect(capa.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(capa.props.pointerEvents).toBe('none');
    expect(screen.queryByText('decorado')).toBeNull(); // no se anuncia
    // El contenido y el pie siguen visibles y accesibles.
    expect(within(visor()).getByText('Dentro')).toBeTruthy();
    expect(within(screen.getByTestId('pantalla-pie')).getByText('Pie')).toBeTruthy();
  });

  it('el área segura es transparente para que el fondo llegue a los bordes', async () => {
    await montar();
    const capa = screen.getByTestId('pantalla-fondo', oculto);
    const raiz = capa.parent!;
    const area = raiz.children.find((h) => typeof h !== 'string' && h !== capa) as {
      props: Record<string, unknown>;
    };
    expect(estilo(area).backgroundColor).toBe(colores.transparente);
  });

  it('el pie es transparente sin contenido detrás y blanco con borde cuando lo hay', async () => {
    await montar();
    // Antes de medir: se puede desplazar (nunca atrapar contenido) pero el pie no destella blanco.
    expect(visor().props.scrollEnabled).toBe(true);
    expect(pie().backgroundColor).toBe(colores.transparente);

    await fireEvent(visor(), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 360, height: 500 } },
    });
    await fireEvent(visor(), 'contentSizeChange', 360, 500);
    expect(visor().props.scrollEnabled).toBe(false);
    expect(pie().backgroundColor).toBe(colores.transparente);
    expect(pie().borderTopColor).toBe(colores.transparente);

    await fireEvent(visor(), 'contentSizeChange', 360, 900);
    expect(visor().props.scrollEnabled).toBe(true);
    expect(pie().backgroundColor).toBe(colores.fondo);
    expect(pie().borderTopColor).toBe(colores.borde);
  });

  it('sin fondo no cambia: raíz y pie con fondo blanco', async () => {
    await render(
      <Pantalla testID="p" pie={<Texto>Pie</Texto>}>
        <Texto>Dentro</Texto>
      </Pantalla>,
    );
    expect(screen.queryByTestId('pantalla-fondo', oculto)).toBeNull();
    expect(estilo(screen.getByTestId('p')).backgroundColor).toBe(colores.fondo);
    expect(pie().backgroundColor).toBe(colores.fondo);
  });
});
