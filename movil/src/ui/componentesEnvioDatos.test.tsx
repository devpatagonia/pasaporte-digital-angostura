// SeccionEnvioDatos (HU13): estado con ícono + texto, contadores, último envío y «Enviar ahora».
import { AccessibilityInfo, StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { altoBoton, colores, tactilMinimo } from '@/tema';
import {
  MOTIVO_BOTON_DESACTIVADO,
  MOTIVO_BOTON_ENVIANDO,
  SeccionEnvioDatos,
  TEXTO_SIN_ENVIOS,
  aparienciaEnvio,
  textoRechazados,
  textoUltimoEnvio,
  type EstadoEnvioVista,
  type PropsSeccionEnvioDatos,
} from '@/ui';

let mockDimensiones = { width: 360, height: 640, scale: 2, fontScale: 1 };

jest.mock('@expo/vector-icons', () => {
  const { View } = jest.requireActual('react-native');
  return {
    Ionicons: (props: { testID?: string; name: string; color: string }) => (
      <View testID={props.testID} accessibilityHint={`${props.name}|${props.color}`} />
    ),
  };
});
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockDimensiones,
}));

const estilo = (el: { props: Record<string, unknown> }) =>
  StyleSheet.flatten(el.props.style as never) as Record<string, unknown>;

/** ISO de un instante local (la hora se muestra en la zona del teléfono). */
const isoLocal = (anio: number, mes: number, dia: number, h: number, m: number) =>
  new Date(anio, mes - 1, dia, h, m).toISOString();

const base: PropsSeccionEnvioDatos = {
  estado: 'al_dia',
  pendientes: 0,
  enviados: 12,
  rechazados: 0,
  ultimoEnvioCorrecto: null,
  causaError: null,
  onEnviarAhora: () => {},
};

const etiquetaEstado = () => screen.getByTestId('envio-estado').props.accessibilityLabel as string;
const botonEnviar = () => screen.getByRole('button', { name: 'Enviar ahora' });

beforeEach(() => {
  mockDimensiones = { width: 360, height: 640, scale: 2, fontScale: 1 };
});

describe('SeccionEnvioDatos · estados', () => {
  const casos: [EstadoEnvioVista, string, string][] = [
    ['al_dia', 'Al día', 'checkmark-circle'],
    ['enviando', 'Enviando…', 'cloud-upload'],
    ['sin_conexion', 'Sin conexión, se reintentará', 'cloud-offline'],
    ['desactivado', 'Envío desactivado (no aceptaste el envío de datos)', 'remove-circle'],
  ];

  it.each(casos)('%s se muestra con ícono + texto', async (estado, texto, icono) => {
    await render(<SeccionEnvioDatos {...base} estado={estado} />);
    expect(screen.getByText(texto)).toBeTruthy();
    expect(etiquetaEstado()).toContain(texto);
    expect(screen.getByTestId('envio-estado-icono').props.accessibilityHint).toMatch(
      new RegExp(`^${icono}\\|`),
    );
  });

  it('el estado es una región viva con el título de sección como encabezado', async () => {
    await render(<SeccionEnvioDatos {...base} />);
    expect(screen.getByRole('header', { name: 'Envío de datos' })).toBeTruthy();
    expect(screen.getByTestId('envio-estado').props.accessibilityLiveRegion).toBe('polite');
    expect(etiquetaEstado()).toBe('Estado del envío: Al día No quedan datos por enviar.');
  });

  it('error permanente: texto amable, sin datos técnicos, con ícono de error', async () => {
    await render(
      <SeccionEnvioDatos {...base} estado="error_permanente" causaError="credencial_rechazada" />,
    );
    expect(screen.getByText('No pudimos enviar tus datos.')).toBeTruthy();
    expect(screen.getByText('Se intentará de nuevo al abrir la app.')).toBeTruthy();
    expect(etiquetaEstado()).not.toMatch(/credencial|sesion|lote|HTTP|token/i);
    expect(screen.getByTestId('envio-estado-icono').props.accessibilityHint).toBe(
      `alert-circle|${colores.error}`,
    );
  });

  it('error permanente por lote rechazado varía levemente el texto', () => {
    expect(aparienciaEnvio('error_permanente', 'lote_rechazado').titulo).toBe(
      'No pudimos enviar algunos datos.',
    );
    for (const causa of ['sesion_en_conflicto', 'sesion_rechazada', null] as const) {
      expect(aparienciaEnvio('error_permanente', causa).titulo).toBe(
        'No pudimos enviar tus datos.',
      );
    }
  });

  it('en iOS anuncia el cambio de estado, pero no al montar', async () => {
    const anunciar = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    const vista = await render(<SeccionEnvioDatos {...base} estado="enviando" />);
    expect(anunciar).not.toHaveBeenCalled();
    await vista.rerender(<SeccionEnvioDatos {...base} estado="al_dia" />);
    expect(anunciar).toHaveBeenCalledWith('Estado del envío: Al día No quedan datos por enviar.');
    anunciar.mockRestore();
  });
});

describe('SeccionEnvioDatos · contadores y textos', () => {
  it('muestra pendientes, enviados y rechazados con etiqueta accesible', async () => {
    await render(<SeccionEnvioDatos {...base} pendientes={4} enviados={12} rechazados={0} />);
    expect(screen.getByTestId('envio-pendientes').props.accessibilityLabel).toBe('Pendientes: 4');
    expect(screen.getByTestId('envio-enviados').props.accessibilityLabel).toBe('Enviados: 12');
    expect(screen.getByTestId('envio-rechazados').props.accessibilityLabel).toBe('Rechazados: 0');
    expect(screen.queryByTestId('envio-rechazo')).toBeNull();
  });

  it('rechazados: singular y plural, sin datos técnicos', async () => {
    expect(textoRechazados(0)).toBeNull();
    expect(textoRechazados(1)).toBe(
      '1 registro no fue aceptado y no se volverá a enviar. Tu avance en la app no cambia.',
    );
    expect(textoRechazados(3)).toBe(
      '3 registros no fueron aceptados y no se volverán a enviar. Tu avance en la app no cambia.',
    );
    await render(<SeccionEnvioDatos {...base} rechazados={2} />);
    expect(screen.getByText(/^2 registros no fueron aceptados/)).toBeTruthy();
  });

  it('último envío: hoy, otro día o «Aún no se envió nada»', () => {
    const ahora = new Date(2026, 10, 18, 16, 0);
    expect(textoUltimoEnvio(null, ahora)).toBe(TEXTO_SIN_ENVIOS);
    expect(textoUltimoEnvio('no es fecha', ahora)).toBe(TEXTO_SIN_ENVIOS);
    expect(textoUltimoEnvio(isoLocal(2026, 11, 18, 14, 5), ahora)).toBe(
      'Último envío: hoy a las 14:05',
    );
    expect(textoUltimoEnvio(isoLocal(2026, 11, 17, 9, 3), ahora)).toBe(
      // `fechaLarga` une «de» y el año con un espacio que no se corta (U+00A0).
      'Último envío: 17 de noviembre de 2026 a las 09:03',
    );
  });

  it('sin consentimiento solo se ven el estado, el botón desactivado y su motivo', async () => {
    await render(
      <SeccionEnvioDatos
        {...base}
        estado="desactivado"
        pendientes={5}
        enviados={7}
        rechazados={2}
        ultimoEnvioCorrecto={isoLocal(2026, 11, 1, 10, 0)}
      />,
    );
    for (const id of ['envio-pendientes', 'envio-enviados', 'envio-rechazados', 'envio-ultimo']) {
      expect(screen.queryByTestId(id)).toBeNull();
    }
    expect(screen.queryByTestId('envio-rechazo')).toBeNull();
    expect(screen.queryByText(TEXTO_SIN_ENVIOS)).toBeNull();
    expect(screen.getByTestId('envio-estado')).toBeTruthy();
    expect(botonEnviar().props.accessibilityState).toMatchObject({ disabled: true });
    expect(screen.getByTestId('envio-motivo')).toBeTruthy();
    expect(screen.getByText(MOTIVO_BOTON_DESACTIVADO)).toBeTruthy();
  });

  it.each<EstadoEnvioVista>(['al_dia', 'enviando', 'sin_conexion', 'error_permanente'])(
    'con estado %s los contadores y el último envío siguen visibles',
    async (estado) => {
      await render(
        <SeccionEnvioDatos {...base} estado={estado} pendientes={5} enviados={7} rechazados={2} />,
      );
      expect(screen.getByTestId('envio-pendientes').props.accessibilityLabel).toBe('Pendientes: 5');
      expect(screen.getByTestId('envio-enviados').props.accessibilityLabel).toBe('Enviados: 7');
      expect(screen.getByTestId('envio-rechazados').props.accessibilityLabel).toBe('Rechazados: 2');
      expect(screen.getByTestId('envio-ultimo')).toBeTruthy();
      expect(screen.getByTestId('envio-rechazo')).toBeTruthy();
    },
  );

  it('la pantalla muestra el último envío (o que aún no hay)', async () => {
    const vista = await render(<SeccionEnvioDatos {...base} />);
    expect(screen.getByText('Aún no se envió nada')).toBeTruthy();
    await vista.rerender(
      <SeccionEnvioDatos {...base} ultimoEnvioCorrecto={isoLocal(2025, 3, 2, 8, 45)} />,
    );
    expect(screen.getByText('Último envío: 2 de marzo de 2025 a las 08:45')).toBeTruthy();
  });
});

describe('SeccionEnvioDatos · «Enviar ahora»', () => {
  it('con consentimiento se puede tocar y llama a onEnviarAhora', async () => {
    const onEnviarAhora = jest.fn();
    await render(
      <SeccionEnvioDatos {...base} estado="sin_conexion" onEnviarAhora={onEnviarAhora} />,
    );
    expect(botonEnviar().props.accessibilityState).toMatchObject({ disabled: false });
    expect(screen.queryByTestId('envio-motivo')).toBeNull();
    await fireEvent.press(botonEnviar());
    expect(onEnviarAhora).toHaveBeenCalledTimes(1);
  });

  it('desactivado: no se puede tocar y el motivo va en texto', async () => {
    const onEnviarAhora = jest.fn();
    await render(
      <SeccionEnvioDatos {...base} estado="desactivado" onEnviarAhora={onEnviarAhora} />,
    );
    expect(botonEnviar().props.accessibilityState).toMatchObject({ disabled: true });
    expect(botonEnviar().props.accessibilityHint).toBe(MOTIVO_BOTON_DESACTIVADO);
    expect(screen.getByText(MOTIVO_BOTON_DESACTIVADO)).toBeTruthy();
    await fireEvent.press(botonEnviar());
    expect(onEnviarAhora).not.toHaveBeenCalled();
  });

  it('enviando: ocupado, no se puede tocar y explica por qué', async () => {
    const onEnviarAhora = jest.fn();
    await render(<SeccionEnvioDatos {...base} estado="enviando" onEnviarAhora={onEnviarAhora} />);
    expect(botonEnviar().props.accessibilityState).toMatchObject({ disabled: true, busy: true });
    expect(screen.getByText(MOTIVO_BOTON_ENVIANDO)).toBeTruthy();
    await fireEvent.press(botonEnviar());
    expect(onEnviarAhora).not.toHaveBeenCalled();
  });

  it('error permanente: se puede reintentar a mano', async () => {
    await render(<SeccionEnvioDatos {...base} estado="error_permanente" />);
    expect(botonEnviar().props.accessibilityState).toMatchObject({ disabled: false });
  });

  it('el botón mide al menos el mínimo táctil', async () => {
    await render(<SeccionEnvioDatos {...base} />);
    const alto = estilo(botonEnviar()).minHeight as number;
    expect(alto).toBe(altoBoton);
    expect(alto).toBeGreaterThanOrEqual(tactilMinimo);
  });
});

describe('SeccionEnvioDatos · letra al 200 %', () => {
  it.each<EstadoEnvioVista>(['desactivado', 'error_permanente'])(
    'con fontScale 2 nada tiene alto fijo ni se corta en líneas (%s)',
    async (estado) => {
      mockDimensiones = { ...mockDimensiones, fontScale: 2 };
      await render(
        <SeccionEnvioDatos
          {...base}
          estado={estado}
          rechazados={3}
          ultimoEnvioCorrecto={isoLocal(2026, 11, 1, 10, 0)}
        />,
      );
      revisarNodosSinAltoFijo();
      if (estado === 'desactivado') {
        expect(screen.getByText(MOTIVO_BOTON_DESACTIVADO)).toBeTruthy();
      } else {
        expect(screen.getByTestId('envio-rechazo')).toBeTruthy();
      }
    },
  );
});

/** Ningún nodo renderizado tiene alto fijo, límite de líneas ni letra sin escalar. */
function revisarNodosSinAltoFijo() {
  const nodos = screen.container.queryAll(() => true);
  expect(nodos.length).toBeGreaterThan(10);
  for (const nodo of nodos) {
    const props = nodo.props as Record<string, unknown>;
    expect(props.numberOfLines).toBeUndefined();
    expect(props.allowFontScaling).not.toBe(false);
    if (props.style !== undefined) {
      const s = estilo(nodo as never);
      expect(s.height).toBeUndefined();
      expect(s.maxHeight).toBeUndefined();
    }
  }
}
