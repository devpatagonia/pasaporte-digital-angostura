import { Dimensions, StyleSheet, Text } from 'react-native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import {
  altoBotonHex,
  altoMinimoIlustracion,
  colores,
  escalaMaximaDisplay,
  espaciado,
  grosorBorde,
  hexagono,
  holguraDisplay,
  proporcionHexagono,
  sombraForma,
  tactilMinimo,
  tipografia,
} from '@/tema';
import {
  BarraPestanas,
  BotonHex,
  ChipEstado,
  EncabezadoIlustrado,
  FichaDato,
  Hexagono,
  Ilustracion,
  PESTANAS,
  Texto,
  Titulo,
} from '@/ui';
import { PUNTA_MAXIMA_BOTON_HEX, puntosHexAlargado } from '@/ui/BotonHex';
import { proporcionIlustracion } from '@/ui/Ilustracion';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));

const estilo = (el: { props: Record<string, unknown> }) =>
  StyleSheet.flatten(el.props.style as never);

// react-native-svg entrega los colores procesados como ARGB sin signo en `payload`.
const argb = (hex: string) => parseInt(`FF${hex.slice(1)}`, 16);
const NEGROS = [colores.texto, colores.sombra, colores.oscuroEscaner].map(argb);
type ElementoSvg = { props: Record<string, unknown> };
const colorSvg = (el: ElementoSvg, prop: 'stroke' | 'fill') =>
  (el.props[prop] as { payload?: number } | undefined)?.payload;
const oculto = { includeHiddenElements: true } as const;

/** BotonHex dibuja su forma después de medirse: simula el layout. */
async function medirBotonHex(nombre: string) {
  await fireEvent(screen.getByRole('button', { name: nombre }), 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 320, height: 66 } },
  });
}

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

  it('sin contorno por defecto', async () => {
    await render(<Hexagono />);
    const forma = screen.getByTestId('hexagono-forma', oculto);
    expect(forma.props.stroke).toBeUndefined();
    expect(forma.props.strokeWidth ?? 0).toBe(0);
  });

  it('con borde: fino por defecto y del color pedido, nunca negro', async () => {
    await render(<Hexagono borde="borde" />);
    const forma = screen.getByTestId('hexagono-forma', oculto);
    expect(forma.props.strokeWidth).toBe(grosorBorde.fino);
    expect(colorSvg(forma, 'stroke')).toBe(argb(colores.borde));
    expect(NEGROS).not.toContain(colorSvg(forma, 'stroke'));
  });

  it('elevado: sombra de forma translúcida, sin trazo', async () => {
    await render(<Hexagono elevado />);
    const sombra = screen.getByTestId('hexagono-sombra', oculto);
    expect(sombra.props.fillOpacity).toBe(sombraForma.opacidad);
    expect(sombra.props.stroke).toBeUndefined();
  });

  it('sin elevado no hay sombra', async () => {
    await render(<Hexagono />);
    expect(screen.queryByTestId('hexagono-sombra', oculto)).toBeNull();
  });
});

describe('BotonHex', () => {
  it('sin contorno negro: forma naranja sin trazo, sombra de forma e ícono en hexágono blanco', async () => {
    await render(<BotonHex titulo="Comenzar recorrido" onPress={() => {}} />);
    await medirBotonHex('Comenzar recorrido');
    const forma = screen.getByTestId('botonhex-forma', oculto);
    expect(forma.props.stroke).toBeUndefined();
    expect(colorSvg(forma, 'fill')).toBe(argb(colores.acento));
    expect(screen.getByTestId('botonhex-sombra', oculto).props.fillOpacity).toBe(
      sombraForma.opacidad,
    );
    const icono = screen.getByTestId('hexagono-forma', oculto);
    expect(colorSvg(icono, 'fill')).toBe(argb(colores.fondo));
    expect(icono.props.stroke).toBeUndefined();
  });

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

  it('con dos líneas (200 %) la punta no crece: ícono y «›››» quedan dentro de la forma', () => {
    const puntos = (ancho: number, alto: number) =>
      puntosHexAlargado(ancho, alto)
        .split(' ')
        .map((p) => p.split(',').map(Number));
    // Una línea: alto natural = hexágono del ícono + relleno vertical; la punta es la mitad del alto (sin cambio).
    const altoUnaLinea = hexagono.pequeno * proporcionHexagono + 2 * espaciado.xs;
    expect(puntos(320, altoUnaLinea)[1][0]).toBeCloseTo(altoUnaLinea / 2);
    expect(PUNTA_MAXIMA_BOTON_HEX).toBeCloseTo(altoUnaLinea / 2);

    // Dos líneas o más: la punta se queda en la de una línea y los lados se empinan.
    const alto = 150;
    const forma = puntos(320, alto);
    expect(forma[1][0]).toBeCloseTo(PUNTA_MAXIMA_BOTON_HEX);
    expect(forma[2][0]).toBeCloseTo(320 - PUNTA_MAXIMA_BOTON_HEX);
    // El hexágono del ícono (desde x = espaciado.md, centrado en alto) cabe entre el borde izquierdo y la
    // forma: en su esquina más expuesta (arriba a la izquierda del hexágono) el lado inclinado queda a su
    // izquierda.
    const altoIcono = hexagono.pequeno * proporcionHexagono;
    const yEsquina = alto / 2 - altoIcono / 4;
    const xLado = PUNTA_MAXIMA_BOTON_HEX * (1 - yEsquina / (alto / 2));
    expect(xLado).toBeLessThan(espaciado.md);
    // Las puntas siguen en el centro vertical (la forma es simétrica).
    expect(forma[0]).toEqual([0, alto / 2]);
    expect(forma[3]).toEqual([320, alto / 2]);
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

  it('con tabBarHideOnKeyboard se oculta mientras el teclado está abierto', async () => {
    const { Keyboard } = jest.requireActual('react-native');
    const oyentes: Record<string, () => void> = {};
    const espiar = jest.spyOn(Keyboard, 'addListener').mockImplementation(((
      evento: string,
      cb: () => void,
    ) => {
      oyentes[evento] = cb;
      return { remove: jest.fn() };
    }) as never);
    const { props } = armar(0);
    const descriptors = { 'mapa-k': { options: { tabBarHideOnKeyboard: true } } };
    await render(<BarraPestanas {...props} descriptors={descriptors} />);
    expect(screen.getAllByRole('tab')).toHaveLength(5);
    await act(async () => oyentes.keyboardDidShow());
    expect(screen.queryAllByRole('tab')).toHaveLength(0);
    await act(async () => oyentes.keyboardDidHide());
    expect(screen.getAllByRole('tab')).toHaveLength(5);
    espiar.mockRestore();
  });

  it('las 5 etiquetas usan el mismo tamaño de letra, también con letra grande', async () => {
    const { PixelRatio } = jest.requireActual('react-native');
    const escala = jest.spyOn(PixelRatio, 'getFontScale').mockReturnValue(2);
    await render(<BarraPestanas {...armar(0).props} />);
    const tamanos = PESTANAS.map((p) => {
      const estilo = StyleSheet.flatten(screen.getByText(p.titulo).props.style);
      return estilo.fontSize;
    });
    expect(new Set(tamanos).size).toBe(1);
    escala.mockRestore();
  });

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

  it('Escanear (central) inactivo: sin contorno, con sombra de forma', async () => {
    await render(<BarraPestanas {...armar(0).props} />);
    const forma = screen.getByTestId('hexagono-forma', oculto);
    expect(forma.props.stroke).toBeUndefined();
    expect(screen.getByTestId('hexagono-sombra', oculto)).toBeTruthy();
  });

  it('Escanear (central) activo: borde azul, nunca negro', async () => {
    await render(<BarraPestanas {...armar(2).props} />);
    const forma = screen.getByTestId('hexagono-forma', oculto);
    expect(colorSvg(forma, 'stroke')).toBe(argb(colores.primario));
    expect(NEGROS).not.toContain(colorSvg(forma, 'stroke'));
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

  // «mapa» es un plano con el embalse al centro (elipse): se prueba en componentesMapa.test.tsx.
  it.each(['bienvenida', 'aviso', 'estacion'] as const)(
    '%s: los reflejos quedan dentro de la franja visible del agua',
    async (variante) => {
      await render(<Ilustracion variante={variante} />);
      const agua = screen.getByTestId('ilustracion-agua', oculto).props as Record<string, number>;
      const reflejos = screen.getAllByTestId('ilustracion-reflejo', oculto);
      expect(reflejos.length).toBeGreaterThan(0);
      for (const r of reflejos) {
        const { y, height } = r.props as Record<string, number>;
        expect(y).toBeGreaterThanOrEqual(agua.y);
        // La loma de abajo tapa el agua desde ~60 % de la franja: el reflejo termina antes.
        expect(y + height).toBeLessThanOrEqual(agua.y + agua.height * 0.6);
      }
    },
  );

  it('la etiqueta va arriba, en el cielo, y puede crecer a lo ancho', async () => {
    await render(<Ilustracion variante="bienvenida" />);
    const zona = screen.getByText('Ilustración provisional', { hidden: true }).parent?.parent;
    expect(zona).toBeTruthy();
    const e = estilo(zona!);
    expect(e.top).toBe(espaciado.sm);
    expect(e.bottom).toBeUndefined();
    expect(e.left).toBe(espaciado.sm);
    expect(e.right).toBe(espaciado.sm);
    expect(e.height).toBeUndefined();
  });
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

  it('el contenido va sobre cielo liso, fuera de la ilustración', async () => {
    await render(
      <EncabezadoIlustrado variante="pasaporte">
        <Titulo display="mediano">MI PASAPORTE</Titulo>
      </EncabezadoIlustrado>,
    );
    const contenido = screen.getByTestId('encabezado-contenido');
    expect(estilo(contenido).backgroundColor).toBe(colores.cieloClaro);
    expect(estilo(contenido).height).toBeUndefined();
    expect(within(contenido).getByText('MI PASAPORTE')).toBeTruthy();
    const ilustracion = screen.getByTestId('encabezado-ilustracion', oculto);
    const textos = within(ilustracion)
      .queryAllByText(/.+/, oculto)
      .map((t) => t.props.children);
    expect(textos).toEqual(['Ilustración provisional']);
  });

  describe('elástico', () => {
    const medirBanda = (width: number, height: number) =>
      fireEvent(screen.getByTestId('encabezado-banda', oculto), 'layout', {
        nativeEvent: { layout: { x: 0, y: 0, width, height } },
      });

    it('la banda no pide alto propio: solo toma el que sobra', async () => {
      await render(
        <EncabezadoIlustrado variante="bienvenida" elastico testID="enc">
          <Titulo display="mediano">TÍTULO</Titulo>
        </EncabezadoIlustrado>,
      );
      expect(estilo(screen.getByTestId('enc')).flexGrow).toBe(1);
      const banda = estilo(screen.getByTestId('encabezado-banda', oculto));
      expect(banda.flexBasis).toBe(0);
      expect(banda.flexGrow).toBe(1);
      expect(banda.minHeight).toBe(0);
      expect(banda.height).toBeUndefined();
      // Antes de medir no dibuja nada.
      expect(screen.queryByTestId('encabezado-ilustracion', oculto)).toBeNull();
    });

    it('con alto suficiente dibuja la ilustración, oculta al lector', async () => {
      await render(<EncabezadoIlustrado variante="bienvenida" elastico />);
      await medirBanda(360, altoMinimoIlustracion);
      expect(screen.getByTestId('encabezado-ilustracion', oculto)).toBeTruthy();
      const banda = screen.getByTestId('encabezado-banda', oculto);
      expect(banda.props.accessibilityElementsHidden).toBe(true);
      expect(banda.props.importantForAccessibility).toBe('no-hide-descendants');
      expect(screen.queryByText('Ilustración provisional')).toBeNull();
      expect(screen.getByText('Ilustración provisional', { hidden: true })).toBeTruthy();
    });

    it('bajo el alto mínimo se oculta (es lo primero que cede)', async () => {
      await render(<EncabezadoIlustrado variante="bienvenida" elastico />);
      await medirBanda(360, altoMinimoIlustracion - 1);
      expect(screen.queryByTestId('encabezado-ilustracion', oculto)).toBeNull();
      await medirBanda(360, 0);
      expect(screen.queryByTestId('encabezado-ilustracion', oculto)).toBeNull();
    });

    it('nunca crece más que la proporción natural del dibujo', async () => {
      await render(<EncabezadoIlustrado variante="bienvenida" elastico />);
      await medirBanda(360, 100);
      const banda = estilo(screen.getByTestId('encabezado-banda', oculto));
      expect(banda.maxHeight).toBeCloseTo(360 * proporcionIlustracion('bienvenida'));
    });
  });
});

describe('Titulo display (Oswald)', () => {
  const tamanos = Object.keys(tipografia.display) as (keyof typeof tipografia.display)[];

  it.each(tamanos)('%s: interlineado compacto entre 1,10 y 1,15', (tamano) => {
    const { fontSize, lineHeight } = tipografia.display[tamano];
    expect(lineHeight / fontSize).toBeGreaterThanOrEqual(1.1);
    expect(lineHeight / fontSize).toBeLessThanOrEqual(1.15);
  });

  it.each(tamanos)(
    '%s: holgura arriba y abajo que crece con la escala de texto; sin alto fijo',
    async (tamano) => {
      await render(<Titulo display={tamano}>ÁRBOLES ÍNDIGO</Titulo>);
      const e = estilo(screen.getByRole('header', { name: 'ÁRBOLES ÍNDIGO' }));
      const escala = Math.min(Dimensions.get('window').fontScale || 1, escalaMaximaDisplay);
      const esperada = Math.ceil(tipografia.display[tamano].fontSize * holguraDisplay * escala);
      expect(e.paddingTop).toBe(esperada);
      expect(e.paddingBottom).toBe(esperada);
      expect(e.lineHeight).toBe(tipografia.display[tamano].lineHeight);
      expect(e.height).toBeUndefined();
      expect(e.maxHeight).toBeUndefined();
    },
  );

  it('display limita la ampliación del texto a escalaMaximaDisplay; la lectura no se limita', async () => {
    expect(escalaMaximaDisplay).toBe(1.5);
    await render(
      <>
        <Titulo display="mediano">TÍTULO OSWALD</Titulo>
        <Titulo>Título normal</Titulo>
        <Texto>Texto de lectura</Texto>
      </>,
    );
    expect(screen.getByRole('header', { name: 'TÍTULO OSWALD' }).props.maxFontSizeMultiplier).toBe(
      escalaMaximaDisplay,
    );
    expect(
      screen.getByRole('header', { name: 'Título normal' }).props.maxFontSizeMultiplier,
    ).toBeUndefined();
    expect(screen.getByText('Texto de lectura').props.maxFontSizeMultiplier).toBeUndefined();
  });

  it('sin display no agrega holgura ni interlineado', async () => {
    await render(<Titulo>Hola</Titulo>);
    const e = estilo(screen.getByRole('header'));
    expect(e.paddingTop).toBeUndefined();
    expect(e.lineHeight).toBeUndefined();
  });

  it('con encabezado={false} no se anuncia como encabezado', async () => {
    await render(
      <Titulo display="grande" encabezado={false}>
        LÍNEA
      </Titulo>,
    );
    expect(screen.queryByRole('header')).toBeNull();
    expect(screen.getByText('LÍNEA')).toBeTruthy();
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
    ['siguiente', 'Siguiente'],
  ] as const)('%s muestra el texto «%s» (nunca solo color)', async (estado, texto) => {
    await render(<ChipEstado estado={estado} />);
    expect(screen.getByText(texto)).toBeTruthy();
    expect(screen.getByLabelText(texto)).toBeTruthy();
  });

  it.each(['pendiente', 'visitada', 'completada', 'siguiente'] as const)(
    'el texto de %s nunca dice «visitada»',
    async (estado) => {
      await render(<ChipEstado estado={estado} />);
      expect(screen.queryByText(/visitad/i)).toBeNull();
    },
  );
});
