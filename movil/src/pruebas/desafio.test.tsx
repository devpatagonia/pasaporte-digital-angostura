import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

import Desafio, { MENSAJE_FALLO_GUARDAR, NOTA_RONDA_NUEVA } from '@/app/desafio/[id]';
import { cargarContenido } from '@/datos/cargaContenido';
import * as consultas from '@/datos/consultas';
import { desafioDeEstacion } from '@/datos/consultas';
import {
  crearBaseDePrueba,
  dependenciasDePrueba,
  leerContenidoPrueba,
  type BaseDePrueba,
} from '@/datos/pruebas/utilidades';
import { responderDesafio } from '@/datos/repoDesafios';
import { iniciarSesion } from '@/datos/repoSesion';
import { registrarVisita } from '@/datos/repoVisitas';

const mockBack = jest.fn();
const mockReplace = jest.fn();
let mockPuedeVolver = true;
const mockDatos: { db: unknown; dependencias: unknown; sesion: unknown } = {
  db: null,
  dependencias: null,
  sesion: null,
};
let mockId = 'EST-03';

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
    useLocalSearchParams: () => ({ id: mockId }),
    useRouter: () => ({
      back: mockBack,
      replace: mockReplace,
      canGoBack: () => mockPuedeVolver,
    }),
    Redirect: ({ href }: { href: string }) => <Text testID="redireccion">{href}</Text>,
  };
});
jest.mock('@/datos/expo/ProveedorDatos', () => ({ useDatos: () => mockDatos }));

type FilaRespuesta = { id_opcion: number; es_correcta: number; es_primer_intento: number };

describe('Desafío (HU08, CU-07)', () => {
  let base: BaseDePrueba;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockPuedeVolver = true;
    mockId = 'EST-03';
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

  const visitar = (codigo: string) =>
    registrarVisita(
      base.db,
      { entrada: codigo, metodo: 'manual' },
      mockDatos.dependencias as never,
    );
  const respuestas = () =>
    base.db.consultar<FilaRespuesta>(
      `SELECT r.id_opcion, r.es_correcta, r.es_primer_intento FROM respuesta_desafio r
         JOIN desafio d ON d.id_desafio = r.id_desafio
         JOIN estacion e ON e.id_estacion = d.id_estacion
        WHERE e.codigo = ? ORDER BY r.ocurrido_en`,
      ['EST-03'],
    );
  const comenzar = async (modo: 'explorador' | 'guardaparques' | 'experto' = 'explorador') => {
    await screen.findByText('DESAFÍO · ESTACIÓN 03');
    await fireEvent.press(screen.getByTestId(`quiz-dificultad-${modo}`));
    await fireEvent.press(screen.getByTestId('quiz-cantidad-5'));
    await fireEvent.press(screen.getByTestId('quiz-comenzar'));
  };
  // Con Math.random = 0 la mezcla deja la opción correcta del banco al final; en el desafío oficial
  // (contenido de prueba) la correcta es la A.
  const responder = async (bien: boolean) => {
    const opciones = screen.getAllByRole('radio');
    const oficial = screen.queryByText('Desafío de la estación') !== null;
    const correcta = oficial ? 0 : opciones.length - 1;
    const elegida = bien ? correcta : correcta === 0 ? 1 : 0;
    await fireEvent.press(opciones[elegida]);
    await screen.findByTestId('quiz-retroalimentacion');
  };
  const siguiente = async () => {
    await fireEvent.press(screen.getByRole('button', { name: 'Continuar' }));
    await fireEvent.press(screen.getByTestId('quiz-siguiente'));
  };
  const estadoEst03 = async () =>
    (await consultas.estadoEstaciones(base.db, mockDatos.sesion as never)).find(
      (e) => e.codigo === 'EST-03',
    )?.estado;

  beforeEach(() => {
    jest.spyOn(Math, 'random').mockReturnValue(0);
  });

  it('abre la configuración de la ronda: modos, cantidades 5–20 y la nota de cómo completar la estación', async () => {
    await visitar('EST-03');
    await render(<Desafio />);
    expect(await screen.findByText('DESAFÍO · ESTACIÓN 03')).toBeTruthy();
    expect(screen.getByText(NOTA_RONDA_NUEVA)).toBeTruthy();
    for (const modo of ['Explorador', 'Guardaparques', 'Experto']) {
      expect(screen.getByText(modo)).toBeTruthy();
    }
    for (const c of [5, 10, 15, 20]) expect(screen.getByTestId(`quiz-cantidad-${c}`)).toBeTruthy();
    expect(screen.queryByTestId('quiz-alcance')).toBeNull();
  });

  it('superar la ronda sin errores: 3 plumas, «Estación completada» y la estación pasa a completada', async () => {
    await visitar('EST-03');
    await render(<Desafio />);
    await comenzar('explorador');
    expect(screen.getByText('Pregunta 1 de 5')).toBeTruthy();
    expect(screen.getByLabelText('Gotas: 5 de 5')).toBeTruthy();
    for (let n = 1; n <= 5; n += 1) {
      await responder(true);
      await siguiente();
    }
    expect(await screen.findByText('¡Ronda superada!')).toBeTruthy();
    expect(screen.getByText('3 plumas de 3')).toBeTruthy();
    expect(await screen.findByTestId('ronda-completada')).toBeTruthy();
    expect(await estadoEst03()).toBe('completada');
    // El desafío oficial se guardó una vez como primer intento (RN05).
    expect((await respuestas()).map((f) => f.es_primer_intento)).toEqual([1]);
  });

  it('responder el desafío oficial ya no completa la estación: hay que superar la ronda', async () => {
    await visitar('EST-03');
    await render(<Desafio />);
    await comenzar();
    await responder(true);
    expect(await respuestas()).toHaveLength(1);
    expect(await estadoEst03()).toBe('visitada');
  });

  it('sin gotas (Experto): la ronda termina sin completar; se puede seguir como práctica', async () => {
    await visitar('EST-03');
    await render(<Desafio />);
    await comenzar('experto');
    expect(screen.getByLabelText('Gotas: 2 de 2')).toBeTruthy();
    await responder(false);
    expect(within(screen.getByTestId('ronda-efecto')).getByText('Perdiste una gota.')).toBeTruthy();
    await siguiente();
    await responder(false);
    expect(screen.getByText('Perdiste tu última gota.')).toBeTruthy();
    await siguiente();
    expect(await screen.findByText('Te quedaste sin gotas')).toBeTruthy();
    expect(screen.getByTestId('ronda-aprendido')).toBeTruthy();
    expect(await estadoEst03()).toBe('visitada');

    await fireEvent.press(screen.getByTestId('ronda-seguir-practica'));
    expect(screen.getByText('Práctica: sin gotas ni plumas')).toBeTruthy();
  });

  it('CP-07: mal y luego bien → retroalimentación en ambos; solo el primer intento cuenta', async () => {
    await visitar('EST-03');
    await render(<Desafio />);
    await comenzar('experto');
    await responder(false);
    let hoja = screen.getByTestId('quiz-retroalimentacion');
    expect(within(hoja).getByText('No es la correcta')).toBeTruthy();
    expect(within(hoja).getByText('[PRUEBA] Explicación de la respuesta correcta.')).toBeTruthy();
    await siguiente();
    await responder(false);
    await siguiente();
    await screen.findByText('Te quedaste sin gotas');

    await fireEvent.press(screen.getByTestId('ronda-jugar-otra-vez'));
    await responder(true);
    hoja = screen.getByTestId('quiz-retroalimentacion');
    expect(within(hoja).getByText('¡Correcto!')).toBeTruthy();
    expect(within(hoja).getByText('[PRUEBA] Explicación de la respuesta correcta.')).toBeTruthy();
    const filas = await respuestas();
    expect(filas.map((f) => [f.es_correcta, f.es_primer_intento])).toEqual([
      [0, 1],
      [1, 0],
    ]);
  });

  it('muestra la insignia nueva ganada con la respuesta al desafío oficial («Mente curiosa»)', async () => {
    for (const codigo of ['EST-01', 'EST-02', 'EST-04', 'EST-03']) await visitar(codigo);
    for (const codigo of ['EST-01', 'EST-02', 'EST-04']) {
      const d = await desafioDeEstacion(base.db, mockDatos.sesion as never, codigo);
      await responderDesafio(
        base.db,
        { id_desafio: d!.id_desafio, id_opcion: d!.opciones[0].id_opcion },
        mockDatos.dependencias as never,
      );
    }
    await render(<Desafio />);
    await comenzar();
    await responder(true);
    const aviso = await screen.findByTestId('desafio-insignias');
    expect(within(aviso).getByText('Nueva insignia: Mente curiosa')).toBeTruthy();
  });

  it('«Volver a la estación» vuelve atrás; si se entró directo, reemplaza por la estación', async () => {
    await visitar('EST-03');
    await render(<Desafio />);
    await screen.findByText('DESAFÍO · ESTACIÓN 03');
    await fireEvent.press(screen.getByRole('button', { name: 'Volver a la estación' }));
    expect(mockBack).toHaveBeenCalledTimes(1);
    mockPuedeVolver = false;
    await fireEvent.press(screen.getByRole('button', { name: 'Volver a la estación' }));
    expect(mockReplace).toHaveBeenCalledWith('/estacion/EST-03');
  });

  it('si no se puede guardar la respuesta al desafío oficial, avisa y deja responder de nuevo', async () => {
    await visitar('EST-03');
    await render(<Desafio />);
    await comenzar();
    base.fallo.patron = /INSERT INTO respuesta_desafio/;
    await fireEvent.press(screen.getAllByRole('radio')[1]);
    expect(await screen.findByText(MENSAJE_FALLO_GUARDAR)).toBeTruthy();
    expect(screen.queryByTestId('quiz-retroalimentacion')).toBeNull();
    expect(await respuestas()).toHaveLength(0);

    base.fallo.patron = null;
    await waitFor(async () => {
      await fireEvent.press(screen.getAllByRole('radio')[1]);
      expect(screen.getByText('No es la correcta')).toBeTruthy();
    });
    expect(await respuestas()).toHaveLength(1);
  });

  it('estación sin desafío (EST-08), sin visitar o inexistente: mensaje y botón para volver', async () => {
    await visitar('EST-08');
    mockId = 'EST-08';
    const primera = await render(<Desafio />);
    expect(await screen.findByText('Esta estación no tiene un desafío disponible.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Volver a la estación' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
    await primera.unmount();

    mockId = 'EST-05'; // existe pero no se ha visitado (RN02)
    const segunda = await render(<Desafio />);
    expect(await screen.findByText('Visita esta estación para responder su desafío.')).toBeTruthy();
    expect(screen.queryByText('Esta estación no tiene un desafío disponible.')).toBeNull();
    await segunda.unmount();

    mockId = 'EST-99'; // no existe
    await render(<Desafio />);
    expect(await screen.findByText('Esta estación no tiene un desafío disponible.')).toBeTruthy();
  });

  it('si falla la lectura muestra el error y permite reintentar', async () => {
    await visitar('EST-03');
    const espia = jest
      .spyOn(consultas, 'desafioDeEstacion')
      .mockRejectedValueOnce(new Error('SQLite'));
    await render(<Desafio />);
    expect(await screen.findByText('No pudimos abrir el desafío. Intenta de nuevo.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Volver a la estación' })).toBeTruthy();
    espia.mockRestore();
    await fireEvent.press(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('DESAFÍO · ESTACIÓN 03')).toBeTruthy();
  });

  it('muestra «Abriendo el desafío…» mientras carga', async () => {
    jest.spyOn(consultas, 'desafioDeEstacion').mockReturnValue(new Promise(() => undefined));
    await render(<Desafio />);
    expect(screen.getByText('Abriendo el desafío…')).toBeTruthy();
  });

  it('sin sesión redirige a Bienvenida', async () => {
    Object.assign(mockDatos, { sesion: null });
    await render(<Desafio />);
    expect(screen.getByTestId('redireccion').props.children).toBe('/bienvenida');
  });
});
