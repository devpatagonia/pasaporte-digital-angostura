import { StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

import Mapa from '@/app/(tabs)/mapa';
import type { EstadoEstacion, EstadoRecorrido } from '@/datos/consultas';
import { anchoMaximoPlano, espaciado, hexagono, proporcionHexagono } from '@/tema';
import { proporcionIlustracion } from '@/ui/Ilustracion';
import contenido from '../../../contenido/contenido_prueba.json';

const mockPush = jest.fn();
const mockUseDatos = jest.fn();
const mockEstadoRecorrido = jest.fn();
// Último callback entregado a useFocusEffect: permite simular que la pestaña vuelve a ganar foco.
let mockEnfocar: (() => void) | null = null;

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View };
});
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native');
  const { useEffect } = jest.requireActual('react');
  return {
    useRouter: () => ({ push: mockPush }),
    Redirect: ({ href }: { href: string }) => <Text testID="redireccion">{href}</Text>,
    // Como en Expo Router: corre al enfocar (aquí, al montar) y su limpieza al perder el foco.
    useFocusEffect: (efecto: () => void | (() => void)) => {
      mockEnfocar = () => {
        efecto();
      };
      useEffect(() => efecto(), [efecto]);
    },
  };
});
jest.mock('@/datos/expo/ProveedorDatos', () => ({ useDatos: () => mockUseDatos() }));
jest.mock('@/datos/consultas', () => ({
  estadoRecorrido: (...args: unknown[]) => mockEstadoRecorrido(...args),
}));

const db = { id: 'db' };
const sesion = { uuid_sesion: 'u-1', id_version: 1, consentimiento: 'no' };

/**
 * EstadoRecorrido armado con las 8 estaciones reales de contenido_prueba.json (nombres, orden y
 * pos_x/pos_y), igual que lo entrega `estadoRecorrido`: ordenadas por `orden`, `siguiente` = pendiente de
 * menor orden y `conteo` con visitadas (incluye completadas) y total.
 */
function recorrido(
  estados: Partial<Record<string, 'visitada' | 'completada'>>,
  cuantas = contenido.estaciones.length,
): EstadoRecorrido {
  const estaciones: EstadoEstacion[] = contenido.estaciones.slice(0, cuantas).map((e) => {
    const estado = estados[e.codigo] ?? 'pendiente';
    return {
      id_estacion: e.orden,
      codigo: e.codigo,
      nombre: e.nombre,
      tema: e.tema,
      orden: e.orden,
      autoguiada: e.autoguiada,
      pos_x: e.pos_x,
      pos_y: e.pos_y,
      tiene_desafio: e.desafio !== null,
      visitada: estado !== 'pendiente',
      completada: estado === 'completada',
      estado,
    };
  });
  return {
    estaciones,
    siguiente: estaciones.find((e) => e.estado === 'pendiente') ?? null,
    conteo: {
      visitadas: estaciones.filter((e) => e.estado !== 'pendiente').length,
      total: estaciones.length,
    },
  };
}

async function montar(datos: EstadoRecorrido) {
  mockEstadoRecorrido.mockResolvedValue(datos);
  await render(<Mapa />);
  await screen.findByTestId('mapa-plano');
}

const estilo = (el: { props: Record<string, unknown> }) =>
  StyleSheet.flatten(el.props.style as never) as Record<string, unknown>;
const etiquetas = (contenedor: string) =>
  within(screen.getByTestId(contenedor))
    .getAllByRole('button')
    .map((b) => String(b.props.accessibilityLabel));

beforeEach(() => {
  jest.clearAllMocks();
  mockEnfocar = null;
  mockUseDatos.mockReturnValue({ db, sesion });
});

describe('Mapa (HU03)', () => {
  it('sin sesión redirige a Bienvenida y no consulta', async () => {
    mockUseDatos.mockReturnValue({ db, sesion: null });
    await render(<Mapa />);
    expect(screen.getByTestId('redireccion').props.children).toBe('/bienvenida');
    expect(mockEstadoRecorrido).not.toHaveBeenCalled();
  });

  it('consulta el recorrido con la base y la sesión del proveedor', async () => {
    await montar(recorrido({}));
    expect(mockEstadoRecorrido).toHaveBeenCalledWith(db, sesion);
  });

  it('CP-05: con 2 sellos muestra «2 de 8 sellos», 2 con sello y 6 sin sello distinguibles por texto', async () => {
    // EST-01 visitada y EST-03 completada: ambas tienen sello. Las otras 6 son las «pendientes» del CP-05
    // (sin sello): 1 «Siguiente» (la de menor orden, EST-02) + 5 «Pendiente».
    await montar(recorrido({ 'EST-01': 'visitada', 'EST-03': 'completada' }));
    expect(screen.getByText('2 de 8 sellos')).toBeTruthy();

    // Plano: cada sello se anuncia con número, nombre y estado en texto.
    const plano = etiquetas('mapa-plano');
    expect(plano).toHaveLength(8);
    const conSello = plano.filter((l) => l.endsWith(', Sello obtenido'));
    const siguientes = plano.filter((l) => l.endsWith(', Siguiente'));
    const pendientes = plano.filter((l) => l.endsWith(', Pendiente'));
    expect(conSello).toEqual([
      'Estación 1, Ciclo de la vida, Sello obtenido',
      'Estación 3, Fauna local, Sello obtenido',
    ]);
    expect(siguientes).toEqual(['Estación 2, Flora local, Siguiente']);
    expect(pendientes).toHaveLength(5);
    expect(siguientes.length + pendientes.length).toBe(6); // las 6 sin sello

    // Lista accesible: lo mismo, con el estado como texto visible (chip ícono + texto).
    await fireEvent.press(screen.getByRole('tab', { name: 'Estaciones' }));
    const lista = within(screen.getByTestId('mapa-lista'));
    // EST-03 completada muestra solo «Completada», no «Sello obtenido».
    expect(lista.getAllByText('Sello obtenido')).toHaveLength(1);
    expect(lista.getAllByText('Completada')).toHaveLength(1);
    expect(lista.getAllByText('Siguiente')).toHaveLength(1);
    expect(lista.getAllByText('Pendiente')).toHaveLength(5);
    // Misma información y mismo orden; la lista agrega «Completada» a la estación con desafío respondido
    // (el plano sigue con tres estados).
    expect(etiquetas('mapa-lista')).toEqual(
      plano.map((l) =>
        l.startsWith('Estación 3,')
          ? `${l.replace(/Sello obtenido$/, 'Sello obtenido y completada')}`
          : l,
      ),
    );
    for (const e of contenido.estaciones) {
      expect(lista.getByText(e.nombre)).toBeTruthy();
      // Fila compacta: el número va en el hexágono (sin línea visible «Estación N»); la etiqueta lo dice.
      expect(lista.queryByText(`Estación ${e.orden}`)).toBeNull();
      expect(screen.getByTestId(`fila-${e.codigo}`).props.accessibilityLabel).toMatch(
        new RegExp(`^Estación ${e.orden}, ${e.nombre}, `),
      );
    }
  });

  it('lista: la estación completada muestra solo «★ Completada» (etiqueta «Sello obtenido y completada»); el plano mantiene tres estados', async () => {
    await montar(recorrido({ 'EST-01': 'visitada', 'EST-03': 'completada' }));
    await fireEvent.press(screen.getByRole('tab', { name: 'Estaciones' }));
    const fila3 = screen.getByTestId('fila-EST-03');
    expect(fila3.props.accessibilityLabel).toBe(
      'Estación 3, Fauna local, Sello obtenido y completada',
    );
    // Un solo chip con ícono + texto: «Completada» (sin el de «Sello obtenido»).
    expect(within(fila3).queryByText('Sello obtenido')).toBeNull();
    expect(within(fila3).getByText('Completada')).toBeTruthy();
    // La visitada sin desafío respondido no dice «Completada».
    const fila1 = screen.getByTestId('fila-EST-01');
    expect(fila1.props.accessibilityLabel).toBe('Estación 1, Ciclo de la vida, Sello obtenido');
    expect(within(fila1).queryByText('Completada')).toBeNull();
    // Solo una «Completada» en la lista y ninguna en el plano.
    expect(within(screen.getByTestId('mapa-lista')).getAllByText('Completada')).toHaveLength(1);
    await fireEvent.press(screen.getByRole('tab', { name: 'Mapa' }));
    expect(within(screen.getByTestId('mapa-plano')).queryByText('Completada')).toBeNull();
    expect(
      within(screen.getByTestId('mapa-plano')).getByLabelText(
        'Estación 3, Fauna local, Sello obtenido',
      ),
    ).toBeTruthy();
  });

  it('la estación guiada (EST-08) lo dice en el plano y en la lista; las autoguiadas no', async () => {
    await montar(recorrido({}));
    expect(
      within(screen.getByTestId('mapa-plano')).getByLabelText(
        'Estación 8, Tour de la Energía, Estación guiada, Pendiente',
      ),
    ).toBeTruthy();
    await fireEvent.press(screen.getByRole('tab', { name: 'Estaciones' }));
    const fila8 = screen.getByTestId('fila-EST-08');
    expect(fila8.props.accessibilityLabel).toBe(
      'Estación 8, Tour de la Energía, Estación guiada, Pendiente',
    );
    expect(within(fila8).getByText('Estación guiada')).toBeTruthy();
    expect(within(screen.getByTestId('mapa-lista')).getAllByText('Estación guiada')).toHaveLength(
      1,
    );
  });

  it('la leyenda usa los mismos textos que los estados, con forma y texto', async () => {
    await montar(recorrido({}));
    const leyenda = screen.getByTestId('mapa-leyenda');
    expect(leyenda.props.accessibilityLabel).toBe('Leyenda: Sello obtenido, Siguiente, Pendiente');
    for (const texto of ['Sello obtenido', 'Siguiente', 'Pendiente']) {
      expect(within(leyenda).getByText(texto)).toBeTruthy();
    }
  });

  it('con 0 sellos la primera estación es «Siguiente» y el resto «Pendiente»', async () => {
    await montar(recorrido({}));
    expect(screen.getByText('0 de 8 sellos')).toBeTruthy();
    const plano = etiquetas('mapa-plano');
    expect(plano[0]).toBe('Estación 1, Ciclo de la vida, Siguiente');
    expect(plano.slice(1).every((l) => l.endsWith(', Pendiente'))).toBe(true);
    expect(screen.getByText(/seguir con la estación 1, Ciclo de la vida/)).toBeTruthy();
  });

  it('usa el total de estaciones del contenido (no un 8 fijo)', async () => {
    await montar(recorrido({ 'EST-01': 'visitada' }, 7));
    expect(screen.getByText('1 de 7 sellos')).toBeTruthy();
    expect(etiquetas('mapa-plano')).toHaveLength(7);
  });

  it('con todos los sellos no hay «Siguiente» y lo celebra', async () => {
    const todas = Object.fromEntries(
      contenido.estaciones.map((e) => [e.codigo, 'visitada'] as const),
    );
    await montar(recorrido(todas));
    expect(screen.getByText('8 de 8 sellos')).toBeTruthy();
    expect(screen.getByText('¡Tienes todos los sellos del recorrido!')).toBeTruthy();
    expect(etiquetas('mapa-plano').every((l) => l.endsWith(', Sello obtenido'))).toBe(true);
  });

  it('no muestra indicador de red; solo «Funciona sin internet»', async () => {
    await montar(recorrido({}));
    expect(screen.getByText('Funciona sin internet')).toBeTruthy();
    expect(screen.queryByText(/sin conexión|conectado|en línea/i)).toBeNull();
  });
});

describe('Mapa: selector de vistas', () => {
  it('inicia en Mapa y solo monta el contenido de la pestaña seleccionada', async () => {
    await montar(recorrido({}));
    const inclusoOculto = { includeHiddenElements: true };
    expect(screen.getByRole('tab', { name: 'Mapa', selected: true })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Estaciones', selected: false })).toBeTruthy();
    expect(screen.queryByTestId('mapa-lista', inclusoOculto)).toBeNull();
    expect(screen.getByTestId('mapa-leyenda')).toBeTruthy();
    expect(screen.getByTestId('mapa-siguiente')).toBeTruthy();

    await fireEvent.press(screen.getByRole('tab', { name: 'Estaciones' }));
    expect(screen.getByRole('tab', { name: 'Estaciones', selected: true })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Mapa', selected: false })).toBeTruthy();
    expect(screen.getByTestId('mapa-lista')).toBeTruthy();
    expect(screen.queryByTestId('mapa-plano', inclusoOculto)).toBeNull();
    expect(screen.queryByTestId('mapa-leyenda', inclusoOculto)).toBeNull();
    expect(screen.queryByTestId('mapa-siguiente', inclusoOculto)).toBeNull();
  });

  it('al alternar conserva el avance, el orden y los estados del recorrido de la sesión', async () => {
    await montar(recorrido({ 'EST-02': 'visitada', 'EST-03': 'completada' }, 4));
    const plano = etiquetas('mapa-plano');
    await fireEvent.press(screen.getByRole('tab', { name: 'Estaciones' }));
    expect(etiquetas('mapa-lista')).toEqual([
      'Estación 1, Ciclo de la vida, Siguiente',
      'Estación 2, Flora local, Sello obtenido',
      'Estación 3, Fauna local, Sello obtenido y completada',
      'Estación 4, Proyecto hidroeléctrico, Pendiente',
    ]);
    expect(screen.getByText('2 de 4 sellos')).toBeTruthy();
    expect(screen.getByRole('progressbar').props.accessibilityValue.text).toBe('2 de 4 sellos');

    await fireEvent.press(screen.getByRole('tab', { name: 'Mapa' }));
    expect(screen.getByRole('tab', { name: 'Mapa', selected: true })).toBeTruthy();
    expect(screen.queryByTestId('mapa-lista', { includeHiddenElements: true })).toBeNull();
    expect(etiquetas('mapa-plano')).toEqual(plano);
    expect(screen.getByText('2 de 4 sellos')).toBeTruthy();
    expect(mockEstadoRecorrido).toHaveBeenCalledTimes(1);
    expect(mockPush).not.toHaveBeenCalled();
  });
});

describe('Mapa: avance y siguiente estación', () => {
  it('la barra anuncia el mismo avance que el texto con siete estaciones en la versión', async () => {
    await montar(recorrido({ 'EST-01': 'visitada', 'EST-03': 'completada' }, 7));
    const resumen = within(screen.getByTestId('mapa-resumen'));
    expect(resumen.getByText('2 de 7 sellos')).toBeTruthy();
    expect(resumen.getByRole('progressbar').props.accessibilityValue).toEqual({
      min: 0,
      max: 7,
      now: 2,
      text: '2 de 7 sellos',
    });
  });

  it('«Ver estación» y el sello sugerido muestran el mismo aviso y conservan el avance', async () => {
    await montar(recorrido({ 'EST-01': 'visitada', 'EST-02': 'visitada' }));
    const tarjeta = within(screen.getByTestId('mapa-siguiente'));
    expect(tarjeta.getByText(/estación 3, Fauna local/)).toBeTruthy();
    await fireEvent.press(tarjeta.getByRole('button', { name: 'Ver estación' }));
    expect(
      within(screen.getByTestId('aviso-pendiente')).getByText(/Estación 3 · Fauna local/),
    ).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Cerrar mensaje' }));

    await fireEvent.press(
      within(screen.getByTestId('mapa-plano')).getByRole('button', {
        name: 'Estación 3, Fauna local, Siguiente',
      }),
    );
    expect(
      within(screen.getByTestId('aviso-pendiente')).getByText(/Estación 3 · Fauna local/),
    ).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Cerrar mensaje' }));
    expect(mockPush).not.toHaveBeenCalled();
    expect(screen.getByText('2 de 8 sellos')).toBeTruthy();
  });

  it('al conseguir el último sello desaparece la tarjeta y la barra anuncia el total', async () => {
    await montar(recorrido({ 'EST-01': 'visitada' }, 2));
    expect(screen.getByRole('button', { name: 'Ver estación' })).toBeTruthy();
    mockEstadoRecorrido.mockResolvedValue(
      recorrido({ 'EST-01': 'visitada', 'EST-02': 'visitada' }, 2),
    );
    await act(async () => {
      mockEnfocar?.();
    });
    expect(screen.queryByTestId('mapa-siguiente')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Ver estación' })).toBeNull();
    expect(screen.getByRole('progressbar').props.accessibilityValue.text).toBe('2 de 2 sellos');
  });
});

describe('Mapa: tocar una estación', () => {
  it('con sello abre la estación con su código real (desde el plano y desde la lista)', async () => {
    await montar(recorrido({ 'EST-01': 'visitada', 'EST-03': 'completada' }));
    await fireEvent.press(
      within(screen.getByTestId('mapa-plano')).getByLabelText(
        'Estación 3, Fauna local, Sello obtenido',
      ),
    );
    expect(mockPush).toHaveBeenLastCalledWith('/estacion/EST-03');
    await fireEvent.press(screen.getByRole('tab', { name: 'Estaciones' }));
    await fireEvent.press(screen.getByTestId('fila-EST-01'));
    expect(mockPush).toHaveBeenLastCalledWith('/estacion/EST-01');
    expect(screen.queryByText('Escanea el código de esta estación')).toBeNull();
  });

  it('pendiente: no abre; muestra «Escanea el código de esta estación» y lleva a Escanear', async () => {
    await montar(recorrido({ 'EST-01': 'visitada' }));
    await fireEvent.press(screen.getByTestId('plano-sello-EST-05-hex'));

    const aviso = screen.getByTestId('aviso-pendiente');
    expect(screen.getByTestId('pantalla-velo', { includeHiddenElements: true })).toBeTruthy();
    expect(aviso.props.accessibilityLiveRegion).toBe('polite');
    expect(within(aviso).getByText('Escanea el código de esta estación')).toBeTruthy();
    expect(within(aviso).getByText(/Estación 5 · Comuna de Quilaco/)).toBeTruthy();
    expect(mockPush).not.toHaveBeenCalled();

    await fireEvent.press(within(aviso).getByRole('button', { name: 'Ir a Escanear' }));
    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith('/escanear');
    expect(screen.queryByTestId('aviso-pendiente')).toBeNull();
    expect(screen.queryByTestId('pantalla-velo', { includeHiddenElements: true })).toBeNull();
  });

  it('la «Siguiente» tampoco abre (es pendiente); el aviso se puede cerrar', async () => {
    await montar(recorrido({ 'EST-01': 'visitada' }));
    await fireEvent.press(screen.getByRole('tab', { name: 'Estaciones' }));
    await fireEvent.press(screen.getByTestId('fila-EST-02'));
    expect(screen.getByText(/Estación 2 · Flora local/)).toBeTruthy();
    expect(mockPush).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('button', { name: 'Cerrar mensaje' }));
    expect(screen.queryByTestId('aviso-pendiente')).toBeNull();
    expect(mockPush).not.toHaveBeenCalled();
  });
});

describe('Mapa: recarga y errores', () => {
  it('al volver a la pestaña relee el recorrido y muestra el sello nuevo', async () => {
    await montar(recorrido({ 'EST-01': 'visitada' }));
    expect(screen.getByText('1 de 8 sellos')).toBeTruthy();

    mockEstadoRecorrido.mockResolvedValue(
      recorrido({ 'EST-01': 'visitada', 'EST-02': 'visitada' }),
    );
    await act(async () => {
      mockEnfocar?.();
    });
    expect(await screen.findByText('2 de 8 sellos')).toBeTruthy();
    expect(mockEstadoRecorrido).toHaveBeenCalledTimes(2);
  });

  it('si la consulta falla muestra el error y permite reintentar', async () => {
    mockEstadoRecorrido.mockRejectedValueOnce(new Error('SQLite'));
    await render(<Mapa />);
    expect(await screen.findByText('No pudimos mostrar el mapa. Intenta de nuevo.')).toBeTruthy();

    mockEstadoRecorrido.mockResolvedValue(recorrido({}));
    await fireEvent.press(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('0 de 8 sellos')).toBeTruthy();
  });
});

describe('Mapa: el plano conserva su proporción', () => {
  const proporcion = 1 / proporcionIlustracion('mapa');

  async function medir(ancho: number) {
    await fireEvent(screen.getByTestId('mapa-plano'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: ancho, height: ancho / proporcion } },
    });
  }

  it('usa aspectRatio de la ilustración, ancho máximo y ningún alto fijo', async () => {
    await montar(recorrido({}));
    const e = estilo(screen.getByTestId('mapa-plano'));
    expect(e.aspectRatio).toBeCloseTo(proporcion);
    expect(e.height).toBeUndefined();
    expect(e.width).toBe('100%');
    expect(e.maxWidth).toBe(anchoMaximoPlano);
    expect(e.alignSelf).toBe('center');
  });

  it('en iPad (≈820 dp) no supera su ancho máximo ni cambia de proporción; sellos medianos', async () => {
    await montar(recorrido({ 'EST-01': 'visitada' }));
    const disponible = 820 - 2 * espaciado.md;
    const ancho = Math.min(disponible, anchoMaximoPlano); // lo que Yoga le daría con maxWidth
    expect(anchoMaximoPlano).toBeLessThan(disponible);
    await medir(ancho);

    const e = estilo(screen.getByTestId('mapa-plano'));
    expect(e.aspectRatio).toBeCloseTo(proporcion);
    expect(e.height).toBeUndefined();
    const alto = ancho / proporcion;
    for (const est of contenido.estaciones) {
      const sello = estilo(screen.getByTestId(`plano-sello-${est.codigo}`));
      expect(sello.width).toBe(hexagono.mediano);
      const lugar = estilo(screen.getByTestId(`plano-sello-${est.codigo}`).parent!);
      const izq = lugar.left as number;
      const arriba = lugar.top as number;
      expect(izq).toBeGreaterThanOrEqual(0);
      expect(arriba).toBeGreaterThanOrEqual(0);
      expect(izq + hexagono.mediano).toBeLessThanOrEqual(ancho);
      expect(arriba + hexagono.mediano * proporcionHexagono).toBeLessThanOrEqual(alto);
      // Centro en pos_x / pos_y (% del plano).
      expect(izq + hexagono.mediano / 2).toBeCloseTo((est.pos_x / 100) * ancho);
      expect(arriba + (hexagono.mediano * proporcionHexagono) / 2).toBeCloseTo(
        (est.pos_y / 100) * alto,
      );
    }
  });

  it('en teléfono (≈360 dp) usa sellos pequeños (≥ 44 × 44) dentro del plano', async () => {
    await montar(recorrido({}));
    const ancho = 360 - 2 * espaciado.md;
    await medir(ancho);
    for (const est of contenido.estaciones) {
      const sello = estilo(screen.getByTestId(`plano-sello-${est.codigo}`));
      expect(sello.width).toBe(hexagono.pequeno);
      expect(sello.width as number).toBeGreaterThanOrEqual(44);
      const lugar = estilo(screen.getByTestId(`plano-sello-${est.codigo}`).parent!);
      expect(lugar.left as number).toBeGreaterThanOrEqual(0);
      expect((lugar.left as number) + hexagono.pequeno).toBeLessThanOrEqual(ancho);
    }
  });
});
