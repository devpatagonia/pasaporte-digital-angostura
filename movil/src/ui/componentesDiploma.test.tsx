// Fase 4b, M2: diploma del recorrido (VistaDiploma, TarjetaVerDiploma, compartirVistaComoImagen).
import { createRef } from 'react';
import { StyleSheet, type HostInstance } from 'react-native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';

import {
  anchoImagenDiploma,
  duracion,
  escalaTextoImagen,
  holguraDisplay,
  tipografia,
} from '@/tema';
import { compartirVistaComoImagen } from './compartirImagen';
import {
  TarjetaVerDiploma,
  TEXTO_TARJETA_DIPLOMA,
  TITULO_TARJETA_DIPLOMA,
} from './TarjetaVerDiploma';
import type { SelloVista } from './SelloPasaporte';
import {
  recorridoCompleto,
  textoCompletaste,
  textoFaltanDiploma,
  textoFechaVisita,
  TEXTO_COMPARTIR_ERROR,
  TEXTO_COMPARTIR_NO_DISPONIBLE,
  TEXTO_SIN_DATOS_PERSONALES,
  TITULO_DIPLOMA,
  VistaDiploma,
  type DiplomaVista,
  type EstadoCompartirVista,
} from './VistaDiploma';
import { VistaPasaporte } from './VistaPasaporte';

let mockDimensiones = { width: 360, height: 640, scale: 2, fontScale: 1 };

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockDimensiones,
}));
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(() => Promise.resolve(true)),
  shareAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock('react-native-view-shot', () => ({
  captureRef: jest.fn(() => Promise.resolve('file:///tmp/diploma.png')),
}));

const oculto = { includeHiddenElements: true } as const;

/** ISO de un instante local (la fecha se muestra en la zona del teléfono). */
const isoLocal = (anio: number, mes: number, dia: number) =>
  new Date(anio, mes - 1, dia, 15, 45).toISOString();

const NOMBRES = [
  'Ciclo de la vida',
  'Flora local',
  'Fauna local',
  'Proyecto hidroeléctrico',
  'Comuna de Quilaco',
  'Comuna de Santa Bárbara',
  'Destino turístico',
  'Tour de la Energía',
];

function sellos(estado: (i: number) => SelloVista['estado']): SelloVista[] {
  return NOMBRES.map((nombre, i) => ({
    numero: i + 1,
    codigo: `EST-0${i + 1}`,
    nombre,
    estado: estado(i),
  }));
}

const COMPLETO: DiplomaVista = {
  fechaVisita: isoLocal(2026, 12, 21),
  sellos: sellos(() => 'completada'),
  insignias: { obtenidas: ['Primeros pasos', 'Explorador'], total: 4 },
  especies: { descubiertas: 14, total: 14 },
  desafios: { respondidos: 7, aciertos: null },
};

async function montar(
  diploma: DiplomaVista = COMPLETO,
  estadoCompartir: EstadoCompartirVista = 'libre',
  extra: Partial<Parameters<typeof VistaDiploma>[0]> = {},
) {
  const props = {
    onCompartir: jest.fn(),
    onVolver: jest.fn(),
    onIrAlPasaporte: jest.fn(),
  };
  const vista = await render(
    <VistaDiploma
      testID="vista-diploma"
      diploma={diploma}
      estadoCompartir={estadoCompartir}
      reducirMovimiento
      {...props}
      {...extra}
    />,
  );
  return { ...props, vista };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockDimensiones = { width: 360, height: 640, scale: 2, fontScale: 1 };
});

describe('reglas del diploma', () => {
  it('recorrido completo = todas las estaciones completadas (visitadas no basta)', () => {
    expect(recorridoCompleto(sellos(() => 'completada'))).toBe(true);
    expect(recorridoCompleto(sellos((i) => (i === 7 ? 'visitada' : 'completada')))).toBe(false);
    expect(recorridoCompleto(sellos((i) => (i === 0 ? 'siguiente' : 'completada')))).toBe(false);
    expect(recorridoCompleto([])).toBe(false);
  });

  it('textos: fecha solo con el día, total del contenido y lo que falta', () => {
    // `fechaLarga` une el año con espacio sin corte.
    expect(textoFechaVisita(isoLocal(2026, 12, 21))).toBe('Visita del 21 de diciembre de 2026');
    expect(textoFechaVisita(null)).toBeNull();
    expect(textoFechaVisita('no es fecha')).toBeNull();
    expect(textoCompletaste(8)).toBe('Completaste las 8 estaciones del recorrido.');
    expect(textoFaltanDiploma(sellos((i) => (i < 5 ? 'completada' : 'pendiente')))).toBe(
      'Te faltan 3 estaciones por completar.',
    );
    expect(textoFaltanDiploma(sellos((i) => (i < 7 ? 'completada' : 'visitada')))).toBe(
      'Te falta 1 estación por completar.',
    );
  });
});

describe('VistaDiploma', () => {
  it('con el recorrido completo muestra el diploma: título, fecha, sellos, cifras, insignias y logos', async () => {
    await montar();
    const tarjeta = screen.getByTestId('diploma-tarjeta');
    expect(within(tarjeta).getByText(TITULO_DIPLOMA)).toBeTruthy();
    expect(within(tarjeta).getByText('Completaste las 8 estaciones del recorrido.')).toBeTruthy();
    expect(within(tarjeta).getByText('Visita del 21 de diciembre de 2026')).toBeTruthy();
    // La hora de la visita no aparece (solo el día).
    expect(within(tarjeta).queryByText(/15:45|15.45/)).toBeNull();
    expect(screen.getByLabelText('Sellos: 8 de 8 estaciones completadas')).toBeTruthy();
    expect(screen.getByLabelText('Sellos: 8 de 8')).toBeTruthy();
    expect(screen.getByLabelText('Insignias: 2 de 4')).toBeTruthy();
    expect(screen.getByLabelText('Especies: 14 de 14')).toBeTruthy();
    // Sin aciertos de la capa de datos: muestra los desafíos respondidos.
    expect(screen.getByLabelText('Desafíos respondidos: 7')).toBeTruthy();
    expect(within(tarjeta).getByText('Primeros pasos')).toBeTruthy();
    expect(within(tarjeta).getByText('Explorador')).toBeTruthy();
    expect(screen.getByLabelText('Angostura del Biobío, Quilaco y Santa Bárbara')).toBeTruthy();
    expect(screen.getByLabelText('Colbún')).toBeTruthy();
    // La tarjeta capturada no se aplana en Android.
    expect(tarjeta.props.collapsable).toBe(false);
  });

  it('con aciertos al primer intento los muestra «N de M»', async () => {
    await montar({ ...COMPLETO, desafios: { respondidos: 7, aciertos: 5 } });
    expect(screen.getByLabelText('Aciertos al primer intento: 5 de 7')).toBeTruthy();
    expect(screen.queryByTestId('diploma-desafios')).toBeNull();
  });

  it('sin datos personales (RNF09): ningún campo de texto, ninguna mención a un nombre y aviso explícito', async () => {
    await montar();
    // Ningún campo de texto (TextInput) en toda la pantalla: ni vacío ni con marcador.
    expect(screen.queryAllByDisplayValue(/.*/, oculto)).toHaveLength(0);
    expect(screen.queryAllByPlaceholderText(/.*/, oculto)).toHaveLength(0);
    // La única mención a un nombre es el aviso de que el diploma no lo lleva.
    expect(screen.getAllByText(/nombre/i)).toEqual([screen.getByText(TEXTO_SIN_DATOS_PERSONALES)]);
  });

  it('sin el recorrido completo no hay diploma ni «Compartir»: estado vacío con lo que falta', async () => {
    const { onIrAlPasaporte } = await montar({
      ...COMPLETO,
      sellos: sellos((i) => (i < 6 ? 'completada' : 'pendiente')),
    });
    expect(screen.queryByTestId('diploma-tarjeta')).toBeNull();
    expect(screen.queryByTestId('diploma-compartir')).toBeNull();
    expect(screen.getByText('Tu diploma te espera')).toBeTruthy();
    expect(screen.getByText(/Te faltan 2 estaciones por completar\./)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Ver mi pasaporte' }));
    expect(onIrAlPasaporte).toHaveBeenCalled();
  });

  it('«Compartir» es el botón principal (≥ 44 pt, con pista) y avisa a la pantalla', async () => {
    const { onCompartir, onVolver } = await montar();
    const boton = screen.getByRole('button', { name: 'Compartir' });
    expect(boton.props.accessibilityHint).toBe('Comparte el diploma como imagen');
    await fireEvent.press(boton);
    expect(onCompartir).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));
    expect(onVolver).toHaveBeenCalled();
  });

  it('mientras comparte el botón queda ocupado; si no se puede, el motivo queda escrito con rol alert', async () => {
    const { vista } = await montar(COMPLETO, 'compartiendo');
    expect(screen.getByTestId('diploma-compartir').props.accessibilityState).toMatchObject({
      busy: true,
    });
    expect(screen.queryByTestId('diploma-compartir-motivo')).toBeNull();

    await vista.rerender(
      <VistaDiploma
        diploma={COMPLETO}
        estadoCompartir="no_disponible"
        onCompartir={jest.fn()}
        onVolver={jest.fn()}
        onIrAlPasaporte={jest.fn()}
      />,
    );
    const motivo = screen.getByTestId('diploma-compartir-motivo');
    expect(motivo.props.accessibilityRole).toBe('alert');
    expect(within(motivo).getByText(TEXTO_COMPARTIR_NO_DISPONIBLE)).toBeTruthy();

    await vista.rerender(
      <VistaDiploma
        diploma={COMPLETO}
        estadoCompartir="error"
        onCompartir={jest.fn()}
        onVolver={jest.fn()}
        onIrAlPasaporte={jest.fn()}
      />,
    );
    expect(screen.getByText(TEXTO_COMPARTIR_ERROR)).toBeTruthy();
  });

  it('confeti solo sin «reducir movimiento», una ráfaga que se desmonta al terminar', async () => {
    // Relojes simulados: la ráfaga no termina sola mientras la prueba mira (la suite completa es lenta).
    jest.useFakeTimers();
    try {
      const { vista } = await montar(COMPLETO, 'libre', { reducirMovimiento: true });
      expect(screen.queryByTestId('diploma-confeti', oculto)).toBeNull();
      await vista.rerender(
        <VistaDiploma
          diploma={COMPLETO}
          estadoCompartir="libre"
          reducirMovimiento={false}
          onCompartir={jest.fn()}
          onVolver={jest.fn()}
          onIrAlPasaporte={jest.fn()}
        />,
      );
      expect(screen.getByTestId('diploma-confeti', oculto)).toBeTruthy();
      await act(async () => {
        jest.advanceTimersByTime(duracion.celebracion * 2);
      });
      expect(screen.queryByTestId('diploma-confeti', oculto)).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  describe('imagen al compartir (defecto 5 de la Fase 4b: al 200 % salía muy alta)', () => {
    it('se captura una copia fuera de la pantalla, oculta al lector y sin toques, de ancho fijo', async () => {
      const ref = createRef<HostInstance>();
      await montar(COMPLETO, 'libre', { refTarjeta: ref });
      const copia = screen.getByTestId('diploma-copia-imagen', oculto);
      expect(copia.props.pointerEvents).toBe('none');
      expect(copia.props.accessibilityElementsHidden).toBe(true);
      expect(copia.props.importantForAccessibility).toBe('no-hide-descendants');
      // A la izquierda de la ventana (el borde derecho de la copia queda antes del borde de la pantalla).
      expect(StyleSheet.flatten(copia.props.style)).toMatchObject({
        position: 'absolute',
        width: anchoImagenDiploma,
        right: mockDimensiones.width,
      });
      const imagen = within(copia).getByTestId('diploma-imagen', oculto);
      expect(imagen.props.collapsable).toBe(false);
      // La referencia que se captura es la copia, no la tarjeta visible. (Se compara solo el testID: si
      // falla, Jest no intenta imprimir la instancia, que es enorme y circular.)
      const instancia = ref.current as unknown as { props?: { testID?: string } } | null;
      expect(instancia?.props?.testID).toBe('diploma-imagen');
      // El lector solo encuentra la tarjeta visible (una sola vez cada dato).
      expect(screen.getAllByText(TITULO_DIPLOMA)).toHaveLength(1);
      expect(screen.getAllByLabelText('Sellos: 8 de 8 estaciones completadas')).toHaveLength(1);
    });

    it('con letra al 200 % la copia no amplía su texto y la tarjeta visible sí (RNF06)', async () => {
      mockDimensiones = { ...mockDimensiones, fontScale: 2 };
      await montar();
      const copia = screen.getByTestId('diploma-imagen', oculto);
      const textosCopia = within(copia).getAllByText(/.+/, oculto);
      expect(textosCopia.length).toBeGreaterThan(10);
      for (const texto of textosCopia) {
        expect(texto.props.maxFontSizeMultiplier).toBe(escalaTextoImagen);
        expect(texto.props.allowFontScaling).not.toBe(false);
      }
      // La holgura del título Oswald es la de letra normal (no crece con la escala del sistema).
      const titulo = within(copia).getByText(TITULO_DIPLOMA, oculto);
      const holguraNormal = Math.ceil(
        tipografia.display.mediano.fontSize * holguraDisplay * escalaTextoImagen,
      );
      expect(StyleSheet.flatten(titulo.props.style).paddingTop).toBe(holguraNormal);

      const visible = screen.getByTestId('diploma-tarjeta');
      for (const texto of within(visible).getAllByText(/.+/, oculto)) {
        expect(texto.props.maxFontSizeMultiplier).not.toBe(escalaTextoImagen);
      }
      expect(
        StyleSheet.flatten(within(visible).getByText(TITULO_DIPLOMA).props.style).paddingTop,
      ).toBeGreaterThan(holguraNormal);
    });

    it('la copia es igual con cualquier letra: mismas props de texto con letra 1 y 2', async () => {
      const textos = () =>
        within(screen.getByTestId('diploma-imagen', oculto))
          .getAllByText(/.+/, oculto)
          .map((t) => ({
            texto: t.props.children,
            tope: t.props.maxFontSizeMultiplier,
            estilo: StyleSheet.flatten(t.props.style),
          }));
      const vista = await montar();
      const conLetraNormal = textos();
      await vista.vista.unmount();
      mockDimensiones = { ...mockDimensiones, fontScale: 2 };
      await montar();
      expect(textos()).toEqual(conLetraNormal);
    });
  });

  it('texto al 200 %: nada se recorta (sin numberOfLines en la tarjeta)', async () => {
    mockDimensiones = { ...mockDimensiones, fontScale: 2 };
    await montar();
    const tarjeta = screen.getByTestId('diploma-tarjeta');
    for (const texto of within(tarjeta).getAllByText(/.+/, oculto)) {
      expect(texto.props.numberOfLines).toBeUndefined();
      expect(texto.props.allowFontScaling).not.toBe(false);
    }
  });
});

describe('Pasaporte: tarjeta «Ver mi diploma»', () => {
  const props = {
    avance: { sellos: 8, total: 8, porcentaje: 100 },
    insignias: [],
    pendiente: null,
    onTocarSello: jest.fn(),
    onEscanear: jest.fn(),
    onCerrarAviso: jest.fn(),
  };

  it('aparece solo si la pantalla entrega onVerDiploma, y abre el diploma', async () => {
    const ver = jest.fn();
    const vista = await render(
      <VistaPasaporte {...props} sellos={sellos(() => 'completada')} onVerDiploma={ver} />,
    );
    expect(screen.getByText(TITULO_TARJETA_DIPLOMA)).toBeTruthy();
    expect(screen.getByText(TEXTO_TARJETA_DIPLOMA)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Ver mi diploma' }));
    expect(ver).toHaveBeenCalled();

    await vista.rerender(<VistaPasaporte {...props} sellos={sellos(() => 'completada')} />);
    expect(screen.queryByTestId('pasaporte-diploma')).toBeNull();
  });

  it('TarjetaVerDiploma: un solo objetivo tocable, con pista', async () => {
    await render(<TarjetaVerDiploma testID="t" onVerDiploma={jest.fn()} />);
    const botones = screen.getAllByRole('button');
    expect(botones).toHaveLength(1);
    expect(botones[0].props.accessibilityHint).toBe('Abre tu diploma del recorrido');
  });
});

describe('compartirVistaComoImagen', () => {
  const disponible = Sharing.isAvailableAsync as jest.Mock;
  const compartir = Sharing.shareAsync as jest.Mock;
  const capturar = captureRef as jest.Mock;
  const vista = () => {
    const ref = createRef<HostInstance>();
    (ref as { current: unknown }).current = {};
    return ref;
  };

  it('captura la tarjeta como PNG temporal y abre la hoja de compartir', async () => {
    const ref = vista();
    await expect(compartirVistaComoImagen(ref, { titulo: 'Compartir mi diploma' })).resolves.toBe(
      'compartido',
    );
    expect(capturar).toHaveBeenCalledWith(ref, { format: 'png', quality: 1, result: 'tmpfile' });
    expect(compartir).toHaveBeenCalledWith('file:///tmp/diploma.png', {
      mimeType: 'image/png',
      UTI: 'public.png',
      dialogTitle: 'Compartir mi diploma',
    });
  });

  it('sin compartir en el teléfono: «no_disponible» y no captura', async () => {
    disponible.mockResolvedValueOnce(false);
    await expect(compartirVistaComoImagen(vista(), { titulo: 't' })).resolves.toBe('no_disponible');
    expect(capturar).not.toHaveBeenCalled();
  });

  it('si la captura o la hoja fallan: «error», nunca lanza', async () => {
    capturar.mockRejectedValueOnce(new Error('no se pudo capturar'));
    await expect(compartirVistaComoImagen(vista(), { titulo: 't' })).resolves.toBe('error');
    compartir.mockRejectedValueOnce(new Error('hoja cerrada con error'));
    await expect(compartirVistaComoImagen(vista(), { titulo: 't' })).resolves.toBe('error');
    disponible.mockRejectedValueOnce(new Error('módulo ausente'));
    await expect(compartirVistaComoImagen(vista(), { titulo: 't' })).resolves.toBe('error');
  });

  it('sin la vista montada: «error»', async () => {
    await expect(
      compartirVistaComoImagen(createRef<HostInstance>(), { titulo: 't' }),
    ).resolves.toBe('error');
  });
});
