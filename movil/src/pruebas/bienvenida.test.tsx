import { AccessibilityInfo, PixelRatio, Platform, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

import Bienvenida from '@/app/bienvenida';
import { ProveedorIdioma } from '@/idiomas/Idioma';
import {
  AVISO_BORRADO_VACIO,
  ContextoSincronizacion,
  VALOR_SIN_SINCRONIZADOR,
  type AvisoBorrado as EstadoAvisoBorrado,
} from '@/sincronizacion/useSincronizacion';
import {
  altoBoton,
  altoLogoCentro,
  altoLogoCompacto,
  altoMaximoMascota,
  altoMinimoMascota,
  anchoLogoCentro,
  anchoLogoCompacto,
  anchoMaximoLogoCentro,
  anchoMaximoLogoCompacto,
  colores,
  escalaMaximaDisplay,
  espaciado,
  grosorBorde,
  hexagono,
  holguraDisplay,
  proporcionHexagono,
  sombraForma,
  tamanoIcono,
  tipografia,
} from '@/tema';
import { FONDO_TELEFONO } from '@/ui';

const oculto = { includeHiddenElements: true } as const;
// react-native-svg entrega los colores como ARGB sin signo en `payload`.
const NEGROS = [colores.texto, colores.sombra, colores.oscuroEscaner].map((hex) =>
  parseInt(`FF${hex.slice(1)}`, 16),
);

const mockReplace = jest.fn();
const mockUseDatos = jest.fn();
const mockIniciarSesion = jest.fn();
const mockTotalEstaciones = jest.fn();
let mockDimensiones = { width: 360, height: 640, scale: 2, fontScale: 1 };

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-secure-store', () => ({ setItemAsync: jest.fn().mockResolvedValue(undefined) }));
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockDimensiones,
}));
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    useRouter: () => ({ replace: mockReplace }),
    Redirect: ({ href }: { href: string }) => <Text testID="redireccion">{href}</Text>,
  };
});
jest.mock('@/datos/expo/ProveedorDatos', () => ({ useDatos: () => mockUseDatos() }));
jest.mock('@/datos/consultas', () => ({
  totalEstacionesInstaladas: (...args: unknown[]) => mockTotalEstaciones(...args),
}));
jest.mock('@/datos/repoSesion', () => ({
  iniciarSesion: (...args: unknown[]) => mockIniciarSesion(...args),
}));

const db = { id: 'db' };
const dependencias = { id: 'dep' };
const refrescarSesion = jest.fn();

function datos(sesion: unknown = null) {
  mockUseDatos.mockReturnValue({ db, dependencias, sesion, refrescarSesion });
}

/** BotonHex dibuja su forma después de medirse: simula el layout. */
async function medirBoton() {
  await fireEvent(screen.getByRole('button', { name: 'Comenzar recorrido' }), 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 320, height: 66 } },
  });
}

// ---------------------------------------------------------------------------------------------------
// Simulación del layout. Jest no calcula layout (no hay Yoga): esta estimación, hecha con los tokens y
// el número de líneas que ocupa cada texto, reemplaza a Yoga para decidir qué medidas reportan onLayout y
// onContentSizeChange. La verificación final es en el teléfono.
// ---------------------------------------------------------------------------------------------------

type Telefono = { ancho: number; alto: number; barraEstado: number; barraNavegacion: number };
type Lineas = { saludo: number; subtitulo: number; garantias: readonly number[]; boton: number };

// Peor caso común: Android de 360 × 640 dp con barra de estado (24) y navegación de 3 botones (48).
const TELEFONO: Telefono = { ancho: 360, alto: 640, barraEstado: 24, barraNavegacion: 48 };
// Teléfono alto (412 × 915 dp), con las mismas barras.
const TELEFONO_ALTO: Telefono = { ancho: 412, alto: 915, barraEstado: 24, barraNavegacion: 48 };
// Emulador Android de la revisión: 1080 × 2280 px a densidad 2,75 ≈ 393 × 829 dp, mismas barras.
const TELEFONO_393: Telefono = { ancho: 393, alto: 829, barraEstado: 24, barraNavegacion: 48 };
// Interlineado por defecto de la fuente del sistema (Roboto ≈ 1,17 × tamaño).
const INTERLINEADO_SISTEMA = 1.17;

// Líneas que ocupa cada texto en 360 dp. «¡Te damos la bienvenida!» en Oswald 34 mide ~330 dp y la píldora
// deja ~296 dp útiles: va en 2 líneas (también a 1,5×, el tope de Oswald). A escala 2 el resto se parte más.
const LINEAS_POR_ESCALA: Record<1 | 2, Lineas> = {
  1: { saludo: 2, subtitulo: 2, garantias: [1, 2, 1], boton: 1 },
  2: { saludo: 2, subtitulo: 4, garantias: [2, 3, 2], boton: 2 },
};
// En 412 dp el saludo cabe en una línea.
const LINEAS_TELEFONO_ALTO: Lineas = { saludo: 1, subtitulo: 2, garantias: [1, 2, 1], boton: 1 };
// En 393 dp el saludo (~330 dp) apenas no cabe en los ~329 dp de la píldora: peor caso, 2 líneas.
const LINEAS_393: Lineas = { saludo: 2, subtitulo: 2, garantias: [1, 2, 1], boton: 1 };

function estimarAltos(
  escala: 1 | 2,
  telefono: Telefono = TELEFONO,
  n: Lineas = LINEAS_POR_ESCALA[escala],
) {
  const lineaCuerpo = Math.ceil(tipografia.cuerpo.fontSize * INTERLINEADO_SISTEMA * escala);
  const lineaBoton = Math.ceil(tipografia.boton.fontSize * INTERLINEADO_SISTEMA * escala);
  const { fontSize, lineHeight } = tipografia.display.mediano;
  // Oswald crece solo hasta su tope (maxFontSizeMultiplier), igual que su holgura.
  const escalaDisplay = Math.min(escala, escalaMaximaDisplay);
  const holgura = 2 * Math.ceil(fontSize * holguraDisplay * escalaDisplay);
  const lineaDisplay = lineHeight * escalaDisplay;

  const columna = espaciado.sm + espaciado.md; // arriba compacto, abajo el de Pantalla
  const saludo = n.saludo * lineaDisplay + holgura + 2 * espaciado.xs;
  const superior = altoLogoCentro + espaciado.md + saludo;
  const garantias =
    2 * espaciado.sm +
    n.garantias.reduce((s, l) => s + Math.max(tamanoIcono.normal, l * lineaCuerpo), 0);
  const tarjeta =
    2 * espaciado.md +
    2 * grosorBorde.fino +
    n.subtitulo * lineaCuerpo +
    espaciado.sm +
    garantias +
    espaciado.sm +
    altoLogoCompacto;
  const inferior = espaciado.md + tarjeta; // la mascota no pide alto propio
  const boton =
    Math.max(hexagono.pequeno * proporcionHexagono, n.boton * lineaBoton) +
    2 * espaciado.xs +
    sombraForma.desplazamiento;
  const pie = grosorBorde.fino + 2 * espaciado.sm + boton;

  const areaSegura = telefono.alto - telefono.barraEstado - telefono.barraNavegacion;
  const visor = areaSegura - pie;
  const natural = columna + superior + inferior;
  const libre = Math.max(0, visor - natural);
  const banda = Math.min(libre, altoMaximoMascota);
  return { visor, natural, banda, contenido: Math.max(visor, natural) };
}

/** Monta Bienvenida con la escala de letra dada y le reporta las medidas estimadas. */
async function montarEnTelefono(
  escala: 1 | 2,
  telefono: Telefono = TELEFONO,
  lineas: Lineas = LINEAS_POR_ESCALA[escala],
) {
  mockDimensiones = { width: telefono.ancho, height: telefono.alto, scale: 2, fontScale: escala };
  jest.spyOn(PixelRatio, 'getFontScale').mockReturnValue(escala);
  const altos = estimarAltos(escala, telefono, lineas);
  await render(<Bienvenida />);
  const visor = screen.getByTestId('pantalla-desplazable');
  await fireEvent(visor, 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: telefono.ancho, height: altos.visor } },
  });
  // El contenedor del ScrollView crece al menos hasta el visor (flexGrow 1).
  await fireEvent(visor, 'contentSizeChange', telefono.ancho, altos.contenido);
  await fireEvent(screen.getByTestId('bienvenida-mascota-banda', oculto), 'layout', {
    nativeEvent: {
      layout: { x: 0, y: 0, width: telefono.ancho - 2 * espaciado.md, height: altos.banda },
    },
  });
  return altos;
}

type Nodo = { props: Record<string, unknown>; parent: Nodo | null };

/**
 * Superficie de la paleta sobre la que va un texto: el primer ancestro con fondo propio (blanco o la
 * píldora verde) o la forma naranja de un botón. Ningún texto puede quedar directo sobre el paisaje.
 */
function superficieDe(texto: Nodo): string | null {
  for (let nodo = texto.parent; nodo !== null; nodo = nodo.parent) {
    if (nodo.props.testID === 'pantalla-fondo') return null;
    const estilo = StyleSheet.flatten(
      (typeof nodo.props.style === 'function'
        ? (nodo.props.style as (e: { pressed: boolean }) => unknown)({ pressed: false })
        : nodo.props.style) as never,
    );
    const fondo = estilo?.backgroundColor;
    if (fondo === colores.fondo || fondo === colores.verde) return String(fondo);
    if (
      nodo.props.accessibilityRole === 'button' &&
      within(nodo as never).queryByTestId('botonhex-forma', oculto) !== null
    ) {
      // BotonHex dibuja su forma (acento, texto oscuro 7,37:1) detrás del texto.
      return colores.acento;
    }
  }
  return null;
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.restoreAllMocks();
  mockDimensiones = { width: 360, height: 640, scale: 2, fontScale: 1 };
  refrescarSesion.mockResolvedValue(null);
  mockIniciarSesion.mockResolvedValue({ sesion: {}, nueva: true });
  mockTotalEstaciones.mockResolvedValue(8);
  datos();
});

describe('Bienvenida', () => {
  it('permite elegir inglés antes de crear la visita, incluso con letra al 200 %', async () => {
    mockDimensiones = { width: 360, height: 640, scale: 2, fontScale: 2 };
    await render(
      <ProveedorIdioma inicial="es">
        <Bienvenida />
      </ProveedorIdioma>,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Idioma / Language, Español' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'English' }));
    await fireEvent.press(screen.getByTestId('idioma-aplicar'));
    expect(await screen.findByText('Welcome!')).toBeTruthy();
    expect(
      await screen.findByText(
        'Explore 8 stations, discover local species and complete your passport.',
      ),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Start tour' })).toBeTruthy();
    expect(mockIniciarSesion).not.toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  const construirAviso = (parcial: Partial<EstadoAvisoBorrado> = {}): EstadoAvisoBorrado => ({
    ...AVISO_BORRADO_VACIO,
    ...parcial,
  });

  const renderConAviso = (
    avisoBorrado: EstadoAvisoBorrado,
    descartarAvisoBorrado: jest.Mock = jest.fn().mockResolvedValue(undefined),
  ) =>
    render(
      <ContextoSincronizacion.Provider
        value={{ ...VALOR_SIN_SINCRONIZADOR, avisoBorrado, descartarAvisoBorrado }}
      >
        <Bienvenida />
      </ContextoSincronizacion.Provider>,
    );

  it.each([
    [construirAviso({ pendientes: 1 }), '1 borrado pendiente en el servidor.', false],
    [
      construirAviso({ confirmados: 1, hastaIdConfirmado: 4 }),
      '1 borrado confirmado por el servidor.',
      true,
    ],
    [
      construirAviso({ fallidos: 1, hastaIdFallido: 7 }),
      '1 borrado no se pudo confirmar en el servidor.',
      true,
    ],
  ] as const)(
    'muestra el estado de borrado sin identificadores técnicos y Entendido=%s',
    async (estado, texto, conEntendido) => {
      await renderConAviso(estado);
      expect(screen.getByText(texto)).toBeTruthy();
      const alerta = screen.getByRole('alert');
      expect(alerta.props.accessibilityLabel).toBe(texto);
      // Ningún UUID, token, id_aviso, cota ni código HTTP aparece en texto ni etiquetas.
      expect(alerta.props.accessibilityLabel).not.toMatch(
        /uuid|token|id_aviso|401|204|\b4\b|\b7\b/i,
      );
      if (conEntendido) {
        const boton = screen.getByRole('button', { name: 'Entendido' });
        const estilo = StyleSheet.flatten(
          typeof boton.props.style === 'function'
            ? boton.props.style({ pressed: false })
            : boton.props.style,
        );
        expect(estilo.minHeight).toBeGreaterThanOrEqual(altoBoton);
        expect(estilo.minHeight).toBeGreaterThanOrEqual(48);
      } else {
        expect(screen.queryByRole('button', { name: 'Entendido' })).toBeNull();
      }
    },
  );

  it('muestra estados simultáneos y descarta usando las cotas exactas mostradas', async () => {
    const mockDescartar = jest.fn().mockResolvedValue(undefined);
    await renderConAviso(
      construirAviso({
        pendientes: 1,
        confirmados: 2,
        fallidos: 1,
        hastaIdConfirmado: 11,
        hastaIdFallido: 9,
      }),
      mockDescartar,
    );
    expect(screen.getByText('1 borrado no se pudo confirmar en el servidor.')).toBeTruthy();
    expect(screen.getByText('1 borrado pendiente en el servidor.')).toBeTruthy();
    expect(screen.getByText('2 borrados confirmados por el servidor.')).toBeTruthy();
    const alerta = screen.getByRole('alert');
    expect(alerta.props.accessibilityLabel).not.toMatch(/\b9\b|\b11\b/);

    await fireEvent.press(screen.getByRole('button', { name: 'Entendido' }));
    await waitFor(() =>
      expect(mockDescartar).toHaveBeenCalledWith({
        hastaIdConfirmado: 11,
        hastaIdFallido: 9,
      }),
    );
  });

  it('si falla el descarte por SQLite, conserva el aviso, libera el botón y permite reintentar', async () => {
    let rechazar: (error: Error) => void = () => undefined;
    const mockDescartar = jest
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise<void>((_res, rej) => {
            rechazar = rej;
          }),
      )
      .mockResolvedValueOnce(undefined);

    await renderConAviso(construirAviso({ fallidos: 1, hastaIdFallido: 5 }), mockDescartar);
    const boton = screen.getByRole('button', { name: 'Entendido' });
    await fireEvent.press(boton);
    expect(screen.getByRole('button', { name: 'Entendido' }).props.accessibilityState).toEqual({
      disabled: true,
      busy: true,
    });

    await act(async () => {
      rechazar(new Error('SQLite ocupado'));
    });

    expect(screen.getByText('1 borrado no se pudo confirmar en el servidor.')).toBeTruthy();
    const botonReintento = screen.getByRole('button', { name: 'Entendido' });
    expect(botonReintento.props.accessibilityState).toEqual({ disabled: false, busy: false });

    await fireEvent.press(botonReintento);
    await waitFor(() => expect(mockDescartar).toHaveBeenCalledTimes(2));
    expect(mockDescartar).toHaveBeenLastCalledWith({
      hastaIdConfirmado: null,
      hastaIdFallido: 5,
    });
  });

  it('permite comenzar otro recorrido sin pulsar Entendido y sin descartar el aviso', async () => {
    const mockDescartar = jest.fn().mockResolvedValue(undefined);
    await renderConAviso(construirAviso({ fallidos: 1, hastaIdFallido: 3 }), mockDescartar);
    await fireEvent.press(screen.getByRole('button', { name: 'Comenzar recorrido' }));
    await waitFor(() => expect(refrescarSesion).toHaveBeenCalledTimes(1));
    expect(mockIniciarSesion).toHaveBeenCalledWith(db, dependencias);
    expect(mockDescartar).not.toHaveBeenCalled();
  });

  it('en iOS anuncia una vez sin duplicados y re-anuncia un nuevo fallo aunque el conteo siga en 1', async () => {
    const osOriginal = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
    const anunciar = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => undefined);
    try {
      const aviso1 = construirAviso({ fallidos: 1, hastaIdFallido: 1 });
      const vista = await renderConAviso(aviso1);
      await waitFor(() => expect(anunciar).toHaveBeenCalledTimes(1));
      expect(anunciar).toHaveBeenCalledWith('1 borrado no se pudo confirmar en el servidor.');

      // Re-render con el mismo aviso y misma cota: no duplica el anuncio.
      await vista.rerender(
        <ContextoSincronizacion.Provider
          value={{ ...VALOR_SIN_SINCRONIZADOR, avisoBorrado: { ...aviso1 } }}
        >
          <Bienvenida />
        </ContextoSincronizacion.Provider>,
      );
      expect(anunciar).toHaveBeenCalledTimes(1);

      // Nuevo fallo con cota distinta manteniendo fallidos = 1: vuelve a anunciar sin exponer la cota.
      await vista.rerender(
        <ContextoSincronizacion.Provider
          value={{
            ...VALOR_SIN_SINCRONIZADOR,
            avisoBorrado: construirAviso({ fallidos: 1, hastaIdFallido: 2 }),
          }}
        >
          <Bienvenida />
        </ContextoSincronizacion.Provider>,
      );
      await waitFor(() => expect(anunciar).toHaveBeenCalledTimes(2));
      expect(anunciar).toHaveBeenLastCalledWith('1 borrado no se pudo confirmar en el servidor.');
    } finally {
      Object.defineProperty(Platform, 'OS', { value: osOriginal, configurable: true });
    }
  });

  it('en Android evita duplicados con liveRegion y reanuncia nuevos fallos y confirmaciones con igual texto', async () => {
    const osOriginal = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    const anunciar = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => undefined);
    try {
      const fallo1 = construirAviso({ fallidos: 1, hastaIdFallido: 1 });
      const vista = await renderConAviso(fallo1);
      // Primer aviso en Android: lo anuncia accessibilityLiveRegion, sin duplicarlo.
      expect(anunciar).not.toHaveBeenCalled();

      // Re-render con idéntica clave: no anuncia.
      await vista.rerender(
        <ContextoSincronizacion.Provider
          value={{ ...VALOR_SIN_SINCRONIZADOR, avisoBorrado: { ...fallo1 } }}
        >
          <Bienvenida />
        </ContextoSincronizacion.Provider>,
      );
      expect(anunciar).not.toHaveBeenCalled();

      // Nuevo fallo con el mismo contador (texto idéntico, cota 1 -> 2): reanuncia sin exponer cota.
      await vista.rerender(
        <ContextoSincronizacion.Provider
          value={{
            ...VALOR_SIN_SINCRONIZADOR,
            avisoBorrado: construirAviso({ fallidos: 1, hastaIdFallido: 2 }),
          }}
        >
          <Bienvenida />
        </ContextoSincronizacion.Provider>,
      );
      await waitFor(() => expect(anunciar).toHaveBeenCalledTimes(1));
      expect(anunciar).toHaveBeenLastCalledWith('1 borrado no se pudo confirmar en el servidor.');

      // Cambio de texto visible (fallidos 1 -> 2): queda a cargo de accessibilityLiveRegion.
      await vista.rerender(
        <ContextoSincronizacion.Provider
          value={{
            ...VALOR_SIN_SINCRONIZADOR,
            avisoBorrado: construirAviso({ fallidos: 2, hastaIdFallido: 3 }),
          }}
        >
          <Bienvenida />
        </ContextoSincronizacion.Provider>,
      );
      expect(anunciar).toHaveBeenCalledTimes(1);

      // Pasa a confirmación (cambio de texto visible -> liveRegion), luego nueva confirmación igual texto (cota 4 -> 5).
      await vista.rerender(
        <ContextoSincronizacion.Provider
          value={{
            ...VALOR_SIN_SINCRONIZADOR,
            avisoBorrado: construirAviso({ confirmados: 1, hastaIdConfirmado: 4 }),
          }}
        >
          <Bienvenida />
        </ContextoSincronizacion.Provider>,
      );
      expect(anunciar).toHaveBeenCalledTimes(1);

      await vista.rerender(
        <ContextoSincronizacion.Provider
          value={{
            ...VALOR_SIN_SINCRONIZADOR,
            avisoBorrado: construirAviso({ confirmados: 1, hastaIdConfirmado: 5 }),
          }}
        >
          <Bienvenida />
        </ContextoSincronizacion.Provider>,
      );
      await waitFor(() => expect(anunciar).toHaveBeenCalledTimes(2));
      expect(anunciar).toHaveBeenLastCalledWith('1 borrado confirmado por el servidor.');
      expect(anunciar.mock.calls.flat().join(' ')).not.toMatch(/\b2\b|\b5\b|uuid|token|id_aviso/i);

      // Resumen vacío y pantalla inactiva (con sesión activa) no anuncian.
      await vista.rerender(
        <ContextoSincronizacion.Provider
          value={{ ...VALOR_SIN_SINCRONIZADOR, avisoBorrado: AVISO_BORRADO_VACIO }}
        >
          <Bienvenida />
        </ContextoSincronizacion.Provider>,
      );
      datos({ uuid_sesion: 's1', consentimiento: null });
      await vista.rerender(
        <ContextoSincronizacion.Provider
          value={{
            ...VALOR_SIN_SINCRONIZADOR,
            avisoBorrado: construirAviso({ fallidos: 1, hastaIdFallido: 6 }),
          }}
        >
          <Bienvenida />
        </ContextoSincronizacion.Provider>,
      );
      await vista.rerender(
        <ContextoSincronizacion.Provider
          value={{
            ...VALOR_SIN_SINCRONIZADOR,
            avisoBorrado: construirAviso({ fallidos: 1, hastaIdFallido: 7 }),
          }}
        >
          <Bienvenida />
        </ContextoSincronizacion.Provider>,
      );
      expect(anunciar).toHaveBeenCalledTimes(2);
    } finally {
      Object.defineProperty(Platform, 'OS', { value: osOriginal, configurable: true });
    }
  });

  it('con aviso de borrado al 200 % habilita desplazamiento y mantiene Comenzar recorrido al pie sin recortes', async () => {
    mockDimensiones = { width: TELEFONO.ancho, height: TELEFONO.alto, scale: 2, fontScale: 2 };
    jest.spyOn(PixelRatio, 'getFontScale').mockReturnValue(2);
    const altos = estimarAltos(2);
    await renderConAviso(
      construirAviso({
        pendientes: 1,
        confirmados: 1,
        fallidos: 1,
        hastaIdConfirmado: 2,
        hastaIdFallido: 1,
      }),
    );
    const visor = screen.getByTestId('pantalla-desplazable');
    await fireEvent(visor, 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: TELEFONO.ancho, height: altos.visor } },
    });
    await fireEvent(visor, 'contentSizeChange', TELEFONO.ancho, altos.contenido + 220);
    expect(visor.props.scrollEnabled).toBe(true);
    expect(screen.getByText('1 borrado no se pudo confirmar en el servidor.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Entendido' })).toBeTruthy();
    const pie = screen.getByTestId('pantalla-pie');
    expect(within(pie).getByRole('button', { name: 'Comenzar recorrido' })).toBeTruthy();
    for (const t of screen.queryAllByText(/.+/, oculto)) {
      expect(t.props.numberOfLines).toBeUndefined();
      expect(t.props.allowFontScaling).not.toBe(false);
      expect(StyleSheet.flatten(t.props.style)?.height).toBeUndefined();
    }
  });

  it('el logo (compacto) tiene ancho y alto numéricos desde los tokens', async () => {
    await render(<Bienvenida />);
    const logo = screen.getByLabelText('Colbún');
    const estilo = StyleSheet.flatten(logo.props.style);
    expect(estilo.width).toBe(anchoLogoCompacto);
    expect(estilo.height).toBe(altoLogoCompacto);
    expect(typeof estilo.width).toBe('number');
    expect(typeof estilo.height).toBe('number');
    expect(estilo.aspectRatio).toBeUndefined();
    expect(estilo.maxWidth).toBe(anchoMaximoLogoCompacto);
    // Siempre sobre blanco (04_marca.md): dentro de la tarjeta.
    expect(within(screen.getByTestId('bienvenida-tarjeta')).getByLabelText('Colbún')).toBe(logo);
    expect(logo.props.contentFit).toBe('contain');
  });

  it('muestra el logo del Centro, el saludo, las tres garantías, el logo de Colbún y el botón', async () => {
    await render(<Bienvenida />);
    const logoCentro = screen.getByLabelText('Angostura del Biobío, Quilaco y Santa Bárbara');
    expect(logoCentro.props.accessible).toBe(true);
    expect(logoCentro.props.accessibilityRole).toBe('image');
    expect(screen.getByRole('header', { name: '¡Te damos la bienvenida!' })).toBeTruthy();
    const logo = screen.getByLabelText('Colbún');
    expect(logo.props.accessible).toBe(true);
    expect(logo.props.accessibilityRole).toBe('image');
    expect(screen.getByText('Funciona sin internet.')).toBeTruthy();
    expect(screen.getByText(/Es gratis y voluntaria/)).toBeTruthy();
    // «Sin cuenta» se unió a la tercera garantía.
    expect(screen.getByText('No te pide cuenta ni datos personales.')).toBeTruthy();
    expect(screen.queryByText(/sesión anónima/)).toBeNull();
    // Sin la etiqueta «Ilustración provisional»: fondo y mascota son del Centro (07 §1).
    expect(screen.queryByText(/Ilustración provisional/i, oculto)).toBeNull();
    expect(screen.getByRole('button', { name: 'Comenzar recorrido' })).toBeTruthy();
  });

  it('el logo del Centro tiene 240 pt desde los tokens y se achica sin deformarse', async () => {
    await render(<Bienvenida />);
    const logo = screen.getByLabelText('Angostura del Biobío, Quilaco y Santa Bárbara');
    const estilo = StyleSheet.flatten(logo.props.style);
    expect(estilo.width).toBe(anchoLogoCentro);
    expect(anchoLogoCentro).toBe(240);
    expect(estilo.height).toBe(altoLogoCentro);
    expect(estilo.maxWidth).toBe(anchoMaximoLogoCentro);
    expect(logo.props.contentFit).toBe('contain');
  });

  it('el saludo es un único encabezado centrado, en Oswald mediano, oscuro sobre píldora verde', async () => {
    await render(<Bienvenida />);
    const saludo = screen.getByText('¡Te damos la bienvenida!');
    const e = StyleSheet.flatten(saludo.props.style);
    expect(e.fontFamily).toBe(tipografia.display.mediano.fontFamily);
    expect(e.lineHeight).toBe(tipografia.display.mediano.lineHeight);
    expect(e.paddingTop).toBeGreaterThan(0);
    expect(e.height).toBeUndefined();
    expect(e.textAlign).toBe('center');
    expect(e.color).toBe(colores.texto); // nunca blanco sobre verde (2,34:1)
    const pildora = StyleSheet.flatten(screen.getByTestId('bienvenida-saludo').props.style);
    expect(pildora.backgroundColor).toBe(colores.verde);
    expect(pildora.height).toBeUndefined();
    expect(screen.getAllByRole('header')).toHaveLength(1);
  });

  it('ningún texto se trunca ni va en un contenedor de alto fijo', async () => {
    await montarEnTelefono(2);
    const textos = screen.queryAllByText(/.+/, oculto);
    expect(textos.length).toBeGreaterThan(0);
    for (const t of textos) {
      expect(t.props.numberOfLines).toBeUndefined();
      expect(t.props.allowFontScaling).not.toBe(false);
      expect(StyleSheet.flatten(t.props.style)?.height).toBeUndefined();
    }
    for (const id of [
      'pantalla-pie',
      'bienvenida-garantias',
      'bienvenida-saludo',
      'bienvenida-tarjeta',
    ]) {
      const e = StyleSheet.flatten(screen.getByTestId(id).props.style);
      expect(e.height).toBeUndefined();
      expect(e.maxHeight).toBeUndefined();
    }
  });

  describe('teléfono de 640 dp de alto', () => {
    it('con letra normal todo cabe sin desplazar; la mascota no se dibuja (decisión del usuario)', async () => {
      const altos = await montarEnTelefono(1);
      expect(altos.natural).toBeLessThanOrEqual(altos.visor);
      expect(screen.getByTestId('pantalla-desplazable').props.scrollEnabled).toBe(false);
      // En pantallas bajas la mascota es lo primero que cede: el texto conserva todo su espacio.
      expect(altos.banda).toBeLessThan(altoMinimoMascota);
      expect(screen.queryByTestId('bienvenida-mascota-imagen', oculto)).toBeNull();
      // El botón está al pie, fuera del área desplazable, y el pie deja ver el paisaje.
      const pie = screen.getByTestId('pantalla-pie');
      expect(within(pie).getByRole('button', { name: 'Comenzar recorrido' })).toBeTruthy();
      expect(
        within(screen.getByTestId('pantalla-desplazable')).queryByRole('button', {
          name: 'Comenzar recorrido',
        }),
      ).toBeNull();
      expect(StyleSheet.flatten(pie.props.style).backgroundColor).toBe(colores.transparente);
      expect(StyleSheet.flatten(pie.props.style).borderTopColor).toBe(colores.transparente);
    });

    it('con letra al 200 % se puede desplazar, la mascota cede y el botón sigue visible', async () => {
      const altos = await montarEnTelefono(2);
      expect(altos.natural).toBeGreaterThan(altos.visor);
      expect(screen.getByTestId('pantalla-desplazable').props.scrollEnabled).toBe(true);
      expect(screen.queryByTestId('bienvenida-mascota-imagen', oculto)).toBeNull();
      // Todo el contenido sigue presente (se llega desplazando), nada se oculta salvo la mascota.
      expect(screen.getByText('No te pide cuenta ni datos personales.')).toBeTruthy();
      const pie = screen.getByTestId('pantalla-pie');
      expect(within(pie).getByRole('button', { name: 'Comenzar recorrido' })).toBeTruthy();
      // Con contenido detrás, el pie es blanco con borde (nada se lee a través de él).
      expect(StyleSheet.flatten(pie.props.style).borderTopColor).toBe(colores.borde);
      expect(StyleSheet.flatten(pie.props.style).backgroundColor).toBe(colores.fondo);
    });
  });

  it('en 393 × 829 dp con letra normal cabe sin desplazar y la mascota cede si otro contenido crece', async () => {
    const altos = await montarEnTelefono(1, TELEFONO_393, LINEAS_393);
    expect(altos.natural).toBeLessThanOrEqual(altos.visor);
    const visor = screen.getByTestId('pantalla-desplazable');
    expect(visor.props.scrollEnabled).toBe(false);
    // La mascota ocupa solo el alto libre: entre su mínimo y su máximo.
    const alto = () =>
      StyleSheet.flatten(screen.getByTestId('bienvenida-mascota-asomo', oculto).props.style).height;
    expect(alto()).toBeGreaterThanOrEqual(altoMinimoMascota);
    expect(alto()).toBeLessThanOrEqual(Math.min(altos.banda, altoMaximoMascota));
    // Va en la capa absoluta de la banda: no aporta alto al contenido desplazable, así que cuando otro
    // contenido crece tras el primer layout (fuente, número de estaciones) la banda puede ceder.
    expect(
      StyleSheet.flatten(screen.getByTestId('bienvenida-mascota-banda-capa', oculto).props.style)
        .position,
    ).toBe('absolute');
    const crecimiento = 20;
    await fireEvent(screen.getByTestId('bienvenida-mascota-banda', oculto), 'layout', {
      nativeEvent: {
        layout: {
          x: 0,
          y: 0,
          width: TELEFONO_393.ancho - 2 * espaciado.md,
          height: altos.banda - crecimiento,
        },
      },
    });
    await fireEvent(visor, 'contentSizeChange', TELEFONO_393.ancho, altos.visor);
    expect(alto()).toBeLessThanOrEqual(altos.banda - crecimiento);
    expect(screen.getByTestId('pantalla-desplazable').props.scrollEnabled).toBe(false);
    // El logo de Colbún queda en el área visible, dentro de la tarjeta (no bajo el pie).
    expect(
      within(screen.getByTestId('pantalla-desplazable')).getByLabelText('Colbún'),
    ).toBeTruthy();
  });

  it('en un teléfono alto la mascota se asoma sobre la tarjeta, sin pasar su alto máximo', async () => {
    const altos = await montarEnTelefono(1, TELEFONO_ALTO, LINEAS_TELEFONO_ALTO);
    expect(screen.getByTestId('pantalla-desplazable').props.scrollEnabled).toBe(false);
    expect(altos.banda).toBe(altoMaximoMascota);
    const asomo = screen.getByTestId('bienvenida-mascota-asomo', oculto);
    const alto = StyleSheet.flatten(asomo.props.style).height;
    expect(alto).toBeLessThanOrEqual(altoMaximoMascota);
    expect(alto).toBeGreaterThanOrEqual(altoMinimoMascota);
    // Oculta al lector y justo antes de la tarjeta (apoyada en su borde superior).
    const banda = screen.getByTestId('bienvenida-mascota-banda', oculto);
    expect(banda.props.accessibilityElementsHidden).toBe(true);
    expect(banda.props.importantForAccessibility).toBe('no-hide-descendants');
    const hermanos = (banda.parent as unknown as { children: unknown[] }).children;
    const tarjeta = screen.getByTestId('bienvenida-tarjeta');
    expect(hermanos.indexOf(banda)).toBeGreaterThanOrEqual(0);
    expect(hermanos.indexOf(tarjeta)).toBe(hermanos.indexOf(banda) + 1);
  });

  it('el paisaje cubre la pantalla, oculto al lector, y ningún texto va directo sobre él ni sobre la mascota', async () => {
    await montarEnTelefono(1, TELEFONO_ALTO, LINEAS_TELEFONO_ALTO);
    await medirBoton();
    const fondo = screen.getByTestId('pantalla-fondo', oculto);
    expect(fondo.props.accessibilityElementsHidden).toBe(true);
    expect(fondo.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(fondo.props.pointerEvents).toBe('none');
    // 412 dp de ancho: versión de teléfono.
    // expo-image entrega la fuente normalizada como lista.
    expect(
      [within(fondo).getByTestId('fondo-paisaje-telefono', oculto).props.source].flat(),
    ).toContainEqual(FONDO_TELEFONO);
    expect(within(fondo).queryAllByText(/.+/, oculto)).toHaveLength(0);
    const mascota = screen.getByTestId('bienvenida-mascota-banda', oculto);
    expect(within(mascota).getByTestId('bienvenida-mascota-imagen', oculto)).toBeTruthy();
    expect(within(mascota).queryAllByText(/.+/, oculto)).toHaveLength(0);
    // Cada texto va sobre una superficie de la paleta: tarjeta blanca, píldora verde o el botón.
    const textos = screen.queryAllByText(/.+/, oculto);
    expect(textos.length).toBeGreaterThan(0);
    for (const t of textos) {
      expect([colores.fondo, colores.verde, colores.acento]).toContain(
        superficieDe(t as unknown as Nodo),
      );
    }
  });

  it('el error al crear el pasaporte también va sobre superficie blanca', async () => {
    mockIniciarSesion.mockRejectedValueOnce(new Error('falla'));
    await render(<Bienvenida />);
    await fireEvent.press(screen.getByRole('button', { name: 'Comenzar recorrido' }));
    const texto = await screen.findByText('No pudimos crear tu pasaporte. Intenta de nuevo.');
    expect(superficieDe(texto as unknown as Nodo)).toBe(colores.fondo);
  });

  it('el subtítulo usa el N de estaciones del contenido (no un 8 fijo)', async () => {
    mockTotalEstaciones.mockResolvedValue(5);
    await render(<Bienvenida />);
    expect(
      await screen.findByText(
        'Recorre 5 estaciones, descubre especies del entorno y completa tu pasaporte.',
      ),
    ).toBeTruthy();
    expect(mockTotalEstaciones).toHaveBeenCalledWith(db);
  });

  it('mientras no hay N (o falla la consulta) el subtítulo va sin número', async () => {
    mockTotalEstaciones.mockRejectedValue(new Error('fallo'));
    await render(<Bienvenida />);
    expect(
      await screen.findByText(
        'Recorre las estaciones, descubre especies del entorno y completa tu pasaporte.',
      ),
    ).toBeTruthy();
  });

  it('ninguna forma SVG tiene contorno negro', async () => {
    await montarEnTelefono(1);
    await medirBoton();
    const formas = [
      ...screen.getAllByTestId('hexagono-forma', oculto),
      ...screen.getAllByTestId('botonhex-forma', oculto),
    ];
    expect(formas.length).toBeGreaterThanOrEqual(2);
    for (const forma of formas) {
      const trazo = (forma.props.stroke as { payload?: number } | undefined)?.payload;
      expect(NEGROS).not.toContain(trazo);
    }
  });

  it('«Comenzar recorrido» crea la sesión y refresca; no navega por su cuenta', async () => {
    await render(<Bienvenida />);
    await fireEvent.press(screen.getByRole('button', { name: 'Comenzar recorrido' }));
    await waitFor(() => expect(refrescarSesion).toHaveBeenCalledTimes(1));
    expect(mockIniciarSesion).toHaveBeenCalledWith(db, dependencias);
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('un doble toque crea una sola sesión', async () => {
    await render(<Bienvenida />);
    const boton = screen.getByRole('button', { name: 'Comenzar recorrido' });
    await fireEvent.press(boton);
    await fireEvent.press(boton);
    await waitFor(() => expect(refrescarSesion).toHaveBeenCalledTimes(1));
    expect(mockIniciarSesion).toHaveBeenCalledTimes(1);
  });

  it('si falla muestra el error junto al botón (al pie) y permite reintentar', async () => {
    mockIniciarSesion.mockRejectedValueOnce(new Error('falla'));
    await render(<Bienvenida />);
    await fireEvent.press(screen.getByRole('button', { name: 'Comenzar recorrido' }));
    const alerta = await screen.findByRole('alert');
    expect(within(screen.getByTestId('pantalla-pie')).getByRole('alert')).toBe(alerta);
    expect(mockReplace).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(mockIniciarSesion).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(refrescarSesion).toHaveBeenCalledTimes(1));
  });

  it('con sesión activa redirige en vez de mostrarse', async () => {
    datos({ uuid_sesion: 'x', consentimiento: null });
    await render(<Bienvenida />);
    expect(screen.getByTestId('redireccion')).toHaveTextContent('/aviso-datos');
    expect(screen.queryByText('Comenzar recorrido')).toBeNull();
  });

  it('con sesión y decisión redirige al mapa', async () => {
    datos({ uuid_sesion: 'x', consentimiento: 'aceptado' });
    await render(<Bienvenida />);
    expect(screen.getByTestId('redireccion')).toHaveTextContent('/mapa');
  });
});
