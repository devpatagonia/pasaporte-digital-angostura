// Componentes de la Ficha de especie (08): VistaFichaEspecie y lo que se agregó a Chip, FichaDato y Hexagono.
import { StyleSheet } from 'react-native';
import { fireEvent, render, screen, within } from '@testing-library/react-native';

import { colores, tipografia } from '@/tema';
import { Chip } from './Chip';
import { FichaDato } from './FichaDato';
import { Hexagono } from './Hexagono';
import {
  VistaFichaEspecie,
  textoEstacionFicha,
  textoParaDescubrir,
  type FichaVista,
} from './VistaFichaEspecie';

jest.mock('@expo/vector-icons', () => {
  const { View } = jest.requireActual('react-native');
  return {
    Ionicons: ({ name, color, testID }: { name: string; color: string; testID?: string }) => (
      <View testID={testID ?? `icono-${name}`} accessibilityHint={color} />
    ),
  };
});
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View };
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

const descubierta: FichaVista = {
  tipo: 'descubierta',
  grupo: 'fauna',
  nombre: '[PRUEBA] Cisne',
  cientifico: 'Genus species',
  descripcion: '[PRUEBA] Descripción.',
  estadoConservacion: '[PRUEBA] Preocupación menor',
  habitat: '[PRUEBA] Embalse',
  estaciones: [{ orden: 3, nombre: '[PRUEBA] Fauna local' }],
  imagen: null,
};

function montar(ficha: FichaVista) {
  const onAtras = jest.fn();
  const onEscanear = jest.fn();
  return {
    onAtras,
    onEscanear,
    vista: render(<VistaFichaEspecie ficha={ficha} onAtras={onAtras} onEscanear={onEscanear} />),
  };
}

describe('textos de la ficha', () => {
  it('«Estación 03 · Nombre» y «Visita la estación 03 para descubrirla.» con espacio sin corte', () => {
    expect(textoEstacionFicha({ orden: 3, nombre: 'Fauna local' })).toBe(
      'Estación 03 · Fauna local',
    );
    expect(textoParaDescubrir(3)).toBe('Visita la estación 03 para descubrirla.');
    expect(textoParaDescubrir(null)).toBe('Visita las estaciones del recorrido para descubrirla.');
  });
});

describe('VistaFichaEspecie', () => {
  it('con imagen: la foto es la portada (alt, nombre en blanco encima, sin crédito) y omite Hexagono', async () => {
    await montar({
      ...descubierta,
      imagen: {
        fuente: { uri: 'file:///imagenes/prueba.webp' },
        textoAlternativo: '[PRUEBA] Cisne de cuello negro nadando',
        origen: '[PRUEBA] Equipo Angostura',
        licencia: '[PRUEBA] CC BY 4.0',
      },
    }).vista;
    const img = screen.getByRole('image', { name: '[PRUEBA] Cisne de cuello negro nadando' });
    expect(img.props.source).toEqual({ uri: 'file:///imagenes/prueba.webp' });
    expect(screen.getByTestId('encabezado-foto')).toBe(img);
    expect(screen.queryByTestId('ficha-imagen')).toBeNull();
    // El nombre va encima de la foto, en blanco sobre el velo oscuro.
    expect(
      within(screen.getByTestId('encabezado-contenido')).getByText(descubierta.nombre),
    ).toBeTruthy();
    expect(estilo(screen.getByText(descubierta.nombre)).color).toBe(colores.primarioTexto);
    expect(screen.queryByTestId('ficha-hex-icono', oculto)).toBeNull();
    // Sin crédito visible (decisión del usuario del 21/12/2026).
    expect(screen.queryByTestId('ficha-imagen-pie')).toBeNull();
    expect(screen.queryByText(/^Imagen: /)).toBeNull();
  });

  it('con foto real no muestra «Ilustración provisional» (ni al pie ni sobre el dibujo)', async () => {
    await montar({
      ...descubierta,
      imagen: {
        fuente: { uri: 'file:///imagenes/prueba.webp' },
        textoAlternativo: '[PRUEBA] Cisne de cuello negro nadando',
        origen: '[PRUEBA] Equipo Angostura',
        licencia: '[PRUEBA] CC BY 4.0',
      },
    }).vista;
    expect(screen.queryByTestId('encabezado-etiqueta-pie', oculto)).toBeNull();
    expect(screen.queryByText('Ilustración provisional', oculto)).toBeNull();
    // La foto reemplaza al dibujo.
    expect(screen.queryByTestId('encabezado-ilustracion', oculto)).toBeNull();
    expect(screen.getByTestId('encabezado-foto')).toBeTruthy();
  });

  it('sin imagen: hexágono decorativo con el ícono del grupo y sin ImagenContenido', async () => {
    await montar(descubierta).vista;
    expect(screen.getByTestId('ficha-hex-icono', oculto).props.accessibilityLabel).toBeUndefined();
    expect(screen.getByTestId('ficha-icono-grupo', oculto).props.accessibilityHint).toBe(
      colores.primarioTexto, // blanco sobre azul (fauna)
    );
    expect(screen.queryByTestId('ficha-imagen')).toBeNull();
  });

  it('orden de lectura: Volver, grupo, «Descubierta», nombre, científico, datos, descripción y estado', async () => {
    await montar(descubierta).vista;
    const etiquetas = screen.getAllByLabelText(/.+/).map((n) => String(n.props.accessibilityLabel));
    expect(etiquetas).toEqual([
      'Volver',
      'Fauna',
      'Descubierta',
      'Dónde verla: Estación 03 · [PRUEBA] Fauna local',
      'Hábitat: [PRUEBA] Embalse',
      'Estado de conservación: [PRUEBA] Preocupación menor',
    ]);
    // El nombre es el encabezado de la pantalla.
    expect(screen.getByRole('header', { name: '[PRUEBA] Cisne' })).toBeTruthy();
  });

  it('«Ilustración provisional» va al pie del dibujo (el hexágono no la tapa) y oculta al lector', async () => {
    await montar(descubierta).vista;
    const ilustracion = screen.getByTestId('encabezado-ilustracion', oculto);
    expect(within(ilustracion).queryAllByText(/.+/, oculto)).toHaveLength(0); // nada sobre el dibujo
    const pie = screen.getByTestId('encabezado-etiqueta-pie', oculto);
    expect(within(pie).getByText('Ilustración provisional', oculto)).toBeTruthy();
    expect(screen.queryByText('Ilustración provisional')).toBeNull(); // oculta al lector
    // El hexágono superpuesto no lleva texto.
    const flotante = screen.getByTestId('encabezado-flotante', oculto);
    expect(within(flotante).queryAllByText(/.+/, oculto)).toHaveLength(0);
  });

  it('sin estaciones ni hábitat no deja un bloque de datos vacío', async () => {
    await montar({ ...descubierta, estaciones: [], habitat: null }).vista;
    expect(screen.queryByTestId('ficha-datos')).toBeNull();
  });

  it('por descubrir: solo la estación a visitar y «Ir a Escanear»; «Volver» llama a onAtras', async () => {
    const { onAtras, onEscanear, vista } = montar({ tipo: 'por_descubrir', estacion: 4 });
    await vista;
    expect(screen.getByText('Visita la estación 04 para descubrirla.')).toBeTruthy();
    expect(screen.queryByTestId('ficha-chips')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Ir a Escanear' }));
    expect(onEscanear).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));
    expect(onAtras).toHaveBeenCalledTimes(1);
  });
});

describe('Chip (etiqueta con ícono)', () => {
  it('ícono decorativo + texto; la etiqueta accesible es el texto', async () => {
    await render(<Chip texto="Descubierta" icono="checkmark-circle" />);
    const chip = screen.getByLabelText('Descubierta');
    expect(within(chip).getByTestId('chip-icono', oculto).props.accessibilityHint).toBe(
      colores.primario,
    );
    expect(within(chip).getByText('Descubierta', oculto)).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('FichaDato', () => {
  it('lista: una línea por elemento y etiqueta con todos', async () => {
    await render(<FichaDato testID="f" etiqueta="Dónde verla" valor={['Uno', 'Dos']} largo />);
    expect(screen.getByTestId('f').props.accessibilityLabel).toBe('Dónde verla: Uno, Dos');
    expect(screen.getByText('Uno', oculto)).toBeTruthy();
    expect(screen.getByText('Dos', oculto)).toBeTruthy();
  });

  it('largo: valor en fuente del sistema (no Oswald), sin tope de escala', async () => {
    await render(<FichaDato etiqueta="Hábitat" valor="Bosque" largo />);
    const valor = screen.getByText('Bosque', oculto);
    expect(estilo(valor).fontFamily).toBeUndefined();
    expect(valor.props.maxFontSizeMultiplier).toBeUndefined();
  });

  it('corto: valor en Oswald, como antes', async () => {
    await render(<FichaDato etiqueta="Especies" valor={2} />);
    expect(estilo(screen.getByText('2', oculto)).fontFamily).toBe(
      tipografia.display.pequeno.fontFamily,
    );
  });
});

describe('Hexagono con imagen', () => {
  it('dibuja la imagen recortada y repite el borde encima', async () => {
    await render(
      <Hexagono
        borde="fondo"
        grosor="grueso"
        imagen={{ uri: 'x.webp' }}
        accessibilityLabel="Foto"
      />,
    );
    const imagen = screen.getByTestId('hexagono-imagen', oculto);
    // react-native-svg entrega `href` como `src` y resuelve `url(#id)` al id del recorte.
    expect(imagen.props.src).toEqual({ uri: 'x.webp' });
    expect(String(imagen.props.clipPath)).toMatch(/^hex-[A-Za-z0-9_-]+$/);
    expect(screen.getByLabelText('Foto')).toBeTruthy();
  });

  it('sin imagen no dibuja recorte', async () => {
    await render(<Hexagono />);
    expect(screen.queryByTestId('hexagono-imagen', oculto)).toBeNull();
  });
});
