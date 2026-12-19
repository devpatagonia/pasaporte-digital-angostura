// Pasaporte (HU09, CU-09) contra SQLite real: pantalla + pasaporteSesion + contenido de prueba.
import { AccessibilityInfo, Animated, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

import Pasaporte from '@/app/(tabs)/pasaporte';
import * as consultas from '@/datos/consultas';
import { cargarContenido } from '@/datos/cargaContenido';
import {
  crearBaseDePrueba,
  dependenciasDePrueba,
  leerContenidoPrueba,
  superarRonda,
  type BaseDePrueba,
} from '@/datos/pruebas/utilidades';
import { responderDesafio } from '@/datos/repoDesafios';
import { iniciarSesion } from '@/datos/repoSesion';
import { registrarVisita } from '@/datos/repoVisitas';
import { abrirEstacionPorCodigo } from '@/estado/abrirEstacion';
import { vaciarAvisos } from '@/estado/avisosEstacion';
import { reiniciarSellosVistos } from '@/estado/sellosVistos';
import { hexagono } from '@/tema';

const mockPush = jest.fn();
// Último callback entregado a useFocusEffect: permite simular que la pestaña vuelve a ganar foco.
let mockEnfocar: (() => void) | null = null;
// Limpieza del último enfoque: simula que la pestaña pierde el foco.
let mockLimpiar: (() => void) | null = null;
const mockDatos: { db: unknown; dependencias: unknown; sesion: unknown } = {
  db: null,
  dependencias: null,
  sesion: null,
};
let mockDimensiones = { width: 360, height: 640, scale: 2, fontScale: 1 };

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View };
});
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockDimensiones,
}));
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native');
  const { useEffect } = jest.requireActual('react');
  return {
    useRouter: () => ({ push: mockPush }),
    Redirect: ({ href }: { href: string }) => <Text testID="redireccion">{href}</Text>,
    // Como en Expo Router: corre al enfocar (aquí, al montar) y su limpieza al perder el foco.
    useFocusEffect: (efecto: () => void | (() => void)) => {
      mockEnfocar = () => {
        mockLimpiar = efecto() ?? null;
      };
      useEffect(() => {
        const limpiar = efecto();
        mockLimpiar = limpiar ?? null;
        return limpiar;
      }, [efecto]);
    },
  };
});
jest.mock('@/datos/expo/ProveedorDatos', () => ({ useDatos: () => mockDatos }));

const estilo = (el: { props: Record<string, unknown> }) =>
  StyleSheet.flatten(el.props.style as never) as Record<string, unknown>;

describe('Pasaporte (HU09, CU-09)', () => {
  let base: BaseDePrueba;

  beforeEach(async () => {
    jest.clearAllMocks();
    jest.restoreAllMocks();
    mockEnfocar = null;
    mockDimensiones = { width: 360, height: 640, scale: 2, fontScale: 1 };
    base = await crearBaseDePrueba();
    const deps = dependenciasDePrueba();
    await cargarContenido(base.db, leerContenidoPrueba(), deps);
    const { sesion } = await iniciarSesion(base.db, deps);
    Object.assign(mockDatos, { db: base.db, dependencias: deps, sesion });
  });
  afterEach(() => base.limpiar());

  const visitar = (codigo: string) =>
    registrarVisita(base.db, { entrada: codigo, metodo: 'qr' }, mockDatos.dependencias as never);

  /**
   * Responde el desafío de la estación (con la opción correcta) y supera una ronda: desde el
   * 19/12/2026 la ronda superada es lo que la completa.
   */
  async function responder(codigo: string) {
    const fila = await base.db.primero<{ id_desafio: number; id_opcion: number }>(
      `SELECT o.id_desafio, o.id_opcion FROM opcion o
         JOIN desafio d ON d.id_desafio = o.id_desafio
         JOIN estacion e ON e.id_estacion = d.id_estacion
        WHERE e.codigo = ? AND o.es_correcta = 1`,
      [codigo],
    );
    await responderDesafio(base.db, fila!, mockDatos.dependencias as never);
    await superarRonda(base.db, codigo, mockDatos.dependencias as never);
  }

  /** EST-01 con sello, EST-03 completada (ronda superada), EST-08 completada (sin desafío). */
  async function cuatroEstados() {
    await visitar('EST-01');
    await visitar('EST-03');
    await responder('EST-03');
    await visitar('EST-08');
  }

  async function montar() {
    const vista = await render(<Pasaporte />);
    await screen.findByTestId('pasaporte-avance');
    return vista;
  }

  /** Etiquetas de los sellos (botones) en orden de lectura. */
  const sellos = (contenedor = 'pasaporte-panal') =>
    within(screen.getByTestId(contenedor))
      .getAllByRole('button')
      .map((b) => String(b.props.accessibilityLabel));

  it('sin sesión redirige a Bienvenida', async () => {
    mockDatos.sesion = null;
    await render(<Pasaporte />);
    expect(screen.getByTestId('redireccion').props.children).toBe('/bienvenida');
  });

  it('ya no ofrece un quiz aparte: se unificó con el desafío de cada estación (19/12/2026)', async () => {
    await montar();
    expect(screen.queryByTestId('pasaporte-quiz')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Jugar quiz' })).toBeNull();
  });

  it('ya no es provisional: «MI PASAPORTE», sin marca [PRUEBA] y con las insignias reales', async () => {
    await montar();
    expect(screen.getByRole('header', { name: 'MI PASAPORTE' })).toBeTruthy();
    expect(screen.queryByText('[PRUEBA]')).toBeNull();
    expect(screen.queryByText('Disponible en el siguiente paso')).toBeNull();
    const insignias = screen.getByTestId('pasaporte-insignias');
    expect(within(insignias).getByRole('header', { name: 'Insignias · 0 de 4' })).toBeTruthy();
  });

  it('avance: «3 de 8 sellos», «38 %» en texto y barra de 8 segmentos con su accessibilityValue', async () => {
    await visitar('EST-01');
    await visitar('EST-02');
    await visitar('EST-05');
    await montar();

    expect(screen.getByText('3 de 8 sellos')).toBeTruthy();
    expect(screen.getByText('38 %')).toBeTruthy();
    expect(screen.getByText('Te faltan 5 sellos para completarlo.')).toBeTruthy();
    expect(screen.getByTestId('pasaporte-avance-texto').props.accessibilityLabel).toBe(
      '3 de 8 sellos, 38 %. Te faltan 5 sellos para completarlo.',
    );

    const barra = screen.getByRole('progressbar', { name: 'Avance del pasaporte' });
    expect(barra.props.accessibilityValue).toEqual({
      min: 0,
      max: 8,
      now: 3,
      text: '3 de 8 sellos',
    });
    expect(
      screen.getAllByTestId('pasaporte-barra-segmento', { includeHiddenElements: true }),
    ).toHaveLength(8);
  });

  it('sin sellos: «0 de 8 sellos», «0 %» y la barra en 0', async () => {
    await montar();
    expect(screen.getByText('0 de 8 sellos')).toBeTruthy();
    expect(screen.getByText('0 %')).toBeTruthy();
    expect(screen.getByRole('progressbar').props.accessibilityValue.now).toBe(0);
  });

  it('con todos los sellos: «100 %» y «¡Completaste tu pasaporte!»', async () => {
    for (let i = 1; i <= 8; i++) await visitar(`EST-0${i}`);
    await montar();
    expect(screen.getByText('8 de 8 sellos')).toBeTruthy();
    expect(screen.getByText('100 %')).toBeTruthy();
    expect(screen.getByText('¡Completaste tu pasaporte!')).toBeTruthy();
    expect(screen.queryByText('SIGUIENTE')).toBeNull();
  });

  it('panal: los cuatro estados con su texto y su etiqueta accesible', async () => {
    await cuatroEstados();
    await montar();
    const panal = within(screen.getByTestId('pasaporte-panal'));
    expect(panal.getAllByText('OBTENIDO')).toHaveLength(1);
    expect(panal.getAllByText('COMPLETADA')).toHaveLength(2);
    expect(panal.getAllByText('SIGUIENTE')).toHaveLength(1);
    expect(panal.getAllByText('PENDIENTE')).toHaveLength(4);
    expect(panal.getByText('01')).toBeTruthy();

    expect(sellos()).toEqual([
      'Estación 1, Ciclo de la vida, Sello obtenido',
      'Estación 2, Flora local, Siguiente',
      'Estación 3, Fauna local, Sello obtenido y completada',
      'Estación 4, Proyecto hidroeléctrico, Pendiente',
      'Estación 5, Comuna de Quilaco, Pendiente',
      'Estación 6, Comuna de Santa Bárbara, Pendiente',
      'Estación 7, Destino turístico, Pendiente',
      'Estación 8, Tour de la Energía, Sello obtenido y completada',
    ]);
    // Indicación: con sello «Abre la estación»; sin sello, cómo obtenerlo (como el mapa).
    expect(screen.getByTestId('sello-EST-01').props.accessibilityHint).toBe('Abre la estación');
    expect(screen.getByTestId('sello-EST-03').props.accessibilityHint).toBe('Abre la estación');
    expect(screen.getByTestId('sello-EST-02').props.accessibilityHint).toBe(
      'Explica cómo obtener su sello',
    );
    // Cada estado tiene forma propia: marca ✓ / ★ / huellas dentro del hexágono, junto al número; la pendiente no lleva.
    for (const codigo of ['EST-01', 'EST-02', 'EST-03', 'EST-08']) {
      expect(screen.getByTestId(`sello-${codigo}-marca`)).toBeTruthy();
    }
    expect(screen.queryByTestId('sello-EST-04-marca')).toBeNull();
  });
});

describe('Pasaporte: tocar un sello', () => {
  let base: BaseDePrueba;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockEnfocar = null;
    mockDimensiones = { width: 360, height: 640, scale: 2, fontScale: 1 };
    base = await crearBaseDePrueba();
    const deps = dependenciasDePrueba();
    await cargarContenido(base.db, leerContenidoPrueba(), deps);
    const { sesion } = await iniciarSesion(base.db, deps);
    Object.assign(mockDatos, { db: base.db, dependencias: deps, sesion });
    await registrarVisita(base.db, { entrada: 'EST-01', metodo: 'qr' }, deps);
    await registrarVisita(base.db, { entrada: 'EST-08', metodo: 'qr' }, deps);
    await render(<Pasaporte />);
    await screen.findByTestId('pasaporte-panal');
  });
  afterEach(() => base.limpiar());

  it('un sello obtenido (visitada o completada) abre su estación', async () => {
    await fireEvent.press(screen.getByTestId('sello-EST-01'));
    expect(mockPush).toHaveBeenLastCalledWith('/estacion/EST-01');
    await fireEvent.press(screen.getByTestId('sello-EST-08'));
    expect(mockPush).toHaveBeenLastCalledWith('/estacion/EST-08');
    expect(screen.queryByTestId('aviso-pendiente')).toBeNull();
  });

  it('un sello pendiente no abre: explica cómo obtenerlo y lleva a Escanear', async () => {
    await fireEvent.press(screen.getByTestId('sello-EST-05'));
    expect(mockPush).not.toHaveBeenCalled();
    const aviso = screen.getByTestId('aviso-pendiente');
    expect(within(aviso).getByText('Escanea el código de esta estación')).toBeTruthy();
    expect(within(aviso).getByText(/Estación 5 · Comuna de Quilaco/)).toBeTruthy();
    expect(screen.getByTestId('pantalla-velo', { includeHiddenElements: true })).toBeTruthy();

    await fireEvent.press(within(aviso).getByRole('button', { name: 'Ir a Escanear' }));
    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith('/escanear');
    expect(screen.queryByTestId('aviso-pendiente')).toBeNull();
  });

  it('el sello «Siguiente» tampoco abre; el aviso se cierra con ✕', async () => {
    await fireEvent.press(screen.getByTestId('sello-EST-02'));
    expect(screen.getByText(/Estación 2 · Flora local/)).toBeTruthy();
    expect(mockPush).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Cerrar mensaje' }));
    expect(screen.queryByTestId('aviso-pendiente')).toBeNull();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('al salir de la pestaña el aviso se cierra', async () => {
    await fireEvent.press(screen.getByTestId('sello-EST-05'));
    expect(screen.getByTestId('aviso-pendiente')).toBeTruthy();
    await act(async () => {
      mockLimpiar?.();
    });
    expect(screen.queryByTestId('aviso-pendiente')).toBeNull();
  });
});

describe('Pasaporte: letra grande, iPad y pantallas angostas', () => {
  let base: BaseDePrueba;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockEnfocar = null;
    base = await crearBaseDePrueba();
    const deps = dependenciasDePrueba();
    await cargarContenido(base.db, leerContenidoPrueba(), deps);
    const { sesion } = await iniciarSesion(base.db, deps);
    Object.assign(mockDatos, { db: base.db, dependencias: deps, sesion });
    await registrarVisita(base.db, { entrada: 'EST-01', metodo: 'qr' }, deps);
    await registrarVisita(base.db, { entrada: 'EST-08', metodo: 'qr' }, deps);
  });
  afterEach(() => base.limpiar());

  async function montarCon(dimensiones: Partial<typeof mockDimensiones>) {
    mockDimensiones = { width: 360, height: 640, scale: 2, fontScale: 1, ...dimensiones };
    await render(<Pasaporte />);
    await screen.findByTestId('pasaporte-avance');
  }

  it.each([1.3, 1.2999999, 2])(
    'con fontScale %s pasa a una lista de una columna (hexágono + texto)',
    async (fontScale) => {
      await montarCon({ fontScale });
      expect(screen.queryByTestId('pasaporte-panal')).toBeNull();
      const lista = within(screen.getByTestId('pasaporte-lista'));
      const filas = lista.getAllByRole('button');
      expect(filas).toHaveLength(8);
      expect(filas.map((f) => f.props.accessibilityLabel)).toEqual([
        'Estación 1, Ciclo de la vida, Sello obtenido',
        'Estación 2, Flora local, Siguiente',
        'Estación 3, Fauna local, Pendiente',
        'Estación 4, Proyecto hidroeléctrico, Pendiente',
        'Estación 5, Comuna de Quilaco, Pendiente',
        'Estación 6, Comuna de Santa Bárbara, Pendiente',
        'Estación 7, Destino turístico, Pendiente',
        'Estación 8, Tour de la Energía, Sello obtenido y completada',
      ]);
      // El estado en texto lo dice el chip de la fila (crece sin tope); el nombre también se ve.
      expect(lista.getAllByText('Sello obtenido')).toHaveLength(1);
      expect(lista.getAllByText('Completada')).toHaveLength(1);
      expect(lista.getAllByText('Siguiente')).toHaveLength(1);
      expect(lista.getAllByText('Pendiente')).toHaveLength(5);
      expect(lista.getByText('Tour de la Energía')).toBeTruthy();
      // El avance se apila en columna.
      expect(estilo(screen.getByTestId('pasaporte-avance-texto')).flexDirection).toBeUndefined();

      // Igual que en el panal: obtenida abre, pendiente no.
      await fireEvent.press(screen.getByTestId('fila-EST-08'));
      expect(mockPush).toHaveBeenLastCalledWith('/estacion/EST-08');
      mockPush.mockClear();
      await fireEvent.press(screen.getByTestId('fila-EST-03'));
      expect(mockPush).not.toHaveBeenCalled();
      expect(screen.getByTestId('aviso-pendiente')).toBeTruthy();
    },
  );

  it('con 1,15 (nivel anterior de Android) sigue en panal', async () => {
    await montarCon({ fontScale: 1.15 });
    expect(screen.getByTestId('pasaporte-panal')).toBeTruthy();
    expect(screen.queryByTestId('pasaporte-lista')).toBeNull();
    expect(estilo(screen.getByTestId('pasaporte-avance-texto')).flexDirection).toBe('row');
  });

  it('teléfono (360 dp): hexágonos que reparten el ancho (≥ mediano, ≤ grande) sin salirse', async () => {
    await montarCon({ width: 360 });
    const panal = estilo(screen.getByTestId('pasaporte-panal'));
    expect(panal.width as number).toBeLessThanOrEqual(360 - 32);
    const ancho = estilo(screen.getByTestId('sello-EST-01')).width as number;
    expect(ancho).toBeGreaterThanOrEqual(hexagono.mediano);
    expect(ancho).toBeLessThanOrEqual(hexagono.grande);
  });

  it('iPad (820 dp): hexágonos grandes y panal centrado dentro del ancho de contenido', async () => {
    await montarCon({ width: 820, height: 1180 });
    expect(estilo(screen.getByTestId('sello-EST-01')).width).toBe(hexagono.grande);
    const panal = estilo(screen.getByTestId('pasaporte-panal'));
    expect(panal.alignSelf).toBe('center');
    expect(panal.width as number).toBeLessThanOrEqual(640);
  });

  it('pantalla muy angosta (280 dp): usa la lista aunque la letra sea normal', async () => {
    await montarCon({ width: 280 });
    expect(screen.queryByTestId('pasaporte-panal')).toBeNull();
    expect(screen.getByTestId('pasaporte-lista')).toBeTruthy();
  });
});

describe('Pasaporte: recarga y errores', () => {
  let base: BaseDePrueba;

  beforeEach(async () => {
    jest.clearAllMocks();
    jest.restoreAllMocks();
    mockEnfocar = null;
    mockDimensiones = { width: 360, height: 640, scale: 2, fontScale: 1 };
    base = await crearBaseDePrueba();
    const deps = dependenciasDePrueba();
    await cargarContenido(base.db, leerContenidoPrueba(), deps);
    const { sesion } = await iniciarSesion(base.db, deps);
    Object.assign(mockDatos, { db: base.db, dependencias: deps, sesion });
  });
  afterEach(() => base.limpiar());

  it('al volver a la pestaña relee: aparece el sello nuevo, sin parpadeo de «Cargando»', async () => {
    await render(<Pasaporte />);
    expect(await screen.findByText('0 de 8 sellos')).toBeTruthy();

    await registrarVisita(
      base.db,
      { entrada: 'EST-04', metodo: 'manual' },
      mockDatos.dependencias as never,
    );
    await act(async () => {
      mockEnfocar?.();
      // Mientras relee se mantiene lo último mostrado.
      expect(screen.queryByText('Cargando tu pasaporte…')).toBeNull();
    });
    expect(await screen.findByText('1 de 8 sellos')).toBeTruthy();
    expect(screen.getByText('13 %')).toBeTruthy();
    expect(
      screen.getByLabelText('Estación 4, Proyecto hidroeléctrico, Sello obtenido'),
    ).toBeTruthy();
    expect(screen.getByRole('progressbar').props.accessibilityValue.now).toBe(1);
  });

  it('si la lectura falla muestra el error y permite reintentar', async () => {
    jest.spyOn(consultas, 'pasaporteSesion').mockRejectedValueOnce(new Error('SQLite'));
    await render(<Pasaporte />);
    expect(
      await screen.findByText('No pudimos mostrar tu pasaporte. Intenta de nuevo.'),
    ).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('0 de 8 sellos')).toBeTruthy();
  });
});

describe('Pasaporte: insignias (HU10, RN07, CP-08)', () => {
  let base: BaseDePrueba;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockEnfocar = null;
    mockDimensiones = { width: 360, height: 640, scale: 2, fontScale: 1 };
    reiniciarSellosVistos();
    base = await crearBaseDePrueba();
    const deps = dependenciasDePrueba();
    await cargarContenido(base.db, leerContenidoPrueba(), deps);
    const { sesion } = await iniciarSesion(base.db, deps);
    Object.assign(mockDatos, { db: base.db, dependencias: deps, sesion });
  });
  afterEach(() => base.limpiar());

  const visitar = (codigo: string) =>
    registrarVisita(base.db, { entrada: codigo, metodo: 'qr' }, mockDatos.dependencias as never);

  async function montar() {
    await render(<Pasaporte />);
    await screen.findByTestId('pasaporte-insignias-carrusel');
  }

  const tarjetas = () =>
    within(screen.getByTestId('pasaporte-insignias'))
      .getAllByRole('button')
      .map((b) => String(b.props.accessibilityLabel));

  it('por obtener: «2 de 3» y su condición; el total sale del contenido', async () => {
    await visitar('EST-01');
    await visitar('EST-05');
    await montar();
    expect(screen.getByRole('header', { name: 'Insignias · 0 de 4' })).toBeTruthy();
    expect(tarjetas()[0]).toBe('Primeros pasos, Por obtener, 2 de 3, Visita 3 estaciones');
    expect(tarjetas()).toHaveLength(4);
    const primera = within(screen.getByTestId('insignia-1'));
    expect(primera.getByText('Por obtener · 2 de 3')).toBeTruthy();
    expect(primera.getByText('Visita 3 estaciones')).toBeTruthy();
  });

  it('CP-08: con tres estaciones «Primeros pasos» queda obtenida; el progreso no pasa de la meta', async () => {
    for (const codigo of ['EST-01', 'EST-02', 'EST-03', 'EST-04']) await visitar(codigo);
    await montar();
    // Con esas estaciones también se descubren 6 especies: «Naturalista» queda obtenida.
    expect(screen.getByRole('header', { name: 'Insignias · 2 de 4' })).toBeTruthy();
    // 4 visitas con meta 3: «3 de 3», nunca «4 de 3».
    expect(tarjetas()[0]).toBe('Primeros pasos, Obtenida, 3 de 3, Visita 3 estaciones');
    expect(within(screen.getByTestId('insignia-1')).getByText('Obtenida')).toBeTruthy();
    // Orden por familia y dificultad: Recorrido (3 y 8), Naturaleza, Desafíos.
    expect(tarjetas()[1]).toBe(
      'Pasaporte completo, Por obtener, 4 de 8, Completa el recorrido: visita las 8 estaciones',
    );
    expect(tarjetas().map((t) => t.split(',')[0])).toEqual([
      'Primeros pasos',
      'Pasaporte completo',
      'Naturalista',
      'Mente curiosa',
    ]);
  });

  it('el detalle abre con la fecha y la barra, y se cierra con «Cerrar» y con atrás', async () => {
    for (const codigo of ['EST-01', 'EST-02', 'EST-03']) await visitar(codigo);
    await montar();

    await fireEvent.press(screen.getByTestId('insignia-1'));
    const modal = within(screen.getByTestId('modal-insignia-tarjeta'));
    expect(modal.getByRole('header', { name: 'Primeros pasos' })).toBeTruthy();
    // dependenciasDePrueba parte el 2026-11-02 a las 10:00 UTC: 2 de noviembre en la zona de Chile.
    expect(modal.getByText('Obtenida el 2 de noviembre de 2026')).toBeTruthy();
    expect(modal.getByRole('progressbar').props.accessibilityValue).toEqual({
      min: 0,
      max: 3,
      now: 3,
      text: '3 de 3',
    });
    await fireEvent.press(modal.getByRole('button', { name: 'Cerrar' }));
    expect(screen.queryByTestId('modal-insignia-tarjeta')).toBeNull();

    // «Mente curiosa» (sin desafíos respondidos): sin fecha y con su avance.
    await fireEvent.press(screen.getByTestId('insignia-3'));
    expect(screen.getByRole('header', { name: 'Mente curiosa' })).toBeTruthy();
    expect(screen.queryByText(/Obtenida el/)).toBeNull();
    expect(
      screen.getByRole('progressbar', { name: /Mente curiosa/ }).props.accessibilityValue.now,
    ).toBe(0);
    await fireEvent(screen.getByTestId('modal-insignia'), 'requestClose');
    expect(screen.queryByTestId('modal-insignia-tarjeta')).toBeNull();
  });

  it('con letra grande (fontScale 1,3) las insignias pasan a una lista vertical', async () => {
    mockDimensiones = { ...mockDimensiones, fontScale: 1.3 };
    await render(<Pasaporte />);
    const lista = await screen.findByTestId('pasaporte-insignias-lista');
    expect(screen.queryByTestId('pasaporte-insignias-carrusel')).toBeNull();
    expect(within(lista).getAllByRole('button')).toHaveLength(4);
  });
});

describe('Pasaporte: estampado de sellos nuevos', () => {
  let base: BaseDePrueba;
  let timing: jest.SpyInstance;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockEnfocar = null;
    mockDimensiones = { width: 360, height: 640, scale: 2, fontScale: 1 };
    reiniciarSellosVistos();
    vaciarAvisos();
    timing = jest.spyOn(Animated, 'timing');
    base = await crearBaseDePrueba();
    const deps = dependenciasDePrueba();
    await cargarContenido(base.db, leerContenidoPrueba(), deps);
    const { sesion } = await iniciarSesion(base.db, deps);
    Object.assign(mockDatos, { db: base.db, dependencias: deps, sesion });
  });
  afterEach(() => {
    timing.mockRestore();
    base.limpiar();
  });

  const visitar = (codigo: string) =>
    registrarVisita(base.db, { entrada: codigo, metodo: 'qr' }, mockDatos.dependencias as never);
  // Camino real del lector (QR o código escrito): avisa el sello nuevo al Pasaporte.
  const abrir = (codigo: string) =>
    abrirEstacionPorCodigo(base.db, mockDatos.dependencias as never, codigo, 'qr');
  /** Sellos animados (cada uno llama 2 veces a Animated.timing: escala y opacidad). */
  const animaciones = () => timing.mock.calls.length / 2;

  async function montar() {
    await render(<Pasaporte />);
    await screen.findByTestId('pasaporte-panal');
    // Deja resolver la consulta de «reducir movimiento».
    await act(async () => {});
  }

  async function volverALaPestana() {
    await act(async () => {
      mockLimpiar?.();
      mockEnfocar?.();
    });
    await act(async () => {});
  }

  it('al abrir la app no se anima nada (los sellos que ya existían aparecen quietos)', async () => {
    await visitar('EST-01');
    await visitar('EST-02');
    await montar();
    expect(screen.getByText('2 de 8 sellos')).toBeTruthy();
    expect(timing).not.toHaveBeenCalled();
  });

  it('un sello obtenido después de la última vista se estampa una sola vez', async () => {
    await montar();
    await abrir('EST-04');
    await volverALaPestana();
    expect(await screen.findByText('1 de 8 sellos')).toBeTruthy();
    await waitFor(() => expect(animaciones()).toBe(1));
    for (const [, config] of timing.mock.calls) {
      expect(config).toMatchObject({ toValue: 1, useNativeDriver: true });
    }

    // Volver otra vez a la pestaña no lo repite.
    await volverALaPestana();
    expect(screen.getByText('1 de 8 sellos')).toBeTruthy();
    expect(animaciones()).toBe(1);
  });

  it('un sello obtenido antes de ver el Pasaporte por primera vez también se estampa', async () => {
    await abrir('EST-03');
    await montar();
    await waitFor(() => expect(animaciones()).toBe(1));
  });

  it('con «reducir movimiento» no hay animación: el sello aparece directo', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    await montar();
    await abrir('EST-04');
    await volverALaPestana();
    expect(await screen.findByText('1 de 8 sellos')).toBeTruthy();
    expect(timing).not.toHaveBeenCalled();
    expect(estilo(screen.getByTestId('sello-EST-04-estampado')).opacity).toBe(1);
  });
});
