import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

import Desafio from '@/app/desafio/[id]';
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
  const elegirYConfirmar = async (letra: string) => {
    await fireEvent.press(screen.getByRole('radio', { name: new RegExp(`^Opción ${letra}:`) }));
    await fireEvent.press(screen.getByTestId('desafio-confirmar'));
    await screen.findByTestId('desafio-resultado');
  };

  it('muestra «DESAFÍO · ESTACIÓN 03», la pregunta y las opciones del contenido; «Confirmar» deshabilitado', async () => {
    await visitar('EST-03');
    await render(<Desafio />);
    expect(await screen.findByText('DESAFÍO · ESTACIÓN 03')).toBeTruthy();
    expect(screen.getByText('[PRUEBA] Pregunta de la estación 3')).toBeTruthy();
    expect(screen.getByText('Fauna local')).toBeTruthy();
    expect(screen.getAllByRole('radio')).toHaveLength(3);
    expect(screen.getByTestId('desafio-confirmar').props.accessibilityState).toMatchObject({
      disabled: true,
    });
    expect(screen.queryByTestId('desafio-practica')).toBeNull();
  });

  it('CP-07: mal y luego bien → retroalimentación en ambos; solo el primer intento cuenta', async () => {
    await visitar('EST-03');
    await render(<Desafio />);
    await screen.findByText('DESAFÍO · ESTACIÓN 03');

    // Primer intento: B (incorrecta).
    await elegirYConfirmar('B');
    let resultado = screen.getByTestId('desafio-resultado');
    expect(within(resultado).getByText('No es la correcta')).toBeTruthy();
    expect(within(resultado).getByText(/La respuesta correcta es la A/)).toBeTruthy();
    expect(
      within(resultado).getByText('[PRUEBA] Explicación de la respuesta correcta.'),
    ).toBeTruthy();
    expect(screen.getByRole('radio', { name: /^Opción B:.*Tu respuesta$/ })).toBeTruthy();
    expect(screen.getByRole('radio', { name: /^Opción A:.*Correcta$/ })).toBeTruthy();
    // Nunca bloquea el avance: «Volver a la estación» al pie (además del botón del encabezado).
    expect(screen.getAllByRole('button', { name: 'Volver a la estación' })).toHaveLength(2);
    expect(screen.queryByTestId('desafio-confirmar')).toBeNull();
    // La respuesta ya quedó guardada al confirmar, antes de cerrar la hoja (la hoja es solo presentación).
    expect(await respuestas()).toHaveLength(1);

    // «Continuar» cierra la hoja: lo respondido sigue marcado y la explicación se puede volver a abrir.
    await fireEvent.press(screen.getByRole('button', { name: 'Continuar' }));
    expect(screen.queryByTestId('desafio-resultado')).toBeNull();
    expect(screen.getByRole('radio', { name: /^Opción B:.*Tu respuesta$/ })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Ver la explicación' }));
    expect(
      within(screen.getByTestId('desafio-resultado')).getByText('No es la correcta'),
    ).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Continuar' }));

    // Práctica: «Intentar de nuevo» limpia la elección y avisa que solo cuenta el primer intento.
    await fireEvent.press(screen.getByRole('button', { name: 'Intentar de nuevo' }));
    expect(screen.queryByTestId('desafio-resultado')).toBeNull();
    expect(screen.getByText('Práctica: solo cuenta tu primer intento')).toBeTruthy();
    expect(screen.getByTestId('desafio-confirmar').props.accessibilityState).toMatchObject({
      disabled: true,
    });

    // Segundo intento: A (correcta).
    await elegirYConfirmar('A');
    resultado = screen.getByTestId('desafio-resultado');
    expect(within(resultado).getByText('¡Correcto!')).toBeTruthy();
    expect(
      within(resultado).getByText('[PRUEBA] Explicación de la respuesta correcta.'),
    ).toBeTruthy();

    // Ambos intentos guardados; solo el primero marcado es_primer_intento (RN05).
    const filas = await respuestas();
    expect(filas.map((f) => [f.es_correcta, f.es_primer_intento])).toEqual([
      [0, 1],
      [1, 0],
    ]);
  });

  it('ya respondido: abre en modo práctica con el aviso y el reintento se guarda como práctica', async () => {
    await visitar('EST-03');
    const desafio = await desafioDeEstacion(base.db, mockDatos.sesion as never, 'EST-03');
    await responderDesafio(
      base.db,
      { id_desafio: desafio!.id_desafio, id_opcion: desafio!.opciones[0].id_opcion },
      mockDatos.dependencias as never,
    );
    await render(<Desafio />);
    expect(await screen.findByText('Práctica: solo cuenta tu primer intento')).toBeTruthy();
    await elegirYConfirmar('C');
    expect(screen.getByText('No es la correcta')).toBeTruthy();
    const filas = await respuestas();
    expect(filas.map((f) => f.es_primer_intento)).toEqual([1, 0]);
  });

  it('muestra la insignia nueva ganada con la respuesta («Mente curiosa», 4 desafíos)', async () => {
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
    await screen.findByText('DESAFÍO · ESTACIÓN 03');
    await elegirYConfirmar('A');
    const aviso = await screen.findByTestId('desafio-insignias');
    expect(within(aviso).getByText('Nueva insignia: Mente curiosa')).toBeTruthy();
  });

  it('«Volver a la estación» vuelve atrás; si se entró directo, reemplaza por la estación', async () => {
    await visitar('EST-03');
    await render(<Desafio />);
    await screen.findByText('DESAFÍO · ESTACIÓN 03');
    await fireEvent.press(screen.getByRole('button', { name: 'Volver a la estación' }));
    expect(mockBack).toHaveBeenCalledTimes(1);

    mockPuedeVolver = false;
    await fireEvent.press(screen.getByRole('button', { name: 'Volver a la estación' }));
    expect(mockReplace).toHaveBeenCalledWith('/estacion/EST-03');
  });

  it('si no se puede guardar, avisa y deja intentar de nuevo sin perder la elección', async () => {
    await visitar('EST-03');
    await render(<Desafio />);
    await screen.findByText('DESAFÍO · ESTACIÓN 03');
    base.fallo.patron = /INSERT INTO respuesta_desafio/;
    await fireEvent.press(screen.getByRole('radio', { name: /^Opción B:/ }));
    await fireEvent.press(screen.getByTestId('desafio-confirmar'));
    expect(
      await screen.findByText('No pudimos guardar tu respuesta. Intenta de nuevo.'),
    ).toBeTruthy();
    expect(screen.queryByTestId('desafio-resultado')).toBeNull();
    expect(await respuestas()).toHaveLength(0);

    base.fallo.patron = null;
    await waitFor(() =>
      expect(screen.getByTestId('desafio-confirmar').props.accessibilityState).toMatchObject({
        disabled: false,
      }),
    );
    await fireEvent.press(screen.getByTestId('desafio-confirmar'));
    expect(await screen.findByText('No es la correcta')).toBeTruthy();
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
