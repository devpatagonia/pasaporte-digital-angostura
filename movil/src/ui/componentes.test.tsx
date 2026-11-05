import { StyleSheet } from 'react-native';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { colores, tactilMinimo, tipografia } from '@/tema';
import { Boton, Cargando, MensajeError, Pantalla, Tarjeta, Texto, Titulo } from '@/ui';

// Ionicons carga su fuente como recurso; en Jest se reemplaza por un componente simple.
jest.mock('@expo/vector-icons', () => ({
  Ionicons: () => null,
}));

// Estilo ya resuelto del elemento (el Pressable evalúa su función de estilo).
const estiloReposo = (el: { props: Record<string, unknown> }) =>
  StyleSheet.flatten(el.props.style as never);

describe('Boton', () => {
  it('tiene rol button, etiqueta y alto mínimo >= 44', async () => {
    const onPress = jest.fn();
    await render(<Boton titulo="Comenzar recorrido" onPress={onPress} />);
    const boton = screen.getByRole('button', { name: 'Comenzar recorrido' });
    expect(estiloReposo(boton).minHeight).toBeGreaterThanOrEqual(tactilMinimo);
    await fireEvent.press(boton);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('deshabilitado no responde y lo declara', async () => {
    const onPress = jest.fn();
    await render(<Boton titulo="Enviar" onPress={onPress} deshabilitado />);
    const boton = screen.getByRole('button', { name: 'Enviar' });
    expect(boton).toBeDisabled();
    await fireEvent.press(boton);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('cargando muestra texto, está ocupado y no responde', async () => {
    const onPress = jest.fn();
    await render(<Boton titulo="Guardando" onPress={onPress} cargando />);
    expect(screen.getByText('Guardando…')).toBeTruthy();
    const boton = screen.getByRole('button');
    expect(boton).toBeBusy();
    await fireEvent.press(boton);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('usa accessibilityLabel propio si se entrega', async () => {
    await render(<Boton titulo="Ir" accessibilityLabel="Ir al mapa" onPress={() => {}} />);
    expect(screen.getByRole('button', { name: 'Ir al mapa' })).toBeTruthy();
  });
});

describe('Titulo y Texto', () => {
  it('Titulo es un encabezado con la tipografía de título', async () => {
    await render(<Titulo>Hola</Titulo>);
    const t = screen.getByRole('header');
    expect(StyleSheet.flatten(t.props.style).fontSize).toBe(tipografia.titulo.fontSize);
  });

  it('Texto no desactiva el escalado de fuente', async () => {
    await render(<Texto>Contenido</Texto>);
    expect(screen.getByText('Contenido').props.allowFontScaling).not.toBe(false);
  });
});

describe('Tarjeta', () => {
  it('sin onPress no es botón', async () => {
    await render(
      <Tarjeta>
        <Texto>Info</Texto>
      </Tarjeta>,
    );
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('Info')).toBeTruthy();
  });

  it('tocable tiene rol button, etiqueta y tamaño mínimo', async () => {
    const onPress = jest.fn();
    await render(
      <Tarjeta onPress={onPress} accessibilityLabel="Estación 1">
        <Texto>EST-01</Texto>
      </Tarjeta>,
    );
    const t = screen.getByRole('button', { name: 'Estación 1' });
    expect(estiloReposo(t).minHeight).toBeGreaterThanOrEqual(tactilMinimo);
    await fireEvent.press(t);
    expect(onPress).toHaveBeenCalled();
  });
});

describe('Cargando', () => {
  it('muestra texto y rol progressbar', async () => {
    await render(<Cargando />);
    expect(screen.getByText('Cargando…')).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Cargando…' })).toBeTruthy();
  });
});

describe('MensajeError', () => {
  it('muestra el texto, es alerta y ofrece reintentar', async () => {
    const onReintentar = jest.fn();
    await render(
      <MensajeError mensaje="No pudimos cargar. Intenta de nuevo." onReintentar={onReintentar} />,
    );
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByText('No pudimos cargar. Intenta de nuevo.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Reintentar' }));
    expect(onReintentar).toHaveBeenCalled();
  });

  it('sin acción no muestra botón', async () => {
    await render(<MensajeError mensaje="Error" />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('Pantalla', () => {
  it('renderiza su contenido', async () => {
    await render(
      <Pantalla>
        <Texto>Dentro</Texto>
      </Pantalla>,
    );
    expect(screen.getByText('Dentro')).toBeTruthy();
  });

  it('versión no desplazable también renderiza', async () => {
    await render(
      <Pantalla desplazable={false} fondoSuave>
        <Texto>Fija</Texto>
      </Pantalla>,
    );
    expect(screen.getByText('Fija')).toBeTruthy();
  });

  it('por defecto siempre se puede desplazar', async () => {
    await render(
      <Pantalla>
        <Texto>Dentro</Texto>
      </Pantalla>,
    );
    const visor = screen.getByTestId('pantalla-desplazable');
    await fireEvent(visor, 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 360, height: 500 } },
    });
    await fireEvent(visor, 'contentSizeChange', 360, 500);
    expect(screen.getByTestId('pantalla-desplazable').props.scrollEnabled).toBe(true);
  });

  it('con desplazarSoloSiDesborda solo desplaza cuando el contenido no cabe', async () => {
    await render(
      <Pantalla desplazarSoloSiDesborda pie={<Texto>Pie</Texto>}>
        <Texto>Dentro</Texto>
      </Pantalla>,
    );
    const visor = () => screen.getByTestId('pantalla-desplazable');
    const bordePie = () => StyleSheet.flatten(screen.getByTestId('pantalla-pie').props.style);
    // Sin medir aún: se permite desplazar (nunca dejar contenido atrapado).
    expect(visor().props.scrollEnabled).toBe(true);

    await fireEvent(visor(), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 360, height: 500 } },
    });
    await fireEvent(visor(), 'contentSizeChange', 360, 500);
    expect(visor().props.scrollEnabled).toBe(false);
    expect(bordePie().borderTopColor).toBe(colores.transparente);

    await fireEvent(visor(), 'contentSizeChange', 360, 900);
    expect(visor().props.scrollEnabled).toBe(true);
    expect(bordePie().borderTopColor).toBe(colores.borde);
  });

  it('el pie queda fuera del área desplazable', async () => {
    await render(
      <Pantalla desplazarSoloSiDesborda pie={<Texto>Pie</Texto>}>
        <Texto>Dentro</Texto>
      </Pantalla>,
    );
    const visor = screen.getByTestId('pantalla-desplazable');
    expect(within(visor).queryByText('Pie')).toBeNull();
    expect(within(screen.getByTestId('pantalla-pie')).getByText('Pie')).toBeTruthy();
    expect(within(visor).getByText('Dentro')).toBeTruthy();
    expect(
      StyleSheet.flatten(screen.getByTestId('pantalla-pie').props.style).height,
    ).toBeUndefined();
  });
});
