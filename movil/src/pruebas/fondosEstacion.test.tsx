// Foto del encabezado de cada estación (21/12/2026): las 8 tienen una foto libre con crédito, ≤ 300 KB (RNF12),
// texto alternativo traducido, y la vista la muestra en lugar de la ilustración.
import { existsSync, statSync } from 'fs';
import { join } from 'path';
import { render, screen } from '@testing-library/react-native';
import { fondoDeEstacion } from '@/datos/fondosEstacion';
import { tieneTraduccion } from '@/idiomas/traduccion';
import { EncabezadoIlustrado } from '@/ui';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-image', () => {
  const { View } = jest.requireActual('react-native');
  return { Image: View };
});
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return {
    SafeAreaView: View,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});

const CODIGOS = ['EST-01', 'EST-02', 'EST-03', 'EST-04', 'EST-05', 'EST-06', 'EST-07', 'EST-08'];

describe('foto de fondo de cada estación', () => {
  it.each(CODIGOS)('%s tiene foto libre con crédito y texto alternativo traducido', (codigo) => {
    const foto = fondoDeEstacion(codigo);
    expect(foto).not.toBeNull();
    expect(foto?.origen).toContain('Wikimedia Commons');
    expect(foto?.licencia).toMatch(/^(CC |Public domain)/);
    expect(foto?.textoAlternativo.length).toBeGreaterThan(10);
    expect(tieneTraduccion(foto?.textoAlternativo ?? '')).toBe(true);
  });

  it('la foto de la estación 7 pesa ≤ 300 KB', () => {
    const ruta = join(__dirname, '../../assets/estaciones/EST-07.jpg');
    expect(existsSync(ruta)).toBe(true);
    expect(statSync(ruta).size).toBeLessThanOrEqual(300 * 1024);
  });

  it('un código sin estación no tiene foto', () => {
    expect(fondoDeEstacion('EST-99')).toBeNull();
  });

  it('el encabezado muestra la foto, sin crédito visible ni la etiqueta de ilustración', async () => {
    const foto = fondoDeEstacion('EST-01');
    await render(<EncabezadoIlustrado variante="estacion" foto={foto} onAtras={() => {}} />);
    expect(screen.getByTestId('encabezado-foto')).toBeTruthy();
    expect(screen.queryByTestId('encabezado-ilustracion')).toBeNull();
    expect(screen.queryByText(/^Imagen: /)).toBeNull();
    expect(screen.queryByText('Ilustración provisional')).toBeNull();
  });
});

describe('portada con foto en Estación', () => {
  it('el título va en blanco sobre la foto, dentro del bloque con velo oscuro', async () => {
    const { VistaEstacion } = jest.requireActual('@/ui') as typeof import('@/ui');
    const { colores } = jest.requireActual('@/tema') as typeof import('@/tema');
    const { StyleSheet } = jest.requireActual('react-native') as typeof import('react-native');
    await render(
      <VistaEstacion
        numero={3}
        nombre="Fauna local"
        tema="Animales de la zona"
        estado="visitada"
        texto="Texto"
        fuente="Fuente"
        fondo={fondoDeEstacion('EST-03')}
        especies={[]}
        onAbrirEspecie={() => {}}
        desafio="sin_desafio"
        onAbrirDesafio={() => {}}
        aviso={null}
        onCerrarAviso={() => {}}
        reducirMovimiento
        onAtras={() => {}}
      />,
    );
    expect(screen.getByTestId('encabezado-foto')).toBeTruthy();
    expect(screen.getByTestId('encabezado-contenido')).toBeTruthy();
    const titulo = screen.getByText('Fauna local');
    expect(StyleSheet.flatten(titulo.props.style).color).toBe(colores.primarioTexto);
    expect(StyleSheet.flatten(screen.getByText('Animales de la zona').props.style).color).toBe(
      colores.primarioTexto,
    );
  });
});

describe('portada de Mi pasaporte', () => {
  it('usa una foto local con crédito libre y descripción traducida', () => {
    const { fondoPasaporte } = jest.requireActual(
      '@/datos/fondosEstacion',
    ) as typeof import('@/datos/fondosEstacion');
    const { tieneTraduccion } = jest.requireActual(
      '@/idiomas/traduccion',
    ) as typeof import('@/idiomas/traduccion');
    const foto = fondoPasaporte();
    expect(foto).not.toBeNull();
    expect(foto?.origen).toContain('Wikimedia Commons');
    expect(tieneTraduccion(foto?.textoAlternativo ?? '')).toBe(true);
  });
});
