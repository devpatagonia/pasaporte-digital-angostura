import { AccessibilityInfo, Platform, StyleSheet } from 'react-native';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { colores, tactilMinimo } from '@/tema';
import {
  EncabezadoQuiz,
  mensajePuntaje,
  RetroalimentacionRespuesta,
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

describe('RetroalimentacionRespuesta', () => {
  const montar = (esCorrecta: boolean) =>
    render(
      <RetroalimentacionRespuesta
        testID="retro"
        esCorrecta={esCorrecta}
        opciones={['Uno', 'Dos', 'Tres']}
        indiceCorrecta={1}
        retroalimentacion="[PRUEBA] Porque sí."
        fuente="Fuente X"
      />,
    );

  it('si falló: «No era esa», la correcta con su letra, la explicación y la fuente (texto y etiqueta)', async () => {
    await montar(false);
    const retro = screen.getByTestId('retro');
    expect(retro.props.accessibilityRole).toBe('alert');
    expect(retro.props.accessibilityLabel).toBe(
      'No era esa La respuesta correcta es la B: Dos. [PRUEBA] Porque sí. Fuente: Fuente X',
    );
    expect(screen.getByText('Fuente: Fuente X')).toBeTruthy();
    expect(estilo(retro).borderColor).toBe(colores.error);
  });

  it('si acertó: «¡Correcto!» sin repetir la correcta; en iOS se anuncia', async () => {
    const anunciar = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    const original = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
    try {
      await montar(true);
    } finally {
      Object.defineProperty(Platform, 'OS', { value: original, configurable: true });
    }
    expect(screen.getByText('¡Correcto!')).toBeTruthy();
    expect(screen.queryByText(/La respuesta correcta/)).toBeNull();
    expect(anunciar).toHaveBeenCalledWith('¡Correcto! [PRUEBA] Porque sí. Fuente: Fuente X');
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
