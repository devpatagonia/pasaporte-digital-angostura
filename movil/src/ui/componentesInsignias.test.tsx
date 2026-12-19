import { AccessibilityInfo, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { anchoTarjetaInsignia, colores, tactilMinimo } from '@/tema';
import {
  type FamiliaInsignia,
  ModalInsignia,
  SeccionInsignias,
  TarjetaInsignia,
  aparienciaInsignia,
  familiaInsignia,
  ordenarInsignias,
  etiquetaInsignia,
  fechaLarga,
  textoObtenidaEl,
  textoProgresoInsignia,
  tituloInsignias,
  type InsigniaTarjetaVista,
} from '@/ui';

let mockDimensiones = { width: 360, height: 640, scale: 2, fontScale: 1 };

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockDimensiones,
}));

const estilo = (el: { props: Record<string, unknown> }) =>
  StyleSheet.flatten(el.props.style as never) as Record<string, unknown>;
const argb = (hex: string) => parseInt(`FF${hex.slice(1)}`, 16);
const oculto = { includeHiddenElements: true } as const;

/** ISO de un instante local (la fecha se muestra en la zona del teléfono). */
const isoLocal = (anio: number, mes: number, dia: number) =>
  new Date(anio, mes - 1, dia, 12, 30).toISOString();

const POR_OBTENER: InsigniaTarjetaVista = {
  id: 1,
  nombre: 'Primeros pasos',
  descripcion: 'Visita 3 estaciones',
  condicion: 'Visita 3 estaciones',
  progreso: 2,
  umbral: 3,
  obtenida: false,
  obtenidaEn: null,
};
const OBTENIDA: InsigniaTarjetaVista = {
  id: 2,
  nombre: 'Naturalista',
  descripcion: '[PRUEBA] Conoces la flora y la fauna del embalse.',
  condicion: 'Descubre 6 especies',
  progreso: 6,
  umbral: 6,
  obtenida: true,
  obtenidaEn: isoLocal(2026, 11, 15),
};

beforeEach(() => {
  mockDimensiones = { width: 360, height: 640, scale: 2, fontScale: 1 };
  jest.clearAllMocks();
});

describe('Familias de insignias', () => {
  it('ordena por familia y, dentro de cada una, de la meta menor a la mayor', () => {
    const base = { nombre: '', descripcion: '', condicion: '', progreso: 0, obtenida: false };
    const f = (id: number, umbral: number, familia?: FamiliaInsignia) => ({
      ...base,
      id,
      umbral,
      obtenidaEn: null,
      familia,
    });
    const entrada = [
      f(1, 3, 'recorrido'),
      f(2, 6, 'naturaleza'),
      f(11, 1, 'travesia'),
      f(4, 8, 'recorrido'),
      f(5, 1, 'recorrido'),
      f(99, 1),
      f(14, 10, 'plumas'),
    ];
    expect(ordenarInsignias(entrada).map((i) => i.id)).toEqual([5, 1, 4, 2, 11, 14, 99]);
    expect(entrada[0].id).toBe(1); // no modifica la lista original
  });

  it('cada tipo de regla tiene su familia y su ícono (lleno al obtenerla, contorno por obtener)', () => {
    expect(familiaInsignia('estaciones_visitadas')).toBe('recorrido');
    expect(familiaInsignia('recorrido_completo')).toBe('recorrido');
    expect(familiaInsignia('especies_descubiertas')).toBe('naturaleza');
    expect(familiaInsignia('desafios_respondidos')).toBe('desafios');
    expect(familiaInsignia('rondas_superadas')).toBe('travesia');
    expect(familiaInsignia('plumas_obtenidas')).toBe('plumas');
    expect(familiaInsignia('otro')).toBeUndefined();
    expect(aparienciaInsignia(true, 1, 'travesia').icono).toBe('boat');
    expect(aparienciaInsignia(false, 1, 'naturaleza').icono).toBe('leaf-outline');
    expect(aparienciaInsignia(true, 1).icono).toBe('ribbon');
  });
});

describe('textos de una insignia', () => {
  it('progreso «2 de 3», acotado a la meta (nunca «5 de 3») y nunca negativo', () => {
    expect(textoProgresoInsignia({ progreso: 2, umbral: 3 })).toBe('2 de 3');
    expect(textoProgresoInsignia({ progreso: 5, umbral: 3 })).toBe('3 de 3');
    expect(textoProgresoInsignia({ progreso: -1, umbral: 3 })).toBe('0 de 3');
  });

  it('etiqueta accesible: nombre, estado, progreso y condición', () => {
    expect(etiquetaInsignia(POR_OBTENER)).toBe(
      'Primeros pasos, Por obtener, 2 de 3, Visita 3 estaciones',
    );
    expect(etiquetaInsignia(OBTENIDA)).toBe('Naturalista, Obtenida, 6 de 6, Descubre 6 especies');
  });

  it('título de la sección con lo obtenido y el total real', () => {
    expect(tituloInsignias(1, 4)).toBe('Insignias · 1 de 4');
  });

  it('fecha en español escrita a mano (sin depender de Intl)', () => {
    expect(fechaLarga(isoLocal(2026, 11, 15))).toBe('15 de noviembre de 2026');
    expect(fechaLarga(isoLocal(2026, 1, 1))).toBe('1 de enero de 2026');
    expect(fechaLarga(isoLocal(2026, 9, 30))).toBe('30 de septiembre de 2026');
    expect(fechaLarga('no es fecha')).toBeNull();
    expect(textoObtenidaEl(isoLocal(2026, 11, 15))).toBe('Obtenida el 15 de noviembre de 2026');
    expect(textoObtenidaEl(null)).toBeNull();
  });

  it('apariencia: obtenida con color de la paleta; por obtener con contorno discontinuo ≥ 3:1', () => {
    expect(aparienciaInsignia(true, 1)).toMatchObject({
      relleno: 'azul',
      colorIcono: 'primarioTexto',
      punteado: false,
    });
    // Ícono oscuro sobre los colores claros (nunca blanco sobre verde, celeste o naranja).
    for (let p = 2; p <= 5; p++) expect(aparienciaInsignia(true, p).colorIcono).toBe('texto');
    // `pendiente` (#505259, 7,8:1) y no `borde` (1,5:1), como la barra (07 §9).
    expect(aparienciaInsignia(false, 1)).toMatchObject({
      relleno: 'fondo',
      borde: 'pendiente',
      punteado: true,
    });
  });
});

describe('TarjetaInsignia', () => {
  it('por obtener: contorno discontinuo, «Por obtener · 2 de 3» y la condición; botón ≥ 44', async () => {
    const tocar = jest.fn();
    await render(
      <TarjetaInsignia
        testID="t"
        insignia={POR_OBTENER}
        posicion={1}
        disposicion="carrusel"
        onPress={tocar}
      />,
    );
    const boton = screen.getByRole('button', {
      name: 'Primeros pasos, Por obtener, 2 de 3, Visita 3 estaciones',
    });
    expect(boton.props.accessibilityHint).toBe('Abre el detalle de la insignia');
    expect(estilo(boton).width).toBe(anchoTarjetaInsignia);
    expect(estilo(boton).minHeight as number).toBeGreaterThanOrEqual(tactilMinimo);
    expect(screen.getByText('Por obtener · 2 de 3')).toBeTruthy();
    expect(screen.getByText('Visita 3 estaciones')).toBeTruthy();
    const forma = within(screen.getByTestId('t-hexagono', oculto)).getByTestId(
      'hexagono-forma',
      oculto,
    );
    expect(forma.props.strokeDasharray).toBeDefined();
    expect(forma.props.stroke.payload).toBe(argb(colores.pendiente));
    await fireEvent.press(boton);
    expect(tocar).toHaveBeenCalled();
  });

  it('obtenida: hexágono de la paleta macizo y «Obtenida» en texto', async () => {
    await render(
      <TarjetaInsignia
        testID="t"
        insignia={OBTENIDA}
        posicion={3}
        disposicion="carrusel"
        onPress={jest.fn()}
      />,
    );
    expect(screen.getByText('Obtenida')).toBeTruthy();
    expect(screen.queryByText(/Por obtener/)).toBeNull();
    const forma = within(screen.getByTestId('t-hexagono', oculto)).getByTestId(
      'hexagono-forma',
      oculto,
    );
    expect(forma.props.fill.payload).toBe(argb(colores.celeste));
    expect(forma.props.strokeDasharray).toBeUndefined();
  });

  it('en la lista ocupa todo el ancho (sin ancho fijo) y el texto crece', async () => {
    await render(
      <TarjetaInsignia
        testID="t"
        insignia={POR_OBTENER}
        posicion={1}
        disposicion="lista"
        onPress={jest.fn()}
      />,
    );
    expect(estilo(screen.getByTestId('t')).width).toBeUndefined();
  });
});

describe('ModalInsignia', () => {
  it('cerrado no muestra nada', async () => {
    await render(<ModalInsignia insignia={null} posicion={1} onCerrar={jest.fn()} />);
    expect(screen.queryByTestId('modal-insignia-tarjeta')).toBeNull();
  });

  it('obtenida: nombre (encabezado), estado, fecha, condición y barra con su valor', async () => {
    await render(<ModalInsignia insignia={OBTENIDA} posicion={2} onCerrar={jest.fn()} />);
    expect(screen.getByRole('header', { name: 'Naturalista' })).toBeTruthy();
    expect(screen.getByText('Obtenida')).toBeTruthy();
    expect(screen.getByText('Obtenida el 15 de noviembre de 2026')).toBeTruthy();
    expect(screen.getByText(OBTENIDA.descripcion)).toBeTruthy();
    expect(screen.getByText('Descubre 6 especies')).toBeTruthy();
    const barra = screen.getByRole('progressbar', { name: 'Avance de la insignia Naturalista' });
    expect(barra.props.accessibilityValue).toEqual({ min: 0, max: 6, now: 6, text: '6 de 6' });
  });

  it('por obtener: sin fecha; la descripción igual a la condición no se repite', async () => {
    await render(<ModalInsignia insignia={POR_OBTENER} posicion={1} onCerrar={jest.fn()} />);
    expect(screen.queryByText(/Obtenida el/)).toBeNull();
    expect(screen.getAllByText('Visita 3 estaciones')).toHaveLength(1);
    expect(screen.getByRole('progressbar').props.accessibilityValue).toEqual({
      min: 0,
      max: 3,
      now: 2,
      text: '2 de 3',
    });
  });

  it('progreso por sobre la meta se acota en la barra y en el texto', async () => {
    await render(
      <ModalInsignia
        insignia={{ ...POR_OBTENER, progreso: 9, umbral: 3 }}
        posicion={1}
        onCerrar={jest.fn()}
      />,
    );
    expect(screen.getByRole('progressbar').props.accessibilityValue.now).toBe(3);
    expect(screen.getByText('3 de 3')).toBeTruthy();
  });

  it('se cierra con «Cerrar» y con el botón atrás de Android (onRequestClose)', async () => {
    const cerrar = jest.fn();
    await render(<ModalInsignia insignia={POR_OBTENER} posicion={1} onCerrar={cerrar} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Cerrar' }));
    expect(cerrar).toHaveBeenCalledTimes(1);
    await fireEvent(screen.getByTestId('modal-insignia'), 'requestClose');
    expect(cerrar).toHaveBeenCalledTimes(2);
  });

  it('al abrir, el foco del lector va al título', async () => {
    await render(<ModalInsignia insignia={OBTENIDA} posicion={2} onCerrar={jest.fn()} />);
    await waitFor(() =>
      expect(AccessibilityInfo.sendAccessibilityEvent).toHaveBeenCalledWith(
        expect.anything(),
        'focus',
      ),
    );
  });

  it('sin animación de apertura si el visitante pidió reducir movimiento', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    await render(<ModalInsignia insignia={OBTENIDA} posicion={2} onCerrar={jest.fn()} />);
    await act(async () => {});
    expect(screen.getByTestId('modal-insignia').props.animationType).toBe('none');
  });
});

describe('SeccionInsignias', () => {
  const insignias = [POR_OBTENER, OBTENIDA];

  it('«Insignias · 1 de 2» y un carrusel horizontal de tarjetas', async () => {
    await render(<SeccionInsignias insignias={insignias} />);
    expect(screen.getByRole('header', { name: 'Insignias · 1 de 2' })).toBeTruthy();
    expect(screen.getByTestId('pasaporte-insignias-carrusel').props.horizontal).toBe(true);
    expect(screen.queryByTestId('pasaporte-insignias-lista')).toBeNull();
    expect(screen.getAllByRole('button')).toHaveLength(2);
  });

  it.each([1.3, 1.2999999, 2])('con fontScale %s pasa a una lista vertical', async (fontScale) => {
    mockDimensiones = { ...mockDimensiones, fontScale };
    await render(<SeccionInsignias insignias={insignias} />);
    expect(screen.queryByTestId('pasaporte-insignias-carrusel')).toBeNull();
    const lista = within(screen.getByTestId('pasaporte-insignias-lista'));
    expect(lista.getAllByRole('button').map((b) => b.props.accessibilityLabel)).toEqual([
      'Primeros pasos, Por obtener, 2 de 3, Visita 3 estaciones',
      'Naturalista, Obtenida, 6 de 6, Descubre 6 especies',
    ]);
  });

  it('tocar una tarjeta abre su detalle; al cerrar, el foco vuelve a la tarjeta', async () => {
    await render(<SeccionInsignias insignias={insignias} />);
    await fireEvent.press(screen.getByTestId('insignia-2'));
    expect(screen.getByText('Obtenida el 15 de noviembre de 2026')).toBeTruthy();

    jest.mocked(AccessibilityInfo.sendAccessibilityEvent).mockClear();
    await fireEvent.press(screen.getByRole('button', { name: 'Cerrar' }));
    expect(screen.queryByTestId('modal-insignia-tarjeta')).toBeNull();
    await waitFor(() =>
      expect(AccessibilityInfo.sendAccessibilityEvent).toHaveBeenCalledWith(
        expect.anything(),
        'focus',
      ),
    );
  });

  it('sin rankings: no menciona a otros visitantes ni posiciones', async () => {
    await render(<SeccionInsignias insignias={insignias} />);
    expect(screen.queryByText(/ranking|puesto|lugar|otros visitantes/i)).toBeNull();
  });
});
