// Fase 4b, defecto 2: con letra al 200 % la ilustración del encabezado de Estación empujaba el aviso «Nueva
// insignia: …» bajo el botón fijo del pie (docs/capturas/etapa-7/fase-4b/04-est03-insignia-confeti-letra-2.0.png).
// Con `cedeConLetra` la ilustración pierde alto en proporción a la letra; con letra normal no cambia.
import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { altoMinimoIlustracion, escalaTextoSinIlustracion } from '@/tema';
import { EncabezadoIlustrado, fraccionIlustracionConLetra } from './EncabezadoIlustrado';
import { proporcionIlustracion } from './Ilustracion';
import { Texto } from './Texto';
import { VistaEstacion } from './VistaEstacion';

let mockDimensiones = { width: 411, height: 866, scale: 2.625, fontScale: 1 };

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View };
});
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockDimensiones,
}));

const oculto = { includeHiddenElements: true } as const;
const estilo = (el: { props: Record<string, unknown> }) =>
  StyleSheet.flatten(el.props.style as never) as Record<string, unknown>;
/** Proporción ancho ÷ alto de la ilustración dibujada (la natural es 1 ÷ proporcionIlustracion). */
const relacionDibujo = () =>
  estilo(screen.getByTestId('encabezado-ilustracion', oculto)).aspectRatio as number;

const NATURAL = 1 / proporcionIlustracion('estacion');

beforeEach(() => {
  mockDimensiones = { width: 411, height: 866, scale: 2.625, fontScale: 1 };
});

describe('fraccionIlustracionConLetra', () => {
  it('1 con letra normal o menor; baja en línea recta y llega a 0 en escalaTextoSinIlustracion', () => {
    expect(fraccionIlustracionConLetra(1)).toBe(1);
    expect(fraccionIlustracionConLetra(0.85)).toBe(1);
    expect(fraccionIlustracionConLetra(0)).toBe(1); // sin dato = letra normal
    expect(fraccionIlustracionConLetra((1 + escalaTextoSinIlustracion) / 2)).toBeCloseTo(0.5);
    expect(fraccionIlustracionConLetra(escalaTextoSinIlustracion)).toBe(0);
    expect(fraccionIlustracionConLetra(2)).toBe(0);
    const f115 = fraccionIlustracionConLetra(1.15);
    const f13 = fraccionIlustracionConLetra(1.3);
    expect(f115).toBeLessThan(1);
    expect(f13).toBeLessThan(f115);
  });
});

describe('EncabezadoIlustrado cedeConLetra', () => {
  const montar = (props: Partial<Parameters<typeof EncabezadoIlustrado>[0]> = {}) =>
    render(
      <EncabezadoIlustrado variante="estacion" onAtras={jest.fn()} cedeConLetra {...props}>
        <Texto>[PRUEBA] Título</Texto>
      </EncabezadoIlustrado>,
    );

  it('con letra normal se ve igual que sin la prop (proporción natural, etiqueta dentro)', async () => {
    await montar();
    expect(relacionDibujo()).toBeCloseTo(NATURAL);
    expect(screen.getByText('Ilustración provisional', oculto)).toBeTruthy();
    expect(screen.queryByTestId('encabezado-etiqueta-pie', oculto)).toBeNull();
  });

  it('con letra 1,3 la banda pierde alto (se recorta el cielo) y la etiqueta pasa al pie', async () => {
    mockDimensiones = { ...mockDimensiones, fontScale: 1.3 };
    await montar();
    const fraccion = fraccionIlustracionConLetra(1.3);
    expect(relacionDibujo()).toBeCloseTo(NATURAL / fraccion);
    // El alto que queda sigue sobre el mínimo legible en un teléfono de 411 pt.
    expect((411 / NATURAL) * fraccion).toBeGreaterThanOrEqual(altoMinimoIlustracion);
    expect(screen.getByTestId('encabezado-etiqueta-pie', oculto)).toBeTruthy();
    expect(screen.getAllByText('Ilustración provisional', oculto)).toHaveLength(1);
  });

  it('con letra al 200 % no dibuja la ilustración ni su etiqueta; el contenido sigue completo', async () => {
    mockDimensiones = { ...mockDimensiones, fontScale: 2 };
    await montar();
    expect(screen.queryByTestId('encabezado-ilustracion', oculto)).toBeNull();
    expect(screen.queryByText('Ilustración provisional', oculto)).toBeNull();
    expect(screen.getByText('[PRUEBA] Título')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Volver' })).toBeTruthy();
  });

  it('bajo el alto mínimo (banda angosta medida) no la dibuja aunque aún quede fracción', async () => {
    const escala = 1 + (escalaTextoSinIlustracion - 1) * 0.6; // fracción 0,4
    mockDimensiones = { ...mockDimensiones, fontScale: escala };
    await montar();
    expect(screen.getByTestId('encabezado-ilustracion', oculto)).toBeTruthy();
    // Una banda de 120 pt de ancho con fracción 0,4 quedaría en ~26 pt: no se dibuja.
    await fireEvent(screen.getByTestId('encabezado-zona-ilustracion', oculto), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 120, height: 0 } },
    });
    expect(screen.queryByTestId('encabezado-ilustracion', oculto)).toBeNull();
  });

  it('sin la prop no cede: la letra al 200 % no cambia la ilustración (resto de pantallas)', async () => {
    mockDimensiones = { ...mockDimensiones, fontScale: 2 };
    await montar({ cedeConLetra: false });
    expect(relacionDibujo()).toBeCloseTo(NATURAL);
  });
});

describe('VistaEstacion: aviso de logros a la vista con letra grande', () => {
  const montarEstacion = () =>
    render(
      <VistaEstacion
        numero={3}
        nombre="[PRUEBA] Fauna local"
        tema="[PRUEBA] Aves del embalse"
        estado="visitada"
        texto="[PRUEBA] Texto."
        fuente="[PRUEBA] Fuente"
        especies={[]}
        onAbrirEspecie={jest.fn()}
        desafio="por_responder"
        onAbrirDesafio={jest.fn()}
        aviso={{ sello: true, insignias: ['[PRUEBA] Primeros pasos'] }}
        reducirMovimiento
        onAtras={jest.fn()}
      />,
    );

  it('letra normal: ilustración con su proporción natural (sin cambios de aspecto)', async () => {
    await montarEstacion();
    expect(relacionDibujo()).toBeCloseTo(NATURAL);
  });

  it('letra al 200 %: sin ilustración, así el aviso sube y cabe sobre el pie al abrir', async () => {
    mockDimensiones = { ...mockDimensiones, fontScale: 2 };
    await montarEstacion();
    expect(screen.queryByTestId('encabezado-ilustracion', oculto)).toBeNull();
    expect(screen.getByText('Nueva insignia: [PRUEBA] Primeros pasos')).toBeTruthy();
  });
});
