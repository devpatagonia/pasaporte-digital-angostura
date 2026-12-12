// Ajustes: privacidad (borrado HU14) y Desarrollo (solo __DEV__: escala de letra y actualización 5c).
import { useState } from 'react';
import { AccessibilityInfo, Alert, Platform, StyleSheet, type AlertButton } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import Ajustes from '@/app/(tabs)/ajustes';
import {
  VALOR_SIN_ACTUALIZADOR,
  type CausaErrorActualizacion,
  type ValorActualizacion,
} from '@/actualizacion/useActualizacionContenido';
import { tactilMinimo } from '@/tema';
import {
  ProveedorNotificaciones,
  TEXTO_CAUSA_ACTUALIZACION,
  textoResultadoActualizacion,
} from '@/ui';

let mockDimensiones = { width: 360, height: 640, scale: 2, fontScale: 1 };
const mockDatos: {
  db: null;
  dependencias: null;
  sesion: {
    uuid_sesion: string;
    id_version: number;
    consentimiento?: 'aceptado' | 'rechazado' | null;
  } | null;
  refrescarSesion: jest.Mock;
  reiniciar: jest.Mock;
} = {
  db: null,
  dependencias: null,
  sesion: { uuid_sesion: 'sesion-1', id_version: 1 },
  refrescarSesion: jest.fn(),
  reiniciar: jest.fn(),
};
const mockRouter = {
  replace: jest.fn(),
  push: jest.fn(),
  navigate: jest.fn(),
  back: jest.fn(),
  dismissAll: jest.fn(),
};
const mockReset = jest.fn();
const mockBorrarVisita = jest.fn();
// Campos del estado de sincronización que una prueba quiera fijar (p. ej. `estado` y `enviarAhora`).
let mockSincronizacionExtra: Record<string, unknown> = {};
let mockActualizacion: ValorActualizacion = VALOR_SIN_ACTUALIZADOR;

// El ícono se dibuja como una vista con su nombre, para comprobar que el estado lleva ícono.
jest.mock('@expo/vector-icons', () => {
  const { View } = jest.requireActual('react-native');
  return {
    Ionicons: ({ name, testID }: { name: string; testID?: string }) => (
      <View testID={testID} accessibilityHint={name} />
    ),
  };
});
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View };
});
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockDimensiones,
}));
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    useRouter: () => mockRouter,
    useNavigation: () => ({ reset: mockReset }),
    Redirect: ({ href }: { href: string }) => <Text testID="redireccion">{href}</Text>,
  };
});
jest.mock('@/datos/expo/ProveedorDatos', () => ({ useDatos: () => mockDatos }));
jest.mock('@/sincronizacion/useSincronizacion', () => {
  const real = jest.requireActual('@/sincronizacion/useSincronizacion');
  return {
    ...real,
    useSincronizacion: () => ({
      ...real.VALOR_SIN_SINCRONIZADOR,
      borrarVisita: mockBorrarVisita,
      ...mockSincronizacionExtra,
    }),
  };
});
jest.mock('@/actualizacion/useActualizacionContenido', () => ({
  ...jest.requireActual('@/actualizacion/useActualizacionContenido'),
  useActualizacionContenido: () => mockActualizacion,
}));

const globalDev = globalThis as unknown as { __DEV__: boolean };
const devOriginal = globalDev.__DEV__;
const modoCentroOriginal = process.env.EXPO_PUBLIC_MODO_EQUIPO_CENTRO;
const mockBuscar = jest.fn();

beforeEach(() => {
  mockDimensiones = { width: 360, height: 640, scale: 2, fontScale: 1 };
  globalDev.__DEV__ = true;
  delete process.env.EXPO_PUBLIC_MODO_EQUIPO_CENTRO;
  mockDatos.sesion = { uuid_sesion: 'sesion-1', id_version: 1 };
  mockDatos.refrescarSesion.mockReset().mockResolvedValue(null);
  mockDatos.reiniciar.mockReset();
  for (const fn of Object.values(mockRouter)) fn.mockReset();
  mockReset.mockReset();
  mockBorrarVisita.mockReset().mockResolvedValue(true);
  mockSincronizacionExtra = {};
  mockBuscar.mockReset();
  mockBuscar.mockResolvedValue({ estado: 'sin_novedad', motivo: 'al_dia', numero_instalado: 1 });
  mockActualizacion = { ...VALOR_SIN_ACTUALIZADOR, buscarContenidoNuevo: mockBuscar };
});
afterEach(() => {
  globalDev.__DEV__ = devOriginal;
  if (modoCentroOriginal === undefined) delete process.env.EXPO_PUBLIC_MODO_EQUIPO_CENTRO;
  else process.env.EXPO_PUBLIC_MODO_EQUIPO_CENTRO = modoCentroOriginal;
});

describe('Ajustes · Desarrollo', () => {
  it('muestra la escala de letra con 4 decimales y la actualiza en vivo', async () => {
    const vista = await render(<Ajustes />);
    expect(screen.getByTestId('escala-letra').props.accessibilityLabel).toBe(
      'Escala de letra: 1.0000',
    );
    expect(screen.getByText(/Escala de letra: 1\.0000/)).toBeTruthy();

    mockDimensiones = { ...mockDimensiones, fontScale: 1.3456 };
    await vista.rerender(<Ajustes />);
    expect(screen.getByTestId('escala-letra').props.accessibilityLabel).toBe(
      'Escala de letra: 1.3456',
    );
  });

  it('fuera de desarrollo no se muestra', async () => {
    globalDev.__DEV__ = false;
    mockActualizacion = { ...mockActualizacion, versionInstalada: 2 };
    await render(<Ajustes />);
    expect(screen.queryByTestId('escala-letra')).toBeNull();
    expect(screen.queryByTestId('seccion-desarrollo')).toBeNull();
    // Ni la versión de contenido ni el botón de búsqueda llegan al visitante.
    expect(screen.queryByTestId('contenido-instalado')).toBeNull();
    expect(screen.queryByText(/Contenido instalado/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Buscar contenido nuevo' })).toBeNull();
    // «Envío de datos» es para el visitante: se ve igual fuera de desarrollo.
    expect(screen.getByTestId('seccion-envio-datos')).toBeTruthy();
  });
});

describe('Ajustes · Acerca del contenido', () => {
  it('avisa al visitante, también fuera de desarrollo, que el contenido no está validado', async () => {
    globalDev.__DEV__ = false;
    await render(<Ajustes />);
    expect(
      screen.getByText(
        'Contenido basado en fuentes públicas, pendiente de validación del Centro de Visitantes.',
      ),
    ).toBeTruthy();
  });
});

describe('Ajustes · Decisión de envío (HU12, RN09)', () => {
  afterEach(() => {
    mockDatos.sesion = { uuid_sesion: 'sesion-1', id_version: 1 };
  });

  it('muestra la decisión vigente en texto', async () => {
    mockDatos.sesion = { uuid_sesion: 'sesion-1', id_version: 1, consentimiento: 'aceptado' };
    await render(<Ajustes />);
    expect(screen.getByText('Decidiste enviar datos anónimos de tu visita.')).toBeTruthy();
  });

  it('sin decisión lo dice; rechazado aclara que la app funciona igual', async () => {
    await render(<Ajustes />);
    expect(screen.getByText('Aún no decides si enviar datos anónimos de tu visita.')).toBeTruthy();
    mockDatos.sesion = { uuid_sesion: 'sesion-1', id_version: 1, consentimiento: 'rechazado' };
    await render(<Ajustes />);
    expect(screen.getByText('Decidiste no enviar datos. La app funciona igual.')).toBeTruthy();
  });

  it('«Cambiar mi decisión» abre el aviso de datos marcando que viene de Ajustes', async () => {
    globalDev.__DEV__ = false;
    await render(<Ajustes />);
    await fireEvent.press(screen.getByRole('button', { name: 'Cambiar mi decisión' }));
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/aviso-datos',
      params: { desde: 'ajustes' },
    });
  });
});

describe('Ajustes · Acerca de', () => {
  it('muestra el logo de Colbún y las versiones de la app y del contenido, también fuera de desarrollo', async () => {
    globalDev.__DEV__ = false;
    mockActualizacion = { ...mockActualizacion, versionInstalada: 101 };
    await render(<Ajustes />);
    expect(screen.getByRole('image', { name: 'Colbún' })).toBeTruthy();
    expect(screen.getByText(/^Versión de la app: /)).toBeTruthy();
    expect(screen.getByText('Contenido: versión 101')).toBeTruthy();
  });

  it('sin versión de contenido leída lo dice en texto', async () => {
    globalDev.__DEV__ = false;
    await render(<Ajustes />);
    expect(screen.getByText('Contenido: sin dato de versión')).toBeTruthy();
  });
});

describe('Ajustes · Desarrollo · Contenido instalado (5c)', () => {
  const boton = () => screen.getByTestId('boton-buscar-contenido');

  it('muestra la versión instalada', async () => {
    mockActualizacion = { ...mockActualizacion, versionInstalada: 3 };
    await render(<Ajustes />);
    expect(screen.getByText('Contenido instalado: versión 3')).toBeTruthy();
    expect(screen.getByTestId('contenido-instalado').props.accessibilityLabel).toBe(
      'Contenido instalado: versión 3',
    );
  });

  it('sin versión leída muestra «sin datos» y ningún resultado', async () => {
    await render(<Ajustes />);
    expect(screen.getByText('Contenido instalado: sin datos')).toBeTruthy();
    expect(screen.queryByTestId('resultado-actualizacion')).toBeNull();
    // La región viva queda montada para que Android anuncie el resultado cuando llegue.
    expect(screen.getByTestId('region-resultado-actualizacion').props.accessibilityLiveRegion).toBe(
      'polite',
    );
  });

  it('«Buscar contenido nuevo» llama al hook con ignorarIntervalo: true', async () => {
    await render(<Ajustes />);
    const b = screen.getByRole('button', { name: 'Buscar contenido nuevo' });
    expect(b.props.accessibilityState).toMatchObject({ disabled: false, busy: false });
    await fireEvent.press(b);
    expect(mockBuscar).toHaveBeenCalledTimes(1);
    expect(mockBuscar).toHaveBeenCalledWith({ ignorarIntervalo: true });
  });

  it('el botón mide al menos 44 pt de alto, sin alto fijo (crece con la letra)', async () => {
    await render(<Ajustes />);
    const estilo = StyleSheet.flatten(boton().props.style);
    expect(estilo.minHeight as number).toBeGreaterThanOrEqual(tactilMinimo);
    expect(estilo.height).toBeUndefined();
  });

  it('mientras busca: «Buscando…», botón desactivado y sin el resultado anterior', async () => {
    mockActualizacion = {
      ...mockActualizacion,
      buscando: true,
      ultimoResultado: { estado: 'sin_novedad', motivo: 'al_dia', numero_instalado: 1 },
    };
    await render(<Ajustes />);
    expect(screen.getByText('Buscando…')).toBeTruthy();
    expect(screen.queryByText('Buscar contenido nuevo')).toBeNull();
    expect(boton().props.accessibilityState).toMatchObject({ disabled: true, busy: true });
    expect(screen.queryByTestId('resultado-actualizacion')).toBeNull();
    await fireEvent.press(boton());
    expect(mockBuscar).not.toHaveBeenCalled();
  });

  it('instalada: «Se instaló la versión N»', async () => {
    mockActualizacion = {
      ...mockActualizacion,
      versionInstalada: 4,
      ultimoResultado: { estado: 'instalada', numero: 4, numero_anterior: 3, conservadas: [] },
    };
    await render(<Ajustes />);
    expect(screen.getByText('Contenido instalado: versión 4')).toBeTruthy();
    expect(screen.getByText('Se instaló la versión 4')).toBeTruthy();
    const resultado = screen.getByTestId('resultado-actualizacion');
    expect(resultado.props.accessibilityLabel).toBe('Se instaló la versión 4');
    expect(screen.getByTestId('resultado-actualizacion-icono').props.accessibilityHint).toBe(
      'checkmark-circle',
    );
  });

  it.each([
    ['al_dia', 'El contenido está al día'],
    ['sin_publicacion', 'Sin versión publicada'],
    ['consultado_hace_poco', 'Consultado hace poco'],
  ] as const)('sin novedad (%s): «%s»', async (motivo, texto) => {
    mockActualizacion = {
      ...mockActualizacion,
      ultimoResultado: { estado: 'sin_novedad', motivo, numero_instalado: 1 },
    };
    await render(<Ajustes />);
    expect(screen.getByText(texto)).toBeTruthy();
    expect(screen.getByTestId('resultado-actualizacion').props.accessibilityRole).toBeUndefined();
    expect(screen.getByTestId('resultado-actualizacion-icono').props.accessibilityHint).toBe(
      'information-circle',
    );
  });

  it('error: «No se pudo actualizar: <causa>» con rol alert', async () => {
    mockActualizacion = {
      ...mockActualizacion,
      ultimoResultado: { estado: 'error', causa: 'red' },
    };
    await render(<Ajustes />);
    const texto = 'No se pudo actualizar: no hay conexión con el servidor';
    expect(screen.getByText(texto)).toBeTruthy();
    const resultado = screen.getByTestId('resultado-actualizacion');
    expect(resultado.props.accessibilityLabel).toBe(texto);
    expect(resultado.props.accessibilityRole).toBe('alert');
    expect(screen.getByTestId('resultado-actualizacion-icono').props.accessibilityHint).toBe(
      'alert-circle',
    );
  });

  it('en iOS anuncia el resultado nuevo al terminar la búsqueda (no al montar)', async () => {
    const plataforma = Platform.OS;
    Platform.OS = 'ios';
    const anunciar = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    try {
      mockActualizacion = { ...mockActualizacion, buscando: true };
      const vista = await render(<Ajustes />);
      expect(anunciar).not.toHaveBeenCalled();
      mockActualizacion = {
        ...mockActualizacion,
        buscando: false,
        ultimoResultado: { estado: 'error', causa: 'tiempo' },
      };
      await vista.rerender(<Ajustes />);
      expect(anunciar).toHaveBeenCalledWith(
        'No se pudo actualizar: el servidor tardó demasiado en responder',
      );
    } finally {
      anunciar.mockRestore();
      Platform.OS = plataforma;
    }
  });
});

describe('textoResultadoActualizacion', () => {
  const causas: CausaErrorActualizacion[] = [
    'sin_configurar',
    'red',
    'tiempo',
    'servidor',
    'respuesta_invalida',
    'paquete_demasiado_grande',
    'tamano_incorrecto',
    'huella_incorrecta',
    'version_distinta',
    'contenido_invalido',
    'almacenamiento',
    'interno',
  ];

  it.each(causas)('la causa %s tiene un texto legible en español', (causa) => {
    const texto = TEXTO_CAUSA_ACTUALIZACION[causa];
    expect(texto.length).toBeGreaterThan(0);
    expect(textoResultadoActualizacion({ estado: 'error', causa })).toBe(
      `No se pudo actualizar: ${texto}`,
    );
  });

  it('agrega el estado HTTP del servidor y la cantidad de errores del contenido', () => {
    expect(
      textoResultadoActualizacion({ estado: 'error', causa: 'servidor', estado_http: 503 }),
    ).toBe('No se pudo actualizar: el servidor respondió con un error (HTTP 503)');
    expect(
      textoResultadoActualizacion({ estado: 'error', causa: 'contenido_invalido', errores: ['a'] }),
    ).toBe('No se pudo actualizar: el contenido del paquete no es válido (1 error)');
    expect(
      textoResultadoActualizacion({
        estado: 'error',
        causa: 'contenido_invalido',
        errores: ['a', 'b'],
      }),
    ).toBe('No se pudo actualizar: el contenido del paquete no es válido (2 errores)');
  });

  it('sin búsqueda terminada no hay texto', () => {
    expect(textoResultadoActualizacion(null)).toBeNull();
  });
});

describe('Ajustes · Privacidad (HU14)', () => {
  it('al confirmar «Borrar esta visita» con éxito redirige a /bienvenida sin despachar navegación adicional', async () => {
    const alerta = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    try {
      function AjustesConSesion() {
        const [sesion, setSesion] = useState<{ uuid_sesion: string; id_version: number } | null>({
          uuid_sesion: 'sesion-1',
          id_version: 1,
        });
        mockDatos.sesion = sesion;
        mockDatos.refrescarSesion.mockImplementation(async () => {
          setSesion(null);
          return null;
        });
        return <Ajustes />;
      }

      await render(
        <ProveedorNotificaciones>
          <AjustesConSesion />
        </ProveedorNotificaciones>,
      );
      await fireEvent.press(
        screen.getByRole('button', { name: 'Borrar mis datos de este teléfono' }),
      );
      const botones = alerta.mock.calls.at(-1)?.[2] as AlertButton[];
      await act(async () => {
        botones.find((b) => b.text === 'Borrar esta visita')?.onPress?.();
      });

      expect(mockBorrarVisita).toHaveBeenCalledWith('sesion-1');
      expect(mockDatos.refrescarSesion).toHaveBeenCalledTimes(1);
      expect(await screen.findByTestId('redireccion')).toHaveTextContent('/bienvenida');
      // Confirmación flotante (toast): vive en el layout raíz, así que sigue visible en Bienvenida.
      expect(screen.getByRole('alert').props.accessibilityLabel).toBe(
        'Borramos los datos de esta visita de este teléfono.',
      );
      expect(mockReset).not.toHaveBeenCalled();
      for (const fn of Object.values(mockRouter)) {
        expect(fn).not.toHaveBeenCalled();
      }
    } finally {
      alerta.mockRestore();
    }
  });

  it('si el borrado falla, el error queda junto al botón (no es un toast) y no hay confirmación', async () => {
    const alerta = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    try {
      mockBorrarVisita.mockResolvedValue(false);
      await render(
        <ProveedorNotificaciones>
          <Ajustes />
        </ProveedorNotificaciones>,
      );
      await fireEvent.press(
        screen.getByRole('button', { name: 'Borrar mis datos de este teléfono' }),
      );
      const botones = alerta.mock.calls.at(-1)?.[2] as AlertButton[];
      await act(async () => {
        botones.find((b) => b.text === 'Borrar esta visita')?.onPress?.();
      });
      expect(
        await screen.findByText('No pudimos completar el borrado. Intenta de nuevo.'),
      ).toBeTruthy();
      expect(
        screen.queryByLabelText('Borramos los datos de esta visita de este teléfono.'),
      ).toBeNull();
    } finally {
      alerta.mockRestore();
    }
  });
});

describe('Ajustes · Enviar ahora (HU13)', () => {
  function AjustesConEnvio({ final }: { final: 'al_dia' | 'sin_conexion' }) {
    const [estado, setEstado] = useState<string>('al_dia');
    mockSincronizacionExtra = {
      estado,
      enviarAhora: async () => {
        setEstado('enviando');
        await Promise.resolve();
        setEstado(final);
      },
    };
    return <Ajustes />;
  }

  it('si el envío pedido termina al día, lo confirma con un toast', async () => {
    await render(
      <ProveedorNotificaciones>
        <AjustesConEnvio final="al_dia" />
      </ProveedorNotificaciones>,
    );
    expect(screen.queryByRole('alert')).toBeNull();
    await fireEvent.press(screen.getByTestId('boton-enviar-ahora'));
    await waitFor(() =>
      expect(screen.getByRole('alert').props.accessibilityLabel).toBe(
        'Envío terminado: no quedan datos por enviar.',
      ),
    );
  });

  it('si termina sin conexión no hay toast: el estado de la tarjeta lo dice en su lugar', async () => {
    await render(
      <ProveedorNotificaciones>
        <AjustesConEnvio final="sin_conexion" />
      </ProveedorNotificaciones>,
    );
    await fireEvent.press(screen.getByTestId('boton-enviar-ahora'));
    expect(await screen.findByText('Sin conexión, se reintentará')).toBeTruthy();
    expect(screen.queryByLabelText('Envío terminado: no quedan datos por enviar.')).toBeNull();
  });
});

describe('Ajustes · Equipo del centro (HU20)', () => {
  it.each([undefined, '', '0', 'true', ' 1', '1 '])(
    'sin EXPO_PUBLIC_MODO_EQUIPO_CENTRO="1" (%p) no renderiza la sección ni el botón',
    async (valorBandera) => {
      if (valorBandera === undefined) delete process.env.EXPO_PUBLIC_MODO_EQUIPO_CENTRO;
      else process.env.EXPO_PUBLIC_MODO_EQUIPO_CENTRO = valorBandera;

      await render(<Ajustes />);
      expect(screen.queryByTestId('seccion-equipo-centro')).toBeNull();
      expect(screen.queryByText('Equipo del centro')).toBeNull();
      expect(screen.queryByRole('button', { name: 'Reiniciar dispositivo' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Acceso del personal' })).toBeNull();
    },
  );

  it('con EXPO_PUBLIC_MODO_EQUIPO_CENTRO="1" muestra la sección y navega a /reiniciar-dispositivo', async () => {
    process.env.EXPO_PUBLIC_MODO_EQUIPO_CENTRO = '1';
    await render(<Ajustes />);

    expect(screen.getByTestId('seccion-equipo-centro')).toBeTruthy();
    expect(screen.getByText('Equipo del centro')).toBeTruthy();
    const botonReinicio = screen.getByRole('button', { name: 'Reiniciar dispositivo' });
    const estilo = StyleSheet.flatten(botonReinicio.props.style);
    expect(estilo.minHeight as number).toBeGreaterThanOrEqual(tactilMinimo);
    expect(estilo.height).toBeUndefined();

    await fireEvent.press(botonReinicio);
    expect(mockRouter.push).toHaveBeenCalledTimes(1);
    expect(mockRouter.push).toHaveBeenCalledWith('/reiniciar-dispositivo');
  });

  it('con EXPO_PUBLIC_MODO_EQUIPO_CENTRO="1" ofrece «Acceso del personal» y navega a /acceso-personal', async () => {
    process.env.EXPO_PUBLIC_MODO_EQUIPO_CENTRO = '1';
    await render(<Ajustes />);
    const boton = screen.getByRole('button', { name: 'Acceso del personal' });
    expect(StyleSheet.flatten(boton.props.style).minHeight as number).toBeGreaterThanOrEqual(
      tactilMinimo,
    );
    await fireEvent.press(boton);
    expect(mockRouter.push).toHaveBeenCalledWith('/acceso-personal');
  });
});
