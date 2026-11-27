import { PixelRatio, StyleSheet } from 'react-native';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

import Bienvenida from '@/app/bienvenida';
import {
  ContextoSincronizacion,
  VALOR_SIN_SINCRONIZADOR,
} from '@/sincronizacion/useSincronizacion';
import {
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
  it.each([
    ['pendiente', 'Borrado en el servidor pendiente'],
    ['confirmado', 'El servidor confirmó el borrado'],
    ['fallido', 'No se pudo confirmar el borrado en el servidor'],
  ] as const)(
    'muestra el estado de borrado %s sin identificar la visita',
    async (estado, texto) => {
      await render(
        <ContextoSincronizacion.Provider
          value={{ ...VALOR_SIN_SINCRONIZADOR, avisoBorrado: estado }}
        >
          <Bienvenida />
        </ContextoSincronizacion.Provider>,
      );
      expect(screen.getByText(texto)).toBeTruthy();
    },
  );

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
