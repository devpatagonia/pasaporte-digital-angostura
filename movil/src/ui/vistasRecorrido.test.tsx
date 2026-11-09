import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { colores, grosorBorde, tactilMinimo } from '@/tema';
import { Boton, VistaEscaner, VistaEstacion, type PropsVistaEscaner } from '@/ui';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => {
  const { View: VistaReal } = jest.requireActual('react-native');
  return { SafeAreaView: VistaReal };
});

const estilo = (el: { props: Record<string, unknown> }) =>
  StyleSheet.flatten(el.props.style as never) as Record<string, unknown>;
const oculto = { includeHiddenElements: true } as const;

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
    valor: '',
    onCambiarValor: jest.fn(),
    onAbrir: jest.fn(),
    error: null,
    ocupado: false,
    ...cambios,
  };
}

async function medirMarco(lado: number) {
  await fireEvent(screen.getByTestId('escaner-marco'), 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: lado, height: lado } },
  });
}

describe('VistaEscaner', () => {
  it('con permiso: título, cámara en el marco, estado con ícono + texto y ayuda', async () => {
    await render(<VistaEscaner {...propsEscaner()} />);
    expect(screen.getByRole('header', { name: 'ESCANEAR' })).toBeTruthy();
    expect(within(screen.getByTestId('escaner-marco')).getByTestId('camara-falsa')).toBeTruthy();
    const chip = screen.getByTestId('escaner-estado');
    expect(chip.props.accessibilityLabel).toBe('Lector: Buscando código…');
    expect(chip.props.accessibilityLiveRegion).toBe('polite');
    expect(within(chip).getByText('Buscando código…')).toBeTruthy();
    expect(screen.getByText('Apunta al código QR del panel de la estación')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Permitir cámara' })).toBeNull();
  });

  it('el fondo es oscuroEscaner y el título va en texto claro', async () => {
    await render(<VistaEscaner {...propsEscaner({ testID: 'v' })} />);
    expect(estilo(screen.getByTestId('v')).backgroundColor).toBe(colores.oscuroEscaner);
    expect(estilo(screen.getByRole('header', { name: 'ESCANEAR' })).color).toBe(
      colores.primarioTexto,
    );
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
      await medirMarco(300);
      const marco = screen.getByTestId('escaner-hexagono', oculto);
      expect(Boolean(marco.props.strokeDasharray)).toBe(punteado);
      expect(marco.props.strokeWidth).toBe(grosorBorde.destacado);
    },
  );

  it('el marco hexagonal queda dentro del visor y fuera hay un velo', async () => {
    await render(<VistaEscaner {...propsEscaner()} />);
    await medirMarco(300);
    // react-native-svg dibuja el Polygon como un Path «M x,y x,y … Z».
    const marco = screen.getByTestId('escaner-hexagono', oculto).props;
    const numeros = (String(marco.d ?? marco.points).match(/-?[\d.]+/g) ?? []).map(Number);
    expect(numeros.length).toBeGreaterThanOrEqual(12);
    for (const n of numeros) {
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThanOrEqual(300);
    }
    expect(screen.getByTestId('escaner-velo', oculto).props.fillRule).toBeDefined();
  });

  it('linterna: interruptor ≥ 44 pt con su estado en el texto y en accessibilityState', async () => {
    const alternar = jest.fn();
    const { rerender } = await render(
      <VistaEscaner {...propsEscaner({ linterna: { activa: false, onAlternar: alternar } })} />,
    );
    const apagada = screen.getByRole('switch', { name: 'Linterna apagada' });
    expect(apagada.props.accessibilityState).toMatchObject({ checked: false });
    expect(screen.getByText('Linterna apagada')).toBeTruthy();
    expect(estilo(apagada).minHeight as number).toBeGreaterThanOrEqual(tactilMinimo);
    await fireEvent.press(apagada);
    expect(alternar).toHaveBeenCalledTimes(1);

    await rerender(
      <VistaEscaner {...propsEscaner({ linterna: { activa: true, onAlternar: alternar } })} />,
    );
    const encendida = screen.getByRole('switch', { name: 'Linterna encendida' });
    expect(encendida.props.accessibilityState).toMatchObject({ checked: true });
    expect(estilo(encendida).backgroundColor).toBe(colores.acento);
  });

  it('sin la prop linterna no hay botón de linterna', async () => {
    await render(<VistaEscaner {...propsEscaner()} />);
    expect(screen.queryByTestId('escaner-linterna')).toBeNull();
  });

  it('el visor se acota por la altura de la pantalla (~800 dp → 240 dp) para no desplazar', async () => {
    const { Dimensions } = jest.requireActual('react-native');
    const espiar = jest
      .spyOn(Dimensions, 'get')
      .mockReturnValue({ width: 400, height: 800, scale: 1, fontScale: 1 });
    await render(<VistaEscaner {...propsEscaner()} />);
    expect(estilo(screen.getByTestId('escaner-marco')).maxWidth).toBe(240);
    espiar.mockRestore();
  });

  it('explicación previa: texto + «Permitir cámara»; sin cámara ni estado; tarjeta manual visible', async () => {
    const props = propsEscaner({ permiso: 'explicacion' });
    await render(<VistaEscaner {...props} />);
    expect(screen.getByText('Usa la cámara para leer el código')).toBeTruthy();
    expect(screen.queryByTestId('camara-falsa')).toBeNull();
    expect(screen.queryByTestId('escaner-estado')).toBeNull();
    const permitir = screen.getByRole('button', { name: 'Permitir cámara' });
    expect(estilo(permitir).minHeight as number).toBeGreaterThanOrEqual(tactilMinimo);
    await fireEvent.press(permitir);
    expect(props.onPedirPermiso).toHaveBeenCalled();
    expect(screen.getByTestId('escaner-manual')).toBeTruthy();
  });

  it('permiso denegado (CP-04): explica el ingreso manual y ofrece «Abrir ajustes»', async () => {
    const props = propsEscaner({ permiso: 'denegado' });
    await render(<VistaEscaner {...props} />);
    expect(screen.getByText('La cámara no tiene permiso')).toBeTruthy();
    expect(screen.getByText(/Puedes ingresar el código del panel aquí abajo/)).toBeTruthy();
    expect(screen.queryByTestId('camara-falsa')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Abrir ajustes' }));
    expect(props.onAbrirAjustes).toHaveBeenCalled();
    expect(screen.getByLabelText('Código de la estación')).toBeTruthy();
  });

  it('ingreso manual: etiqueta, ejemplo EST-04 o 4, escribir y abrir (botón y teclado)', async () => {
    const props = propsEscaner({ valor: 'EST-04' });
    await render(<VistaEscaner {...props} />);
    expect(screen.getByText('¿No funciona la cámara? Ingresa el código')).toBeTruthy();
    const campo = screen.getByLabelText('Código de la estación');
    expect(campo.props.placeholder).toBe('EST-04 o 4');
    expect(campo.props.value).toBe('EST-04');
    expect(campo.props.allowFontScaling).not.toBe(false);
    expect(estilo(campo).height).toBeUndefined();
    expect(estilo(campo).minHeight as number).toBeGreaterThanOrEqual(tactilMinimo);

    await fireEvent.changeText(campo, '4');
    expect(props.onCambiarValor).toHaveBeenCalledWith('4');
    await fireEvent(campo, 'submitEditing');
    expect(props.onAbrir).toHaveBeenCalledTimes(1);

    const abrir = screen.getByRole('button', { name: 'Abrir' });
    expect(estilo(abrir).minHeight as number).toBeGreaterThanOrEqual(tactilMinimo);
    await fireEvent.press(abrir);
    expect(props.onAbrir).toHaveBeenCalledTimes(2);
  });

  it('«Abrir» es naranja con texto oscuro (nunca blanco sobre naranja)', async () => {
    await render(<VistaEscaner {...propsEscaner()} />);
    expect(estilo(screen.getByRole('button', { name: 'Abrir' })).backgroundColor).toBe(
      colores.acento,
    );
    expect(estilo(screen.getByText('Abrir')).color).toBe(colores.texto);
  });

  it('ocupado: «Abrir» deshabilitado y el teclado no abre', async () => {
    const props = propsEscaner({ ocupado: true });
    await render(<VistaEscaner {...props} />);
    const abrir = screen.getByTestId('escaner-abrir');
    expect(abrir.props.accessibilityState).toMatchObject({ disabled: true, busy: true });
    await fireEvent(screen.getByLabelText('Código de la estación'), 'submitEditing');
    await fireEvent.press(abrir);
    expect(props.onAbrir).not.toHaveBeenCalled();
  });

  it('error: rol alert con ícono + texto, se anuncia y el campo se marca', async () => {
    const anunciar = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    const mensaje = 'Ese código no corresponde a una estación del recorrido';
    await render(<VistaEscaner {...propsEscaner({ error: mensaje })} />);
    const alerta = screen.getByRole('alert');
    expect(within(alerta).getByText(mensaje)).toBeTruthy();
    expect(anunciar).toHaveBeenCalledWith(mensaje);
    expect(estilo(screen.getByLabelText('Código de la estación')).borderColor).toBe(colores.error);
  });

  it('sin error no hay alerta; el contenido se desplaza y los toques llegan con el teclado abierto', async () => {
    await render(<VistaEscaner {...propsEscaner()} />);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByTestId('escaner-desplazable').props.keyboardShouldPersistTaps).toBe(
      'handled',
    );
  });

  it('sin botón de cerrar (es una pestaña)', async () => {
    await render(
      <VistaEscaner {...propsEscaner({ linterna: { activa: false, onAlternar: jest.fn() } })} />,
    );
    const nombres = screen.getAllByRole('button').map((b) => b.props.accessibilityLabel);
    expect(nombres).toEqual(['Abrir']);
  });
});

// ---------------------------------------------------------------------------------------------------
// VistaEstacion
// ---------------------------------------------------------------------------------------------------

const ESPECIES = [
  { id: 1, nombre: '[PRUEBA] Coigüe', cientifico: 'Nothofagus dombeyi' },
  { id: 2, nombre: '[PRUEBA] Pudú', cientifico: 'Pudu puda' },
];

function montarEstacion(cambios: Partial<Parameters<typeof VistaEstacion>[0]> = {}) {
  const onAtras = jest.fn();
  return {
    onAtras,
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
        mostrarDesafio
        aviso={null}
        onAtras={onAtras}
        {...cambios}
      />,
    ),
  };
}

describe('VistaEstacion', () => {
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

  it('especies: tarjetas no tocables con nombre común y científico en cursiva', async () => {
    await montarEstacion().vista;
    expect(screen.getByRole('header', { name: 'Especies de esta estación' })).toBeTruthy();
    const tarjetas = screen.getAllByTestId('estacion-especie');
    expect(tarjetas.map((t) => t.props.accessibilityLabel)).toEqual([
      '[PRUEBA] Coigüe, Nothofagus dombeyi',
      '[PRUEBA] Pudú, Pudu puda',
    ]);
    expect(estilo(screen.getByText('Pudu puda')).fontStyle).toBe('italic');
    // Los únicos botones son «Volver» y el desafío (deshabilitado): las especies no se tocan aún.
    const nombres = screen.getAllByRole('button').map((b) => b.props.accessibilityLabel);
    expect(nombres).toEqual(['Volver', 'Responder desafío, disponible próximamente']);
  });

  it('sin especies: se ocultan la sección y la ficha «Especies»; queda la de sello', async () => {
    await montarEstacion({ especies: [] }).vista;
    expect(screen.queryByTestId('estacion-especies')).toBeNull();
    expect(screen.queryByTestId('estacion-ficha-especies')).toBeNull();
    expect(screen.getByTestId('estacion-ficha-sello')).toBeTruthy();
  });

  it('desafío: botón deshabilitado con «Disponible próximamente» visible', async () => {
    await montarEstacion().vista;
    const boton = screen.getByTestId('estacion-desafio');
    expect(boton.props.accessibilityRole).toBe('button');
    expect(boton.props.accessibilityState).toMatchObject({ disabled: true });
    expect(screen.getByText('Responder desafío')).toBeTruthy();
    expect(screen.getByText('Disponible próximamente')).toBeTruthy();
  });

  it('estación 8 (guiada): sin botón de desafío', async () => {
    await montarEstacion({ numero: 8, mostrarDesafio: false }).vista;
    expect(screen.getByText('ESTACIÓN 08')).toBeTruthy();
    expect(screen.queryByTestId('estacion-desafio')).toBeNull();
    expect(screen.queryByText('Disponible próximamente')).toBeNull();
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
