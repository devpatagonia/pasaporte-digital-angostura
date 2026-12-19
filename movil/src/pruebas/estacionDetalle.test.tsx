import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import Estacion from '@/app/estacion/[codigo]';
import { cargarContenido } from '@/datos/cargaContenido';
import { desafioDeEstacion } from '@/datos/consultas';
import {
  crearBaseDePrueba,
  dependenciasDePrueba,
  leerContenidoPrueba,
  superarRonda,
  type BaseDePrueba,
} from '@/datos/pruebas/utilidades';
import { iniciarSesion } from '@/datos/repoSesion';
import { registrarVisita } from '@/datos/repoVisitas';
import { responderDesafio } from '@/datos/repoDesafios';
import { guardarAviso, marcarLectura, vaciarAvisos } from '@/estado/avisosEstacion';
import { TEXTO_DESAFIO_RESPONDIDO } from '@/ui';

const mockBack = jest.fn();
const mockReplace = jest.fn();
const mockPush = jest.fn();
// Último callback entregado a useFocusEffect: permite simular que la pantalla vuelve a ganar foco.
let mockEnfocar: (() => void) | null = null;
// Limpiezas de los efectos de foco: ejecutarlas simula que la pantalla pierde el foco (p. ej. al ir al Desafío).
let mockLimpiezas: (() => void)[] = [];
const mockEfectos = new Set<() => void | (() => void)>();
const mockDatos: { db: unknown; dependencias: unknown; sesion: unknown } = {
  db: null,
  dependencias: null,
  sesion: null,
};
let mockCodigo = 'EST-01';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-image', () => {
  const { View } = jest.requireActual('react-native');
  return { Image: (props: Record<string, unknown>) => <View {...props} /> };
});
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View };
});
jest.mock('react-native-svg', () => {
  const { View } = jest.requireActual('react-native');
  const componente = ({ children }: { children?: unknown }) => <View>{children as never}</View>;
  return new Proxy(
    { __esModule: true, default: componente },
    { get: (o, k) => (k in o ? (o as never)[k] : componente) },
  );
});
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native');
  const { useEffect } = jest.requireActual('react');
  return {
    useLocalSearchParams: () => ({ codigo: mockCodigo }),
    useRouter: () => ({
      back: mockBack,
      replace: mockReplace,
      push: mockPush,
      canGoBack: () => false,
    }),
    Redirect: ({ href }: { href: string }) => <Text testID="redireccion">{href}</Text>,
    // Como en Expo Router: corre al enfocar (aquí, al montar) y su limpieza al perder el foco.
    useFocusEffect: (efecto: () => void | (() => void)) => {
      mockEfectos.add(efecto);
      mockEnfocar = () => {
        mockEfectos.forEach((e) => e());
      };
      useEffect(() => {
        const limpieza = efecto();
        if (typeof limpieza === 'function') mockLimpiezas.push(limpieza);
        return limpieza;
      }, [efecto]);
    },
  };
});
jest.mock('@/datos/expo/ProveedorDatos', () => ({ useDatos: () => mockDatos }));
// La app empaqueta contenido_real.json y ya no lleva las imagenes de prueba. Esta prueba carga
// contenido_prueba.json (v3), asi que el mapa generado se reemplaza por el que tendria la v3: sus
// dos imagenes como recursos empaquetados (en React Native, require(...) de un asset es un numero).
// El resolvedor real (resolverImagenLocal) sigue en uso.
jest.mock('@/datos/imagenesEmpaquetadas.generado', () => ({
  IMAGENES_EMPAQUETADAS: {
    a45bba02080ff5483378470bc26b051dbe30a652e9090612ed3de2f773da7d76: 1,
    e715a860703a4ec1ab28eac223f7bfe63d3354088c79b80a1e858835ccb49356: 2,
  },
}));

describe('Estación (HU05)', () => {
  let base: BaseDePrueba;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockEnfocar = null;
    mockLimpiezas = [];
    mockEfectos.clear();
    vaciarAvisos();
    base = await crearBaseDePrueba();
    const deps = dependenciasDePrueba();
    await cargarContenido(base.db, leerContenidoPrueba(), deps);
    const { sesion } = await iniciarSesion(base.db, deps);
    Object.assign(mockDatos, { db: base.db, dependencias: deps, sesion });
  });
  afterEach(() => base.limpiar());

  const visitar = (codigo: string) =>
    registrarVisita(
      base.db,
      { entrada: codigo, metodo: 'manual' },
      mockDatos.dependencias as never,
    );

  it('muestra número, nombre, fuente y sello de una estación visitada', async () => {
    await visitar('EST-01');
    mockCodigo = 'EST-01';
    await render(<Estacion />);
    expect(await screen.findByText(/ESTACIÓN 01/)).toBeTruthy();
    expect(screen.getByText(/^Fuente:/)).toBeTruthy();
  });

  it('con visita nueva muestra «¡Sello obtenido!» y la insignia, y el aviso no se repite', async () => {
    await visitar('EST-01');
    guardarAviso('EST-01', { sello: true, insignias: ['Explorador'] });
    mockCodigo = 'EST-01';
    const primera = await render(<Estacion />);
    expect(await screen.findByText('¡Sello obtenido!')).toBeTruthy();
    expect(screen.getByText(/Explorador/)).toBeTruthy();
    await primera.unmount();

    await render(<Estacion />);
    await screen.findByText(/ESTACIÓN 01/);
    expect(screen.queryByText('¡Sello obtenido!')).toBeNull();
  });

  it('el aviso se descarta al salir de la pantalla: al volver del Desafío ya no se muestra', async () => {
    await visitar('EST-03');
    guardarAviso('EST-03', { sello: true, insignias: ['Explorador'] });
    mockCodigo = 'EST-03';
    await render(<Estacion />);
    expect(await screen.findByText('¡Sello obtenido!')).toBeTruthy();

    // Se va al Desafío (la estación pierde el foco) y se vuelve (lo recupera).
    await fireEvent.press(screen.getByRole('button', { name: 'Responder desafío' }));
    expect(mockPush).toHaveBeenCalledWith('/desafio/EST-03');
    await act(async () => {
      mockLimpiezas.forEach((limpiar) => limpiar());
    });
    await act(async () => {
      mockEnfocar?.();
    });
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Responder desafío' })).toBeTruthy(),
    );
    expect(screen.queryByText('¡Sello obtenido!')).toBeNull();
    expect(screen.queryByText(/Explorador/)).toBeNull();
  });

  it('el botón ✕ cierra el aviso', async () => {
    await visitar('EST-01');
    guardarAviso('EST-01', { sello: true, insignias: ['Explorador'] });
    mockCodigo = 'EST-01';
    await render(<Estacion />);
    expect(await screen.findByText('¡Sello obtenido!')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Cerrar aviso' }));
    expect(screen.queryByText('¡Sello obtenido!')).toBeNull();
    expect(screen.queryByText(/Explorador/)).toBeNull();
  });

  it('HU07: tocar una especie abre su ficha (/especie/<id>) y al volver la estación sigue igual', async () => {
    await visitar('EST-02');
    mockCodigo = 'EST-02';
    await render(<Estacion />);
    await screen.findByText(/ESTACIÓN 02/);
    const fila = await base.db.primero<{ id_especie: number }>(
      "SELECT id_especie FROM especie WHERE nombre_comun = '[PRUEBA] Especie 3'",
    );
    const tarjeta = screen.getByRole('button', { name: '[PRUEBA] Especie 3, Genus species3' });
    expect(tarjeta.props.accessibilityHint).toBe('Abre la ficha');
    await fireEvent.press(tarjeta);
    expect(mockPush).toHaveBeenCalledWith(`/especie/${fila!.id_especie}`);

    // Pierde el foco (va a la ficha) y lo recupera (vuelve): mismo contenido, sin «Cargando».
    await act(async () => {
      mockLimpiezas.forEach((limpiar) => limpiar());
    });
    await act(async () => {
      mockEnfocar?.();
      expect(screen.queryByText('Abriendo la estación…')).toBeNull();
    });
    expect(screen.getByText(/ESTACIÓN 02/)).toBeTruthy();
    expect(screen.getByRole('button', { name: '[PRUEBA] Especie 4, Genus species4' })).toBeTruthy();
  });

  it('una estación pendiente abierta por enlace redirige al Mapa', async () => {
    mockCodigo = 'EST-05';
    await render(<Estacion />);
    expect((await screen.findByTestId('redireccion')).props.children).toBe('/mapa');
  });

  it('la estación 8 (guiada) no ofrece desafío; la 3 sí, activo, y abre /desafio/EST-03', async () => {
    await visitar('EST-08');
    await visitar('EST-03');
    mockCodigo = 'EST-08';
    const primera = await render(<Estacion />);
    await screen.findByText(/ESTACIÓN 08/);
    expect(screen.queryByText(/desafío/i)).toBeNull();
    expect(screen.getByText('Estación guiada: te acompaña un guía del parque')).toBeTruthy();
    await primera.unmount();

    mockCodigo = 'EST-03';
    await render(<Estacion />);
    await screen.findByText(/ESTACIÓN 03/);
    expect(screen.queryByTestId('estacion-guiada')).toBeNull();
    const boton = screen.getByRole('button', { name: 'Responder desafío' });
    expect(boton.props.accessibilityState).toMatchObject({ disabled: false });
    await fireEvent.press(boton);
    expect(mockPush).toHaveBeenCalledWith('/desafio/EST-03');
  });

  it('al volver de una ronda superada se refresca: «★ Completada» y el botón para jugar de nuevo', async () => {
    await visitar('EST-03');
    mockCodigo = 'EST-03';
    await render(<Estacion />);
    await screen.findByText(/ESTACIÓN 03/);
    expect(screen.getByTestId('estacion-estado').props.accessibilityLabel).toBe('Sello obtenido');

    // Se responde el desafío oficial (primera pregunta de la ronda) y la estación vuelve a ganar el
    // foco: desde el 19/12/2026 eso solo no la completa.
    const desafio = await desafioDeEstacion(base.db, mockDatos.sesion as never, 'EST-03');
    await responderDesafio(
      base.db,
      { id_desafio: desafio!.id_desafio, id_opcion: desafio!.opciones[1].id_opcion },
      mockDatos.dependencias as never,
    );
    await act(async () => {
      mockEnfocar?.();
    });
    expect(screen.getByTestId('estacion-estado').props.accessibilityLabel).toBe('Sello obtenido');

    // Al superar la ronda, la estación queda completada.
    await superarRonda(base.db, 'EST-03', mockDatos.dependencias as never);
    await act(async () => {
      mockEnfocar?.();
    });
    await waitFor(() =>
      expect(screen.getByTestId('estacion-estado').props.accessibilityLabel).toBe('Completada'),
    );
    // El texto del botón lo define la interfaz (TEXTO_DESAFIO_RESPONDIDO).
    expect(screen.getByText(TEXTO_DESAFIO_RESPONDIDO)).toBeTruthy();
    expect(screen.queryByText('Responder desafío')).toBeNull();
    await fireEvent.press(screen.getByText(TEXTO_DESAFIO_RESPONDIDO));
    expect(mockPush).toHaveBeenCalledWith('/desafio/EST-03');
  });

  it('RNF02: en desarrollo registra los ms entre la lectura y la estación visible', async () => {
    const registro = jest.spyOn(console, 'log').mockImplementation(() => undefined);
    await visitar('EST-01');
    marcarLectura('EST-01', Date.now() - 50);
    mockCodigo = 'EST-01';
    await render(<Estacion />);
    await waitFor(() =>
      expect(registro).toHaveBeenCalledWith(expect.stringMatching(/^\[RNF02\] EST-01: \d+ ms$/)),
    );
    registro.mockRestore();
  });

  it('RNF02: con __DEV__ falso y EXPO_PUBLIC_MEDIR_RNF02=1 emite código, ms y serie opcional', async () => {
    const globalDev = globalThis as unknown as { __DEV__: boolean };
    const devOriginal = globalDev.__DEV__;
    const medirOriginal = process.env.EXPO_PUBLIC_MEDIR_RNF02;
    const serieOriginal = process.env.EXPO_PUBLIC_SERIE_RNF02;
    const registro = jest.spyOn(console, 'log').mockImplementation(() => undefined);
    try {
      globalDev.__DEV__ = false;
      process.env.EXPO_PUBLIC_MEDIR_RNF02 = '1';
      process.env.EXPO_PUBLIC_SERIE_RNF02 = 'aceptacion';
      await visitar('EST-02');
      marcarLectura('EST-02', Date.now() - 35);
      mockCodigo = 'EST-02';
      await render(<Estacion />);
      await waitFor(() =>
        expect(registro).toHaveBeenCalledWith(
          expect.stringMatching(/^\[RNF02\] EST-02: \d+ ms serie=aceptacion$/),
        ),
      );
    } finally {
      globalDev.__DEV__ = devOriginal;
      if (medirOriginal === undefined) delete process.env.EXPO_PUBLIC_MEDIR_RNF02;
      else process.env.EXPO_PUBLIC_MEDIR_RNF02 = medirOriginal;
      if (serieOriginal === undefined) delete process.env.EXPO_PUBLIC_SERIE_RNF02;
      else process.env.EXPO_PUBLIC_SERIE_RNF02 = serieOriginal;
      registro.mockRestore();
    }
  });

  it('RNF02: con __DEV__ falso y sin EXPO_PUBLIC_MEDIR_RNF02=1 no emite el marcador', async () => {
    const globalDev = globalThis as unknown as { __DEV__: boolean };
    const devOriginal = globalDev.__DEV__;
    const medirOriginal = process.env.EXPO_PUBLIC_MEDIR_RNF02;
    const serieOriginal = process.env.EXPO_PUBLIC_SERIE_RNF02;
    const registro = jest.spyOn(console, 'log').mockImplementation(() => undefined);
    try {
      globalDev.__DEV__ = false;
      delete process.env.EXPO_PUBLIC_MEDIR_RNF02;
      process.env.EXPO_PUBLIC_SERIE_RNF02 = 'aceptacion';
      await visitar('EST-03');
      marcarLectura('EST-03', Date.now() - 35);
      mockCodigo = 'EST-03';
      await render(<Estacion />);
      expect(await screen.findByText(/ESTACIÓN 03/)).toBeTruthy();
      expect(registro).not.toHaveBeenCalledWith(expect.stringMatching(/^\[RNF02\]/));
    } finally {
      globalDev.__DEV__ = devOriginal;
      if (medirOriginal === undefined) delete process.env.EXPO_PUBLIC_MEDIR_RNF02;
      else process.env.EXPO_PUBLIC_MEDIR_RNF02 = medirOriginal;
      if (serieOriginal === undefined) delete process.env.EXPO_PUBLIC_SERIE_RNF02;
      else process.env.EXPO_PUBLIC_SERIE_RNF02 = serieOriginal;
      registro.mockRestore();
    }
  });

  it('muestra la imagen local empaquetada de EST-01 con alt y pie separado de Fuente, sin consultar red', async () => {
    const fetchOriginal = global.fetch;
    const fetchEspia = jest.fn();
    global.fetch = fetchEspia as unknown as typeof fetch;
    try {
      await visitar('EST-01');
      mockCodigo = 'EST-01';
      await render(<Estacion />);
      expect(await screen.findByText(/ESTACIÓN 01/)).toBeTruthy();
      await act(async () => {
        fireEvent(
          screen.getByTestId('estacion-imagen-imagen', { includeHiddenElements: true }),
          'load',
        );
      });
      expect(
        screen.getByRole('image', {
          name: '[PRUEBA] Ilustración del embalse Angostura y su entorno natural',
        }),
      ).toBeTruthy();
      expect(
        screen.getByText(
          'Imagen: [PRUEBA] imagen sintética generada por el equipo · [PRUEBA] imagen sintética generada por el equipo',
        ),
      ).toBeTruthy();
      // Con imagen real de la estación, el dibujo no lleva la etiqueta «Ilustración provisional».
      expect(
        screen.queryByText('Ilustración provisional', { includeHiddenElements: true }),
      ).toBeNull();
      expect(screen.getByText(/^Fuente:/)).toBeTruthy();
      expect(fetchEspia).not.toHaveBeenCalled();
    } finally {
      global.fetch = fetchOriginal;
    }
  });

  it('si falta el archivo de imagen la estación abre igual en <= 2 s con respaldo visual', async () => {
    const shaFaltante = 'b'.repeat(64);
    await base.db.ejecutar(
      `UPDATE estacion
          SET imagen = ?, imagen_sha256 = ?, tipo_mime = 'image/png',
              licencia_imagen = '[PRUEBA] CC BY 4.0', origen_imagen = '[PRUEBA] Equipo',
              texto_alternativo = '[PRUEBA] Vista faltante'
        WHERE codigo = 'EST-02'`,
      [shaFaltante, shaFaltante],
    );
    await visitar('EST-02');
    mockCodigo = 'EST-02';
    const inicio = Date.now();
    await render(<Estacion />);
    expect(await screen.findByText(/ESTACIÓN 02/)).toBeTruthy();
    expect(Date.now() - inicio).toBeLessThanOrEqual(2000);
    expect(screen.getByTestId('estacion-imagen-error')).toBeTruthy();
    expect(screen.getByText('Imagen no disponible', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText(/^Fuente:/)).toBeTruthy();
  });
});
