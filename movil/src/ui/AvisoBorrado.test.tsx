import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { altoBoton, colores } from '@/tema';

import {
  AvisoBorrado,
  PISTA_BOTON_ENTENDIDO,
  TEXTO_BOTON_ENTENDIDO,
  textoAnuncioBorrado,
} from './AvisoBorrado';

jest.mock('@expo/vector-icons', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    Ionicons: ({ name, accessible }: { name: string; accessible?: boolean }) => (
      <Text testID={`icono-${name}`} accessible={accessible}>
        {name}
      </Text>
    ),
  };
});

function estiloDe(elemento: { props: { style?: unknown } }) {
  const crudo = elemento.props.style;
  return StyleSheet.flatten(
    typeof crudo === 'function' ? crudo({ pressed: false }) : crudo,
  ) as Record<string, unknown>;
}

describe('AvisoBorrado', () => {
  it('no renderiza nada cuando todos los conteos son cero', async () => {
    await render(<AvisoBorrado resumen={{ pendientes: 0, confirmados: 0, fallidos: 0 }} />);
    expect(screen.queryByTestId('aviso-borrado')).toBeNull();
  });

  it('muestra solo pendiente sin botón Entendido y con región viva polite', async () => {
    const onEntendido = jest.fn();
    await render(
      <AvisoBorrado
        resumen={{ pendientes: 1, confirmados: 0, fallidos: 0 }}
        onEntendido={onEntendido}
      />,
    );
    expect(screen.getByText('Borrado en el servidor pendiente.')).toBeTruthy();
    expect(screen.getByTestId('icono-time-outline').props.accessible).toBe(false);
    const alerta = screen.getByRole('alert');
    expect(alerta.props.accessibilityLiveRegion).toBe('polite');
    expect(screen.queryByRole('button', { name: TEXTO_BOTON_ENTENDIDO })).toBeNull();
  });

  it('distingue simultáneamente fallidas, pendientes y confirmadas en singular y plural', async () => {
    const onEntendido = jest.fn();
    await render(
      <AvisoBorrado
        resumen={{ pendientes: 2, confirmados: 3, fallidos: 2 }}
        onEntendido={onEntendido}
      />,
    );
    expect(
      screen.getByText('No se pudo confirmar el borrado en el servidor de 2 solicitudes.'),
    ).toBeTruthy();
    expect(screen.getByText('2 borrados en el servidor pendientes.')).toBeTruthy();
    expect(screen.getByText('El servidor confirmó 3 borrados.')).toBeTruthy();

    // Íconos decorativos acompañan cada estado (estado nunca solo por color).
    expect(screen.getByTestId('icono-alert-circle').props.accessible).toBe(false);
    expect(screen.getByTestId('icono-time-outline').props.accessible).toBe(false);
    expect(screen.getByTestId('icono-checkmark-circle').props.accessible).toBe(false);

    const alerta = screen.getByRole('alert');
    expect(alerta.props.accessibilityLiveRegion).toBe('assertive');
    expect(alerta.props.accessibilityLabel).toBe(
      textoAnuncioBorrado({ pendientes: 2, confirmados: 3, fallidos: 2 }),
    );
    expect(estiloDe(screen.getByTestId('aviso-borrado')).borderColor).toBe(colores.error);

    const boton = screen.getByRole('button', { name: TEXTO_BOTON_ENTENDIDO });
    expect(boton.props.accessibilityHint).toBe(PISTA_BOTON_ENTENDIDO);
    expect(estiloDe(boton).minHeight).toBeGreaterThanOrEqual(altoBoton);
    expect(estiloDe(boton).minHeight).toBeGreaterThanOrEqual(48);

    await fireEvent.press(boton);
    expect(onEntendido).toHaveBeenCalledTimes(1);
  });

  it('muestra Entendido con solo confirmados y bloquea mientras descarta', async () => {
    const onEntendido = jest.fn();
    const vista = await render(
      <AvisoBorrado
        resumen={{ pendientes: 0, confirmados: 1, fallidos: 0 }}
        onEntendido={onEntendido}
        descartando
      />,
    );
    expect(screen.getByText('El servidor confirmó el borrado.')).toBeTruthy();
    const boton = screen.getByRole('button', { name: TEXTO_BOTON_ENTENDIDO });
    expect(boton.props.accessibilityState).toEqual({ disabled: true, busy: true });

    await vista.rerender(
      <AvisoBorrado
        resumen={{ pendientes: 0, confirmados: 1, fallidos: 0 }}
        onEntendido={onEntendido}
        descartando={false}
      />,
    );
    expect(
      screen.getByRole('button', { name: TEXTO_BOTON_ENTENDIDO }).props.accessibilityState,
    ).toEqual({ disabled: false, busy: false });
  });

  it('no trunca textos ni define alturas fijas y mantiene allowFontScaling activo', async () => {
    await render(
      <AvisoBorrado
        resumen={{ pendientes: 1, confirmados: 1, fallidos: 1 }}
        onEntendido={jest.fn()}
      />,
    );
    for (const texto of [
      'No se pudo confirmar el borrado en el servidor.',
      'Borrado en el servidor pendiente.',
      'El servidor confirmó el borrado.',
    ]) {
      const nodo = screen.getByText(texto);
      expect(nodo.props.numberOfLines).toBeUndefined();
      expect(nodo.props.allowFontScaling).not.toBe(false);
      expect(estiloDe(nodo).height).toBeUndefined();
    }
    expect(estiloDe(screen.getByTestId('aviso-borrado')).height).toBeUndefined();
    expect(estiloDe(screen.getByTestId('aviso-borrado')).maxHeight).toBeUndefined();
  });
});
