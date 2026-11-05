import { StyleSheet, Text } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { altoBotonHex, hexagono, proporcionHexagono, tactilMinimo } from '@/tema';
import {
  BarraPestanas,
  BotonHex,
  ChipEstado,
  EncabezadoIlustrado,
  FichaDato,
  Hexagono,
  Ilustracion,
  PESTANAS,
  Titulo,
} from '@/ui';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));

const estilo = (el: { props: Record<string, unknown> }) =>
  StyleSheet.flatten(el.props.style as never);

describe('Hexagono', () => {
  it('usa el ancho del token y la proporción regular', async () => {
    await render(
      <Hexagono tamano="mediano" testID="hex">
        <Text>3</Text>
      </Hexagono>,
    );
    const e = estilo(screen.getByTestId('hex'));
    expect(e.width).toBe(hexagono.mediano);
    expect(e.height).toBeCloseTo(hexagono.mediano * proporcionHexagono);
    expect(screen.getByText('3')).toBeTruthy();
  });

  it('decorativo no es un botón; con etiqueta se anuncia', async () => {
    await render(<Hexagono accessibilityLabel="Sello 3" />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByLabelText('Sello 3')).toBeTruthy();
  });

  it('tocable: rol botón, etiqueta y área táctil >= 44', async () => {
    const onPress = jest.fn();
    await render(<Hexagono tamano="pequeno" onPress={onPress} accessibilityLabel="Estación 1" />);
    const boton = screen.getByRole('button', { name: 'Estación 1' });
    const e = estilo(boton);
    const hitSlop = boton.props.hitSlop as number;
    expect(Math.min(e.width as number, e.height as number) + 2 * hitSlop).toBeGreaterThanOrEqual(
      tactilMinimo,
    );
    await fireEvent.press(boton);
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('BotonHex', () => {
  it('rol botón, etiqueta, alto mínimo >= 56 y responde', async () => {
    const onPress = jest.fn();
    await render(<BotonHex titulo="Comenzar recorrido" onPress={onPress} />);
    const boton = screen.getByRole('button', { name: 'Comenzar recorrido' });
    expect(estilo(boton).minHeight).toBe(altoBotonHex);
    expect(altoBotonHex).toBeGreaterThanOrEqual(56);
    await fireEvent.press(boton);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('deshabilitado no responde y lo declara', async () => {
    const onPress = jest.fn();
    await render(<BotonHex titulo="Responder desafío" onPress={onPress} deshabilitado />);
    const boton = screen.getByRole('button', { name: 'Responder desafío' });
    expect(boton).toBeDisabled();
    await fireEvent.press(boton);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('cargando muestra texto, está ocupado y no responde', async () => {
    const onPress = jest.fn();
    await render(<BotonHex titulo="Abriendo" onPress={onPress} cargando />);
    expect(screen.getByText('Abriendo…')).toBeTruthy();
    const boton = screen.getByRole('button');
    expect(boton).toBeBusy();
    await fireEvent.press(boton);
    expect(onPress).not.toHaveBeenCalled();
  });
});

describe('BarraPestanas', () => {
  function armar(indice: number, defaultPrevented = false) {
    const emitir = jest.fn(() => ({ defaultPrevented }));
    const navigate = jest.fn();
    return {
      emitir,
      navigate,
      props: {
        state: {
          index: indice,
          // Incluye una ruta que no es pestaña: no debe mostrarse.
          routes: [
            ...PESTANAS.map((p) => ({ key: `${p.ruta}-k`, name: p.ruta })),
            { key: 'x', name: 'estacion' },
          ],
        },
        navigation: { emit: emitir, navigate },
      },
    };
  }

  it('muestra las 5 pestañas con texto y no las rutas ocultas', async () => {
    await render(<BarraPestanas {...armar(0).props} />);
    expect(screen.getAllByRole('tab')).toHaveLength(5);
    for (const titulo of ['Mapa', 'Colección', 'Escanear', 'Pasaporte', 'Ajustes']) {
      expect(screen.getByText(titulo)).toBeTruthy();
      expect(screen.getByRole('tab', { name: titulo })).toBeTruthy();
    }
    expect(screen.queryByText('estacion')).toBeNull();
  });

  it('la pestaña activa se declara seleccionada y difiere en peso y color', async () => {
    await render(<BarraPestanas {...armar(0).props} />);
    expect(screen.getByRole('tab', { name: 'Mapa' })).toBeSelected();
    expect(screen.getByRole('tab', { name: 'Ajustes' })).not.toBeSelected();
    const activa = estilo(screen.getByText('Mapa'));
    const inactiva = estilo(screen.getByText('Ajustes'));
    expect(activa.fontWeight).not.toBe(inactiva.fontWeight);
    expect(activa.color).not.toBe(inactiva.color);
  });

  it('cada pestaña mide al menos 44 de alto', async () => {
    await render(<BarraPestanas {...armar(0).props} />);
    for (const pestana of screen.getAllByRole('tab')) {
      expect(estilo(pestana).minHeight).toBeGreaterThanOrEqual(tactilMinimo);
    }
  });

  it('al tocar otra pestaña emite tabPress y navega; la activa no navega', async () => {
    const { props, emitir, navigate } = armar(0);
    await render(<BarraPestanas {...props} />);
    await fireEvent.press(screen.getByRole('tab', { name: 'Escanear' }));
    expect(emitir).toHaveBeenCalledWith({
      type: 'tabPress',
      target: 'escanear-k',
      canPreventDefault: true,
    });
    expect(navigate).toHaveBeenCalledWith('escanear', undefined);

    navigate.mockClear();
    await fireEvent.press(screen.getByRole('tab', { name: 'Mapa' }));
    expect(navigate).not.toHaveBeenCalled();
  });

  it('respeta defaultPrevented', async () => {
    const { props, navigate } = armar(0, true);
    await render(<BarraPestanas {...props} />);
    await fireEvent.press(screen.getByRole('tab', { name: 'Ajustes' }));
    expect(navigate).not.toHaveBeenCalled();
  });
});

describe('Ilustracion', () => {
  it('es decorativa pero muestra la etiqueta «ilustración provisional»', async () => {
    await render(<Ilustracion variante="bienvenida" testID="ilu" />);
    const ilu = screen.getByTestId('ilu', { includeHiddenElements: true });
    expect(ilu.props.accessible).toBe(false);
    expect(screen.getByText('Ilustración provisional', { hidden: true })).toBeTruthy();
    expect(screen.queryByText('Ilustración provisional')).toBeNull(); // oculta al lector
  });

  it.each(['bienvenida', 'aviso', 'mapa', 'estacion', 'pasaporte', 'especie'] as const)(
    'acepta la variante %s',
    async (variante) => {
      await render(<Ilustracion variante={variante} />);
      expect(screen.getByText('Ilustración provisional', { hidden: true })).toBeTruthy();
    },
  );
});

describe('EncabezadoIlustrado', () => {
  it('muestra Volver (48 × 48) y la acción derecha con etiquetas', async () => {
    const atras = jest.fn();
    const accion = jest.fn();
    await render(
      <EncabezadoIlustrado
        variante="estacion"
        onAtras={atras}
        accionDerecha={{ icono: 'share-outline', etiqueta: 'Compartir', onPress: accion }}
      >
        <Titulo display="mediano">MI PASAPORTE</Titulo>
      </EncabezadoIlustrado>,
    );
    const volver = screen.getByRole('button', { name: 'Volver' });
    expect(estilo(volver).width).toBeGreaterThanOrEqual(tactilMinimo);
    expect(estilo(volver).height).toBeGreaterThanOrEqual(tactilMinimo);
    await fireEvent.press(volver);
    await fireEvent.press(screen.getByRole('button', { name: 'Compartir' }));
    expect(atras).toHaveBeenCalledTimes(1);
    expect(accion).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('header', { name: 'MI PASAPORTE' })).toBeTruthy();
  });

  it('sin acciones no muestra botones', async () => {
    await render(<EncabezadoIlustrado variante="pasaporte" />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('FichaDato', () => {
  it('se anuncia como «etiqueta: valor» y muestra ambos', async () => {
    await render(<FichaDato etiqueta="Especies" valor={3} />);
    expect(screen.getByLabelText('Especies: 3')).toBeTruthy();
    expect(screen.getByText('Especies')).toBeTruthy();
    expect(screen.getByText('3')).toBeTruthy();
  });
});

describe('ChipEstado', () => {
  it.each([
    ['pendiente', 'Pendiente'],
    ['visitada', 'Sello obtenido'],
    ['completada', 'Completada'],
  ] as const)('%s muestra el texto «%s» (nunca solo color)', async (estado, texto) => {
    await render(<ChipEstado estado={estado} />);
    expect(screen.getByText(texto)).toBeTruthy();
    expect(screen.getByLabelText(texto)).toBeTruthy();
  });

  it.each(['pendiente', 'visitada', 'completada'] as const)(
    'el texto de %s nunca dice «visitada»',
    async (estado) => {
      await render(<ChipEstado estado={estado} />);
      expect(screen.queryByText(/visitad/i)).toBeNull();
    },
  );
});
