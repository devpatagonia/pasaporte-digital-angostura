import { AccessibilityInfo, Platform, StyleSheet } from 'react-native';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { colores, grosorBorde, tactilMinimo } from '@/tema';
import {
  AvisoEstacionPendiente,
  AvisoLogros,
  letraOpcion,
  OpcionDesafio,
  VistaDesafio,
  type EstadoOpcion,
  type PropsVistaDesafio,
} from '@/ui';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View };
});

const estilo = (el: { props: Record<string, unknown> }) =>
  StyleSheet.flatten(el.props.style as never) as Record<string, unknown>;
const oculto = { includeHiddenElements: true } as const;
// react-native-svg entrega los colores procesados como ARGB numérico.
const argb = (hex: string) => parseInt(`FF${hex.slice(1)}`, 16);
const colorSvg = (el: { props: Record<string, unknown> }, prop: 'stroke' | 'fill') =>
  (el.props[prop] as { payload?: number } | undefined)?.payload;

/** Estilo de un Pressable (su `style` es una función del estado «presionado»). */
const estiloPresionable = (el: { props: Record<string, unknown> }, pressed = false) => {
  const style = el.props.style as unknown;
  return StyleSheet.flatten(
    (typeof style === 'function' ? style({ pressed }) : style) as never,
  ) as Record<string, unknown>;
};

beforeEach(() => jest.clearAllMocks());

/** Ejecuta `cuerpo` con `Platform.OS` cambiado y lo restaura siempre. */
async function conPlataforma(os: 'ios' | 'android', cuerpo: () => Promise<void>) {
  const original = Platform.OS;
  Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
  try {
    await cuerpo();
  } finally {
    Object.defineProperty(Platform, 'OS', { value: original, configurable: true });
  }
}

// ---------------------------------------------------------------------------------------------------
// OpcionDesafio
// ---------------------------------------------------------------------------------------------------

describe('OpcionDesafio', () => {
  const montar = (
    estado: EstadoOpcion,
    extra: { onPress?: () => void; bloqueada?: boolean } = {},
  ) =>
    render(
      <OpcionDesafio
        testID="opcion"
        letra="B"
        texto="[PRUEBA] En la arena"
        estado={estado}
        onPress={extra.onPress ?? jest.fn()}
        bloqueada={extra.bloqueada}
      />,
    );

  it('letraOpcion: A, B, C, D según el orden', () => {
    expect([1, 2, 3, 4].map(letraOpcion)).toEqual(['A', 'B', 'C', 'D']);
  });

  it('normal: botón de opción (radio) ≥ 44 pt, letra en hexágono, sin texto de estado', async () => {
    const onPress = jest.fn();
    await montar('normal', { onPress });
    const opcion = screen.getByRole('radio', { name: 'Opción B: [PRUEBA] En la arena' });
    expect(opcion.props.accessibilityState).toMatchObject({ checked: false, disabled: false });
    expect(estiloPresionable(opcion).minHeight as number).toBeGreaterThanOrEqual(tactilMinimo);
    expect(estiloPresionable(opcion).height).toBeUndefined();
    // Borde visible (WCAG 1.4.11): `pendiente` cumple 3:1 sobre blanco; el gris `borde` no.
    expect(estiloPresionable(opcion).borderColor).toBe(colores.pendiente);
    expect(estiloPresionable(opcion).backgroundColor).toBe(colores.fondo);
    expect(screen.getByText('B')).toBeTruthy();
    expect(screen.getByTestId('hexagono-forma', oculto)).toBeTruthy();
    expect(screen.queryByText(/Correcta|Tu respuesta|Tu elección/)).toBeNull();
    await fireEvent.press(opcion);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('elegida: marcada (checked), borde naranja, letra OSCURA sobre naranja y texto «Tu elección»', async () => {
    await montar('elegida');
    const opcion = screen.getByRole('radio');
    expect(opcion.props.accessibilityState).toMatchObject({ checked: true });
    expect(opcion.props.accessibilityLabel).toBe('Opción B: [PRUEBA] En la arena. Tu elección');
    expect(estiloPresionable(opcion).borderColor).toBe(colores.acento);
    expect(colorSvg(screen.getByTestId('hexagono-forma', oculto), 'fill')).toBe(
      argb(colores.acento),
    );
    expect(estilo(screen.getByText('B')).color).toBe(colores.texto);
    expect(screen.getByText('Tu elección')).toBeTruthy();
  });

  it('correcta: ícono + texto «Correcta» en texto oscuro; letra oscura sobre verde', async () => {
    await montar('correcta', { bloqueada: true });
    const opcion = screen.getByRole('radio');
    expect(opcion.props.accessibilityLabel).toBe('Opción B: [PRUEBA] En la arena. Correcta');
    expect(estiloPresionable(opcion).borderColor).toBe(colores.completada);
    expect(estilo(screen.getByText('Correcta')).color).toBe(colores.texto);
    expect(colorSvg(screen.getByTestId('hexagono-forma', oculto), 'fill')).toBe(
      argb(colores.completada),
    );
    expect(estilo(screen.getByText('B')).color).toBe(colores.texto);
  });

  it('incorrecta: ícono + texto «Tu respuesta» en rojo de error; letra blanca sobre rojo', async () => {
    await montar('incorrecta', { bloqueada: true });
    const opcion = screen.getByRole('radio');
    expect(opcion.props.accessibilityLabel).toBe('Opción B: [PRUEBA] En la arena. Tu respuesta');
    expect(estiloPresionable(opcion).borderColor).toBe(colores.error);
    expect(estilo(screen.getByText('Tu respuesta')).color).toBe(colores.error);
    expect(colorSvg(screen.getByTestId('hexagono-forma', oculto), 'fill')).toBe(
      argb(colores.error),
    );
    expect(estilo(screen.getByText('B')).color).toBe(colores.primarioTexto);
  });

  it('nunca texto blanco sobre naranja ni verde en ningún estado', async () => {
    for (const estado of ['normal', 'elegida', 'correcta'] as const) {
      const { unmount } = await montar(estado);
      expect(estilo(screen.getByText('B')).color).not.toBe(colores.primarioTexto);
      await unmount();
    }
  });

  it('el borde mide lo mismo en todos los estados (la opción no salta al elegirla)', async () => {
    for (const estado of ['normal', 'elegida', 'correcta', 'incorrecta'] as const) {
      const { unmount } = await montar(estado);
      expect(estiloPresionable(screen.getByRole('radio')).borderWidth).toBe(grosorBorde.grueso);
      await unmount();
    }
  });

  it('bloqueada: deshabilitada y no responde al toque', async () => {
    const onPress = jest.fn();
    await montar('correcta', { onPress, bloqueada: true });
    const opcion = screen.getByRole('radio');
    expect(opcion.props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(opcion);
    expect(onPress).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------------------------------
// VistaDesafio
// ---------------------------------------------------------------------------------------------------

const OPCIONES = [
  { id: 11, texto: '[PRUEBA] Opción A (correcta)' },
  { id: 12, texto: '[PRUEBA] Opción B' },
  { id: 13, texto: '[PRUEBA] Opción C' },
];

function props(cambios: Partial<PropsVistaDesafio> = {}): PropsVistaDesafio {
  return {
    numero: 3,
    nombreEstacion: '[PRUEBA] Fauna local',
    enunciado: '[PRUEBA] Pregunta de la estación 3',
    opciones: OPCIONES,
    elegida: null,
    onElegir: jest.fn(),
    resultado: null,
    practica: false,
    guardando: false,
    error: null,
    onConfirmar: jest.fn(),
    onIntentarDeNuevo: jest.fn(),
    onVolver: jest.fn(),
    ...cambios,
  };
}

const resultadoIncorrecto = {
  idElegida: 12,
  idCorrecta: 11,
  esCorrecta: false,
  retroalimentacion: '[PRUEBA] Explicación de la respuesta correcta.',
  insignias: [],
};

describe('VistaDesafio', () => {
  it('encabezado naranja con «DESAFÍO · ESTACIÓN 03» en texto OSCURO y botón «Volver» ≥ 44 pt', async () => {
    const p = props();
    await render(<VistaDesafio {...p} />);
    const encabezado = screen.getByTestId('desafio-encabezado');
    expect(estilo(encabezado).backgroundColor).toBe(colores.acento);
    const titulo = within(encabezado).getByRole('header', { name: 'Desafío, estación 3' });
    expect(within(encabezado).getByText('DESAFÍO · ESTACIÓN 03')).toBe(titulo);
    expect(estilo(titulo).color).toBe(colores.texto);
    const volver = within(encabezado).getByRole('button', { name: 'Volver a la estación' });
    expect(estiloPresionable(volver).width as number).toBeGreaterThanOrEqual(tactilMinimo);
    expect(estiloPresionable(volver).height as number).toBeGreaterThanOrEqual(tactilMinimo);
    await fireEvent.press(volver);
    expect(p.onVolver).toHaveBeenCalledTimes(1);
  });

  it('pregunta en tarjeta con el nombre de la estación; una opción por cada opción del contenido', async () => {
    await render(<VistaDesafio {...props()} />);
    const pregunta = screen.getByTestId('desafio-pregunta');
    expect(within(pregunta).getByText('[PRUEBA] Fauna local')).toBeTruthy();
    expect(
      within(pregunta).getByRole('header', { name: '[PRUEBA] Pregunta de la estación 3' }),
    ).toBeTruthy();
    const opciones = within(screen.getByTestId('desafio-opciones')).getAllByRole('radio');
    expect(opciones.map((o) => o.props.accessibilityLabel)).toEqual([
      'Opción A: [PRUEBA] Opción A (correcta)',
      'Opción B: [PRUEBA] Opción B',
      'Opción C: [PRUEBA] Opción C',
    ]);
  });

  it('la tarjeta hexagonal se dibuja a la medida del texto (crece con la letra)', async () => {
    await render(<VistaDesafio {...props()} />);
    const pregunta = screen.getByTestId('desafio-pregunta');
    expect(estilo(pregunta).height).toBeUndefined();
    await fireEvent(pregunta, 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 400 } },
    });
    const forma = screen.getByTestId('desafio-pregunta-forma', oculto);
    expect(colorSvg(forma, 'fill')).toBe(argb(colores.fondo));
  });

  it('«Confirmar» deshabilitado hasta elegir; con una elegida se habilita y confirma', async () => {
    const p = props();
    const { rerender } = await render(<VistaDesafio {...p} />);
    const deshabilitado = screen.getByTestId('desafio-confirmar');
    expect(deshabilitado.props.accessibilityState).toMatchObject({ disabled: true });
    expect(deshabilitado.props.accessibilityHint).toBe('Primero elige una respuesta');
    await fireEvent.press(deshabilitado);
    expect(p.onConfirmar).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('radio', { name: /Opción B/ }));
    expect(p.onElegir).toHaveBeenCalledWith(12);

    await rerender(<VistaDesafio {...p} elegida={12} />);
    const habilitado = screen.getByTestId('desafio-confirmar');
    expect(habilitado.props.accessibilityState).toMatchObject({ disabled: false });
    expect(screen.getByRole('radio', { name: /Opción B/ }).props.accessibilityState).toMatchObject({
      checked: true,
    });
    await fireEvent.press(habilitado);
    expect(p.onConfirmar).toHaveBeenCalledTimes(1);
  });

  it('guardando: «Confirmar» ocupado y las opciones bloqueadas', async () => {
    await render(<VistaDesafio {...props({ elegida: 12, guardando: true })} />);
    expect(screen.getByTestId('desafio-confirmar').props.accessibilityState).toMatchObject({
      disabled: true,
      busy: true,
    });
    for (const o of screen.getAllByRole('radio')) {
      expect(o.props.accessibilityState).toMatchObject({ disabled: true });
    }
  });

  it('incorrecta: hoja con «No es la correcta» en banda naranja, la correcta, la explicación y «Volver a la estación»', async () => {
    const p = props({ elegida: 12, resultado: resultadoIncorrecto });
    await render(<VistaDesafio {...p} />);
    const resultado = screen.getByRole('alert');
    expect(resultado.props.testID).toBe('desafio-resultado');
    expect(within(resultado).getByText('No es la correcta')).toBeTruthy();
    expect(
      within(resultado).getByText('La respuesta correcta es la A: [PRUEBA] Opción A (correcta).'),
    ).toBeTruthy();
    expect(
      within(resultado).getByText('[PRUEBA] Explicación de la respuesta correcta.'),
    ).toBeTruthy();
    expect(resultado.props.accessibilityLabel).toBe(
      'No es la correcta La respuesta correcta es la A: [PRUEBA] Opción A (correcta). [PRUEBA] Explicación de la respuesta correcta.',
    );
    // Naranja de marca con texto OSCURO (7,37:1); nunca blanco sobre naranja.
    expect(estilo(screen.getByTestId('desafio-resultado-banda')).backgroundColor).toBe(
      colores.acento,
    );
    expect(estilo(within(resultado).getByText('No es la correcta')).color).toBe(colores.texto);

    expect(screen.getByRole('radio', { name: /Opción A.*Correcta$/ })).toBeTruthy();
    expect(screen.getByRole('radio', { name: /Opción B.*Tu respuesta$/ })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Opción C: [PRUEBA] Opción C' })).toBeTruthy();
    for (const o of screen.getAllByRole('radio')) {
      expect(o.props.accessibilityState).toMatchObject({ disabled: true });
    }

    expect(screen.queryByTestId('desafio-confirmar')).toBeNull();
    await fireEvent.press(screen.getByTestId('desafio-volver'));
    expect(p.onVolver).toHaveBeenCalledTimes(1);
    // Con la hoja abierta, «Intentar de nuevo» está en la hoja (una sola vez en pantalla).
    await fireEvent.press(screen.getByRole('button', { name: 'Intentar de nuevo' }));
    expect(p.onIntentarDeNuevo).toHaveBeenCalledTimes(1);
  });

  it('correcta: banda verde complementario con «¡Correcto!» oscuro, la explicación y sin repetir la correcta', async () => {
    await render(
      <VistaDesafio
        {...props({
          elegida: 11,
          resultado: { ...resultadoIncorrecto, idElegida: 11, esCorrecta: true },
        })}
      />,
    );
    const resultado = screen.getByRole('alert');
    expect(within(resultado).getByText('¡Correcto!')).toBeTruthy();
    expect(within(resultado).queryByText(/La respuesta correcta es/)).toBeNull();
    expect(
      within(resultado).getByText('[PRUEBA] Explicación de la respuesta correcta.'),
    ).toBeTruthy();
    expect(estilo(screen.getByTestId('desafio-resultado-banda')).backgroundColor).toBe(
      colores.completada,
    );
    expect(estilo(within(resultado).getByText('¡Correcto!')).color).toBe(colores.texto);
    expect(screen.getByRole('radio', { name: /Opción A.*Correcta$/ })).toBeTruthy();
    expect(screen.queryByText('Tu respuesta')).toBeNull();
  });

  it('la hoja solo se cierra con un botón: «Continuar» la cierra y lo respondido sigue marcado; «Ver la explicación» la reabre', async () => {
    const p = props({ elegida: 12, resultado: resultadoIncorrecto });
    await render(<VistaDesafio {...p} />);
    // Tocar fuera no cierra: el velo no recibe toques ni tiene acción.
    const velo = screen.getByTestId('desafio-resultado-velo', oculto);
    expect(velo.props.pointerEvents).toBe('none');
    expect(velo.props.onPress).toBeUndefined();
    expect(screen.queryByTestId('desafio-ver-explicacion')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Continuar' }));
    expect(screen.queryByTestId('desafio-resultado')).toBeNull();
    // Lo respondido se puede volver a ver: las opciones siguen marcadas con ícono + texto.
    expect(screen.getByRole('radio', { name: /Opción B.*Tu respuesta$/ })).toBeTruthy();
    expect(screen.getByRole('radio', { name: /Opción A.*Correcta$/ })).toBeTruthy();
    // Nunca bloquea: «Volver a la estación» al pie e «Intentar de nuevo» en la pantalla.
    expect(screen.getByTestId('desafio-volver')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('desafio-reintentar'));
    expect(p.onIntentarDeNuevo).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByRole('button', { name: 'Ver la explicación' }));
    expect(
      within(screen.getByTestId('desafio-resultado')).getByText('No es la correcta'),
    ).toBeTruthy();
  });

  it('botón atrás de Android con la hoja abierta: hace lo mismo que «Continuar» (la cierra)', async () => {
    await render(<VistaDesafio {...props({ elegida: 12, resultado: resultadoIncorrecto })} />);
    await fireEvent(screen.getByTestId('desafio-resultado-hoja', oculto), 'requestClose');
    expect(screen.queryByTestId('desafio-resultado')).toBeNull();
    expect(screen.getByRole('button', { name: 'Ver la explicación' })).toBeTruthy();
  });

  it('un resultado nuevo (reintento) vuelve a abrir la hoja aunque la anterior se haya cerrado', async () => {
    const p = props({ elegida: 12, resultado: resultadoIncorrecto });
    const { rerender } = await render(<VistaDesafio {...p} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Continuar' }));
    expect(screen.queryByTestId('desafio-resultado')).toBeNull();
    await rerender(<VistaDesafio {...p} resultado={null} elegida={null} />);
    await rerender(
      <VistaDesafio
        {...p}
        elegida={11}
        resultado={{ ...resultadoIncorrecto, idElegida: 11, esCorrecta: true }}
      />,
    );
    expect(within(screen.getByTestId('desafio-resultado')).getByText('¡Correcto!')).toBeTruthy();
  });

  it('práctica: aviso visible «Práctica: solo cuenta tu primer intento»', async () => {
    await render(<VistaDesafio {...props({ practica: true })} />);
    expect(
      within(screen.getByTestId('desafio-practica')).getByText(
        'Práctica: solo cuenta tu primer intento',
      ),
    ).toBeTruthy();
  });

  it('sin práctica no hay aviso de práctica', async () => {
    await render(<VistaDesafio {...props()} />);
    expect(screen.queryByTestId('desafio-practica')).toBeNull();
  });

  it('insignia nueva: «Nueva insignia: …» con ícono + texto, como en Estación', async () => {
    await render(
      <VistaDesafio
        {...props({
          elegida: 11,
          resultado: {
            ...resultadoIncorrecto,
            idElegida: 11,
            esCorrecta: true,
            insignias: ['[PRUEBA] Mente curiosa'],
          },
        })}
      />,
    );
    const aviso = screen.getByTestId('desafio-insignias');
    expect(aviso.props.accessibilityRole).toBe('alert');
    expect(within(aviso).getByText('Nueva insignia: [PRUEBA] Mente curiosa')).toBeTruthy();
  });

  it('error al guardar: alerta con ícono + texto en color de error', async () => {
    await render(<VistaDesafio {...props({ elegida: 12, error: '[PRUEBA] No se guardó.' })} />);
    const alerta = screen.getByTestId('desafio-error');
    expect(alerta.props.accessibilityRole).toBe('alert');
    expect(estilo(within(alerta).getByText('[PRUEBA] No se guardó.')).color).toBe(colores.error);
  });

  it.each(['android', 'ios'] as const)(
    '%s: al abrirse la hoja el foco del lector va al resultado, sin anuncio aparte (no se lee dos veces)',
    async (os) => {
      await conPlataforma(os, async () => {
        const anunciar = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
        const enfocar = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent');
        await render(<VistaDesafio {...props({ elegida: 12, resultado: resultadoIncorrecto })} />);
        const resultado = screen.getByTestId('desafio-resultado');
        expect(resultado.props.accessible).toBe(true);
        expect(resultado.props.accessibilityLabel).toMatch(/^No es la correcta/);
        await waitFor(() => expect(enfocar).toHaveBeenCalledWith(expect.anything(), 'focus'));
        expect(enfocar).toHaveBeenCalledTimes(1);
        expect(anunciar).not.toHaveBeenCalled();
        anunciar.mockRestore();
        enfocar.mockRestore();
      });
    },
  );

  it('textos sin alto fijo (crecen al 200 %)', async () => {
    await render(
      <VistaDesafio {...props({ practica: true, elegida: 12, resultado: resultadoIncorrecto })} />,
    );
    for (const t of screen.getAllByText(/.+/, oculto)) {
      expect(estilo(t).height).toBeUndefined();
    }
  });
});

// ---------------------------------------------------------------------------------------------------
// Anuncios: región viva en Android, anuncio explícito solo en iOS (TalkBack no lee dos veces)
// ---------------------------------------------------------------------------------------------------

describe('Anuncios al lector de pantalla según la plataforma', () => {
  const ANUNCIO_LOGROS = '¡Sello obtenido!. Nueva insignia: [PRUEBA] Explorador';

  it.each([
    ['ios', 1],
    ['android', 0],
  ] as const)(
    'AvisoLogros en %s: región viva siempre; anuncio explícito %i vez',
    async (os, veces) => {
      await conPlataforma(os, async () => {
        const anunciar = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
        await render(<AvisoLogros aviso={{ sello: true, insignias: ['[PRUEBA] Explorador'] }} />);
        const aviso = screen.getByRole('alert');
        expect(aviso.props.accessibilityLiveRegion).toBe('polite');
        expect(aviso.props.accessibilityLabel).toBe(ANUNCIO_LOGROS);
        expect(anunciar.mock.calls.filter(([t]) => t === ANUNCIO_LOGROS)).toHaveLength(veces);
        expect(anunciar).toHaveBeenCalledTimes(veces);
        anunciar.mockRestore();
      });
    },
  );

  it.each([
    ['ios', 1],
    ['android', 0],
  ] as const)(
    'AvisoEstacionPendiente en %s: región viva siempre; anuncio explícito %i vez',
    async (os, veces) => {
      await conPlataforma(os, async () => {
        const anunciar = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
        await render(
          <AvisoEstacionPendiente
            testID="pendiente"
            numero={5}
            nombre="[PRUEBA] Comuna de Quilaco"
            onEscanear={jest.fn()}
            onCerrar={jest.fn()}
          />,
        );
        expect(screen.getByTestId('pendiente').props.accessibilityLiveRegion).toBe('polite');
        expect(anunciar).toHaveBeenCalledTimes(veces);
        anunciar.mockRestore();
      });
    },
  );

  it('VistaDesafio en iOS: la retroalimentación no se anuncia aparte (la lee el foco, una sola vez)', async () => {
    await conPlataforma('ios', async () => {
      const anunciar = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
      await render(<VistaDesafio {...props({ elegida: 12, resultado: resultadoIncorrecto })} />);
      expect(anunciar.mock.calls.filter(([t]) => t.startsWith('No es la correcta'))).toHaveLength(
        0,
      );
      anunciar.mockRestore();
    });
  });
});
