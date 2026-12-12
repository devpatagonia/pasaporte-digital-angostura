// Quiz de práctica (ampliación del 12/12/2026): pantalla /quiz contra SQLite real (estaciones de la sesión)
// y un banco de prueba (el cargador del banco empaquetado se reemplaza: no se usa el JSON real).
import { fireEvent, render, screen, within } from '@testing-library/react-native';

import Quiz from '@/app/quiz';
import { cargarContenido } from '@/datos/cargaContenido';
import {
  crearBaseDePrueba,
  dependenciasDePrueba,
  leerContenidoPrueba,
  type BaseDePrueba,
} from '@/datos/pruebas/utilidades';
import { iniciarSesion } from '@/datos/repoSesion';
import { validarBanco, type Dificultad, type PreguntaBanco } from '@/dominio/quiz';
import { MENSAJE_BANCO_INVALIDO } from '@/quiz/configuracion';
import { preguntasVistas, reiniciarHistorialQuiz } from '@/quiz/historial';

const mockBack = jest.fn();
const mockReplace = jest.fn();
let mockPuedeVolver = true;
const mockDatos: { db: unknown; dependencias: unknown; sesion: unknown } = {
  db: null,
  dependencias: null,
  sesion: null,
};
const mockCargarBanco = jest.fn();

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
      canGoBack: () => mockPuedeVolver,
    }),
    Redirect: ({ href }: { href: string }) => <Text testID="redireccion">{href}</Text>,
  };
});
jest.mock('@/datos/expo/ProveedorDatos', () => ({ useDatos: () => mockDatos }));
jest.mock('@/quiz/bancoEmpaquetado', () => ({
  cargarBancoQuiz: (codigos?: readonly string[]) => mockCargarBanco(codigos),
}));

// Banco de prueba: Fácil → EST-01: 12, EST-02: 7, EST-03: 3 (22 en total); Medio y Difícil → 20 en EST-01.
const REPARTO: [Dificultad, string, number][] = [
  ['facil', 'EST-01', 12],
  ['facil', 'EST-02', 7],
  ['facil', 'EST-03', 3],
  ['medio', 'EST-01', 20],
  ['dificil', 'EST-01', 20],
];

function bancoDePrueba() {
  const preguntas: PreguntaBanco[] = [];
  for (const [dificultad, estacion, cuantas] of REPARTO) {
    for (let i = 0; i < cuantas; i += 1) {
      const codigo = `PRG-${String(preguntas.length + 1).padStart(3, '0')}`;
      preguntas.push({
        codigo,
        estacion,
        dificultad,
        enunciado: `[PRUEBA] Enunciado ${codigo}`,
        opciones: [
          { texto: `Correcta ${codigo}`, es_correcta: true },
          { texto: `Distractor uno ${codigo}`, es_correcta: false },
          { texto: `Distractor dos ${codigo}`, es_correcta: false },
        ],
        retroalimentacion: `[PRUEBA] Explicación ${codigo}`,
        fuente: 'Fuente de prueba',
      });
    }
  }
  return { version: 1, preguntas };
}

describe('Quiz de práctica', () => {
  let base: BaseDePrueba;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockPuedeVolver = true;
    reiniciarHistorialQuiz();
    mockCargarBanco.mockImplementation((codigos?: readonly string[]) =>
      validarBanco(bancoDePrueba(), codigos),
    );
    base = await crearBaseDePrueba();
    const deps = dependenciasDePrueba();
    await cargarContenido(base.db, leerContenidoPrueba(), deps);
    const { sesion } = await iniciarSesion(base.db, deps);
    Object.assign(mockDatos, { db: base.db, dependencias: deps, sesion });
  });
  afterEach(() => base.limpiar());

  async function montar() {
    await render(<Quiz />);
    await screen.findByTestId('quiz-alcance');
  }

  const radio = (grupo: string, nombre: RegExp) =>
    within(screen.getByTestId(grupo)).getByRole('radio', { name: nombre });
  const elegir = async (grupo: string, nombre: RegExp) => {
    await fireEvent.press(radio(grupo, nombre));
  };
  const deshabilitada = (grupo: string, nombre: RegExp) =>
    radio(grupo, nombre).props.accessibilityState?.disabled === true;
  const elegida = (grupo: string) =>
    within(screen.getByTestId(grupo))
      .getAllByRole('radio')
      .filter((r) => r.props.accessibilityState?.selected)
      .map((r) => String(r.props.accessibilityLabel));
  const opcionesQuiz = () =>
    within(screen.getByTestId('quiz-opciones')).getAllByRole('radio', {
      includeHiddenElements: true,
    });
  const enunciado = () =>
    screen.getByText(/^\[PRUEBA\] Enunciado PRG-\d{3}$/).props.children as string;

  /** Responde la pregunta en pantalla: bien (la «Correcta …») o mal (un distractor). */
  async function responder(bien: boolean) {
    const objetivo = opcionesQuiz().find((o) =>
      String(o.props.accessibilityLabel).includes(bien ? 'Correcta PRG' : 'Distractor uno'),
    );
    await fireEvent.press(objetivo!);
    await screen.findByTestId('quiz-retroalimentacion');
  }

  async function comenzar() {
    await fireEvent.press(screen.getByTestId('quiz-comenzar'));
    await screen.findByTestId('quiz-opciones');
  }

  /** Juega el quiz entero respondiendo bien y devuelve los enunciados vistos. */
  async function jugarTodo(total: number): Promise<string[]> {
    const vistos: string[] = [];
    for (let i = 1; i <= total; i += 1) {
      expect(screen.getByText(`Pregunta ${i} de ${total}`)).toBeTruthy();
      vistos.push(enunciado());
      await responder(true);
      await fireEvent.press(screen.getByTestId('quiz-siguiente'));
    }
    await screen.findByTestId('quiz-resultado');
    return vistos;
  }

  it('sin sesión redirige a Bienvenida', async () => {
    mockDatos.sesion = null;
    await render(<Quiz />);
    expect(screen.getByTestId('redireccion').props.children).toBe('/bienvenida');
  });

  it('Configurar: «Todo el recorrido» y las 8 estaciones de la versión, con número, nombre y cuántas preguntas hay', async () => {
    await montar();
    const alcances = within(screen.getByTestId('quiz-alcance'))
      .getAllByRole('radio')
      .map((r) => String(r.props.accessibilityLabel));
    expect(alcances).toHaveLength(9);
    expect(alcances[0]).toBe('Todo el recorrido, 22 preguntas');
    expect(alcances[1]).toMatch(/^Estación 1 · .+, 12 preguntas$/);
    expect(alcances[2]).toMatch(/^Estación 2 · .+, 7 preguntas$/);
    expect(alcances[4]).toMatch(/^Estación 4 · .+, Sin preguntas en esta dificultad$/);
    // Valores iniciales: todo el recorrido, Fácil, 10.
    expect(elegida('quiz-alcance')).toEqual(['Todo el recorrido, 22 preguntas']);
    expect(elegida('quiz-dificultad')).toEqual(['Fácil']);
    expect(elegida('quiz-cantidad')).toEqual(['10']);
    expect(screen.getByText('Hay 22 preguntas para esta elección.')).toBeTruthy();
    expect([/^5$/, /^10$/, /^15$/, /^20$/].some((n) => deshabilitada('quiz-cantidad', n))).toBe(
      false,
    );
    expect(
      screen.getByText('Es solo práctica: no cambia tus sellos ni tus insignias.'),
    ).toBeTruthy();
  });

  it('las cantidades que superan las disponibles quedan deshabilitadas y la elegida se ajusta a la mayor que alcanza', async () => {
    await montar();
    await elegir('quiz-cantidad', /^20$/);
    expect(elegida('quiz-cantidad')).toEqual(['20']);

    // Estación 1 en Fácil: 12 preguntas → 15 y 20 deshabilitadas; 20 se ajusta a 10.
    await elegir('quiz-alcance', /^Estación 1 ·/);
    expect(screen.getByText('Hay 12 preguntas para esta elección.')).toBeTruthy();
    expect(deshabilitada('quiz-cantidad', /^15, no disponible$/)).toBe(true);
    expect(deshabilitada('quiz-cantidad', /^20, no disponible$/)).toBe(true);
    expect(deshabilitada('quiz-cantidad', /^10$/)).toBe(false);
    expect(elegida('quiz-cantidad')).toEqual(['10']);

    // Estación 2: 7 preguntas → solo 5.
    await elegir('quiz-alcance', /^Estación 2 ·/);
    expect(screen.getByText('Hay 7 preguntas para esta elección.')).toBeTruthy();
    expect(elegida('quiz-cantidad')).toEqual(['5']);
    expect(deshabilitada('quiz-cantidad', /^10, no disponible$/)).toBe(true);

    // Tocar una deshabilitada no cambia nada.
    await fireEvent.press(radio('quiz-cantidad', /^15, no disponible$/));
    expect(elegida('quiz-cantidad')).toEqual(['5']);

    // Cambiar la dificultad también ajusta: Estación 1 en Medio tiene 20 → todas habilitadas.
    await elegir('quiz-alcance', /^Estación 1 ·/);
    await elegir('quiz-dificultad', /^Medio$/);
    expect(screen.getByText('Hay 20 preguntas para esta elección.')).toBeTruthy();
    expect(deshabilitada('quiz-cantidad', /^20$/)).toBe(false);
  });

  it('con menos de 5 preguntas lo explica y «Comenzar» queda deshabilitado con el motivo', async () => {
    await montar();
    await elegir('quiz-alcance', /^Estación 3 ·/);
    expect(screen.getByText('Hay 3 preguntas para esta elección.')).toBeTruthy();
    expect(
      screen.getByText(
        'Se necesitan al menos 5 para jugar. Elige otra estación u otra dificultad.',
      ),
    ).toBeTruthy();
    const comenzarBoton = screen.getByTestId('quiz-comenzar');
    expect(comenzarBoton.props.accessibilityState).toEqual(
      expect.objectContaining({ disabled: true }),
    );
    expect(comenzarBoton.props.accessibilityHint).toMatch(/al menos 5/);
    await fireEvent.press(comenzarBoton);
    expect(screen.queryByTestId('quiz-opciones')).toBeNull();

    await elegir('quiz-alcance', /^Estación 4 ·/);
    expect(screen.getByText('No hay preguntas para esta elección.')).toBeTruthy();
  });

  it('juego: una respuesta por pregunta, retroalimentación con ícono y texto, la correcta marcada y «Siguiente» / «Ver resultado»', async () => {
    const contar = async () =>
      Promise.all(
        ['respuesta_desafio', 'evento', 'visita_estacion'].map(
          async (t) => (await base.db.primero<{ n: number }>(`SELECT COUNT(*) AS n FROM ${t}`))!.n,
        ),
      );
    const antes = await contar();

    await montar();
    await elegir('quiz-alcance', /^Estación 2 ·/);
    await comenzar();
    expect(screen.getByText('Pregunta 1 de 5')).toBeTruthy();
    expect(screen.getByTestId('quiz-barra').props.accessibilityValue).toEqual(
      expect.objectContaining({ now: 1, max: 5, text: 'Pregunta 1 de 5' }),
    );
    expect(opcionesQuiz()).toHaveLength(3);
    expect(screen.queryByTestId('quiz-siguiente')).toBeNull();

    // Responde mal: todas se bloquean; la elegida dice «Tu respuesta» y la correcta «Correcta».
    await responder(false);
    for (const opcion of opcionesQuiz()) {
      expect(opcion.props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
    }
    const etiquetas = opcionesQuiz().map((o) => String(o.props.accessibilityLabel));
    expect(etiquetas.find((e) => e.includes('Distractor uno'))).toMatch(/\. Tu respuesta$/);
    expect(etiquetas.find((e) => e.includes('Correcta PRG'))).toMatch(/\. Correcta$/);
    const retro = screen.getByTestId('quiz-retroalimentacion');
    expect(retro.props.accessibilityRole).toBe('alert');
    expect(retro.props.accessibilityLabel).toMatch(
      /^No es la correcta La respuesta correcta es la [A-C]: /,
    );
    expect(retro.props.accessibilityLabel).toMatch(/Fuente: Fuente de prueba$/);
    expect(within(retro).getByText('No es la correcta')).toBeTruthy();
    expect(within(retro).getByText('Fuente: Fuente de prueba')).toBeTruthy();
    expect(within(retro).getByText(/^\[PRUEBA\] Explicación PRG-/)).toBeTruthy();

    // «Continuar» cierra la hoja; lo respondido sigue marcado y «Ver la explicación» la reabre.
    await fireEvent.press(screen.getByRole('button', { name: 'Continuar' }));
    expect(screen.queryByTestId('quiz-retroalimentacion')).toBeNull();
    expect(
      opcionesQuiz()
        .map((o) => String(o.props.accessibilityLabel))
        .find((e) => e.includes('Distractor uno')),
    ).toMatch(/\. Tu respuesta$/);
    await fireEvent.press(screen.getByRole('button', { name: 'Ver la explicación' }));
    expect(screen.getByTestId('quiz-retroalimentacion')).toBeTruthy();

    // Un segundo toque no cambia la respuesta.
    const correcta = opcionesQuiz().find((o) =>
      String(o.props.accessibilityLabel).includes('Correcta PRG'),
    );
    await fireEvent.press(correcta!);
    expect(
      within(screen.getByTestId('quiz-retroalimentacion')).getByText('No es la correcta'),
    ).toBeTruthy();

    expect(screen.getByTestId('quiz-siguiente').props.accessibilityLabel).toBe(
      'Siguiente pregunta',
    );
    await fireEvent.press(screen.getByTestId('quiz-siguiente'));
    expect(screen.getByText('Pregunta 2 de 5')).toBeTruthy();

    // Responde bien las siguientes.
    for (let i = 2; i <= 5; i += 1) {
      await responder(true);
      expect(
        within(screen.getByTestId('quiz-retroalimentacion')).getByText('¡Correcto!'),
      ).toBeTruthy();
      expect(screen.getByTestId('quiz-siguiente').props.accessibilityLabel).toBe(
        i === 5 ? 'Ver resultado' : 'Siguiente pregunta',
      );
      await fireEvent.press(screen.getByTestId('quiz-siguiente'));
    }

    // Resultado: puntaje destacado y mensaje sin rankings.
    const puntaje = await screen.findByTestId('quiz-puntaje');
    expect(within(puntaje).getByText('4 de 5 correctas')).toBeTruthy();
    expect(puntaje.props.accessibilityLabel).toBe(
      'Resultado: 4 de 5 correctas. ¡Muy bien! Aprendiste mucho en el recorrido.',
    );
    expect(screen.getByText(/^Estación 2 · .+ · Fácil$/)).toBeTruthy();
    // Las 5 preguntas quedan en el historial en memoria.
    expect(preguntasVistas()).toHaveLength(5);

    // No escribe nada en SQLite: ni respuestas, ni visitas, ni eventos.
    expect(await contar()).toEqual(antes);
  });

  it('entre preguntas la pantalla sigue montada (no se vuelve a montar el área segura) y vuelve arriba', async () => {
    const { ScrollView } = jest.requireActual('react-native');
    const subir = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
    await montar();
    await comenzar();
    const pantalla = screen.getByTestId('pantalla-desplazable');
    await responder(true);
    subir.mockClear();
    await fireEvent.press(screen.getByTestId('quiz-siguiente'));
    expect(screen.getByText('Pregunta 2 de 10')).toBeTruthy();
    expect(screen.getByTestId('pantalla-desplazable')).toBe(pantalla);
    expect(subir).toHaveBeenCalledWith({ y: 0, animated: false });
    subir.mockRestore();
  });

  it('«Jugar otra vez» usa la misma configuración y no repite preguntas cuando hay suficientes', async () => {
    await montar();
    await elegir('quiz-dificultad', /^Medio$/);
    await elegir('quiz-cantidad', /^10$/);
    await comenzar();
    const primera = await jugarTodo(10);
    expect(new Set(primera).size).toBe(10);

    await fireEvent.press(screen.getByTestId('quiz-jugar-otra-vez'));
    await screen.findByTestId('quiz-opciones');
    const segunda = await jugarTodo(10);
    expect(new Set(segunda).size).toBe(10);
    expect(segunda.filter((e) => primera.includes(e))).toEqual([]);
    expect(screen.getByText('10 de 10 correctas')).toBeTruthy();
    expect(screen.getByText('¡Perfecto! Respondiste todo bien.')).toBeTruthy();
  });

  it('«Cambiar opciones» vuelve a Configurar con lo elegido; «Volver al pasaporte» sale', async () => {
    await montar();
    await elegir('quiz-alcance', /^Estación 2 ·/);
    await comenzar();
    for (let i = 0; i < 5; i += 1) {
      await responder(false);
      await fireEvent.press(screen.getByTestId('quiz-siguiente'));
    }
    expect(await screen.findByText('0 de 5 correctas')).toBeTruthy();
    expect(screen.getByText('Sigue practicando: cada intento te ayuda a aprender.')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('quiz-cambiar-opciones'));
    await screen.findByTestId('quiz-alcance');
    expect(elegida('quiz-alcance')[0]).toMatch(/^Estación 2 ·/);

    await fireEvent.press(screen.getByRole('button', { name: 'Salir del quiz' }));
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  it('sin historial de navegación, salir lleva al Pasaporte', async () => {
    mockPuedeVolver = false;
    await montar();
    await fireEvent.press(screen.getByRole('button', { name: 'Salir del quiz' }));
    expect(mockReplace).toHaveBeenCalledWith('/pasaporte');
  });

  it('valida el banco con las estaciones de la versión de la sesión', async () => {
    await montar();
    const codigos = mockCargarBanco.mock.calls[0][0] as string[];
    expect(codigos).toHaveLength(8);
    expect(codigos[0]).toBe('EST-01');
  });

  it('banco inválido o vacío: mensaje claro y salida, sin romperse', async () => {
    mockCargarBanco.mockImplementation(() => validarBanco({ version: 1, preguntas: [] }));
    await render(<Quiz />);
    expect(await screen.findByText(MENSAJE_BANCO_INVALIDO)).toBeTruthy();
    expect(screen.queryByTestId('quiz-comenzar')).toBeNull();
    await fireEvent.press(screen.getByTestId('quiz-error-volver'));
    expect(mockBack).toHaveBeenCalledTimes(1);
  });
});
