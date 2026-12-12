import { AccessibilityInfo, Platform, StyleSheet } from 'react-native';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { altoMaximoHoja, colores, tactilMinimo } from '@/tema';
import {
  EncabezadoQuiz,
  HojaRetroalimentacion,
  mensajePuntaje,
  SelectorOpciones,
  TarjetaQuiz,
  textoDisponibles,
  textoNumeroPregunta,
  TITULO_TARJETA_QUIZ,
  VistaConfigurarQuiz,
  type OpcionSelector,
  type PropsVistaConfigurarQuiz,
} from '@/ui';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View };
});

const estilo = (el: { props: Record<string, unknown> }) =>
  StyleSheet.flatten(el.props.style as never) as Record<string, unknown>;
const estiloPresionable = (el: { props: Record<string, unknown> }, pressed = false) => {
  const style = el.props.style as unknown;
  return StyleSheet.flatten(
    (typeof style === 'function' ? style({ pressed }) : style) as never,
  ) as Record<string, unknown>;
};

beforeEach(() => jest.clearAllMocks());

describe('SelectorOpciones', () => {
  const opciones: OpcionSelector<number>[] = [
    { valor: 5, texto: '5' },
    { valor: 10, texto: '10' },
    { valor: 20, texto: '20', deshabilitada: true },
  ];
  const montar = (onElegir = jest.fn(), disposicion: 'chips' | 'lista' = 'chips') =>
    render(
      <SelectorOpciones
        testID="grupo"
        titulo="Cantidad de preguntas"
        opciones={opciones}
        seleccionado={10}
        onElegir={onElegir}
        disposicion={disposicion}
      />,
    );

  it('es un radiogroup con título visible; cada opción es radio con selected, checked y disabled', async () => {
    await montar();
    expect(screen.getByRole('header', { name: 'Cantidad de preguntas' })).toBeTruthy();
    const grupo = screen.getByTestId('grupo');
    expect(grupo.props.accessibilityRole).toBe('radiogroup');
    expect(grupo.props.accessibilityLabel).toBe('Cantidad de preguntas');
    const radios = within(grupo).getAllByRole('radio');
    expect(radios.map((r) => r.props.accessibilityLabel)).toEqual(['5', '10', '20, no disponible']);
    expect(radios[1].props.accessibilityState).toEqual({
      selected: true,
      checked: true,
      disabled: false,
    });
    expect(radios[2].props.accessibilityState).toEqual(
      expect.objectContaining({ selected: false, disabled: true }),
    );
  });

  it('elige al tocar; una opción no disponible no responde', async () => {
    const onElegir = jest.fn();
    await montar(onElegir);
    await fireEvent.press(screen.getByRole('radio', { name: '5' }));
    expect(onElegir).toHaveBeenCalledWith(5);
    await fireEvent.press(screen.getByRole('radio', { name: '20, no disponible' }));
    expect(onElegir).toHaveBeenCalledTimes(1);
  });

  it('táctil ≥ 44 × 44, sin alto fijo; elegida en azul, no disponible con borde discontinuo (no solo color)', async () => {
    await montar();
    const [cinco, diez, veinte] = within(screen.getByTestId('grupo')).getAllByRole('radio');
    for (const r of [cinco, diez, veinte]) {
      const s = estiloPresionable(r);
      expect(s.minHeight).toBeGreaterThanOrEqual(tactilMinimo);
      expect(s.minWidth).toBeGreaterThanOrEqual(tactilMinimo);
      expect(s.height).toBeUndefined();
    }
    expect(estiloPresionable(diez).backgroundColor).toBe(colores.primario);
    expect(estiloPresionable(veinte).borderStyle).toBe('dashed');
    expect(estiloPresionable(cinco).borderStyle).toBeUndefined();
    // El texto de la elegida es blanco solo sobre azul.
    expect(estilo(within(diez).getByText('10')).color).toBe(colores.primarioTexto);
  });

  it('en lista muestra el detalle y lo incluye en la etiqueta', async () => {
    await render(
      <SelectorOpciones
        testID="alcance"
        titulo="Estaciones"
        disposicion="lista"
        opciones={[{ valor: 'todas', texto: 'Todo el recorrido', detalle: '22 preguntas' }]}
        seleccionado="todas"
        onElegir={jest.fn()}
      />,
    );
    expect(screen.getByText('22 preguntas')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Todo el recorrido, 22 preguntas' })).toBeTruthy();
  });
});

describe('TarjetaQuiz', () => {
  it('muestra el título, la línea y «Jugar quiz», que abre el quiz', async () => {
    const onJugar = jest.fn();
    await render(<TarjetaQuiz onJugar={onJugar} />);
    expect(screen.getByRole('header', { name: TITULO_TARJETA_QUIZ })).toBeTruthy();
    expect(screen.getByText(/Es solo práctica/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Jugar quiz' }));
    expect(onJugar).toHaveBeenCalledTimes(1);
  });
});

describe('EncabezadoQuiz', () => {
  it('banda celeste con título oscuro (nunca blanco sobre celeste) y botón atrás accesible', async () => {
    const onVolver = jest.fn();
    await render(<EncabezadoQuiz onVolver={onVolver} />);
    expect(estilo(screen.getByTestId('quiz-encabezado')).backgroundColor).toBe(colores.agua);
    expect(estilo(screen.getByText('QUIZ DE PRÁCTICA')).color).toBe(colores.texto);
    await fireEvent.press(screen.getByRole('button', { name: 'Salir del quiz' }));
    expect(onVolver).toHaveBeenCalledTimes(1);
  });
});

describe('HojaRetroalimentacion', () => {
  const oculto = { includeHiddenElements: true } as const;
  const montar = (
    esCorrecta: boolean,
    extra: Partial<Parameters<typeof HojaRetroalimentacion>[0]> = {},
  ) => {
    const onContinuar = jest.fn();
    const vista = render(
      <HojaRetroalimentacion
        testID="retro"
        visible
        esCorrecta={esCorrecta}
        opciones={['Uno', 'Dos', 'Tres']}
        indiceCorrecta={1}
        retroalimentacion="[PRUEBA] Porque sí."
        fuente="Fuente X"
        onContinuar={onContinuar}
        {...extra}
      />,
    );
    return { vista, onContinuar };
  };

  it('si falló: «No es la correcta» en banda naranja con ✕ y texto oscuro, la correcta, la explicación y la fuente', async () => {
    await montar(false).vista;
    const retro = screen.getByTestId('retro');
    expect(retro.props.accessibilityRole).toBe('alert');
    expect(retro.props.accessibilityLabel).toBe(
      'No es la correcta La respuesta correcta es la B: Dos. [PRUEBA] Porque sí. Fuente: Fuente X',
    );
    expect(within(retro).getByText('Fuente: Fuente X')).toBeTruthy();
    expect(within(retro).getByText('La respuesta correcta es la B: Dos.')).toBeTruthy();
    expect(estilo(screen.getByTestId('retro-banda')).backgroundColor).toBe(colores.acento);
    expect(estilo(within(retro).getByText('No es la correcta')).color).toBe(colores.texto);
  });

  it('si acertó: «¡Correcto!» en banda verde complementario, sin repetir la correcta y sin anuncio aparte en iOS', async () => {
    const anunciar = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    const original = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
    try {
      await montar(true).vista;
    } finally {
      Object.defineProperty(Platform, 'OS', { value: original, configurable: true });
    }
    expect(screen.getByText('¡Correcto!')).toBeTruthy();
    expect(screen.queryByText(/La respuesta correcta/)).toBeNull();
    expect(estilo(screen.getByTestId('retro-banda')).backgroundColor).toBe(colores.completada);
    expect(estilo(screen.getByText('¡Correcto!')).color).toBe(colores.texto);
    expect(anunciar).not.toHaveBeenCalled();
    anunciar.mockRestore();
  });

  it('al abrirse lleva el foco del lector al resultado, una vez', async () => {
    const enfocar = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent');
    await montar(true).vista;
    await waitFor(() => expect(enfocar).toHaveBeenCalledWith(expect.anything(), 'focus'));
    expect(enfocar).toHaveBeenCalledTimes(1);
    enfocar.mockRestore();
  });

  it('solo se cierra con un botón: «Continuar» (≥ 44 pt) y el atrás de Android hacen lo mismo; el velo no cierra', async () => {
    const { vista, onContinuar } = montar(false);
    await vista;
    const continuar = screen.getByRole('button', { name: 'Continuar' });
    expect(continuar.props.accessibilityHint).toBe(
      'Cierra la explicación y deja ver tus respuestas marcadas',
    );
    expect(estiloPresionable(continuar).minHeight as number).toBeGreaterThanOrEqual(tactilMinimo);
    await fireEvent.press(continuar);
    expect(onContinuar).toHaveBeenCalledTimes(1);
    await fireEvent(screen.getByTestId('retro-hoja', oculto), 'requestClose');
    expect(onContinuar).toHaveBeenCalledTimes(2);
    const velo = screen.getByTestId('retro-velo', oculto);
    expect(velo.props.pointerEvents).toBe('none');
    expect(velo.props.importantForAccessibility).toBe('no-hide-descendants');
  });

  it('acción secundaria opcional (p. ej. «Intentar de nuevo») como botón de borde', async () => {
    const onPress = jest.fn();
    await montar(false, {
      accionSecundaria: { titulo: 'Intentar de nuevo', icono: 'refresh', onPress },
    }).vista;
    await fireEvent.press(screen.getByRole('button', { name: 'Intentar de nuevo' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('cerrada no muestra nada', async () => {
    await montar(false, { visible: false }).vista;
    expect(screen.queryByTestId('retro')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Continuar' })).toBeNull();
  });

  it('crece con la letra: sin alto fijo, tope `altoMaximoHoja` y el cuerpo se desplaza', async () => {
    await montar(false).vista;
    const tarjeta = screen.getByTestId('retro-tarjeta');
    expect(estilo(tarjeta).maxHeight).toBe(altoMaximoHoja);
    expect(estilo(tarjeta).height).toBeUndefined();
    expect(screen.getByTestId('retro-desplazable')).toBeTruthy();
    for (const t of screen.getAllByText(/.+/, oculto)) {
      expect(estilo(t).height).toBeUndefined();
    }
  });

  it('con «reducir movimiento» aparece sin desplazamiento (ya en su lugar)', async () => {
    await montar(true, { reducirMovimiento: true }).vista;
    const transformacion = estilo(screen.getByTestId('retro-tarjeta')).transform as
      { translateY?: unknown }[] | undefined;
    const subida = transformacion?.find((t) => 'translateY' in t)?.translateY;
    expect(subida === undefined || subida === 0).toBe(true);
  });
});

describe('VistaConfigurarQuiz', () => {
  const props = (extra: Partial<PropsVistaConfigurarQuiz> = {}): PropsVistaConfigurarQuiz => ({
    alcances: [{ valor: 'todas', texto: 'Todo el recorrido' }],
    alcance: 'todas',
    onAlcance: jest.fn(),
    dificultades: [{ valor: 'facil', texto: 'Fácil' }],
    dificultad: 'facil',
    onDificultad: jest.fn(),
    cantidades: [{ valor: 5, texto: '5' }],
    cantidad: 5,
    onCantidad: jest.fn(),
    disponibles: 7,
    minimo: 5,
    onComenzar: jest.fn(),
    onVolver: jest.fn(),
    ...extra,
  });

  it('con preguntas suficientes, «Comenzar» está habilitado y dice cuántas hay', async () => {
    const p = props();
    await render(<VistaConfigurarQuiz {...p} />);
    expect(screen.getByText('Hay 7 preguntas para esta elección.')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('quiz-comenzar'));
    expect(p.onComenzar).toHaveBeenCalledTimes(1);
  });

  it('con menos del mínimo, el motivo va escrito, en la región viva y como pista del botón deshabilitado', async () => {
    const p = props({ disponibles: 1 });
    await render(<VistaConfigurarQuiz {...p} />);
    const aviso = screen.getByTestId('quiz-disponibles');
    expect(aviso.props.accessibilityLiveRegion).toBe('polite');
    expect(aviso.props.accessibilityLabel).toMatch(
      /^Hay 1 pregunta para esta elección\. Se necesitan/,
    );
    const boton = screen.getByTestId('quiz-comenzar');
    expect(boton.props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
    expect(boton.props.accessibilityHint).toMatch(/al menos 5/);
    await fireEvent.press(boton);
    expect(p.onComenzar).not.toHaveBeenCalled();
  });
});

describe('textos del quiz', () => {
  it('disponibles, número de pregunta y mensaje según el puntaje', () => {
    expect(textoDisponibles(0)).toBe('No hay preguntas para esta elección.');
    expect(textoDisponibles(1)).toBe('Hay 1 pregunta para esta elección.');
    expect(textoNumeroPregunta(3, 10)).toBe('Pregunta 3 de 10');
    expect(mensajePuntaje(10, 10)).toMatch(/^¡Perfecto!/);
    expect(mensajePuntaje(7, 10)).toMatch(/^¡Muy bien!/);
    expect(mensajePuntaje(4, 10)).toMatch(/^¡Buen intento!/);
    expect(mensajePuntaje(3, 10)).toMatch(/^Sigue practicando/);
    expect(mensajePuntaje(0, 0)).toMatch(/^Sigue practicando/);
  });
});
