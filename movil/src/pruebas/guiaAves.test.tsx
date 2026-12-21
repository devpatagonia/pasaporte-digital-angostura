import { fireEvent, render, screen } from '@testing-library/react-native';

import {
  AVES,
  GRUPOS_AVES,
  NOMBRE_GRUPO_AVE,
  agruparAves,
  buscarAve,
  filtrarAves,
} from '@/dominio/guiaAves';
import { ProveedorIdioma } from '@/idiomas/Idioma';
import { TEXTO_UICN_SIN_DATO, VistaFichaAve, VistaGuiaAves, tituloArticulo } from '@/ui';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return {
    SafeAreaView: View,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});
jest.mock('expo-image', () => {
  const { View } = jest.requireActual('react-native');
  return { Image: (props: Record<string, unknown>) => <View {...props} /> };
});

// Fotos falsas: el require real de las imágenes no hace falta para probar la pantalla.
const IMAGENES = Object.fromEntries(AVES.map((a, i) => [a.codigo, i + 1]));

describe('Guía de aves (dominio)', () => {
  it('trae las 100 aves de la guía, sin códigos repetidos y todas con grupo conocido', () => {
    expect(AVES).toHaveLength(100);
    expect(new Set(AVES.map((a) => a.codigo)).size).toBe(100);
    for (const a of AVES) expect(GRUPOS_AVES).toContain(a.grupo);
  });

  it('las 7 aves de la Colección quedan enlazadas, no duplicadas', () => {
    const enlazadas = AVES.filter((a) => a.especieColeccion !== null);
    expect(enlazadas.map((a) => a.especieColeccion).sort()).toEqual([
      'ESP-02',
      'ESP-05',
      'ESP-06',
      'ESP-07',
      'ESP-08',
      'ESP-13',
      'ESP-14',
    ]);
  });

  it('cada ave tiene foto con origen y licencia, y descripción', () => {
    for (const a of AVES) {
      expect(a.imagen.origen).not.toBe('');
      expect(a.imagen.licencia).not.toBe('');
      expect(a.descripcion).toBeTruthy();
    }
  });

  it('busca sin tildes por nombre común, científico, inglés o familia', () => {
    expect(filtrarAves(AVES, { grupo: null, texto: 'condor' }).map((a) => a.nombreComun)).toEqual([
      'Cóndor andino',
    ]);
    expect(filtrarAves(AVES, { grupo: null, texto: 'CYGNUS' })).toHaveLength(1);
    expect(filtrarAves(AVES, { grupo: null, texto: 'black-necked swan' })).toHaveLength(1);
    expect(filtrarAves(AVES, { grupo: null, texto: 'ardeidae' }).length).toBeGreaterThan(3);
    expect(filtrarAves(AVES, { grupo: null, texto: 'zzz' })).toEqual([]);
  });

  it('filtra por grupo y agrupa en el orden de la guía', () => {
    expect(filtrarAves(AVES, { grupo: 'aves_nocturnas', texto: '' })).toHaveLength(6);
    const grupos = agruparAves(AVES);
    expect(grupos.map((g) => g.grupo)).toEqual([...GRUPOS_AVES]);
    expect(grupos[0].titulo).toBe(NOMBRE_GRUPO_AVE.patos_cisnes_cauquenes);
  });

  it('buscarAve devuelve null si el código no existe', () => {
    expect(buscarAve('AVE-001')?.nombreComun).toBe('Cisne de cuello negro');
    expect(buscarAve('AVE-999')).toBeNull();
  });

  it('tituloArticulo saca el título legible del enlace de Wikipedia', () => {
    expect(tituloArticulo('https://es.wikipedia.org/wiki/Ardea_ibis')).toBe('Ardea ibis');
    expect(tituloArticulo(null)).toBeNull();
  });
});

describe('Guía de aves (pantalla)', () => {
  it('muestra el título, las 100 especies y abre la ficha al tocar un ave', async () => {
    const abrir = jest.fn();
    await render(
      <VistaGuiaAves imagenes={IMAGENES} onAbrirAve={abrir} onAtras={jest.fn()} testID="guia" />,
    );
    expect(screen.getByText('GUÍA DE AVES DEL EMBALSE')).toBeTruthy();
    expect(screen.getByText('100 especies')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('ave-AVE-001'));
    expect(abrir).toHaveBeenCalledWith('AVE-001');
  });

  it('oculta los filtros de grupo por defecto, los despliega al tocar el botón y los pliega al elegir', async () => {
    await render(<VistaGuiaAves imagenes={IMAGENES} onAbrirAve={jest.fn()} onAtras={jest.fn()} />);
    await fireEvent.changeText(screen.getByTestId('aves-busqueda'), 'garza');
    expect(screen.getByTestId('ave-AVE-025')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('aves-busqueda'), 'zzz');
    expect(screen.getByTestId('aves-vacio')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('aves-busqueda'), '');

    // Al inicio los chips de grupo quedan ocultos dentro del botón desplegable.
    const botonFiltros = screen.getByTestId('aves-boton-filtros');
    expect(botonFiltros.props.accessibilityState).toEqual({ expanded: false });
    expect(screen.queryByTestId('aves-filtros-grupo')).toBeNull();
    expect(screen.queryByTestId('aves-quitar-filtro')).toBeNull();

    // Tocar el botón despliega las opciones de grupo.
    await fireEvent.press(botonFiltros);
    expect(screen.getByTestId('aves-boton-filtros').props.accessibilityState).toEqual({
      expanded: true,
    });
    expect(screen.getByTestId('aves-filtros-grupo')).toBeTruthy();

    // Elegir un grupo filtra, pliega el desplegable y ofrece quitar el filtro en un toque.
    await fireEvent.press(screen.getByTestId('filtro-grupo-5'));
    expect(screen.queryByTestId('aves-filtros-grupo')).toBeNull();
    expect(screen.getByTestId('aves-boton-filtros').props.accessibilityState).toEqual({
      expanded: false,
    });
    expect(screen.getByText(`Filtrar por grupo: ${NOMBRE_GRUPO_AVE.aves_nocturnas}`)).toBeTruthy();
    expect(screen.getByText('6 especies')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('aves-quitar-filtro'));
    expect(screen.getByText('Filtrar por grupo: Todas')).toBeTruthy();
    expect(screen.getByText('100 especies')).toBeTruthy();
  });

  it('traduce el botón desplegable y las etiquetas de filtro al inglés', async () => {
    await render(
      <ProveedorIdioma inicial="en">
        <VistaGuiaAves imagenes={IMAGENES} onAbrirAve={jest.fn()} onAtras={jest.fn()} />
      </ProveedorIdioma>,
    );
    expect(screen.getByText('Filter by group: All')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('aves-boton-filtros'));
    await fireEvent.press(screen.getByTestId('filtro-grupo-5'));
    expect(screen.getByText('Filter by group: Nocturnal birds')).toBeTruthy();
    expect(screen.getByText('Clear filter')).toBeTruthy();
  });

  it('la etiqueta accesible avisa si el ave también está en la Colección', async () => {
    await render(<VistaGuiaAves imagenes={IMAGENES} onAbrirAve={jest.fn()} onAtras={jest.fn()} />);
    expect(screen.getByLabelText('Huala, Podiceps major, también en tu Colección')).toBeTruthy();
  });

  it('volver llama a onAtras', async () => {
    const atras = jest.fn();
    await render(<VistaGuiaAves imagenes={IMAGENES} onAbrirAve={jest.fn()} onAtras={atras} />);
    await fireEvent.press(screen.getByTestId('aves-atras'));
    expect(atras).toHaveBeenCalled();
  });
});

describe('Ficha de ave', () => {
  it('muestra nombres, datos, descripción, UICN y fuentes', async () => {
    const ave = buscarAve('AVE-001')!;
    await render(<VistaFichaAve ave={ave} imagen={1} onAtras={jest.fn()} testID="ficha" />);
    expect(screen.getByText('Cisne de cuello negro')).toBeTruthy();
    expect(screen.getByText('Cygnus melancoryphus')).toBeTruthy();
    // Portada: la foto llena el encabezado (21/12/2026).
    expect(screen.getByTestId('encabezado-foto')).toBeTruthy();
    expect(screen.getByTestId('ave-dato-familia')).toBeTruthy();
    expect(screen.getByTestId('ave-descripcion')).toBeTruthy();
    expect(screen.getByLabelText('Categoría UICN: Preocupación menor (LC)')).toBeTruthy();
    expect(screen.queryByTestId('ave-chip-coleccion')).toBeNull();
  });

  it('marca las aves de la Colección y explica que se agregan al visitar', async () => {
    const huala = AVES.find((a) => a.especieColeccion === 'ESP-02')!;
    await render(<VistaFichaAve ave={huala} imagen={null} onAtras={jest.fn()} />);
    expect(screen.getByTestId('ave-chip-coleccion')).toBeTruthy();
    expect(screen.getByTestId('ave-nota-coleccion')).toBeTruthy();
  });

  it('sin categoría UICN lo dice con texto', async () => {
    const sinUicn = AVES.find((a) => a.uicn === null)!;
    await render(<VistaFichaAve ave={sinUicn} imagen={null} onAtras={jest.fn()} />);
    expect(screen.getByLabelText(`Categoría UICN: ${TEXTO_UICN_SIN_DATO}`)).toBeTruthy();
  });
});
