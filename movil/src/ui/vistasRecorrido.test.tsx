import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { colores, fraccionAnchoMarcoEscaner, grosorBorde, tactilMinimo } from '@/tema';
import {
  Boton,
  VistaEscaner,
  VistaEstacion,
  VistaIngresarCodigo,
  type PropsVistaEscaner,
  type PropsVistaIngresarCodigo,
} from '@/ui';

// Registra el nombre de cada ícono dibujado (en orden de render).
const mockIconos: string[] = [];
jest.mock('@expo/vector-icons', () => ({
  Ionicons: ({ name }: { name: string }) => {
    mockIconos.push(name);
    return null;
  },
}));
jest.mock('react-native-safe-area-context', () => {
  const { View: VistaReal } = jest.requireActual('react-native');
  return { SafeAreaView: VistaReal };
});

const estilo = (el: { props: Record<string, unknown> }) =>
  StyleSheet.flatten(el.props.style as never) as Record<string, unknown>;
const oculto = { includeHiddenElements: true } as const;

type NodoJson = { type?: string; props?: Record<string, unknown>; children?: unknown };

/** Recorre el árbol renderizado en orden de lectura y devuelve cada nodo nativo. */
function nodosRenderizados(): NodoJson[] {
  const nodos: NodoJson[] = [];
  const recorrer = (nodo: unknown) => {
    if (nodo === null || typeof nodo !== 'object') return;
    if (Array.isArray(nodo)) {
      nodo.forEach(recorrer);
      return;
    }
    const n = nodo as NodoJson;
    nodos.push(n);
    recorrer(n.children);
  };
  recorrer(screen.toJSON());
  return nodos;
}
const hayScrollView = () => nodosRenderizados().some((n) => n.type === 'RCTScrollView');
const ordenTestIDs = () =>
  nodosRenderizados()
    .map((n) => n.props?.testID)
    .filter((id): id is string => typeof id === 'string');

/** Números de los puntos del hexágono (react-native-svg dibuja el Polygon como un Path «M x,y x,y … Z»). */
function puntosHexagono() {
  const marco = screen.getByTestId('escaner-hexagono', oculto).props;
  const numeros = (String(marco.d ?? marco.points).match(/-?[\d.]+/g) ?? []).map(Number);
  const xs = numeros.filter((_, i) => i % 2 === 0);
  const ys = numeros.filter((_, i) => i % 2 === 1);
  return { numeros, xs, ys };
}

beforeEach(() => jest.clearAllMocks());

// ---------------------------------------------------------------------------------------------------
// VistaEscaner
// ---------------------------------------------------------------------------------------------------

function propsEscaner(cambios: Partial<PropsVistaEscaner> = {}): PropsVistaEscaner {
  return {
    estado: 'buscando',
    permiso: 'concedido',
    camara: <View testID="camara-falsa" />,
    onPedirPermiso: jest.fn(),
    onAbrirAjustes: jest.fn(),
    onIngresarCodigo: jest.fn(),
    error: null,
    ...cambios,
  };
}

/** Simula el layout: zona de cámara de `ancho` × `alto` con los avisos empezando en `arribaAvisos`. */
async function medirZona(ancho: number, alto: number, arribaAvisos: number) {
  await fireEvent(screen.getByTestId('escaner-marco'), 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: ancho, height: alto } },
  });
  await fireEvent(screen.getByTestId('escaner-avisos'), 'layout', {
    nativeEvent: { layout: { x: 0, y: arribaAvisos, width: ancho, height: alto - arribaAvisos } },
  });
}

describe('VistaEscaner', () => {
  it('con permiso: título, cámara en la zona, estado con ícono + texto y ayuda', async () => {
    await render(<VistaEscaner {...propsEscaner()} />);
    expect(screen.getByRole('header', { name: 'ESCANEAR' })).toBeTruthy();
    expect(within(screen.getByTestId('escaner-marco')).getByTestId('camara-falsa')).toBeTruthy();
    const chip = screen.getByTestId('escaner-estado');
    expect(chip.props.accessibilityLabel).toBe('Lector: Buscando código…');
    // Un solo mecanismo de anuncio: manual (announceForAccessibility), sin región viva.
    expect(chip.props.accessibilityLiveRegion).toBeUndefined();
    expect(within(chip).getByText('Buscando código…')).toBeTruthy();
    expect(screen.getByText('Apunta al código QR del panel')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Permitir cámara' })).toBeNull();
  });

  it('el fondo es oscuroEscaner y el título va en texto claro', async () => {
    await render(<VistaEscaner {...propsEscaner({ testID: 'v' })} />);
    expect(estilo(screen.getByTestId('v')).backgroundColor).toBe(colores.oscuroEscaner);
    expect(estilo(screen.getByRole('header', { name: 'ESCANEAR' })).color).toBe(
      colores.primarioTexto,
    );
  });

  it('diseño fijo: sin ScrollView ni campo de texto, y la zona de cámara toma el alto libre', async () => {
    await render(<VistaEscaner {...propsEscaner()} />);
    expect(hayScrollView()).toBe(false);
    expect(screen.queryByLabelText('Código de la estación')).toBeNull();
    const zona = estilo(screen.getByTestId('escaner-marco'));
    expect(zona.flexGrow).toBe(1);
    expect(zona.height).toBeUndefined();
    expect(zona.aspectRatio).toBeUndefined();
  });

  it.each([
    ['reconocido', 'Código reconocido', false],
    ['no_reconocido', 'Código no reconocido', true],
  ] as const)(
    'estado %s: texto visible, se anuncia y el marco cambia',
    async (estado, texto, punteado) => {
      const anunciar = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
      await render(<VistaEscaner {...propsEscaner({ estado })} />);
      expect(screen.getByText(texto)).toBeTruthy();
      expect(anunciar).toHaveBeenCalledWith(texto);
      await medirZona(300, 500, 400);
      const marco = screen.getByTestId('escaner-hexagono', oculto);
      expect(Boolean(marco.props.strokeDasharray)).toBe(punteado);
      expect(marco.props.strokeWidth).toBe(grosorBorde.destacado);
    },
  );

  it('ventana hexagonal grande (70 % del ancho), centrada sobre los avisos, con velo alrededor', async () => {
    await render(<VistaEscaner {...propsEscaner()} />);
    await medirZona(300, 500, 400);
    const { numeros, xs, ys } = puntosHexagono();
    expect(numeros.length).toBeGreaterThanOrEqual(12);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(300 * fraccionAnchoMarcoEscaner);
    expect((Math.max(...xs) + Math.min(...xs)) / 2).toBeCloseTo(150);
    // No invade los avisos: queda entera sobre ellos.
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...ys)).toBeLessThanOrEqual(400);
    expect(screen.getByTestId('escaner-velo', oculto).props.fillRule).toBeDefined();
  });

  it('con poco alto (letra grande) la ventana se achica y sigue dentro de la zona', async () => {
    await render(<VistaEscaner {...propsEscaner()} />);
    await medirZona(300, 200, 120);
    const { xs, ys } = puntosHexagono();
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(300 * fraccionAnchoMarcoEscaner);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...ys)).toBeLessThanOrEqual(200);
  });

  it('linterna: interruptor ≥ 44 pt superpuesto en la cámara, con su estado en texto y accessibilityState', async () => {
    const alternar = jest.fn();
    const { rerender } = await render(
      <VistaEscaner {...propsEscaner({ linterna: { activa: false, onAlternar: alternar } })} />,
    );
    const apagada = within(screen.getByTestId('escaner-marco')).getByRole('switch', {
      name: 'Encender linterna',
    });
    expect(apagada.props.accessibilityState).toMatchObject({ checked: false });
    expect(screen.getByText('Encender linterna')).toBeTruthy();
    expect(estilo(apagada).minHeight as number).toBeGreaterThanOrEqual(tactilMinimo);
    await fireEvent.press(apagada);
    expect(alternar).toHaveBeenCalledTimes(1);

    await rerender(
      <VistaEscaner {...propsEscaner({ linterna: { activa: true, onAlternar: alternar } })} />,
    );
    const encendida = screen.getByRole('switch', { name: 'Apagar linterna' });
    expect(encendida.props.accessibilityState).toMatchObject({ checked: true });
    expect(estilo(encendida).backgroundColor).toBe(colores.acento);
  });

  it('sin la prop linterna no hay botón de linterna', async () => {
    await render(<VistaEscaner {...propsEscaner()} />);
    expect(screen.queryByTestId('escaner-linterna')).toBeNull();
  });

  it('el estado va superpuesto en la cámara, en un chip blanco con texto oscuro', async () => {
    await render(<VistaEscaner {...propsEscaner()} />);
    const chip = within(screen.getByTestId('escaner-marco')).getByTestId('escaner-estado');
    expect(estilo(chip).backgroundColor).toBe(colores.fondo);
    expect(estilo(within(chip).getByText('Buscando código…')).color).toBe(colores.texto);
  });

  it('error: superpuesto en la cámara, rol alert con ícono + texto, anunciado una vez por cambio', async () => {
    const anunciar = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    const mensaje = 'Ese código no corresponde a una estación del recorrido';
    const { rerender } = await render(<VistaEscaner {...propsEscaner({ error: mensaje })} />);
    const alerta = within(screen.getByTestId('escaner-marco')).getByRole('alert');
    expect(within(alerta).getByText(mensaje)).toBeTruthy();
    expect(estilo(alerta).backgroundColor).toBe(colores.fondo);
    expect(estilo(within(alerta).getByText(mensaje)).color).toBe(colores.error);
    expect(anunciar.mock.calls.filter(([t]) => t === mensaje)).toHaveLength(1);

    // El mismo mensaje en otro render no se vuelve a anunciar; uno nuevo sí.
    await rerender(<VistaEscaner {...propsEscaner({ error: mensaje })} />);
    expect(anunciar.mock.calls.filter(([t]) => t === mensaje)).toHaveLength(1);
    await rerender(<VistaEscaner {...propsEscaner({ error: 'Otro mensaje' })} />);
    expect(anunciar).toHaveBeenCalledWith('Otro mensaje');
  });

  it('letra grande: si los avisos no caben, se recorta primero la linterna y no «Código no reconocido»', async () => {
    await render(
      <VistaEscaner
        {...propsEscaner({
          estado: 'no_reconocido',
          error: 'Ese código no corresponde a una estación del recorrido',
          linterna: { activa: false, onAlternar: jest.fn() },
        })}
      />,
    );
    // La zona de cámara recorta los avisos por arriba (pegados abajo, sin desplazamiento).
    const zona = estilo(screen.getByTestId('escaner-marco'));
    expect(zona.justifyContent).toBe('flex-end');
    expect(zona.overflow).toBe('hidden');
    // Al partirse en dos filas, el estado (primero) queda abajo, junto al error, y la linterna arriba.
    const fila = screen.getByTestId('escaner-fila-avisos');
    expect(estilo(fila).flexWrap).toBe('wrap-reverse');
    expect(within(fila).getByTestId('escaner-estado')).toBeTruthy();
    expect(within(fila).getByTestId('escaner-linterna')).toBeTruthy();
    // Orden de lectura sin cambios: estado, linterna y luego el error, que va al fondo (lo último que se
    // recortaría).
    const orden = ordenTestIDs();
    expect(orden.indexOf('escaner-estado')).toBeLessThan(orden.indexOf('escaner-linterna'));
    expect(orden.indexOf('escaner-error')).toBeGreaterThan(orden.indexOf('escaner-linterna'));
  });

  it('sin error no hay alerta', async () => {
    await render(<VistaEscaner {...propsEscaner()} />);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('«Ingresar código»: botón secundario ≥ 44 pt al pie, con pista, que llama a onIngresarCodigo', async () => {
    const props = propsEscaner();
    await render(<VistaEscaner {...props} />);
    const ingresar = screen.getByRole('button', { name: 'Ingresar código' });
    expect(ingresar.props.accessibilityHint).toBe(
      'Abre una pantalla para escribir el código del panel',
    );
    expect(estilo(ingresar).minHeight as number).toBeGreaterThanOrEqual(tactilMinimo);
    expect(estilo(ingresar).height).toBeUndefined();
    expect(estilo(ingresar).backgroundColor).toBe(colores.fondo);
    expect(estilo(ingresar).borderColor).toBe(colores.primario);
    // Fuera de la zona de cámara, después de ella.
    expect(within(screen.getByTestId('escaner-marco')).queryByText('Ingresar código')).toBeNull();
    const orden = ordenTestIDs();
    expect(orden.indexOf('escaner-ingresar')).toBeGreaterThan(orden.indexOf('escaner-marco'));
    await fireEvent.press(ingresar);
    expect(props.onIngresarCodigo).toHaveBeenCalledTimes(1);
  });

  it('con permiso y linterna, el único botón es «Ingresar código» (es una pestaña, sin cerrar)', async () => {
    await render(
      <VistaEscaner {...propsEscaner({ linterna: { activa: false, onAlternar: jest.fn() } })} />,
    );
    const nombres = screen.getAllByRole('button').map((b) => b.props.accessibilityLabel);
    expect(nombres).toEqual(['Ingresar código']);
  });

  it('explicación previa: «Ingresar código» principal y «Permitir cámara» secundario; sin cámara ni estado', async () => {
    const props = propsEscaner({ permiso: 'explicacion' });
    await render(<VistaEscaner {...props} />);
    expect(screen.getByText('Usa la cámara para leer el código')).toBeTruthy();
    expect(screen.queryByTestId('camara-falsa')).toBeNull();
    expect(screen.queryByTestId('escaner-estado')).toBeNull();
    // Sin cámara no hay nada que se corte: con letra enorme el contenido se desplaza en vez de recortarse.
    expect(hayScrollView()).toBe(true);

    const nombres = screen.getAllByRole('button').map((b) => b.props.accessibilityLabel);
    expect(nombres).toEqual(['Ingresar código', 'Permitir cámara']);

    const ingresar = screen.getByRole('button', { name: 'Ingresar código' });
    expect(estilo(ingresar).backgroundColor).toBe(colores.acento);
    expect(estilo(screen.getByText('Ingresar código')).color).toBe(colores.texto);
    await fireEvent.press(ingresar);
    expect(props.onIngresarCodigo).toHaveBeenCalledTimes(1);

    const permitir = screen.getByRole('button', { name: 'Permitir cámara' });
    expect(estilo(permitir).backgroundColor).toBe(colores.fondo);
    expect(estilo(permitir).minHeight as number).toBeGreaterThanOrEqual(tactilMinimo);
    await fireEvent.press(permitir);
    expect(props.onPedirPermiso).toHaveBeenCalled();
  });

  it('permiso denegado (CP-04): explica el ingreso manual; «Ingresar código» principal y «Abrir ajustes» secundario', async () => {
    const props = propsEscaner({ permiso: 'denegado' });
    await render(<VistaEscaner {...props} />);
    expect(hayScrollView()).toBe(true);
    expect(screen.getByText('La cámara no tiene permiso')).toBeTruthy();
    expect(screen.getByText(/Puedes escribir el código del panel/)).toBeTruthy();
    expect(screen.queryByTestId('camara-falsa')).toBeNull();
    expect(screen.queryByLabelText('Código de la estación')).toBeNull();

    const nombres = screen.getAllByRole('button').map((b) => b.props.accessibilityLabel);
    expect(nombres).toEqual(['Ingresar código', 'Abrir ajustes']);
    expect(estilo(screen.getByRole('button', { name: 'Ingresar código' })).backgroundColor).toBe(
      colores.acento,
    );
    const ajustes = screen.getByRole('button', { name: 'Abrir ajustes' });
    expect(estilo(ajustes).backgroundColor).toBe(colores.fondo);
    await fireEvent.press(ajustes);
    expect(props.onAbrirAjustes).toHaveBeenCalled();
  });

  it('sin permiso, lo único que cede con poco alto es el hexágono decorativo', async () => {
    await render(<VistaEscaner {...propsEscaner({ permiso: 'explicacion' })} />);
    const zona = screen.getByTestId('escaner-hexagono-decorativo', oculto);
    expect(zona.props.importantForAccessibility).toBe('no-hide-descendants');

    await fireEvent(zona, 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 400 } },
    });
    expect(screen.getByTestId('escaner-hexagono-icono', oculto)).toBeTruthy();

    await fireEvent(zona, 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 40 } },
    });
    expect(screen.queryByTestId('escaner-hexagono-icono', oculto)).toBeNull();
    // Los textos y las dos acciones siguen ahí.
    expect(screen.getByText('Usa la cámara para leer el código')).toBeTruthy();
    expect(screen.getAllByRole('button')).toHaveLength(2);
  });
});

// ---------------------------------------------------------------------------------------------------
// VistaIngresarCodigo
// ---------------------------------------------------------------------------------------------------

function propsIngresar(cambios: Partial<PropsVistaIngresarCodigo> = {}): PropsVistaIngresarCodigo {
  return {
    valor: '',
    onCambiarValor: jest.fn(),
    onAbrir: jest.fn(),
    error: null,
    ocupado: false,
    onAtras: jest.fn(),
    ...cambios,
  };
}

describe('VistaIngresarCodigo', () => {
  it('fondo claro, título Oswald y explicación con el ejemplo EST-04 o 4', async () => {
    await render(<VistaIngresarCodigo {...propsIngresar({ testID: 'v' })} />);
    expect(estilo(screen.getByTestId('v')).backgroundColor).toBe(colores.fondo);
    expect(screen.getByRole('header', { name: 'INGRESAR CÓDIGO' })).toBeTruthy();
    expect(screen.getByText('Escribe el código del panel, por ejemplo EST-04 o 4')).toBeTruthy();
  });

  it('campo con etiqueta, foco automático, mayúsculas sin autocorrección y tecla «Ir»', async () => {
    await render(<VistaIngresarCodigo {...propsIngresar({ valor: 'EST-04' })} />);
    const campo = screen.getByLabelText('Código de la estación');
    expect(campo.props.autoFocus).toBe(true);
    expect(campo.props.placeholder).toBe('Ej.: EST-04 o 4');
    expect(campo.props.value).toBe('EST-04');
    expect(campo.props.autoCapitalize).toBe('characters');
    expect(campo.props.autoCorrect).toBe(false);
    expect(campo.props.returnKeyType).toBe('go');
    expect(campo.props.allowFontScaling).not.toBe(false);
    expect(estilo(campo).height).toBeUndefined();
    expect(estilo(campo).minHeight as number).toBeGreaterThanOrEqual(tactilMinimo);
  });

  it('escribir y abrir con el botón o con la tecla del teclado', async () => {
    const props = propsIngresar({ valor: '4' });
    await render(<VistaIngresarCodigo {...props} />);
    const campo = screen.getByLabelText('Código de la estación');
    await fireEvent.changeText(campo, 'EST-04');
    expect(props.onCambiarValor).toHaveBeenCalledWith('EST-04');
    await fireEvent(campo, 'submitEditing');
    expect(props.onAbrir).toHaveBeenCalledTimes(1);

    const abrir = screen.getByRole('button', { name: 'Abrir' });
    expect(estilo(abrir).minHeight as number).toBeGreaterThanOrEqual(tactilMinimo);
    await fireEvent.press(abrir);
    expect(props.onAbrir).toHaveBeenCalledTimes(2);
  });

  it('«Abrir» es naranja con texto oscuro (nunca blanco sobre naranja)', async () => {
    await render(<VistaIngresarCodigo {...propsIngresar()} />);
    expect(estilo(screen.getByRole('button', { name: 'Abrir' })).backgroundColor).toBe(
      colores.acento,
    );
    expect(estilo(screen.getByText('Abrir')).color).toBe(colores.texto);
  });

  it('ocupado: «Abrir» deshabilitado y cargando; ni el botón ni el teclado disparan', async () => {
    const props = propsIngresar({ ocupado: true });
    await render(<VistaIngresarCodigo {...props} />);
    const abrir = screen.getByTestId('ingresar-abrir');
    expect(abrir.props.accessibilityState).toMatchObject({ disabled: true, busy: true });
    await fireEvent(screen.getByLabelText('Código de la estación'), 'submitEditing');
    await fireEvent.press(abrir);
    expect(props.onAbrir).not.toHaveBeenCalled();
  });

  it('error bajo el campo: rol alert con ícono + texto, se anuncia y el borde del campo se marca', async () => {
    const anunciar = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    const mensaje = 'Ese código no corresponde a una estación del recorrido';
    await render(<VistaIngresarCodigo {...propsIngresar({ error: mensaje })} />);
    const alerta = screen.getByRole('alert');
    expect(within(alerta).getByText(mensaje)).toBeTruthy();
    expect(estilo(within(alerta).getByText(mensaje)).color).toBe(colores.error);
    expect(anunciar).toHaveBeenCalledWith(mensaje);
    expect(estilo(screen.getByLabelText('Código de la estación')).borderColor).toBe(colores.error);
    const orden = ordenTestIDs();
    expect(orden.indexOf('ingresar-error')).toBeGreaterThan(orden.indexOf('ingresar-campo'));
    expect(orden.indexOf('ingresar-error')).toBeLessThan(orden.indexOf('ingresar-abrir'));
  });

  it('sin error no hay alerta; el formulario se desplaza y los toques llegan con el teclado abierto', async () => {
    await render(<VistaIngresarCodigo {...propsIngresar()} />);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(hayScrollView()).toBe(true);
    expect(screen.getByTestId('ingresar-desplazable').props.keyboardShouldPersistTaps).toBe(
      'handled',
    );
  });

  it('«Volver» es un botón ≥ 44 × 44 que llama a onAtras', async () => {
    const props = propsIngresar();
    await render(<VistaIngresarCodigo {...props} />);
    const volver = screen.getByRole('button', { name: 'Volver' });
    expect(estilo(volver).width as number).toBeGreaterThanOrEqual(tactilMinimo);
    expect(estilo(volver).height as number).toBeGreaterThanOrEqual(tactilMinimo);
    await fireEvent.press(volver);
    expect(props.onAtras).toHaveBeenCalledTimes(1);
  });

  it('textos sin alto fijo (crecen al 200 %)', async () => {
    await render(<VistaIngresarCodigo {...propsIngresar({ error: '[PRUEBA] Error' })} />);
    for (const t of screen.getAllByText(/.+/, oculto)) {
      expect(estilo(t).height).toBeUndefined();
    }
  });
});

// ---------------------------------------------------------------------------------------------------
// VistaEstacion
// ---------------------------------------------------------------------------------------------------

const ESPECIES = [
  { id: 1, nombre: '[PRUEBA] Coigüe', cientifico: 'Nothofagus dombeyi', grupo: 'flora' as const },
  { id: 2, nombre: '[PRUEBA] Pudú', cientifico: 'Pudu puda', grupo: 'fauna' as const },
];

function montarEstacion(cambios: Partial<Parameters<typeof VistaEstacion>[0]> = {}) {
  const onAtras = jest.fn();
  const onAbrirDesafio = jest.fn();
  const onAbrirEspecie = jest.fn();
  return {
    onAtras,
    onAbrirDesafio,
    onAbrirEspecie,
    vista: render(
      <VistaEstacion
        testID="estacion"
        numero={3}
        nombre="[PRUEBA] Fauna local"
        tema="[PRUEBA] Aves y mamíferos del embalse"
        estado="visitada"
        texto="[PRUEBA] Texto de la estación."
        fuente="[PRUEBA] Centro de Visitantes"
        especies={ESPECIES}
        onAbrirEspecie={onAbrirEspecie}
        desafio="por_responder"
        onAbrirDesafio={onAbrirDesafio}
        aviso={null}
        onAtras={onAtras}
        {...cambios}
      />,
    ),
  };
}

describe('VistaEstacion', () => {
  it('muestra un botón por cada guía de la estación y ninguno si no tiene', async () => {
    const onAbrir = jest.fn();
    await montarEstacion({
      guias: [
        { id: 'agua', titulo: 'Guía del ciclo del agua', indicacion: 'Abre la guía', onAbrir },
        { id: 'aves', titulo: 'Guía de aves del embalse', indicacion: 'Abre las aves', onAbrir },
      ],
    }).vista;
    await fireEvent.press(screen.getByTestId('estacion-guia-agua'));
    expect(onAbrir).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('estacion-guia-aves')).toBeTruthy();
    await montarEstacion().vista;
    expect(screen.queryByTestId('estacion-guia-agua')).toBeNull();
  });

  it('encabezado: «ESTACIÓN 03», nombre como encabezado, tema y estado con ícono + texto', async () => {
    await montarEstacion().vista;
    const etiqueta = screen.getByText('ESTACIÓN 03');
    expect(etiqueta.props.accessibilityLabel).toBe('Estación 3');
    expect(screen.getByRole('header', { name: '[PRUEBA] Fauna local' })).toBeTruthy();
    expect(screen.getByText('[PRUEBA] Aves y mamíferos del embalse')).toBeTruthy();
    const chip = screen.getByTestId('estacion-estado');
    expect(chip.props.accessibilityLabel).toBe('Sello obtenido');
    expect(within(chip).getByText('Sello obtenido')).toBeTruthy();
  });

  it('«Volver» es un botón ≥ 44 × 44 que llama a onAtras', async () => {
    const { onAtras, vista } = montarEstacion();
    await vista;
    const volver = screen.getByRole('button', { name: 'Volver' });
    expect(estilo(volver).width as number).toBeGreaterThanOrEqual(tactilMinimo);
    expect(estilo(volver).height as number).toBeGreaterThanOrEqual(tactilMinimo);
    await fireEvent.press(volver);
    expect(onAtras).toHaveBeenCalled();
  });

  it('estación completada: chip «Completada»', async () => {
    await montarEstacion({ estado: 'completada' }).vista;
    expect(screen.getByTestId('estacion-estado').props.accessibilityLabel).toBe('Completada');
  });

  it('fichas solo con datos reales: Especies · N y Sello · Obtenido, sin «Duración»', async () => {
    await montarEstacion().vista;
    expect(screen.getByTestId('estacion-ficha-especies').props.accessibilityLabel).toBe(
      'Especies: 2',
    );
    expect(screen.getByTestId('estacion-ficha-sello').props.accessibilityLabel).toBe(
      'Sello: Obtenido',
    );
    expect(screen.queryByText(/Duración/)).toBeNull();
  });

  it('texto y «Fuente: …» al pie', async () => {
    await montarEstacion().vista;
    expect(screen.getByText('[PRUEBA] Texto de la estación.')).toBeTruthy();
    expect(screen.getByText('Fuente: [PRUEBA] Centro de Visitantes')).toBeTruthy();
  });

  it('especies: el ícono de cada tarjeta es la hoja (flora) o la huella (fauna), como en la Colección', async () => {
    mockIconos.length = 0;
    const { vista } = montarEstacion();
    await vista;
    expect(mockIconos).toEqual(expect.arrayContaining(['leaf', 'paw']));
    expect(mockIconos).not.toContain('eye-outline');
  });

  it('especies: tarjetas tocables (botón ≥ 44 pt, «Abre la ficha») con nombre común y científico en cursiva', async () => {
    const { onAbrirEspecie, vista } = montarEstacion();
    await vista;
    expect(screen.getByRole('header', { name: 'Especies de esta estación' })).toBeTruthy();
    const tarjetas = screen.getAllByTestId('estacion-especie');
    expect(tarjetas.map((t) => t.props.accessibilityLabel)).toEqual([
      '[PRUEBA] Coigüe, Nothofagus dombeyi',
      '[PRUEBA] Pudú, Pudu puda',
    ]);
    for (const tarjeta of tarjetas) {
      expect(tarjeta.props.accessibilityRole).toBe('button');
      expect(tarjeta.props.accessibilityHint).toBe('Abre la ficha');
      expect(estilo(tarjeta).minHeight as number).toBeGreaterThanOrEqual(tactilMinimo);
    }
    expect(estilo(screen.getByText('Pudu puda')).fontStyle).toBe('italic');
    // Orden de lectura: «Volver», las especies y al pie el desafío.
    const nombres = screen.getAllByRole('button').map((b) => b.props.accessibilityLabel);
    expect(nombres).toEqual([
      'Volver',
      '[PRUEBA] Coigüe, Nothofagus dombeyi',
      '[PRUEBA] Pudú, Pudu puda',
      'Responder desafío',
    ]);
    await fireEvent.press(screen.getByRole('button', { name: '[PRUEBA] Pudú, Pudu puda' }));
    expect(onAbrirEspecie).toHaveBeenCalledWith(2);
  });

  it('sin especies: se ocultan la sección y la ficha «Especies»; queda la de sello', async () => {
    await montarEstacion({ especies: [] }).vista;
    expect(screen.queryByTestId('estacion-especies')).toBeNull();
    expect(screen.queryByTestId('estacion-ficha-especies')).toBeNull();
    expect(screen.getByTestId('estacion-ficha-sello')).toBeTruthy();
  });

  it('desafío por responder: «Responder desafío» activo que abre el desafío', async () => {
    const { onAbrirDesafio, vista } = montarEstacion();
    await vista;
    const boton = screen.getByTestId('estacion-desafio');
    expect(boton.props.accessibilityRole).toBe('button');
    expect(boton.props.accessibilityState).toMatchObject({ disabled: false });
    expect(screen.getByText('Responder desafío')).toBeTruthy();
    expect(screen.queryByText(/próximamente/i)).toBeNull();
    await fireEvent.press(boton);
    expect(onAbrirDesafio).toHaveBeenCalledTimes(1);
  });

  it('ronda superada: «Ronda superada · Jugar de nuevo» (secundario, ≥ 44 pt) que lo reabre', async () => {
    const { onAbrirDesafio, vista } = montarEstacion({
      estado: 'completada',
      desafio: 'respondido',
    });
    await vista;
    const boton = screen.getByRole('button', { name: 'Ronda superada. Jugar de nuevo' });
    expect(screen.getByText('Ronda superada · Jugar de nuevo')).toBeTruthy();
    expect(screen.queryByText('Responder desafío')).toBeNull();
    expect(estilo(boton).backgroundColor).toBe(colores.fondo);
    expect(estilo(boton).minHeight as number).toBeGreaterThanOrEqual(tactilMinimo);
    // Estado arriba: «★ Completada» con ícono + texto.
    expect(within(screen.getByTestId('estacion-estado')).getByText('Completada')).toBeTruthy();
    await fireEvent.press(boton);
    expect(onAbrirDesafio).toHaveBeenCalledTimes(1);
  });

  it('estación 8 (guiada): sin botón de desafío y con «Estación guiada» en ícono + texto', async () => {
    await montarEstacion({ numero: 8, desafio: 'sin_desafio', guiada: true }).vista;
    expect(screen.getByText('ESTACIÓN 08')).toBeTruthy();
    expect(screen.queryByTestId('estacion-desafio')).toBeNull();
    expect(screen.queryByText(/desafío/i)).toBeNull();
    expect(
      within(screen.getByTestId('estacion-guiada')).getByText(
        'Estación guiada: te acompaña un guía del parque',
      ),
    ).toBeTruthy();
  });

  it('estación autoguiada: sin la línea de estación guiada', async () => {
    await montarEstacion().vista;
    expect(screen.queryByTestId('estacion-guiada')).toBeNull();
  });

  it('aviso: «¡Sello obtenido!» y una línea por insignia, rol alert + región viva, anunciado', async () => {
    const anunciar = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await montarEstacion({
      aviso: { sello: true, insignias: ['[PRUEBA] Explorador', '[PRUEBA] Naturalista'] },
    }).vista;
    const aviso = screen.getByRole('alert');
    expect(aviso.props.accessibilityLiveRegion).toBe('polite');
    expect(within(aviso).getByText('¡Sello obtenido!')).toBeTruthy();
    expect(within(aviso).getByText('Nueva insignia: [PRUEBA] Explorador')).toBeTruthy();
    expect(within(aviso).getByText('Nueva insignia: [PRUEBA] Naturalista')).toBeTruthy();
    // Cada línea lleva su ícono en hexágono (no solo color).
    expect(within(aviso).getAllByTestId('hexagono-forma', oculto)).toHaveLength(3);
    expect(anunciar).toHaveBeenCalledWith(
      '¡Sello obtenido!. Nueva insignia: [PRUEBA] Explorador. Nueva insignia: [PRUEBA] Naturalista',
    );
  });

  it('solo insignias (estación ya sellada): sin línea de sello', async () => {
    await montarEstacion({ aviso: { sello: false, insignias: ['[PRUEBA] Explorador'] } }).vista;
    expect(screen.queryByText('¡Sello obtenido!')).toBeNull();
    expect(screen.getByText('Nueva insignia: [PRUEBA] Explorador')).toBeTruthy();
  });

  it('sin aviso (null o vacío): no hay alerta', async () => {
    await montarEstacion({ aviso: null }).vista;
    expect(screen.queryByRole('alert')).toBeNull();
    await montarEstacion({ aviso: { sello: false, insignias: [] } }).vista;
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('textos sin alto fijo (crecen al 200 %)', async () => {
    await montarEstacion({
      aviso: { sello: true, insignias: [] },
    }).vista;
    for (const t of screen.getAllByText(/.+/, oculto)) {
      expect(estilo(t).height).toBeUndefined();
    }
  });
});

describe('Boton variante acento', () => {
  it('naranja con texto oscuro', async () => {
    await render(<Boton titulo="Ir" variante="acento" onPress={jest.fn()} />);
    expect(estilo(screen.getByRole('button', { name: 'Ir' })).backgroundColor).toBe(colores.acento);
    expect(estilo(screen.getByText('Ir')).color).toBe(colores.texto);
  });
});
