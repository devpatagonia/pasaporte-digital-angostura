import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fireEvent, render, screen } from '@testing-library/react-native';

import {
  buscarEntrada,
  creditoFoto,
  entradasDeGrupo,
  fuentesDeEntrada,
  siguienteEntrada,
} from '@/dominio/guiasEstacion';
import { GUIAS_ESTACION, buscarGuia, guiasDeEstacion } from '@/dominio/guias/todas';
import { IMAGENES_GUIAS } from '@/datos/imagenesGuias.generado';
import { ProveedorIdioma } from '@/idiomas/Idioma';
import { VistaFichaGuia, VistaGuiaEstacion } from '@/ui';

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

const AGUA = buscarGuia('agua')!;
const IMAGENES = Object.fromEntries(AGUA.entradas.map((e, i) => [e.codigo, i + 1]));

describe('Guías de estación (datos)', () => {
  it('cada guía es coherente: códigos únicos, grupos y fuentes conocidos, fotos ≤ 300 KB con licencia libre', () => {
    const codigos = new Set<string>();
    for (const guia of GUIAS_ESTACION) {
      expect(guia.estacion).toMatch(/^EST-0[1-8]$/);
      expect(guia.titulo).toBe(guia.titulo.toUpperCase());
      const grupos = guia.grupos.map((g) => g.id);
      const fuentes = guia.fuentes.map((f) => f.id);
      for (const f of guia.fuentes) expect(f.url).toMatch(/^https:\/\//);
      for (const g of grupos) expect(entradasDeGrupo(guia, g).length).toBeGreaterThan(0);
      for (const e of guia.entradas) {
        expect(codigos.has(e.codigo)).toBe(false);
        codigos.add(e.codigo);
        expect(grupos).toContain(e.grupo);
        expect(e.secciones.length).toBeGreaterThan(0);
        expect(e.fuentes.length).toBeGreaterThan(0);
        for (const f of e.fuentes) expect(fuentes).toContain(f);
        // La foto es opcional; si la entrada la tiene, trae crédito libre y pesa ≤ 300 KB (RNF12).
        const ruta = join(__dirname, '../../assets/guias', `${e.codigo}.jpg`);
        if (existsSync(ruta)) {
          const credito = creditoFoto(e.codigo);
          expect(credito?.origen).toContain('Wikimedia Commons');
          expect(credito?.licencia).toMatch(/^(CC |CC0$|Public domain)/);
          expect(statSync(ruta).size).toBeLessThanOrEqual(300 * 1024);
          expect(IMAGENES_GUIAS[e.codigo]).toBeDefined();
        } else {
          expect(IMAGENES_GUIAS[e.codigo]).toBeUndefined();
        }
      }
    }
  });

  it('la guía del agua trae el viaje del ciclo en orden y sus especies; la última etapa vuelve a la primera', () => {
    expect(guiasDeEstacion('est-01').map((g) => g.id)).toEqual(['agua']);
    expect(entradasDeGrupo(AGUA, 'viaje').map((e) => e.codigo)).toEqual([
      'CICLO-01',
      'CICLO-02',
      'CICLO-03',
      'CICLO-04',
      'CICLO-05',
      'CICLO-06',
      'CICLO-07',
      'CICLO-08',
    ]);
    expect(buscarEntrada(AGUA, 'ciclo-05')?.titulo).toBe('Embalse');
    expect(buscarEntrada(AGUA, 'CICLO-99')).toBeNull();
    expect(siguienteEntrada(AGUA, 'CICLO-01')?.codigo).toBe('CICLO-02');
    expect(siguienteEntrada(AGUA, 'CICLO-08')?.codigo).toBe('CICLO-01');
    expect(siguienteEntrada(AGUA, 'AGUA-02')?.codigo).toBe('AGUA-03');
    expect(siguienteEntrada(AGUA, 'AGUA-04')).toBeNull();
    expect(fuentesDeEntrada(AGUA, buscarEntrada(AGUA, 'CICLO-05')!).map((f) => f.id)).toEqual([
      'usgs',
      'angostura',
      'dinamo',
      'mch',
    ]);
  });
});

describe('Guías de estación (pantallas)', () => {
  it('la lista muestra los grupos, numera el viaje y abre la ficha al tocar una entrada', async () => {
    const onAbrirEntrada = jest.fn();
    const onAtras = jest.fn();
    await render(
      <VistaGuiaEstacion
        guia={AGUA}
        imagenes={IMAGENES}
        onAbrirEntrada={onAbrirEntrada}
        onAtras={onAtras}
      />,
    );
    expect(screen.getByText('GUÍA DEL CICLO DEL AGUA')).toBeTruthy();
    for (const e of AGUA.entradas)
      expect(screen.getByTestId(`guia-entrada-${e.codigo}`)).toBeTruthy();
    expect(screen.getByTestId('guia-cierre-viaje')).toBeTruthy();
    expect(screen.getByLabelText('Etapa 4, Infiltración, El agua que entra al suelo')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('guia-entrada-CICLO-03'));
    expect(onAbrirEntrada).toHaveBeenCalledWith('CICLO-03');
    await fireEvent.press(screen.getByTestId('guia-atras'));
    expect(onAtras).toHaveBeenCalled();
  });

  it('la ficha de una etapa muestra sus bloques, abre fuentes y pasa a la siguiente', async () => {
    const onAbrirEntrada = jest.fn();
    const onAbrirEnlace = jest.fn();
    const entrada = buscarEntrada(AGUA, 'CICLO-05')!;
    await render(
      <VistaFichaGuia
        guia={AGUA}
        entrada={entrada}
        imagen={1}
        onAbrirEntrada={onAbrirEntrada}
        onAbrirEnlace={onAbrirEnlace}
        onAtras={jest.fn()}
      />,
    );
    expect(screen.getByText('Etapa 5 de 8')).toBeTruthy();
    // Portada: la foto llena el encabezado y el título va encima (21/12/2026).
    expect(screen.getByTestId('encabezado-foto')).toBeTruthy();
    expect(screen.getByText(entrada.secciones[0].texto)).toBeTruthy();
    expect(screen.getByText(entrada.secciones[1].texto)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('ficha-fuente-dinamo'));
    expect(onAbrirEnlace).toHaveBeenCalledWith(AGUA.fuentes.find((f) => f.id === 'dinamo')!.url);
    await fireEvent.press(screen.getByTestId('ficha-siguiente'));
    expect(onAbrirEntrada).toHaveBeenCalledWith('CICLO-06');
  });

  it('en la última etapa invita a volver al inicio del ciclo', async () => {
    const onAbrirEntrada = jest.fn();
    await render(
      <VistaFichaGuia
        guia={AGUA}
        entrada={buscarEntrada(AGUA, 'CICLO-08')!}
        imagen={null}
        onAbrirEntrada={onAbrirEntrada}
        onAbrirEnlace={jest.fn()}
        onAtras={jest.fn()}
      />,
    );
    expect(screen.getByText('Volver al inicio del ciclo')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('ficha-siguiente'));
    expect(onAbrirEntrada).toHaveBeenCalledWith('CICLO-01');
  });

  it('la ficha de una especie muestra etiquetas y datos, y no ofrece «Siguiente»', async () => {
    await render(
      <VistaFichaGuia
        guia={AGUA}
        entrada={buscarEntrada(AGUA, 'AGUA-04')!}
        imagen={null}
        onAbrirEntrada={jest.fn()}
        onAbrirEnlace={jest.fn()}
        onAtras={jest.fn()}
      />,
    );
    expect(screen.getByText('Introducida')).toBeTruthy();
    expect(screen.getByText('Oncorhynchus mykiss')).toBeTruthy();
    expect(screen.getByTestId('ficha-datos')).toBeTruthy();
    expect(screen.queryByTestId('ficha-siguiente')).toBeNull();
  });

  it('en inglés traduce la lista, el número de etapa y la ficha', async () => {
    await render(
      <ProveedorIdioma inicial="en">
        <VistaFichaGuia
          guia={AGUA}
          entrada={buscarEntrada(AGUA, 'CICLO-02')!}
          imagen={null}
          onAbrirEntrada={jest.fn()}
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
