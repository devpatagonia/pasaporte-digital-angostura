import { StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

import Mapa from '@/app/(tabs)/mapa';
import type { EstadoEstacion, EstadoRecorrido } from '@/datos/consultas';
import { FESTIVIDADES_MAPA, PUNTOS_MAPA, SERVICIOS_MAPA } from '@/dominio/puntosMapa';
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
      plumas: 0,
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

/** Monta el Mapa y pasa a la vista «Estaciones» (la lista con el estado de cada sello). */
async function montarEstaciones(datos: EstadoRecorrido) {
  await montar(datos);
  await fireEvent.press(screen.getByRole('tab', { name: 'Estaciones' }));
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
    await montarEstaciones(recorrido({ 'EST-01': 'visitada', 'EST-03': 'completada' }));
    expect(screen.getByText('2 de 8 sellos')).toBeTruthy();

    const lista = within(screen.getByTestId('mapa-lista'));
    // EST-03 completada muestra solo «Completada», no «Sello obtenido».
    expect(lista.getAllByText('Sello obtenido')).toHaveLength(1);
    expect(lista.getAllByText('Completada')).toHaveLength(1);
    expect(lista.getAllByText('Siguiente')).toHaveLength(1);
    expect(lista.getAllByText('Pendiente')).toHaveLength(5);
    expect(etiquetas('mapa-lista')).toEqual([
      'Estación 1, Ciclo de la vida, Sello obtenido',
      'Estación 2, Flora local, Siguiente',
      'Estación 3, Fauna local, Sello obtenido y completada',
      ...[4, 5, 6, 7, 8].map((n) => expect.stringMatching(new RegExp(`^Estación ${n}, .*, `))),
    ]);
    for (const e of contenido.estaciones) {
      expect(lista.getByText(e.nombre)).toBeTruthy();
      // Fila compacta: el número va en el hexágono (sin línea visible «Estación N»); la etiqueta lo dice.
      expect(lista.queryByText(`Estación ${e.orden}`)).toBeNull();
      expect(screen.getByTestId(`fila-${e.codigo}`).props.accessibilityLabel).toMatch(
        new RegExp(`^Estación ${e.orden}, ${e.nombre}, `),
      );
    }
  });

  it('lista: la estación completada muestra solo «★ Completada» (etiqueta «Sello obtenido y completada»)', async () => {
    await montarEstaciones(recorrido({ 'EST-01': 'visitada', 'EST-03': 'completada' }));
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
    expect(within(screen.getByTestId('mapa-lista')).getAllByText('Completada')).toHaveLength(1);
  });

  it('la estación guiada (EST-08) lo dice en la lista; las autoguiadas no', async () => {
    await montarEstaciones(recorrido({}));
    const fila8 = screen.getByTestId('fila-EST-08');
    expect(fila8.props.accessibilityLabel).toBe(
      'Estación 8, Tour de la Energía, Estación guiada, Pendiente',
    );
    expect(within(fila8).getByText('Estación guiada')).toBeTruthy();
    expect(within(screen.getByTestId('mapa-lista')).getAllByText('Estación guiada')).toHaveLength(
      1,
    );
  });

  it('con 0 sellos la primera estación es «Siguiente» y el resto «Pendiente»', async () => {
    await montarEstaciones(recorrido({}));
    expect(screen.getByText('0 de 8 sellos')).toBeTruthy();
    const lista = etiquetas('mapa-lista');
    expect(lista[0]).toBe('Estación 1, Ciclo de la vida, Siguiente');
    expect(lista.slice(1).every((l) => l.endsWith(', Pendiente'))).toBe(true);
  });

  it('usa el total de estaciones del contenido (no un 8 fijo)', async () => {
    await montarEstaciones(recorrido({ 'EST-01': 'visitada' }, 7));
    expect(screen.getByText('1 de 7 sellos')).toBeTruthy();
    expect(etiquetas('mapa-lista')).toHaveLength(7);
  });

  it('con todos los sellos no hay «Siguiente» y lo celebra', async () => {
    const todas = Object.fromEntries(
      contenido.estaciones.map((e) => [e.codigo, 'visitada'] as const),
    );
    await montarEstaciones(recorrido(todas));
    expect(screen.getByText('8 de 8 sellos')).toBeTruthy();
    expect(screen.getByText('¡Tienes todos los sellos del recorrido!')).toBeTruthy();
    expect(etiquetas('mapa-lista').every((l) => l.endsWith(', Sello obtenido'))).toBe(true);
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
    expect(screen.getByTestId('mapa-plano')).toBeTruthy();
    expect(screen.getByTestId('mapa-guia')).toBeTruthy();

    await fireEvent.press(screen.getByRole('tab', { name: 'Estaciones' }));
    expect(screen.getByRole('tab', { name: 'Estaciones', selected: true })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Mapa', selected: false })).toBeTruthy();
    expect(screen.getByTestId('mapa-lista')).toBeTruthy();
    expect(screen.queryByTestId('mapa-plano', inclusoOculto)).toBeNull();
    expect(screen.queryByTestId('mapa-guia', inclusoOculto)).toBeNull();
  });

  it('al alternar conserva el avance, el orden y los estados del recorrido de la sesión', async () => {
    await montarEstaciones(recorrido({ 'EST-02': 'visitada', 'EST-03': 'completada' }, 4));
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
    await fireEvent.press(screen.getByRole('tab', { name: 'Estaciones' }));
    expect(etiquetas('mapa-lista')).toHaveLength(4);
    expect(screen.getByText('2 de 4 sellos')).toBeTruthy();
    expect(mockEstadoRecorrido).toHaveBeenCalledTimes(1);
    expect(mockPush).not.toHaveBeenCalled();
  });
});

describe('Mapa: avance', () => {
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

  it('el avance se ve en las dos vistas (Mapa y Estaciones)', async () => {
    await montar(recorrido({ 'EST-01': 'visitada' }));
    expect(screen.getByText('1 de 8 sellos')).toBeTruthy();
    await fireEvent.press(screen.getByRole('tab', { name: 'Estaciones' }));
    expect(screen.getByText('1 de 8 sellos')).toBeTruthy();
  });

  it('al conseguir el último sello la barra anuncia el total', async () => {
    await montar(recorrido({ 'EST-01': 'visitada' }, 2));
    mockEstadoRecorrido.mockResolvedValue(
      recorrido({ 'EST-01': 'visitada', 'EST-02': 'visitada' }, 2),
    );
    await act(async () => {
      mockEnfocar?.();
    });
    expect(screen.getByRole('progressbar').props.accessibilityValue.text).toBe('2 de 2 sellos');
    expect(screen.getByText('¡Tienes todos los sellos del recorrido!')).toBeTruthy();
  });
});

describe('Mapa: tocar una estación (vista Estaciones)', () => {
  it('con sello abre la estación con su código real', async () => {
    await montarEstaciones(recorrido({ 'EST-01': 'visitada', 'EST-03': 'completada' }));
    await fireEvent.press(screen.getByTestId('fila-EST-03'));
    expect(mockPush).toHaveBeenLastCalledWith('/estacion/EST-03');
    await fireEvent.press(screen.getByTestId('fila-EST-01'));
    expect(mockPush).toHaveBeenLastCalledWith('/estacion/EST-01');
    expect(screen.queryByText('Escanea el código de esta estación')).toBeNull();
  });

  it('pendiente: no abre; muestra «Escanea el código de esta estación» y lleva a Escanear', async () => {
    await montarEstaciones(recorrido({ 'EST-01': 'visitada' }));
    await fireEvent.press(screen.getByTestId('fila-EST-05'));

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
    await montarEstaciones(recorrido({ 'EST-01': 'visitada' }));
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

describe('Mapa: plano oficial del destino', () => {
  const puntos = () => screen.getAllByTestId(/^punto-/);

  it('ofrece la guía de servicios y la abre al tocar el botón', async () => {
    await montar(recorrido({}));
    fireEvent.press(screen.getByTestId('mapa-guia-servicios'));
    expect(mockPush).toHaveBeenCalledWith('/guia-servicios');
  });

  it('muestra los 24 números del plano como botones (12 por comuna) y ya no la ilustración anterior', async () => {
    await montar(recorrido({}));
    expect(puntos()).toHaveLength(24);
    expect(PUNTOS_MAPA.filter((p) => p.comuna === 'Santa Bárbara')).toHaveLength(12);
    expect(PUNTOS_MAPA.filter((p) => p.comuna === 'Quilaco')).toHaveLength(12);
    // Cada lugar está dos veces: sobre el plano y en la lista accesible de abajo.
    expect(
      screen.getAllByLabelText('Santa Bárbara, atractivo 4: Laguna Danubio Azul'),
    ).toHaveLength(2);
    expect(screen.getAllByLabelText('Quilaco, atractivo 4: Centro de Visitantes')).toHaveLength(2);
    expect(screen.queryByText('Ilustración provisional')).toBeNull();
    expect(screen.queryByTestId('mapa-leyenda')).toBeNull();
    expect(screen.queryByTestId('mapa-siguiente')).toBeNull();
  });

  it('tocar un número abre la hoja con la información del lugar y su fuente; «Cerrar» la cierra', async () => {
    await montar(recorrido({}));
    await fireEvent.press(screen.getByTestId('punto-QU-04'));
    const hoja = within(screen.getByTestId('hoja-informacion-tarjeta'));
    expect(hoja.getByText('Quilaco · Atractivo 4')).toBeTruthy();
    expect(hoja.getByRole('header', { name: 'Centro de Visitantes' })).toBeTruthy();
    expect(hoja.getByText(/rol del agua en el ciclo de la vida/)).toBeTruthy();
    expect(hoja.getByText(/Fuente: Sitio oficial Angostura del Biobío/)).toBeTruthy();
    expect(mockPush).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('hoja-informacion-cerrar'));
    expect(screen.queryByTestId('hoja-informacion-tarjeta')).toBeNull();
  });

  it('un lugar sin ficha oficial lo dice con claridad y cita el plano', async () => {
    await montar(recorrido({}));
    await fireEvent.press(screen.getByTestId('punto-QU-02'));
    const hoja = within(screen.getByTestId('hoja-informacion-tarjeta'));
    expect(hoja.getByRole('header', { name: 'Balneario Los Llanos' })).toBeTruthy();
    expect(hoja.getByText(/todavía no publica más información/)).toBeTruthy();
    expect(hoja.getByText('Fuente: Plano oficial del destino Angostura del Biobío')).toBeTruthy();
  });

  it('el punto abierto queda marcado como seleccionado', async () => {
    await montar(recorrido({}));
    await fireEvent.press(screen.getByTestId('punto-SB-03'));
    expect(screen.getByTestId('punto-SB-03').props.accessibilityState.selected).toBe(true);
    expect(screen.getByTestId('punto-SB-04').props.accessibilityState.selected).toBe(false);
  });

  it('cada número queda sobre su posición del plano y sigue al zoom', async () => {
    await montar(recorrido({}));
    // Con el plano a su tamaño original (1012 px de ancho) la escala es 1 y el anillo mide 26.
    await fireEvent(screen.getByTestId('mapa-plano'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 1012, height: 757 } },
    });
    const sb1 = estilo(screen.getByTestId('punto-SB-01'));
    expect(sb1.width).toBe(26);
    expect(sb1.left).toBe(293 - 13);
    expect(sb1.top).toBe(607 - 13);

    await fireEvent.press(screen.getByTestId('plano-acercar'));
    const ampliado = estilo(screen.getByTestId('punto-SB-01'));
    const escala = Math.round(1012 * 1.8) / 1012;
    expect(ampliado.left as number).toBeCloseTo(293 * escala - (ampliado.width as number) / 2, 3);
  });

  it('el zoom acerca y aleja por pasos y deshabilita los botones en los extremos', async () => {
    await montar(recorrido({}));
    const ancho = () => estilo(screen.getByTestId('plano-lienzo')).width as number;
    const base = ancho();
    expect(screen.getByTestId('plano-alejar').props.accessibilityState.disabled).toBe(true);

    await fireEvent.press(screen.getByTestId('plano-acercar'));
    expect(ancho()).toBe(Math.round(base * 1.8));
    await fireEvent.press(screen.getByTestId('plano-acercar'));
    await fireEvent.press(screen.getByTestId('plano-acercar'));
    expect(ancho()).toBe(Math.round(base * 4));
    expect(screen.getByTestId('plano-acercar').props.accessibilityState.disabled).toBe(true);

    await fireEvent.press(screen.getByTestId('plano-alejar'));
    expect(ancho()).toBe(Math.round(base * 2.8));
    for (let i = 0; i < 5; i += 1) await fireEvent.press(screen.getByTestId('plano-alejar'));
    expect(ancho()).toBe(base);
    expect(screen.getByLabelText('Acercar el plano')).toBeTruthy();
    expect(screen.getByLabelText('Alejar el plano')).toBeTruthy();
  });

  it('la lista de atractivos abre la misma hoja que el plano', async () => {
    await montar(recorrido({}));
    const santaBarbara = within(screen.getByTestId('guia-atractivos-santa-barbara'));
    expect(santaBarbara.getAllByRole('button')).toHaveLength(12);
    expect(
      within(screen.getByTestId('guia-atractivos-quilaco')).getAllByRole('button'),
    ).toHaveLength(12);
    await fireEvent.press(screen.getByTestId('atractivo-SB-03'));
    const hoja = within(screen.getByTestId('hoja-informacion-tarjeta'));
    expect(hoja.getByRole('header', { name: 'Parque Apícola' })).toBeTruthy();
    expect(hoja.getByText('Santa Bárbara · Atractivo 3')).toBeTruthy();
  });

  it('los siete servicios de la leyenda del plano abren su información', async () => {
    await montar(recorrido({}));
    expect(screen.getAllByTestId(/^servicio-/)).toHaveLength(SERVICIOS_MAPA.length);
    expect(SERVICIOS_MAPA.map((s) => s.nombre)).toEqual([
      'Cabaña',
      'Camping',
      'Balneario',
      'Aventura',
      'Playa',
      'Restaurante y Cafetería',
      'Spa',
    ]);
    await fireEvent.press(screen.getByTestId('servicio-spa'));
    const hoja = within(screen.getByTestId('hoja-informacion-tarjeta'));
    expect(hoja.getByText('Servicio')).toBeTruthy();
    expect(hoja.getByRole('header', { name: 'Spa' })).toBeTruthy();
  });

  it('lista las diez principales festividades con su mes', async () => {
    await montar(recorrido({}));
    const festividades = within(screen.getByTestId('guia-festividades'));
    expect(FESTIVIDADES_MAPA).toHaveLength(10);
    for (const f of FESTIVIDADES_MAPA) {
      expect(festividades.getByLabelText(`${f.nombre}, ${f.mes}`)).toBeTruthy();
    }
  });

  it('el plano y las listas no dependen de la conexión ni de la consulta de sellos', async () => {
    await montar(recorrido({ 'EST-01': 'visitada' }));
    await fireEvent.press(screen.getByTestId('punto-SB-01'));
    expect(screen.getByRole('header', { name: 'Santuario Santa Bárbara' })).toBeTruthy();
    expect(mockPush).not.toHaveBeenCalled();
    expect(mockEstadoRecorrido).toHaveBeenCalledTimes(1);
  });
});
