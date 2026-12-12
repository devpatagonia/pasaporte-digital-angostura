import { AccessibilityInfo, StyleSheet } from 'react-native';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import {
  altoBoton,
  anchoMinimoNombreFila,
  colores,
  escalaMaximaCifraSelloPequeno,
  escalaMaximaDisplay,
  grosorBorde,
  hexagono,
  proporcionHexagono,
  sendero,
  tactilMinimo,
} from '@/tema';
import {
  AvisoEstacionPendiente,
  ChipEstado,
  FilaEstacion,
  LeyendaRecorrido,
  PlanoRecorrido,
  SelloMapa,
  estadoEnMapa,
  fraccionPlano,
  type EstacionPlano,
} from '@/ui';
import { Ilustracion, proporcionIlustracion } from '@/ui/Ilustracion';

// Registra el nombre de cada ícono dibujado (en orden) para poder comprobar la marca de un sello.
const mockIconos: string[] = [];
jest.mock('@expo/vector-icons', () => ({
  Ionicons: ({ name }: { name: string }) => {
    mockIconos.push(name);
    return null;
  },
}));

// Escala de texto del sistema (Jest trae fontScale 2 por defecto): 1 = letra normal.
let mockDimensiones = { width: 393, height: 829, scale: 2, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockDimensiones,
}));
beforeEach(() => {
  mockDimensiones = { width: 393, height: 829, scale: 2, fontScale: 1 };
});

const estilo = (el: { props: Record<string, unknown> }) =>
  StyleSheet.flatten(el.props.style as never) as Record<string, unknown>;
const argb = (hex: string) => parseInt(`FF${hex.slice(1)}`, 16);
const colorSvg = (el: { props: Record<string, unknown> }, prop: 'stroke' | 'fill') =>
  (el.props[prop] as { payload?: number } | undefined)?.payload;
const oculto = { includeHiddenElements: true } as const;

describe('estadoEnMapa y fraccionPlano', () => {
  it('visitada y completada tienen sello; la pendiente sugerida es «siguiente»', () => {
    expect(estadoEnMapa('visitada', false)).toBe('sellada');
    expect(estadoEnMapa('completada', false)).toBe('sellada');
    expect(estadoEnMapa('pendiente', true)).toBe('siguiente');
    expect(estadoEnMapa('pendiente', false)).toBe('pendiente');
  });

  it('pos_x / pos_y van de 0 a 100 y se acotan', () => {
    expect(fraccionPlano(37)).toBeCloseTo(0.37);
    expect(fraccionPlano(-5)).toBe(0);
    expect(fraccionPlano(140)).toBe(1);
    expect(fraccionPlano(Number.NaN)).toBe(0);
  });
});

describe('SelloMapa', () => {
  it('tocable: rol botón, etiqueta y área ≥ 44 × 44', async () => {
    const tocar = jest.fn();
    await render(
      <SelloMapa
        testID="s"
        estado="sellada"
        numero={3}
        onPress={tocar}
        accessibilityLabel="Estación 3, Fauna local, Sello obtenido"
      />,
    );
    const boton = screen.getByRole('button', { name: 'Estación 3, Fauna local, Sello obtenido' });
    const e = estilo(boton);
    expect(e.width as number).toBeGreaterThanOrEqual(tactilMinimo);
    expect(e.height as number).toBeGreaterThanOrEqual(tactilMinimo);
    await fireEvent.press(boton);
    expect(tocar).toHaveBeenCalled();
  });

  it('la cifra del sello pequeño crece hasta 1,2× (cabe con la marca al 200 %); la del mediano hasta 1,5×', async () => {
    await render(
      <>
        <SelloMapa estado="sellada" numero={1} />
        <SelloMapa estado="siguiente" numero={2} tamano="mediano" />
      </>,
    );
    expect(screen.getByText('1', { includeHiddenElements: true }).props.maxFontSizeMultiplier).toBe(
      escalaMaximaCifraSelloPequeno,
    );
    expect(escalaMaximaCifraSelloPequeno).toBe(1.2);
    expect(screen.getByText('2', { includeHiddenElements: true }).props.maxFontSizeMultiplier).toBe(
      escalaMaximaDisplay,
    );
  });

  it('cada estado se distingue por forma: relleno + ✓, borde destacado + huellas, punteado sin ícono', async () => {
    await render(
      <>
        <SelloMapa testID="a" estado="sellada" numero={1} />
        <SelloMapa testID="b" estado="siguiente" numero={2} />
        <SelloMapa testID="c" estado="pendiente" numero={3} />
      </>,
    );
    const forma = (id: string) =>
      within(screen.getByTestId(id, oculto)).getByTestId('hexagono-forma', oculto);

    const sellada = forma('a');
    expect(colorSvg(sellada, 'fill')).toBe(argb(colores.acento));
    expect(sellada.props.strokeDasharray).toBeUndefined();
    expect(screen.getByTestId('a-insignia', oculto)).toBeTruthy();

    const siguiente = forma('b');
    expect(colorSvg(siguiente, 'fill')).toBe(argb(colores.fondo));
    expect(colorSvg(siguiente, 'stroke')).toBe(argb(colores.acento));
    expect(siguiente.props.strokeWidth).toBe(grosorBorde.destacado);
    expect(siguiente.props.strokeDasharray).toBeUndefined();
    expect(screen.getByTestId('b-insignia', oculto)).toBeTruthy();

    const pendiente = forma('c');
    expect(colorSvg(pendiente, 'fill')).toBe(argb(colores.fondo));
    expect(pendiente.props.strokeDasharray).toBeTruthy();
    expect(screen.queryByTestId('c-insignia', oculto)).toBeNull();
  });

  it('el número va en texto oscuro (nunca blanco sobre naranja)', async () => {
    await render(<SelloMapa estado="sellada" numero={7} />);
    const numero = screen.getByText('7', { hidden: true });
    expect(estilo(numero).color).toBe(colores.texto);
  });

  it('decorativo (sin onPress) queda oculto al lector', async () => {
    await render(<SelloMapa testID="d" estado="pendiente" numero={4} />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByText('4')).toBeNull();
    expect(screen.getByTestId('d', oculto).props.importantForAccessibility).toBe(
      'no-hide-descendants',
    );
  });
});

describe('LeyendaRecorrido', () => {
  it('muestra forma y texto de los tres estados, con etiqueta accesible', async () => {
    await render(<LeyendaRecorrido testID="l" />);
    const l = screen.getByTestId('l');
    expect(l.props.accessibilityLabel).toBe('Leyenda: Sello obtenido, Siguiente, Pendiente');
    expect(screen.getAllByTestId('hexagono-forma', oculto)).toHaveLength(3);
    for (const t of ['Sello obtenido', 'Siguiente', 'Pendiente']) {
      expect(screen.getByText(t)).toBeTruthy();
    }
  });

  it('se envuelve en varias líneas (texto al 200 %)', async () => {
    await render(<LeyendaRecorrido testID="l" />);
    const e = estilo(screen.getByTestId('l'));
    expect(e.flexWrap).toBe('wrap');
    expect(e.height).toBeUndefined();
  });
});

describe('ChipEstado «Siguiente»', () => {
  it('ícono + texto, borde naranja grueso', async () => {
    await render(<ChipEstado testID="c" estado="siguiente" />);
    expect(screen.getByText('Siguiente')).toBeTruthy();
    const e = estilo(screen.getByTestId('c'));
    expect(e.borderColor).toBe(colores.acento);
    expect(e.borderWidth).toBe(grosorBorde.grueso);
  });
});

describe('FilaEstacion', () => {
  it('es un botón con nombre y estado en texto (el número va en el hexágono), sin alto fijo', async () => {
    const tocar = jest.fn();
    await render(
      <FilaEstacion
        testID="f"
        numero={2}
        nombre="Flora local"
        estado="siguiente"
        onPress={tocar}
      />,
    );
    const fila = screen.getByRole('button', { name: 'Estación 2, Flora local, Siguiente' });
    expect(fila.props.accessibilityHint).toBe('Explica cómo obtener su sello');
    // Sin la línea visible «Estación N»: el número lo muestra el hexágono y lo dice la etiqueta.
    expect(screen.queryByText('Estación 2', oculto)).toBeNull();
    expect(screen.getByText('2', oculto)).toBeTruthy();
    expect(screen.getByText('Flora local')).toBeTruthy();
    expect(screen.getByText('Siguiente')).toBeTruthy();
    expect(estilo(fila).height).toBeUndefined();
    expect(estilo(fila).minHeight as number).toBeGreaterThanOrEqual(tactilMinimo);
    // Ningún texto con número de líneas fijo (RNF06).
    for (const t of screen.getAllByText(/./, oculto)) {
      expect(t.props.numberOfLines).toBeUndefined();
    }
    await fireEvent.press(fila);
    expect(tocar).toHaveBeenCalled();
  });

  it('letra normal: nombre y chip en la misma línea, a la derecha del nombre', async () => {
    await render(
      <FilaEstacion
        testID="f"
        numero={6}
        nombre="Comuna de Santa Bárbara"
        estado="pendiente"
        onPress={jest.fn()}
      />,
    );
    const textos = estilo(screen.getByTestId('f-textos'));
    expect(textos.flexDirection).toBe('row');
    expect(textos.flexWrap).toBe('wrap');
    expect(textos.height).toBeUndefined();
    // Nombre primero y chip después, en el mismo contenedor de fila.
    const hijos = screen.getByTestId('f-textos').children as { props: { testID?: string } }[];
    expect(hijos.map((h) => h.props.testID)).toEqual(['f-nombre', 'f-estado']);
    // El nombre tiene un ancho base (palabra más larga) y crece: no ocupa toda la línea, deja sitio al chip.
    const nombre = estilo(screen.getByTestId('f-nombre'));
    expect(nombre.flexBasis).toBe(anchoMinimoNombreFila);
    expect(nombre.flexGrow).toBe(1);
    // No encoge bajo la base: si el chip no cabe al lado, baja de línea (con flexShrink 1 el nombre quedaba
    // aplastado a dos letras de ancho en el emulador).
    expect(nombre.flexShrink).toBe(0);
    expect(within(screen.getByTestId('f-estado')).getByText('Pendiente')).toBeTruthy();
  });

  it('letra al 200 % (fontScale 2): el chip baja bajo el nombre en vez de apretarlo', async () => {
    mockDimensiones = { ...mockDimensiones, fontScale: 2 };
    await render(
      <FilaEstacion
        testID="f"
        numero={4}
        nombre="Proyecto hidroeléctrico"
        estado="sellada"
        completada
        onPress={jest.fn()}
      />,
    );
    // Nombre y chip en columna, sin porcentajes: en el emulador `flexBasis: '100%'` se resolvía casi a 0 y
    // el nombre quedaba de dos letras de ancho junto al chip.
    const textos = estilo(screen.getByTestId('f-textos'));
    expect(textos.flexDirection ?? 'column').toBe('column');
    expect(textos.flexWrap).toBeUndefined();
    const nombre = estilo(screen.getByTestId('f-nombre'));
    expect(nombre.alignSelf).toBe('stretch');
    expect(nombre.flexBasis).toBeUndefined();
    const hijos = screen.getByTestId('f-textos').children as { props: { testID?: string } }[];
    expect(hijos.map((h) => h.props.testID)).toEqual(['f-nombre', 'f-estado']);
    expect(within(screen.getByTestId('f-estado')).getByText('Completada')).toBeTruthy();
    expect(estilo(screen.getByRole('button')).height).toBeUndefined();
  });

  it('escala intermedia (1,15): el ancho base del nombre crece con la letra', async () => {
    mockDimensiones = { ...mockDimensiones, fontScale: 1.15 };
    await render(
      <FilaEstacion testID="f" numero={1} nombre="A" estado="pendiente" onPress={jest.fn()} />,
    );
    expect(estilo(screen.getByTestId('f-nombre')).flexBasis).toBeCloseTo(
      anchoMinimoNombreFila * 1.15,
    );
  });

  it('con sello: «Sello obtenido» y pista de que se abre', async () => {
    await render(
      <FilaEstacion numero={1} nombre="Ciclo de la vida" estado="sellada" onPress={jest.fn()} />,
    );
    const fila = screen.getByRole('button', {
      name: 'Estación 1, Ciclo de la vida, Sello obtenido',
    });
    expect(fila.props.accessibilityHint).toBe('Abre la estación');
    expect(screen.getByText('Sello obtenido')).toBeTruthy();
  });

  it('la marca del sello es ✓ si solo está visitada y ★ si está completada (igual que el Pasaporte)', async () => {
    // La marca del sello es el primer ícono de la fila (el último es la flecha «›»).
    const marca = () => mockIconos[0];
    mockIconos.length = 0;
    const visitada = await render(
      <FilaEstacion numero={1} nombre="A" estado="sellada" onPress={jest.fn()} />,
    );
    expect(marca()).toBe('checkmark');
    await visitada.unmount();
    mockIconos.length = 0;
    await render(
      <FilaEstacion numero={2} nombre="B" estado="sellada" completada onPress={jest.fn()} />,
    );
    expect(marca()).toBe('star');
  });

  it('guiada: «Estación guiada» bajo el nombre (ícono + texto) y en la etiqueta accesible', async () => {
    mockIconos.length = 0;
    await render(
      <FilaEstacion
        testID="f"
        numero={8}
        nombre="Tour de la Energía"
        estado="pendiente"
        guiada
        onPress={jest.fn()}
      />,
    );
    expect(
      screen.getByRole('button', {
        name: 'Estación 8, Tour de la Energía, Estación guiada, Pendiente',
      }),
    ).toBeTruthy();
    expect(
      within(screen.getByTestId('f-nombre')).getByText('Estación guiada', oculto),
    ).toBeTruthy();
    expect(mockIconos).toContain('people-outline');
  });

  it('autoguiada: sin la línea «Estación guiada»', async () => {
    await render(
      <FilaEstacion
        testID="f"
        numero={3}
        nombre="Fauna local"
        estado="pendiente"
        onPress={jest.fn()}
      />,
    );
    expect(screen.queryByTestId('f-guiada')).toBeNull();
  });
});

describe('AvisoEstacionPendiente', () => {
  it('se anuncia, explica qué hacer y ofrece ir a Escanear o cerrar (48 × 48)', async () => {
    const anunciar = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    const escanear = jest.fn();
    const cerrar = jest.fn();
    await render(
      <AvisoEstacionPendiente
        testID="a"
        numero={5}
        nombre="Comuna de Quilaco"
        onEscanear={escanear}
        onCerrar={cerrar}
      />,
    );
    expect(screen.getByTestId('a').props.accessibilityLiveRegion).toBe('polite');
    expect(screen.getByText('Escanea el código de esta estación')).toBeTruthy();
    expect(screen.getByText(/Estación 5 · Comuna de Quilaco/)).toBeTruthy();
    expect(anunciar).toHaveBeenCalledWith(
      expect.stringContaining('Escanea el código de esta estación'),
    );

    await fireEvent.press(screen.getByRole('button', { name: 'Ir a Escanear' }));
    expect(escanear).toHaveBeenCalled();
    const cerrarBoton = screen.getByRole('button', { name: 'Cerrar mensaje' });
    expect(estilo(cerrarBoton).width).toBe(altoBoton);
    expect(estilo(cerrarBoton).height).toBe(altoBoton);
    await fireEvent.press(cerrarBoton);
    expect(cerrar).toHaveBeenCalled();
  });
});

describe('PlanoRecorrido', () => {
  const estaciones: EstacionPlano[] = [
    { codigo: 'EST-02', numero: 2, nombre: 'B', pos_x: 50, pos_y: 50, estado: 'siguiente' },
    { codigo: 'EST-01', numero: 1, nombre: 'A', pos_x: 0, pos_y: 0, estado: 'sellada' },
    { codigo: 'EST-03', numero: 3, nombre: 'C', pos_x: 100, pos_y: 100, estado: 'pendiente' },
  ];

  async function montarPlano(ancho: number) {
    const tocar = jest.fn();
    await render(<PlanoRecorrido testID="p" estaciones={estaciones} onPressEstacion={tocar} />);
    const alto = ancho * proporcionIlustracion('mapa');
    await fireEvent(screen.getByTestId('p'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: ancho, height: alto } },
    });
    return { tocar, alto };
  }

  it('los sellos se leen en orden de recorrido y entregan su código al tocarse', async () => {
    const { tocar } = await montarPlano(328);
    const nombres = screen.getAllByRole('button').map((b) => b.props.accessibilityLabel);
    expect(nombres).toEqual([
      'Estación 1, A, Sello obtenido',
      'Estación 2, B, Siguiente',
      'Estación 3, C, Pendiente',
    ]);
    await fireEvent.press(screen.getByRole('button', { name: 'Estación 3, C, Pendiente' }));
    expect(tocar).toHaveBeenCalledWith('EST-03');
  });

  it('la estación guiada lo dice en su etiqueta accesible', async () => {
    await render(
      <PlanoRecorrido
        estaciones={[
          {
            codigo: 'EST-08',
            numero: 8,
            nombre: 'Tour de la Energía',
            pos_x: 50,
            pos_y: 90,
            estado: 'pendiente',
            guiada: true,
          },
        ]}
        onPressEstacion={jest.fn()}
      />,
    );
    expect(
      screen.getByRole('button', {
        name: 'Estación 8, Tour de la Energía, Estación guiada, Pendiente',
      }),
    ).toBeTruthy();
  });

  it('en los bordes (0 % y 100 %) el sello no se sale del plano', async () => {
    const ancho = 328;
    const { alto } = await montarPlano(ancho);
    for (const codigo of ['EST-01', 'EST-03']) {
      const lugar = estilo(screen.getByTestId(`plano-sello-${codigo}`).parent!);
      expect(lugar.left as number).toBeGreaterThanOrEqual(0);
      expect(lugar.top as number).toBeGreaterThanOrEqual(0);
      expect((lugar.left as number) + hexagono.pequeno).toBeLessThanOrEqual(ancho);
      expect((lugar.top as number) + hexagono.pequeno * proporcionHexagono).toBeLessThanOrEqual(
        alto,
      );
    }
  });

  it('sendero punteado blanco que une las estaciones en orden', async () => {
    await montarPlano(328);
    const s = screen.getByTestId('plano-sendero', oculto);
    expect(colorSvg(s, 'stroke')).toBe(argb(colores.fondo));
    expect(s.props.strokeWidth).toBe(sendero.grosor);
    expect(s.props.strokeDasharray).toBeTruthy();
    // 3 puntos: EST-01 (arriba a la izquierda), EST-02 (centro), EST-03 (abajo a la derecha).
    // react-native-svg dibuja la Polyline como un Path «M x,y x,y …».
    const numeros = (String(s.props.d).match(/-?[\d.]+/g) ?? []).map(Number);
    const puntos: number[][] = [];
    for (let i = 0; i < numeros.length; i += 2) puntos.push([numeros[i], numeros[i + 1]]);
    expect(puntos).toHaveLength(3);
    expect(puntos[0][0]).toBeLessThan(puntos[1][0]);
    expect(puntos[1][0]).toBeLessThan(puntos[2][0]);
    expect(puntos[1][0]).toBeCloseTo(164);
  });

  it('antes de medirse ubica los sellos en porcentajes del plano', async () => {
    await render(<PlanoRecorrido testID="p" estaciones={estaciones} onPressEstacion={jest.fn()} />);
    const lugar = estilo(screen.getByTestId('plano-sello-EST-02').parent!);
    expect(lugar.left).toBe('50%');
    expect(lugar.top).toBe('50%');
    expect(screen.queryByTestId('plano-sendero', oculto)).toBeNull();
  });
});

describe('PlanoRecorrido: etiqueta provisional', () => {
  it('va como pie bajo el plano, no dentro del dibujo', async () => {
    await render(<PlanoRecorrido testID="p" estaciones={[]} onPressEstacion={jest.fn()} />);
    const etiqueta = screen.getByText('Ilustración provisional');
    expect(
      within(screen.getByTestId('p')).queryByText('Ilustración provisional', oculto),
    ).toBeNull();
    expect(etiqueta).toBeTruthy();
  });
});

describe('Ilustracion mapa (plano)', () => {
  it('es cuadrada y el embalse queda visible al centro', async () => {
    expect(proporcionIlustracion('mapa')).toBe(1);
    await render(<Ilustracion variante="mapa" />);
    const agua = screen.getByTestId('ilustracion-agua', oculto).props as Record<string, number>;
    // viewBox 400 × 400.
    expect(agua.cx / 400).toBeCloseTo(0.5);
    expect(agua.cy / 400).toBeGreaterThan(0.4);
    expect(agua.cy / 400).toBeLessThan(0.6);
    expect(agua.rx / 400).toBeGreaterThanOrEqual(0.25);
  });

  it('los reflejos quedan dentro del embalse', async () => {
    await render(<Ilustracion variante="mapa" />);
    const agua = screen.getByTestId('ilustracion-agua', oculto).props as Record<string, number>;
    const dentro = (x: number, y: number) =>
      ((x - agua.cx) / agua.rx) ** 2 + ((y - agua.cy) / agua.ry) ** 2 <= 1;
    const reflejos = screen.getAllByTestId('ilustracion-reflejo', oculto);
    expect(reflejos.length).toBeGreaterThan(0);
    for (const r of reflejos) {
      const { x, y, width, height } = r.props as Record<string, number>;
      expect(dentro(x, y)).toBe(true);
      expect(dentro(x + width, y + height)).toBe(true);
    }
  });
});
