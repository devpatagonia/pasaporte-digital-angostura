// Componentes y textos del avatar del pasaporte (08_avatar.md).
import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { DESCRIPCION_VACIA, ICONOS_AVATAR, NOMBRES_ICONO_AVATAR } from '@/dominio/avatar';
import { enIngles, textoEnIngles, tieneTraduccion } from '@/idiomas/traduccion';
import { colores, tactilMinimo, tipografia } from '@/tema';
import {
  CasillaVerificacion,
  codigoDeletreado,
  mensajeFalloAvatar,
  SelectorAvatar,
  TarjetaAvatar,
  TEXTO_AUN_SIN_RESPALDO,
  TEXTO_AVATAR_OLVIDADO,
  TEXTO_DEMASIADO_GRANDE,
  TEXTO_ERROR_AVATAR,
  TEXTO_FORMATO_CODIGO,
  TEXTO_LIMITE_SIN_PLAZO,
  TEXTO_NO_ENCONTRADO,
  TEXTO_RESPALDANDO,
  TEXTO_SIN_CONEXION_AVATAR,
  TextoCodigoRecuperacion,
  textoLimite,
  textoRespaldadoEl,
  textoResumenRespaldo,
  textoUltimoRespaldo,
} from '@/ui';

jest.mock('@expo/vector-icons', () => {
  const { View } = jest.requireActual('react-native');
  return { Ionicons: ({ name }: { name: string }) => <View testID={`icono-${name}`} /> };
});

const estilo = (el: { props: Record<string, unknown> }) =>
  StyleSheet.flatten(el.props.style as never) as Record<string, unknown>;

describe('textos del avatar', () => {
  it('límite en minutos redondeados hacia arriba, singular y sin plazo', () => {
    expect(textoLimite(150)).toBe('Demasiados intentos. Espera 3 minutos.');
    expect(textoLimite(30)).toBe('Demasiados intentos. Espera 1 minuto.');
    expect(textoLimite(null)).toBe(TEXTO_LIMITE_SIN_PLAZO);
  });

  it('cada fallo tiene un mensaje claro según la acción', () => {
    expect(mensajeFalloAvatar({ tipo: 'sin_conexion' }, 'buscar')).toBe(
      TEXTO_SIN_CONEXION_AVATAR.buscar,
    );
    expect(mensajeFalloAvatar({ tipo: 'no_encontrado' }, 'buscar')).toBe(TEXTO_NO_ENCONTRADO);
    expect(mensajeFalloAvatar({ tipo: 'codigo_invalido' }, 'buscar')).toBe(TEXTO_NO_ENCONTRADO);
    expect(mensajeFalloAvatar({ tipo: 'codigo_invalido' }, 'respaldar')).toBe(
      TEXTO_AVATAR_OLVIDADO,
    );
    expect(mensajeFalloAvatar({ tipo: 'demasiado_grande' }, 'respaldar')).toBe(
      TEXTO_DEMASIADO_GRANDE,
    );
    expect(mensajeFalloAvatar({ tipo: 'error' }, 'crear')).toBe(TEXTO_ERROR_AVATAR);
  });

  it('último respaldo con «hoy» o fecha larga; sin fecha, «Aún sin respaldo»', () => {
    const ahora = new Date(2026, 11, 20, 18, 0);
    expect(textoUltimoRespaldo(new Date(2026, 11, 20, 14, 5).toISOString(), ahora)).toBe(
      'Último respaldo: hoy a las 14:05',
    );
    expect(textoUltimoRespaldo(new Date(2026, 11, 17, 9, 3).toISOString(), ahora)).toBe(
      // fechaLarga deja un espacio sin corte antes del año.
      'Último respaldo: 17 de diciembre de\u00a02026 a las 09:03',
    );
    expect(textoUltimoRespaldo(null)).toBe(TEXTO_AUN_SIN_RESPALDO);
    expect(textoUltimoRespaldo('no es fecha')).toBe(TEXTO_AUN_SIN_RESPALDO);
    expect(textoRespaldadoEl(null)).toBeNull();
  });

  it('resumen en plural y singular; código deletreado por grupos', () => {
    expect(
      textoResumenRespaldo({
        ...DESCRIPCION_VACIA,
        estacionesVisitadas: 1,
        estacionesSuperadas: 1,
        insignias: 1,
        plumas: 1,
      }),
    ).toBe('1 estación visitada · 1 superada · 1 insignia · 1 pluma');
    expect(textoResumenRespaldo(DESCRIPCION_VACIA)).toBe(
      '0 estaciones visitadas · 0 superadas · 0 insignias · 0 plumas',
    );
    expect(codigoDeletreado('ABCD-EFGH-JKMN-PQ23')).toBe('A B C D, E F G H, J K M N, P Q 2 3');
  });

  it('se traducen al inglés (aves, mensajes, fechas y cantidades)', () => {
    for (const icono of ICONOS_AVATAR)
      expect(tieneTraduccion(NOMBRES_ICONO_AVATAR[icono])).toBe(true);
    for (const texto of [
      ...Object.values(TEXTO_SIN_CONEXION_AVATAR),
      TEXTO_NO_ENCONTRADO,
      TEXTO_AVATAR_OLVIDADO,
      TEXTO_LIMITE_SIN_PLAZO,
      TEXTO_DEMASIADO_GRANDE,
      TEXTO_ERROR_AVATAR,
      TEXTO_FORMATO_CODIGO,
      TEXTO_AUN_SIN_RESPALDO,
      TEXTO_RESPALDANDO,
      textoLimite(30),
    ]) {
      expect(tieneTraduccion(texto)).toBe(true);
    }
    expect(textoEnIngles(textoLimite(150))).toBe('Too many attempts. Wait 3 minutes.');
    expect(textoEnIngles('5 estaciones visitadas · 3 superadas · 7 insignias · 9 plumas')).toBe(
      '5 stations visited · 3 passed · 7 badges · 9 feathers',
    );
    expect(textoEnIngles('1 estación visitada · 1 superada · 1 insignia · 1 pluma')).toBe(
      '1 station visited · 1 passed · 1 badge · 1 feather',
    );
    expect(textoEnIngles('Último respaldo: hoy a las 14:05')).toBe('Last backup today at 14:05');
    expect(textoEnIngles('Último respaldo: 17 de diciembre de 2026 a las 09:03')).toBe(
      'Last backup December 17, 2026 at 09:03',
    );
    expect(textoEnIngles('Respaldado el 18 de diciembre de 2026')).toBe(
      'Backed up on December 18, 2026',
    );
    expect(enIngles('Código de recuperación: A B C D, E F G H')).toBe(
      'Recovery code: A B C D, E F G H',
    );
    // El apodo es un nombre propio: queda igual.
    expect(textoEnIngles('Huala del Biobío 4821')).toBe('Huala del Biobío 4821');
  });
});

describe('CasillaVerificacion', () => {
  it('rol checkbox, estado marcado con ícono y alto táctil mínimo', async () => {
    const onCambiar = jest.fn();
    const vista = await render(
      <CasillaVerificacion
        testID="c"
        texto="Ya guardé mi código"
        marcada={false}
        onCambiar={onCambiar}
      />,
    );
    const casilla = screen.getByRole('checkbox', { name: 'Ya guardé mi código' });
    expect(casilla.props.accessibilityState.checked).toBe(false);
    expect(screen.getByTestId('icono-square-outline')).toBeTruthy();
    expect(estilo(screen.getByTestId('c')).minHeight).toBeGreaterThanOrEqual(tactilMinimo);
    await fireEvent.press(casilla);
    expect(onCambiar).toHaveBeenCalledWith(true);
    await vista.rerender(
      <CasillaVerificacion testID="c" texto="Ya guardé mi código" marcada onCambiar={onCambiar} />,
    );
    expect(screen.getByRole('checkbox').props.accessibilityState.checked).toBe(true);
    expect(screen.getByTestId('icono-checkbox')).toBeTruthy();
  });
});

describe('SelectorAvatar', () => {
  it('seis opciones de radio con nombre visible; la elegida dice «Elegida»', async () => {
    const onElegir = jest.fn();
    await render(<SelectorAvatar elegido="yeco" onElegir={onElegir} />);
    expect(screen.getByTestId('selector-avatar').props.accessibilityRole).toBe('radiogroup');
    const opciones = screen.getAllByRole('radio');
    expect(opciones).toHaveLength(6);
    expect(screen.getByRole('radio', { name: 'Yeco' }).props.accessibilityState.checked).toBe(true);
    expect(screen.getAllByText('Elegida')).toHaveLength(1);
    expect(screen.getByText('Martín pescador')).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: 'Perdiz' }));
    expect(onElegir).toHaveBeenCalledWith('perdiz');
  });
});

describe('TextoCodigoRecuperacion', () => {
  it('letra monoespaciada, seleccionable y deletreada para el lector', async () => {
    await render(<TextoCodigoRecuperacion codigo="ABCD-EFGH-JKMN-PQRS" />);
    const texto = screen.getByText('ABCD-EFGH-JKMN-PQRS');
    expect(texto.props.selectable).toBe(true);
    expect(estilo(texto).fontFamily).toBe(tipografia.codigo.fontFamily);
    expect(estilo(texto).color).toBe(colores.texto);
    expect(screen.getByTestId('codigo-recuperacion').props.accessibilityLabel).toBe(
      'Código de recuperación: A B C D, E F G H, J K M N, P Q R S',
    );
  });
});

describe('TarjetaAvatar', () => {
  const base = {
    apodo: 'Turca del Biobío 2001',
    icono: 'turca',
    respaldado_en: null,
    tieneCodigo: true,
    respaldando: false,
  };

  it('sin el código en el teléfono no ofrece respaldar ni ver el código', async () => {
    await render(
      <TarjetaAvatar
        avatar={{ ...base, tieneCodigo: false }}
        onCrear={jest.fn()}
        onRespaldar={jest.fn()}
        onVerCodigo={jest.fn()}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Respaldar ahora' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Ver mi código' })).toBeNull();
    expect(
      screen.getByText(
        'Este teléfono no tiene el código de tu avatar, así que no puede respaldarlo.',
      ),
    ).toBeTruthy();
  });

  it('el error va con ícono y rol alert', async () => {
    await render(
      <TarjetaAvatar
        avatar={base}
        mensaje={TEXTO_ERROR_AVATAR}
        onCrear={jest.fn()}
        onRespaldar={jest.fn()}
        onVerCodigo={jest.fn()}
      />,
    );
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByTestId('icono-alert-circle')).toBeTruthy();
  });

  it('desplazado: avisa que se abrió en otro teléfono y solo ofrece quitarlo de aquí', async () => {
    const onOlvidar = jest.fn();
    await render(
      <TarjetaAvatar
        avatar={{ ...base, respaldado_en: '2026-12-20T10:00:00.000Z', desplazado: true }}
        onCrear={jest.fn()}
        onRespaldar={jest.fn()}
        onVerCodigo={jest.fn()}
        onOlvidar={onOlvidar}
      />,
    );
    expect(
      screen.getByText('Tu pasaporte se abrió en otro teléfono, así que este ya no lo respalda.'),
    ).toBeTruthy();
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Respaldar ahora' })).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Quitar el avatar de este teléfono' }));
    expect(onOlvidar).toHaveBeenCalledTimes(1);
  });
});
