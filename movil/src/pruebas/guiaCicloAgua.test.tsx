import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fireEvent, render, screen } from '@testing-library/react-native';

import {
  ETAPAS_CICLO_AGUA,
  FUENTES_CICLO_AGUA,
  buscarEtapaCiclo,
  fuentesDeEtapa,
  siguienteEtapaCiclo,
} from '@/dominio/guiaCicloAgua';
import { ProveedorIdioma } from '@/idiomas/Idioma';
import { VistaEtapaCiclo, VistaGuiaCicloAgua } from '@/ui';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return {
    SafeAreaView: View,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});
jest.mock('expo-image', () => {
  const { View } = jest.requireActual('react-native');
  return { Image: (props: Record<string, unknown>) => <View {...props} /> };
});

const IMAGENES = Object.fromEntries(ETAPAS_CICLO_AGUA.map((e, i) => [e.codigo, i + 1]));

describe('Guía del ciclo del agua (dominio)', () => {
  it('trae 8 etapas en orden, con fuente conocida, foto con licencia y foto empaquetada ≤ 300 KB', () => {
    expect(ETAPAS_CICLO_AGUA.map((e) => e.orden)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    const ids = FUENTES_CICLO_AGUA.map((f) => f.id);
    for (const e of ETAPAS_CICLO_AGUA) {
      expect(e.fuentes.length).toBeGreaterThan(0);
      for (const f of e.fuentes) expect(ids).toContain(f);
      expect(e.imagen.licencia).toMatch(/^CC /);
      expect(e.imagen.origen).toContain('Wikimedia Commons');
      const ruta = join(__dirname, '../../assets/ciclo', `${e.codigo}.jpg`);
      expect(existsSync(ruta)).toBe(true);
      expect(statSync(ruta).size).toBeLessThanOrEqual(300 * 1024);
    }
    for (const f of FUENTES_CICLO_AGUA) expect(f.url).toMatch(/^https:\/\//);
  });

  it('busca sin distinguir mayúsculas y la última etapa vuelve a la primera', () => {
    expect(buscarEtapaCiclo('ciclo-05')?.proceso).toBe('Embalse');
    expect(buscarEtapaCiclo('CICLO-99')).toBeNull();
    expect(siguienteEtapaCiclo('CICLO-01').codigo).toBe('CICLO-02');
    expect(siguienteEtapaCiclo('CICLO-08').codigo).toBe('CICLO-01');
    expect(fuentesDeEtapa(buscarEtapaCiclo('CICLO-05')!).map((f) => f.id)).toEqual([
      'usgs',
      'angostura',
      'dinamo',
      'mch',
    ]);
  });
});

describe('Guía del ciclo del agua (pantallas)', () => {
  it('lista las 8 etapas con su número y abre la ficha al tocar una', async () => {
    const onAbrirEtapa = jest.fn();
    const onAtras = jest.fn();
    await render(
      <VistaGuiaCicloAgua imagenes={IMAGENES} onAbrirEtapa={onAbrirEtapa} onAtras={onAtras} />,
    );
    expect(screen.getByText('GUÍA DEL CICLO DEL AGUA')).toBeTruthy();
    for (const e of ETAPAS_CICLO_AGUA) expect(screen.getByTestId(`etapa-${e.codigo}`)).toBeTruthy();
    expect(screen.getByLabelText('Etapa 4: Infiltración, El agua que entra al suelo')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('etapa-CICLO-03'));
    expect(onAbrirEtapa).toHaveBeenCalledWith('CICLO-03');
    await fireEvent.press(screen.getByTestId('ciclo-atras'));
    expect(onAtras).toHaveBeenCalled();
  });

  it('la ficha muestra qué ocurre, cómo se ve en el Biobío, abre fuentes y pasa a la siguiente', async () => {
    const onAbrirEtapa = jest.fn();
    const onAbrirEnlace = jest.fn();
    const etapa = buscarEtapaCiclo('CICLO-05')!;
    await render(
      <VistaEtapaCiclo
        etapa={etapa}
        imagen={1}
        onAbrirEtapa={onAbrirEtapa}
        onAbrirEnlace={onAbrirEnlace}
        onAtras={jest.fn()}
      />,
    );
    expect(screen.getByText('Etapa 5 de 8')).toBeTruthy();
    expect(screen.getByTestId('etapa-imagen')).toBeTruthy();
    expect(screen.getByText(etapa.queOcurre)).toBeTruthy();
    expect(screen.getByText(etapa.enElBiobio)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('etapa-fuente-dinamo'));
    expect(onAbrirEnlace).toHaveBeenCalledWith(FUENTES_CICLO_AGUA[3].url);
    await fireEvent.press(screen.getByTestId('etapa-siguiente'));
    expect(onAbrirEtapa).toHaveBeenCalledWith('CICLO-06');
  });

  it('en la última etapa invita a volver al inicio del ciclo', async () => {
    const onAbrirEtapa = jest.fn();
    await render(
      <VistaEtapaCiclo
        etapa={buscarEtapaCiclo('CICLO-08')!}
        imagen={null}
        onAbrirEtapa={onAbrirEtapa}
        onAbrirEnlace={jest.fn()}
        onAtras={jest.fn()}
      />,
    );
    expect(screen.getByText('Volver al inicio del ciclo')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('etapa-siguiente'));
    expect(onAbrirEtapa).toHaveBeenCalledWith('CICLO-01');
  });

  it('en inglés traduce la lista, el número de etapa y la ficha', async () => {
    await render(
      <ProveedorIdioma inicial="en">
        <VistaEtapaCiclo
          etapa={buscarEtapaCiclo('CICLO-02')!}
          imagen={null}
          onAbrirEtapa={jest.fn()}
          onAbrirEnlace={jest.fn()}
          onAtras={jest.fn()}
        />
      </ProveedorIdioma>,
    );
    expect(screen.getByText('Stage 2 of 8')).toBeTruthy();
    expect(screen.getByText('Snowmelt')).toBeTruthy();
    expect(screen.getByText('What happens')).toBeTruthy();
    expect(screen.getByText('Next: Runoff')).toBeTruthy();
  });
});
