import { AccessibilityInfo, PixelRatio, Platform, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

import Bienvenida from '@/app/bienvenida';
import {
  AVISO_BORRADO_VACIO,
  ContextoSincronizacion,
  VALOR_SIN_SINCRONIZADOR,
  type AvisoBorrado as EstadoAvisoBorrado,
} from '@/sincronizacion/useSincronizacion';
import {
  altoBoton,
  altoLogoCompacto,
  altoMinimoIlustracion,
  anchoLogoCompacto,
  colores,
  espaciado,
  grosorBorde,
  hexagono,
  holguraDisplay,
  proporcionHexagono,
  sombraForma,
  tamanoIcono,
  tipografia,
} from '@/tema';
import { proporcionIlustracion } from '@/ui/Ilustracion';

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
// el número de líneas que ocupa cada texto en un teléfono de 360 × 640 dp, reemplaza a Yoga para decidir
// qué medidas reportan onLayout y onContentSizeChange. La verificación final es en el teléfono.
// ---------------------------------------------------------------------------------------------------

// Peor caso común: Android de 360 × 640 dp con barra de estado (24) y navegación de 3 botones (48).
const TELEFONO = { ancho: 360, alto: 640, barraEstado: 24, barraNavegacion: 48 };
// Interlineado por defecto de la fuente del sistema (Roboto ≈ 1,17 × tamaño).
const INTERLINEADO_SISTEMA = 1.17;

// Líneas que ocupa cada texto con 328 dp útiles (360 − 2 × 16). A escala 1 «EXPLORA ANGOSTURA,» en
// Oswald 34 mide ~334 dp: pasa a 2 líneas. A escala 2 todo se parte más.
const LINEAS_POR_ESCALA = {
  1: { titulo1: 2, titulo2: 1, subtitulo: 2, garantias: [1, 2, 1], boton: 1 },
  2: { titulo1: 3, titulo2: 2, subtitulo: 4, garantias: [2, 3, 2], boton: 2 },
} as const;

function estimarAltos(escala: 1 | 2) {
  const n = LINEAS_POR_ESCALA[escala];
  const lineaCuerpo = Math.ceil(tipografia.cuerpo.fontSize * INTERLINEADO_SISTEMA * escala);
  const lineaBoton = Math.ceil(tipografia.boton.fontSize * INTERLINEADO_SISTEMA * escala);
  const { fontSize, lineHeight } = tipografia.display.mediano;
  const holgura = 2 * Math.ceil(fontSize * holguraDisplay * escala);
  const lineaDisplay = lineHeight * escala;

  const logo = altoLogoCompacto + 2 * espaciado.sm;
  const encabezado =
    2 * espaciado.md + // padding del bloque de cielo
    (n.titulo1 * lineaDisplay + holgura) +
    (n.titulo2 * lineaDisplay + holgura) +
    espaciado.sm + // subrayado naranja
    espaciado.md + // separación título–subtítulo
    n.subtitulo * lineaCuerpo;
  const garantias =
    espaciado.md +
    espaciado.sm +
    2 * espaciado.sm +
    n.garantias.reduce((s, l) => s + Math.max(tamanoIcono.normal, l * lineaCuerpo), 0);
  const boton =
    Math.max(hexagono.pequeno * proporcionHexagono, n.boton * lineaBoton) +
    2 * espaciado.xs +
    sombraForma.desplazamiento;
  const pie = grosorBorde.fino + 2 * espaciado.sm + boton;

  const areaSegura = TELEFONO.alto - TELEFONO.barraEstado - TELEFONO.barraNavegacion;
  const visor = areaSegura - pie;
  const natural = logo + encabezado + garantias; // la banda elástica no pide alto propio
  const libre = Math.max(0, visor - natural);
  const banda = Math.min(libre, TELEFONO.ancho * proporcionIlustracion('bienvenida'));
  return { visor, natural, banda, contenido: Math.max(visor, natural) };
}

/** Monta Bienvenida con la escala de letra dada y le reporta las medidas estimadas. */
async function montarEnTelefono(escala: 1 | 2) {
  mockDimensiones = { width: TELEFONO.ancho, height: TELEFONO.alto, scale: 2, fontScale: escala };
  jest.spyOn(PixelRatio, 'getFontScale').mockReturnValue(escala);
  const altos = estimarAltos(escala);
  await render(<Bienvenida />);
  const visor = screen.getByTestId('pantalla-desplazable');
  await fireEvent(visor, 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: TELEFONO.ancho, height: altos.visor } },
  });
  // El contenedor del ScrollView crece al menos hasta el visor (flexGrow 1).
  await fireEvent(visor, 'contentSizeChange', TELEFONO.ancho, altos.contenido);
  await fireEvent(screen.getByTestId('encabezado-banda', oculto), 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: TELEFONO.ancho, height: altos.banda } },
  });
  return altos;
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
    [construirAviso({ pendientes: 1 }), 'Borrado en el servidor pendiente.', false],
    [
      construirAviso({ confirmados: 1, hastaIdConfirmado: 4 }),
      'El servidor confirmó el borrado.',
      true,
    ],
    [
      construirAviso({ fallidos: 1, hastaIdFallido: 7 }),
      'No se pudo confirmar el borrado en el servidor.',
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
    expect(screen.getByText('No se pudo confirmar el borrado en el servidor.')).toBeTruthy();
    expect(screen.getByText('Borrado en el servidor pendiente.')).toBeTruthy();
    expect(screen.getByText('El servidor confirmó 2 borrados.')).toBeTruthy();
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

    expect(screen.getByText('No se pudo confirmar el borrado en el servidor.')).toBeTruthy();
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
      expect(anunciar).toHaveBeenCalledWith('No se pudo confirmar el borrado en el servidor.');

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
      expect(anunciar).toHaveBeenLastCalledWith('No se pudo confirmar el borrado en el servidor.');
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
      expect(anunciar).toHaveBeenLastCalledWith('No se pudo confirmar el borrado en el servidor.');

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
      expect(anunciar).toHaveBeenLastCalledWith('El servidor confirmó el borrado.');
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
    expect(screen.getByText('No se pudo confirmar el borrado en el servidor.')).toBeTruthy();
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
    expect(estilo.maxWidth).toBe('60%');
    expect(logo.props.contentFit).toBe('contain');
  });

  it('muestra título, logo, las tres garantías y el botón', async () => {
    await render(<Bienvenida />);
    expect(screen.getByRole('header', { name: 'Explora Angostura, sello a sello' })).toBeTruthy();
    const logo = screen.getByLabelText('Colbún');
    expect(logo.props.accessible).toBe(true);
    expect(logo.props.accessibilityRole).toBe('image');
    expect(screen.getByText('Funciona sin internet.')).toBeTruthy();
    expect(screen.getByText(/Es gratis y voluntaria/)).toBeTruthy();
    // «Sin cuenta» se unió a la tercera garantía.
    expect(screen.getByText('No te pide cuenta ni datos personales.')).toBeTruthy();
    expect(screen.queryByText(/sesión anónima/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Comenzar recorrido' })).toBeTruthy();
  });

  it('el título usa Oswald mediano con interlineado compacto y sin alto fijo', async () => {
    await render(<Bienvenida />);
    for (const linea of ['EXPLORA ANGOSTURA,', 'SELLO A SELLO']) {
      const e = StyleSheet.flatten(screen.getByText(linea).props.style);
      expect(e.fontFamily).toBe(tipografia.display.mediano.fontFamily);
      expect(e.lineHeight).toBe(tipografia.display.mediano.lineHeight);
      expect(e.paddingTop).toBeGreaterThan(0);
      expect(e.height).toBeUndefined();
    }
    // Un solo encabezado para el título compuesto.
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
    for (const id of ['pantalla-pie', 'bienvenida-garantias', 'encabezado-contenido']) {
      const e = StyleSheet.flatten(screen.getByTestId(id).props.style);
      expect(e.height).toBeUndefined();
      expect(e.maxHeight).toBeUndefined();
    }
  });

  describe('teléfono de 640 dp de alto', () => {
    it('con letra normal todo cabe: no se desplaza y la ilustración ocupa el espacio libre', async () => {
      const altos = await montarEnTelefono(1);
      expect(altos.natural).toBeLessThanOrEqual(altos.visor);
      expect(screen.getByTestId('pantalla-desplazable').props.scrollEnabled).toBe(false);
      // La banda recibe el sobrante y alcanza a dibujarse.
      expect(altos.banda).toBeGreaterThanOrEqual(altoMinimoIlustracion);
      const encabezado = screen.getByTestId('bienvenida-encabezado');
      const ilustracion = within(encabezado).getByTestId('encabezado-ilustracion', oculto);
      // Ningún texto encima de la ilustración: solo su etiqueta.
      const textos = within(ilustracion)
        .queryAllByText(/.+/, oculto)
        .map((t) => t.props.children);
      expect(textos).toEqual(['Ilustración provisional']);
      // El botón está al pie, fuera del área desplazable.
      const pie = screen.getByTestId('pantalla-pie');
      expect(within(pie).getByRole('button', { name: 'Comenzar recorrido' })).toBeTruthy();
      expect(
        within(screen.getByTestId('pantalla-desplazable')).queryByRole('button', {
          name: 'Comenzar recorrido',
        }),
      ).toBeNull();
    });

    it('con letra al 200 % se puede desplazar, la ilustración cede y el botón sigue visible', async () => {
      const altos = await montarEnTelefono(2);
      expect(altos.natural).toBeGreaterThan(altos.visor);
      expect(screen.getByTestId('pantalla-desplazable').props.scrollEnabled).toBe(true);
      expect(screen.queryByTestId('encabezado-ilustracion', oculto)).toBeNull();
      // Todo el contenido sigue presente (se llega desplazando), nada se oculta salvo el dibujo.
      expect(screen.getByText('No te pide cuenta ni datos personales.')).toBeTruthy();
      const pie = screen.getByTestId('pantalla-pie');
      expect(within(pie).getByRole('button', { name: 'Comenzar recorrido' })).toBeTruthy();
      expect(StyleSheet.flatten(pie.props.style).borderTopColor).toBe(colores.borde);
    });
  });

  it('el contenido va sobre cielo liso, sin alto fijo', async () => {
    await render(<Bienvenida />);
    const encabezado = screen.getByTestId('bienvenida-encabezado');
    const contenido = within(encabezado).getByTestId('encabezado-contenido');
    expect(StyleSheet.flatten(contenido.props.style).backgroundColor).toBe(colores.cieloClaro);
    expect(StyleSheet.flatten(contenido.props.style).height).toBeUndefined();
    expect(within(contenido).getByText('EXPLORA ANGOSTURA,')).toBeTruthy();
    expect(within(contenido).getByText('SELLO A SELLO')).toBeTruthy();
    expect(await within(contenido).findByText(/^Recorre 8 estaciones, descubre/)).toBeTruthy();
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
