// ImagenContenido (parte 6f, HU05, RNF06): carga, lista, error/respaldo, alt, pie 200% y reducir movimiento.
import { AccessibilityInfo, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

import { colores, tipografia } from '@/tema';
import {
  ImagenContenido,
  TEXTO_CARGANDO_IMAGEN,
  TEXTO_IMAGEN_NO_DISPONIBLE,
  TRANSICION_IMAGEN_MS,
  textoPieImagen,
} from './ImagenContenido';

jest.mock('@expo/vector-icons', () => {
  const { View } = jest.requireActual('react-native');
  return {
    Ionicons: ({ name, color, testID }: { name: string; color: string; testID?: string }) => (
      <View testID={testID ?? `icono-${name}`} accessibilityHint={color} />
    ),
  };
});

jest.mock('expo-image', () => {
  const { View } = jest.requireActual('react-native');
  return {
    Image: (props: Record<string, unknown>) => <View {...props} />,
  };
});

const oculto = { includeHiddenElements: true } as const;
const estilo = (el: { props: Record<string, unknown> }) =>
  StyleSheet.flatten(el.props.style as never) as Record<string, unknown>;

describe('ImagenContenido (expo-image, RNF06)', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    jest
      .spyOn(AccessibilityInfo, 'addEventListener')
      .mockReturnValue({ remove: jest.fn() } as never);
  });

  it('muestra estado de carga con icono + texto, rol image con alt, proporcion fija y pie ampliable al 200%', async () => {
    await render(
      <ImagenContenido
        fuente={{ uri: 'file:///imagenes/demo.png' }}
        textoAlternativo="[PRUEBA] Embalse Angostura rodeado de bosque"
        origen="[PRUEBA] Centro Angostura"
        licencia="[PRUEBA] CC BY 4.0"
        relacion="estacion"
      />,
    );

    const marco = screen.getByTestId('imagen-contenido-marco');
    expect(estilo(marco).aspectRatio).toBeCloseTo(16 / 9);

    // Estado de carga con icono + texto (nunca solo color).
    expect(screen.getByTestId('imagen-contenido-carga')).toBeTruthy();
    expect(screen.getByTestId('imagen-contenido-carga-icono', oculto)).toBeTruthy();
    expect(screen.getByText(TEXTO_CARGANDO_IMAGEN, oculto)).toBeTruthy();

    // Mientras carga, la Image no es accesible para que TalkBack no enfoque dos elementos.
    const imagenCargando = screen.getByTestId('imagen-contenido-imagen', oculto);
    expect(imagenCargando.props.accessible).toBe(false);
    expect(imagenCargando.props.source).toEqual({ uri: 'file:///imagenes/demo.png' });
    expect(screen.queryByRole('image')).toBeNull();

    // Pie debajo de la foto, sin altura fija ni tope de escala (200%).
    const textoPie = within(screen.getByTestId('imagen-contenido-pie')).getByText(
      textoPieImagen('[PRUEBA] Centro Angostura', '[PRUEBA] CC BY 4.0'),
    );
    expect(textoPie.props.children).toBe('Imagen: [PRUEBA] Centro Angostura · [PRUEBA] CC BY 4.0');
    expect(estilo(textoPie).color).toBe(colores.textoSuave);
    expect(estilo(textoPie).fontSize).toBeGreaterThanOrEqual(tipografia.pequeno.fontSize);
    expect(estilo(textoPie).height).toBeUndefined();
    expect(textoPie.props.maxFontSizeMultiplier).toBeUndefined();

    // Al cargar, desaparece el indicador de carga y la imagen vuelve a ser accesible con su alt.
    await act(async () => {
      fireEvent(imagenCargando, 'load');
    });
    expect(screen.queryByTestId('imagen-contenido-carga')).toBeNull();
    expect(screen.queryByTestId('imagen-contenido-error')).toBeNull();
    const imagenLista = screen.getByRole('image', {
      name: '[PRUEBA] Embalse Angostura rodeado de bosque',
    });
    expect(imagenLista.props.accessible).toBe(true);
  });

  it('al fallar la carga muestra estado de error con icono + texto y mantiene el pie', async () => {
    await render(
      <ImagenContenido
        fuente={{ uri: 'file:///imagenes/danada.png' }}
        textoAlternativo="[PRUEBA] Hoja de roble"
        origen="[PRUEBA] Arboretum"
        licencia="[PRUEBA] CC BY 4.0"
        relacion="especie"
      />,
    );

    expect(estilo(screen.getByTestId('imagen-contenido-marco')).aspectRatio).toBe(1);
    const imagen = screen.getByTestId('imagen-contenido-imagen', oculto);
    await act(async () => {
      fireEvent(imagen, 'error');
    });

    expect(screen.queryByTestId('imagen-contenido-carga')).toBeNull();
    expect(screen.getByTestId('imagen-contenido-error')).toBeTruthy();
    expect(screen.getByTestId('imagen-contenido-error-icono', oculto)).toBeTruthy();
    expect(screen.getByText(TEXTO_IMAGEN_NO_DISPONIBLE, oculto)).toBeTruthy();
    expect(screen.getByTestId('imagen-contenido-error').props.accessibilityLabel).toBe(
      `[PRUEBA] Hoja de roble. ${TEXTO_IMAGEN_NO_DISPONIBLE}`,
    );
    expect(screen.getByTestId('imagen-contenido-pie')).toBeTruthy();
  });

  it('con fuente null (archivo faltante) entra directo a respaldo con icono + texto', async () => {
    await render(
      <ImagenContenido
        fuente={null}
        textoAlternativo="[PRUEBA] Foto ausente"
        origen="[PRUEBA] Equipo"
        licencia="[PRUEBA] CC BY 4.0"
        relacion="estacion"
      />,
    );

    expect(screen.queryByTestId('imagen-contenido-imagen')).toBeNull();
    expect(screen.queryByTestId('imagen-contenido-carga')).toBeNull();
    expect(screen.getByTestId('imagen-contenido-error')).toBeTruthy();
    expect(screen.getByText(TEXTO_IMAGEN_NO_DISPONIBLE, oculto)).toBeTruthy();
  });

  it('respeta reducir movimiento: transition=0 cuando esta activado y 200 ms cuando no', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValueOnce(true);
    const primera = await render(
      <ImagenContenido
        fuente={{ uri: 'file:///imagenes/a.png' }}
        textoAlternativo="A"
        origen="O"
        licencia="L"
        relacion="estacion"
      />,
    );
    await waitFor(() =>
      expect(screen.getByTestId('imagen-contenido-imagen', oculto).props.transition).toBe(0),
    );
    await primera.unmount();

    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValueOnce(false);
    await render(
      <ImagenContenido
        fuente={{ uri: 'file:///imagenes/b.png' }}
        textoAlternativo="B"
        origen="O"
        licencia="L"
        relacion="estacion"
      />,
    );
    await waitFor(() =>
      expect(screen.getByTestId('imagen-contenido-imagen', oculto).props.transition).toBe(
        TRANSICION_IMAGEN_MS,
      ),
    );
  });

  it('mantiene la imagen visible al re-renderizar con un objeto { uri } nuevo de igual uri y vuelve a cargando si cambia la uri', async () => {
    const vista = await render(
      <ImagenContenido
        fuente={{ uri: 'file:///x.png' }}
        textoAlternativo="[PRUEBA] Foto descargada"
        origen="[PRUEBA] Centro Angostura"
        licencia="[PRUEBA] CC BY 4.0"
        relacion="estacion"
      />,
    );

    expect(screen.getByTestId('imagen-contenido-carga')).toBeTruthy();
    await act(async () => {
      fireEvent(screen.getByTestId('imagen-contenido-imagen', oculto), 'load');
    });
    expect(screen.queryByTestId('imagen-contenido-carga')).toBeNull();
    expect(screen.getByRole('image', { name: '[PRUEBA] Foto descargada' }).props.accessible).toBe(
      true,
    );

    // Re-render con un objeto nuevo de igual uri (simula crear { uri } en cada render).
    await vista.rerender(
      <ImagenContenido
        fuente={{ uri: 'file:///x.png' }}
        textoAlternativo="[PRUEBA] Foto descargada"
        origen="[PRUEBA] Centro Angostura"
        licencia="[PRUEBA] CC BY 4.0"
        relacion="estacion"
      />,
    );
    expect(screen.queryByTestId('imagen-contenido-carga')).toBeNull();
    expect(screen.getByRole('image', { name: '[PRUEBA] Foto descargada' }).props.accessible).toBe(
      true,
    );

    // Con uri distinta vuelve a estado de carga y oculta la Image a lectores de pantalla.
    await vista.rerender(
      <ImagenContenido
        fuente={{ uri: 'file:///y.png' }}
        textoAlternativo="[PRUEBA] Otra foto descargada"
        origen="[PRUEBA] Centro Angostura"
        licencia="[PRUEBA] CC BY 4.0"
        relacion="estacion"
      />,
    );
    expect(screen.getByTestId('imagen-contenido-carga')).toBeTruthy();
    expect(screen.getByTestId('imagen-contenido-imagen', oculto).props.accessible).toBe(false);
    expect(screen.queryByRole('image')).toBeNull();
  });
});
