import { fireEvent, render, screen } from '@testing-library/react-native';

import { VistaGuiaServicios } from '@/ui';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View };
});

async function montar() {
  const abrir = jest.fn();
  const atras = jest.fn();
  await render(<VistaGuiaServicios onAbrirEnlace={abrir} onAtras={atras} testID="guia" />);
  return { abrir, atras };
}

describe('Guía de servicios (pantalla)', () => {
  it('muestra las tres oficinas y las 84 entradas', async () => {
    await montar();
    expect(screen.getByText('GUÍA DE SERVICIOS')).toBeTruthy();
    expect(screen.getByTestId('oficina-centro-visitantes')).toBeTruthy();
    expect(screen.getByText('84 resultados')).toBeTruthy();
  });

  it('tocar un servicio llama a su teléfono', async () => {
    const { abrir } = await montar();
    await fireEvent.press(screen.getByTestId('servicio-guia-GSB-01'));
    expect(abrir).toHaveBeenCalledWith('tel:+56975702045');
  });

  it('la etiqueta accesible dice nombre, rubro, teléfono y marcas', async () => {
    await montar();
    expect(
      screen.getByLabelText(
        'Los Notros, Camping, teléfono 9 67354165, Registrado en SERNATUR, Sello de calidad turística',
      ),
    ).toBeTruthy();
  });

  it('los contactos de las oficinas abren teléfono, correo y web', async () => {
    const { abrir } = await montar();
    await fireEvent.press(screen.getByLabelText('Llamar al 43 2524767'));
    await fireEvent.press(screen.getByLabelText('Escribir a cdv@parqueangostura.cl'));
    await fireEvent.press(screen.getByLabelText('Abrir el sitio www.angosturadelbiobio.cl'));
    expect(abrir.mock.calls.map((c) => c[0])).toEqual([
      'tel:+56432524767',
      'mailto:cdv@parqueangostura.cl',
      'https://www.angosturadelbiobio.cl',
    ]);
  });

  it('busca sin tildes y filtra por comuna y categoría', async () => {
    await montar();
    await fireEvent.changeText(screen.getByTestId('guia-busqueda'), 'aranguiz');
    expect(screen.getByText('1 resultado')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('guia-busqueda'), '');
    await fireEvent.press(screen.getByTestId('filtro-comuna-quilaco'));
    expect(screen.getByText('24 resultados')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('filtro-categoria-3'));
    expect(screen.getByText('2 resultados')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('filtro-categoria-todas'));
    await fireEvent.press(screen.getByTestId('filtro-comuna-todas'));
    expect(screen.getByText('84 resultados')).toBeTruthy();
  });

  it('avisa cuando no hay resultados', async () => {
    await montar();
    await fireEvent.changeText(screen.getByTestId('guia-busqueda'), 'zzzz');
    expect(screen.getByTestId('guia-vacio')).toBeTruthy();
    expect(screen.getByText('0 resultados')).toBeTruthy();
  });

  it('«Volver» llama a onAtras', async () => {
    const { atras } = await montar();
    await fireEvent.press(screen.getByTestId('guia-atras'));
    expect(atras).toHaveBeenCalled();
  });
});
