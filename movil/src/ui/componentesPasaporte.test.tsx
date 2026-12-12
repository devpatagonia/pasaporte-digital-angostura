import { Animated, StyleSheet } from 'react-native';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import {
  colores,
  duracion,
  escalaEstampado,
  escalaMaximaCifraSelloPequeno,
  escalaMaximaDisplay,
  escalaTextoUnaColumna,
  espaciado,
  grosorBorde,
  hexagono,
  proporcionHexagono,
  tactilMinimo,
  tamanoIcono,
  tipografia,
} from '@/tema';
import {
  BarraProgreso,
  COLUMNAS_PANAL,
  SEPARACION_PANAL,
  SelloPasaporte,
  anchoHexagonoPanal,
  colorSello,
  disposicionPanal,
  estadoMapaDeSello,
  etiquetaSello,
  pistaSello,
  textoFaltan,
  textoPorcentaje,
} from '@/ui';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));

const estilo = (el: { props: Record<string, unknown> }) =>
  StyleSheet.flatten(el.props.style as never) as Record<string, unknown>;
const argb = (hex: string) => parseInt(`FF${hex.slice(1)}`, 16);
const colorSvg = (el: { props: Record<string, unknown> }, prop: 'stroke' | 'fill') =>
  (el.props[prop] as { payload?: number } | undefined)?.payload;
const oculto = { includeHiddenElements: true } as const;

describe('BarraProgreso', () => {
  it('rol progressbar con accessibilityValue y un segmento por unidad', async () => {
    await render(
      <BarraProgreso
        testID="b"
        valor={3}
        total={8}
        accessibilityLabel="Avance del pasaporte"
        textoValor="3 de 8 sellos"
      />,
    );
    const barra = screen.getByRole('progressbar', { name: 'Avance del pasaporte' });
    expect(barra.props.accessibilityValue).toEqual({
      min: 0,
      max: 8,
      now: 3,
      text: '3 de 8 sellos',
    });
    const segmentos = screen.getAllByTestId('b-segmento', oculto);
    expect(segmentos).toHaveLength(8);
    // Llenos macizos en naranja; vacíos con contorno gris (forma distinta, no solo color).
    const llenos = segmentos.filter((s) => estilo(s).backgroundColor === colores.acento);
    expect(llenos).toHaveLength(3);
    // WCAG 1.4.11: los llenos llevan borde fino oscuro (el naranja solo da 2,36:1 contra blanco).
    for (const s of llenos) {
      expect(estilo(s).borderColor).toBe(colores.texto);
      expect(estilo(s).borderWidth).toBe(grosorBorde.fino);
    }
    for (const s of segmentos.slice(3)) {
      expect(estilo(s).backgroundColor).toBe(colores.fondo);
      expect(estilo(s).borderColor).toBe(colores.pendiente);
    }
  });

  it('acota el valor entre 0 y el total', async () => {
    await render(<BarraProgreso testID="b" valor={12} total={8} accessibilityLabel="Avance" />);
    expect(screen.getByRole('progressbar').props.accessibilityValue.now).toBe(8);
  });
});

describe('textos del avance', () => {
  it('porcentaje con espacio sin corte', () => {
    expect(textoPorcentaje(38)).toBe('38 %');
  });

  it('cuánto falta, en singular, plural y completo', () => {
    expect(textoFaltan({ sellos: 3, total: 8, porcentaje: 38 })).toBe(
      'Te faltan 5 sellos para completarlo.',
    );
    expect(textoFaltan({ sellos: 7, total: 8, porcentaje: 88 })).toBe(
      'Te falta 1 sello para completarlo.',
    );
    expect(textoFaltan({ sellos: 8, total: 8, porcentaje: 100 })).toBe(
      '¡Completaste tu pasaporte!',
    );
  });
});

describe('estado y etiqueta de un sello', () => {
  it('usa los textos del mapa; la completada dice «Sello obtenido y completada»', () => {
    const base = { numero: 3, codigo: 'EST-03', nombre: 'Fauna local' };
    expect(etiquetaSello({ ...base, estado: 'visitada' })).toBe(
      'Estación 3, Fauna local, Sello obtenido',
    );
    expect(etiquetaSello({ ...base, estado: 'completada' })).toBe(
      'Estación 3, Fauna local, Sello obtenido y completada',
    );
    expect(etiquetaSello({ ...base, estado: 'siguiente' })).toBe(
      'Estación 3, Fauna local, Siguiente',
    );
    expect(etiquetaSello({ ...base, estado: 'pendiente' })).toBe(
      'Estación 3, Fauna local, Pendiente',
    );
    expect(pistaSello('completada')).toBe('Abre la estación');
    expect(pistaSello('pendiente')).toBe('Explica cómo obtener su sello');
    expect(estadoMapaDeSello('completada')).toBe('sellada');
    expect(estadoMapaDeSello('siguiente')).toBe('siguiente');
  });

  it('color de la paleta: número blanco solo sobre azul; vecinos del panal sin repetir color', () => {
    expect(colorSello(1)).toMatchObject({ relleno: 'azul', texto: 'primarioTexto' });
    for (let n = 2; n <= 5; n++) expect(colorSello(n).texto).toBe('texto');
    expect(colorSello(6)).toEqual(colorSello(1));
    // Panal 3-2-3: vecinos (1,2) (2,3) (1,4) (2,4) (2,5) (3,5) (4,6) (4,7) (5,7) (5,8) (6,7) (7,8) (4,5).
    const vecinos = [
      [1, 2],
      [2, 3],
      [1, 4],
      [2, 4],
      [2, 5],
      [3, 5],
      [4, 5],
      [4, 6],
      [4, 7],
      [5, 7],
      [5, 8],
      [6, 7],
      [7, 8],
    ];
    for (const [a, b] of vecinos) expect(colorSello(a).relleno).not.toBe(colorSello(b).relleno);
  });
});

describe('SelloPasaporte', () => {
  const forma = (id: string) =>
    within(screen.getByTestId(id, oculto)).getByTestId('hexagono-forma', oculto);

  it('la cifra del sello de la lista (48) crece hasta 1,2×; la del panal hasta 1,5×', async () => {
    await render(
      <>
        <SelloPasaporte testID="l" numero={1} estado="completada" ancho={hexagono.pequeno} />
        <SelloPasaporte testID="p" numero={2} estado="visitada" ancho={hexagono.mediano} conTexto />
      </>,
    );
    expect(screen.getByTestId('l-numero', oculto).props.maxFontSizeMultiplier).toBe(
      escalaMaximaCifraSelloPequeno,
    );
    expect(screen.getByTestId('p-numero', oculto).props.maxFontSizeMultiplier).toBe(
      escalaMaximaDisplay,
    );
  });

  it('tocable: rol botón con etiqueta e indicación; área ≥ 44 × 44', async () => {
    const tocar = jest.fn();
    await render(
      <SelloPasaporte
        testID="s"
        numero={3}
        estado="visitada"
        ancho={hexagono.mediano}
        conTexto
        onPress={tocar}
        accessibilityLabel="Estación 3, Fauna local, Sello obtenido"
        accessibilityHint="Abre la estación"
      />,
    );
    const boton = screen.getByRole('button', { name: 'Estación 3, Fauna local, Sello obtenido' });
    expect(boton.props.accessibilityHint).toBe('Abre la estación');
    expect(estilo(boton).width as number).toBeGreaterThanOrEqual(tactilMinimo);
    expect(estilo(boton).height as number).toBeGreaterThanOrEqual(tactilMinimo);
    await fireEvent.press(boton);
    expect(tocar).toHaveBeenCalled();
  });

  it('cada estado con su texto y su forma; nunca texto blanco sobre colores claros', async () => {
    await render(
      <>
        <SelloPasaporte testID="a" numero={1} estado="visitada" ancho={100} conTexto />
        <SelloPasaporte testID="b" numero={3} estado="completada" ancho={100} conTexto />
        <SelloPasaporte testID="c" numero={4} estado="siguiente" ancho={100} conTexto />
        <SelloPasaporte testID="d" numero={5} estado="pendiente" ancho={100} conTexto />
      </>,
    );
    expect(within(screen.getByTestId('a')).getByText('OBTENIDO')).toBeTruthy();
    expect(within(screen.getByTestId('b')).getByText('COMPLETADA')).toBeTruthy();
    expect(within(screen.getByTestId('c')).getByText('SIGUIENTE')).toBeTruthy();
    expect(within(screen.getByTestId('d')).getByText('PENDIENTE')).toBeTruthy();
    expect(screen.getByText('01')).toBeTruthy();

    // Obtenido: relleno de la paleta (azul → número blanco); completada en celeste → número oscuro.
    expect(colorSvg(forma('a'), 'fill')).toBe(argb(colores.azul));
    expect(estilo(screen.getByTestId('a-numero')).color).toBe(colores.primarioTexto);
    expect(colorSvg(forma('b'), 'fill')).toBe(argb(colores.celeste));
    expect(estilo(screen.getByTestId('b-numero')).color).toBe(colores.texto);
    // Siguiente: blanco con borde naranja destacado y continuo.
    expect(colorSvg(forma('c'), 'fill')).toBe(argb(colores.fondo));
    expect(colorSvg(forma('c'), 'stroke')).toBe(argb(colores.acento));
    expect(forma('c').props.strokeWidth).toBe(grosorBorde.destacado);
    expect(forma('c').props.strokeDasharray).toBeUndefined();
    // Pendiente: blanco con borde punteado y sin marca.
    expect(colorSvg(forma('d'), 'fill')).toBe(argb(colores.fondo));
    expect(forma('d').props.strokeDasharray).toBeDefined();
    expect(screen.queryByTestId('d-marca', oculto)).toBeNull();
    for (const id of ['a', 'b', 'c'])
      expect(screen.getByTestId(`${id}-marca`, oculto)).toBeTruthy();
  });

  it('en la lista (sin texto) solo muestra el número, sin ceros a la izquierda', async () => {
    await render(
      <SelloPasaporte testID="s" numero={3} estado="pendiente" ancho={hexagono.pequeno} />,
    );
    expect(screen.getByText('3')).toBeTruthy();
    expect(screen.queryByText('PENDIENTE')).toBeNull();
  });
});

describe('disposición del panal', () => {
  it('reparte el ancho entre 3 columnas, acotado a grande; bajo mediano usa la lista', () => {
    expect(anchoHexagonoPanal(328)).toBe(Math.floor((328 - 2 * SEPARACION_PANAL) / 3));
    expect(anchoHexagonoPanal(608)).toBe(hexagono.grande);
    expect(anchoHexagonoPanal(248)).toBeNull();
  });

  it('8 sellos en filas 3-2-3, sin superponerse y dentro de la caja', () => {
    const anchoHex = 100;
    const altoHex = anchoHex * proporcionHexagono;
    const { posiciones, ancho, alto } = disposicionPanal(8, anchoHex);
    expect(posiciones).toHaveLength(8);
    const filas = [...new Set(posiciones.map((p) => p.top))];
    expect(filas).toHaveLength(3);
    expect(filas.map((t) => posiciones.filter((p) => p.top === t).length)).toEqual([3, 2, 3]);
    expect(ancho).toBe(COLUMNAS_PANAL * anchoHex + (COLUMNAS_PANAL - 1) * SEPARACION_PANAL);

    const centros = posiciones.map((p) => ({ x: p.left + anchoHex / 2, y: p.top + altoHex / 2 }));
    for (let i = 0; i < centros.length; i++) {
      const p = posiciones[i];
      expect(p.left).toBeGreaterThanOrEqual(0);
      expect(p.left + anchoHex).toBeLessThanOrEqual(ancho + 1e-6);
      expect(p.top + altoHex).toBeLessThanOrEqual(alto + 1e-6);
      for (let j = i + 1; j < centros.length; j++) {
        // Hexágonos vecinos quedan a (ancho + separación) entre centros; nunca más cerca.
        const d = Math.hypot(centros[i].x - centros[j].x, centros[i].y - centros[j].y);
        expect(d).toBeGreaterThanOrEqual(anchoHex + SEPARACION_PANAL - 1e-6);
      }
    }
  });

  it('una fila incompleta no se superpone con la de arriba (7 sellos: 3-2-2)', () => {
    const { posiciones } = disposicionPanal(7, 100);
    for (let i = 0; i < posiciones.length; i++)
      for (let j = i + 1; j < posiciones.length; j++) {
        const dx = posiciones[i].left - posiciones[j].left;
        const dy = posiciones[i].top - posiciones[j].top;
        expect(Math.hypot(dx, dy)).toBeGreaterThanOrEqual(100);
      }
    expect(disposicionPanal(0, 100).alto).toBe(0);
  });
});

/** Punto dentro de un hexágono de punta arriba con caja (left, top, ancho, alto ancho × 2/√3). */
function dentroDelHexagono(
  x: number,
  y: number,
  caja: { left: number; top: number },
  ancho: number,
) {
  const alto = ancho * proporcionHexagono;
  const dx = Math.abs(x - (caja.left + ancho / 2));
  const dy = Math.abs(y - (caja.top + alto / 2));
  return dx <= ancho / 2 && dy <= alto / 2 - (dx * alto) / (2 * ancho);
}

const esquinas = (r: { x: number; y: number; ancho: number; alto: number }) => [
  [r.x, r.y],
  [r.x + r.ancho, r.y],
  [r.x, r.y + r.alto],
  [r.x + r.ancho, r.y + r.alto],
];

describe('marca de estado del panal (no se monta sobre otro sello)', () => {
  const marca = tamanoIcono.normal;

  it('la esquina de la caja la ocupa el vecino de arriba: ahí el ✓ del 04 caía sobre el 02', () => {
    const anchoHex = 106; // teléfono de 360 dp
    const { posiciones } = disposicionPanal(8, anchoHex);
    const p04 = posiciones[3];
    // Posición anterior: esquina superior derecha de la caja del 04.
    const centroMarca = { x: p04.left + anchoHex - marca / 2, y: p04.top + marca / 2 };
    expect(dentroDelHexagono(centroMarca.x, centroMarca.y, posiciones[1], anchoHex)).toBe(true);
  });

  it('en el panal la marca va en una fila con el número, dentro del hexágono (no en la esquina)', async () => {
    await render(
      <SelloPasaporte testID="s" numero={4} estado="visitada" ancho={hexagono.mediano} conTexto />,
    );
    const fila = screen.getByTestId('s-fila-numero', oculto);
    expect(estilo(fila).flexDirection).toBe('row');
    expect(within(fila).getByTestId('s-numero', oculto)).toBeTruthy();
    const m = within(fila).getByTestId('s-marca', oculto);
    expect(estilo(m).position).toBeUndefined();
  });

  it('en la lista (sin vecinos) la marca sigue en la esquina', async () => {
    await render(
      <SelloPasaporte testID="s" numero={4} estado="visitada" ancho={hexagono.pequeno} />,
    );
    expect(estilo(screen.getByTestId('s-marca', oculto)).position).toBe('absolute');
  });

  it.each([hexagono.mediano, 106, hexagono.grande])(
    'peor caso con ancho %s y letra 1,25: la marca cae dentro de su hexágono, lejos de los vecinos',
    (anchoHex) => {
      const escala = escalaTextoUnaColumna; // el panal solo se usa por debajo de esta escala
      const cifra =
        anchoHex >= hexagono.grande ? tipografia.display.mediano : tipografia.display.pequeno;
      // Estimación holgada de «08» en Oswald: 0,6 em por dígito (Oswald es condensada, ~0,5 em).
      const anchoNumero = 2 * 0.6 * cifra.fontSize * escala;
      const altoNumero = cifra.lineHeight * escala;
      const altoEtiqueta = tipografia.etiqueta.fontSize * 1.4 * escala;
      const altoHex = anchoHex * proporcionHexagono;
      const anchoFila = anchoNumero + espaciado.xs + marca;
      const topeBloque = altoHex / 2 - (altoNumero + altoEtiqueta) / 2;
      const rect = {
        x: anchoHex / 2 + anchoFila / 2 - marca,
        y: topeBloque + (altoNumero - marca) / 2,
        ancho: marca,
        alto: marca,
      };
      const { posiciones } = disposicionPanal(8, anchoHex);
      posiciones.forEach((propia, i) => {
        const r = { ...rect, x: rect.x + propia.left, y: rect.y + propia.top };
        for (const [x, y] of esquinas(r)) {
          // Dentro de su propio hexágono, sin tocar el borde más grueso (el de «Siguiente»)…
          const interior = {
            left: propia.left + grosorBorde.destacado,
            top: propia.top + grosorBorde.destacado * proporcionHexagono,
          };
          expect(dentroDelHexagono(x, y, interior, anchoHex - 2 * grosorBorde.destacado)).toBe(
            true,
          );
          // …y fuera de todos los demás.
          posiciones.forEach((otra, j) => {
            if (j !== i) expect(dentroDelHexagono(x, y, otra, anchoHex)).toBe(false);
          });
        }
      });
    },
  );
});

describe('estampado de un sello nuevo', () => {
  let timing: jest.SpyInstance;
  beforeEach(() => {
    timing = jest.spyOn(Animated, 'timing');
  });
  afterEach(() => timing.mockRestore());

  it('escala 1,3 → 1 y opacidad 0 → 1 en ~400 ms con el driver nativo, una sola vez', async () => {
    const vista = await render(
      <SelloPasaporte testID="s" numero={4} estado="visitada" ancho={100} conTexto estampar />,
    );
    expect(escalaEstampado).toBe(1.3);
    expect(duracion.estampado).toBe(400);
    expect(timing).toHaveBeenCalledTimes(2);
    for (const [, config] of timing.mock.calls) {
      expect(config).toMatchObject({
        toValue: 1,
        duration: duracion.estampado,
        useNativeDriver: true,
      });
    }
    // Volver a dibujar el mismo sello no repite la animación.
    await vista.rerender(
      <SelloPasaporte testID="s" numero={4} estado="visitada" ancho={100} conTexto estampar />,
    );
    expect(timing).toHaveBeenCalledTimes(2);
  });

  it('sin estampar no anima y el sello se ve entero; los toques siguen llegando', async () => {
    const tocar = jest.fn();
    await render(
      <SelloPasaporte
        testID="s"
        numero={4}
        estado="visitada"
        ancho={100}
        conTexto
        onPress={tocar}
        accessibilityLabel="Estación 4"
      />,
    );
    expect(timing).not.toHaveBeenCalled();
    const envoltorio = screen.getByTestId('s-estampado');
    expect(envoltorio.props.pointerEvents).toBe('box-none');
    expect(estilo(envoltorio).opacity).toBe(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Estación 4' }));
    expect(tocar).toHaveBeenCalled();
  });
});
