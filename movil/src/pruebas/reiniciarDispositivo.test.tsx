// Reiniciar dispositivo con PIN del centro (HU20, CU-12, CP-19, CP-20, RN09, RNF06).
import { createHash } from 'node:crypto';
import { useState } from 'react';
import { AccessibilityInfo, AppState, Platform, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import ReiniciarDispositivo from '@/app/reiniciar-dispositivo';
import {
  VALOR_SIN_ACTUALIZADOR,
  type ValorActualizacion,
} from '@/actualizacion/useActualizacionContenido';
import type { BaseDatos } from '@/datos/baseDatos';
import { cargarContenido } from '@/datos/cargaContenido';
import type { Dependencias } from '@/datos/dependencias';
import {
  crearBaseDePrueba,
  dependenciasDePrueba,
  leerContenidoPrueba,
  type BaseDePrueba,
} from '@/datos/pruebas/utilidades';
import { reiniciarDispositivoLocal } from '@/datos/repoBorrado';
import { consultarEstadoPin, guardarPinCentro } from '@/datos/repoPin';
import {
  cerrarSesion,
  guardarConsentimiento,
  iniciarSesion,
  sesionActiva,
  type Sesion,
} from '@/datos/repoSesion';
import { aplicarResultadoLote, lotePendiente } from '@/datos/repoSincronizacion';
import { registrarVisita } from '@/datos/repoVisitas';
import { consumirAviso, guardarAviso, vaciarAvisos } from '@/estado/avisosEstacion';
import {
  registrarSelloNuevo,
  reiniciarSellosVistos,
  sellosPorEstampar,
} from '@/estado/sellosVistos';
import {
  VALOR_SIN_SINCRONIZADOR,
  type ValorSincronizacion,
} from '@/sincronizacion/useSincronizacion';
import { tactilMinimo } from '@/tema';
import {
  TEXTO_ACTUALIZAR_CONFIG,
  TEXTO_CONFIRMAR_REINICIO,
  TEXTO_CONTINUAR_REINICIO,
  TEXTO_REINICIAR_SIN_SINCRONIZAR,
  TEXTO_SIN_PIN,
  TEXTO_SINCRONIZAR_ANTES,
  TEXTO_VALIDAR_PIN,
  textoBloqueoPin,
  textoPinIncorrecto,
} from '@/ui';

const PIN_CORRECTO = '739154';
const PIN_INCORRECTO = '864209';
const SAL_PRUEBA = '0123456789abcdef0123456789abcdef';
const mockSha256Node = (texto: string) => createHash('sha256').update(texto, 'utf8').digest('hex');
const HASH_PRUEBA = mockSha256Node(`${SAL_PRUEBA}:${PIN_CORRECTO}`);

let instanteActual = Date.parse('2026-11-30T12:00:00.000Z');
const mockAhoraPrueba = () => new Date(instanteActual).toISOString();

let mockDimensiones = { width: 360, height: 640, scale: 2, fontScale: 1 };
const mockDatos: {
  db: BaseDatos | null;
  dependencias: Dependencias | null;
  sesion: Sesion | null;
  refrescarSesion: jest.Mock;
  reiniciar: jest.Mock;
} = {
  db: null,
  dependencias: null,
  sesion: null,
  refrescarSesion: jest.fn(),
  reiniciar: jest.fn(),
};
const mockRouter = {
  replace: jest.fn(),
  push: jest.fn(),
  navigate: jest.fn(),
  back: jest.fn(),
  canGoBack: jest.fn(() => true),
  dismissAll: jest.fn(),
};
const mockReset = jest.fn();
let mockLimpiarFocoActual: (() => void) | null = null;

let mockSincronizacion: ValorSincronizacion = VALOR_SIN_SINCRONIZADOR;
let mockActualizacion: ValorActualizacion = VALOR_SIN_ACTUALIZADOR;
let oyenteAppState: ((estado: string) => void) | null = null;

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
  const { useEffect: reactUseEffect } = jest.requireActual('react');
  const { Text } = jest.requireActual('react-native');
  return {
    useRouter: () => mockRouter,
    useNavigation: () => ({ reset: mockReset }),
    useFocusEffect: (efecto: () => void | (() => void)) => {
      reactUseEffect(() => {
        const limpieza = efecto();
        mockLimpiarFocoActual = typeof limpieza === 'function' ? limpieza : null;
        return () => {
          if (typeof limpieza === 'function') limpieza();
          mockLimpiarFocoActual = null;
        };
      }, [efecto]);
    },
    Redirect: ({ href }: { href: string }) => <Text testID="redireccion">{href}</Text>,
  };
});
jest.mock('@/datos/expo/ProveedorDatos', () => ({ useDatos: () => mockDatos }));
jest.mock('@/datos/expo/dependenciasPinExpo', () => ({
  dependenciasPinExpo: {
    sha256Hex: async (texto: string) => mockSha256Node(texto),
    ahora: () => mockAhoraPrueba(),
  },
}));
jest.mock('@/sincronizacion/useSincronizacion', () => ({
  ...jest.requireActual('@/sincronizacion/useSincronizacion'),
  useSincronizacion: () => mockSincronizacion,
}));
jest.mock('@/actualizacion/useActualizacionContenido', () => ({
  ...jest.requireActual('@/actualizacion/useActualizacionContenido'),
  useActualizacionContenido: () => mockActualizacion,
}));

/** Recorre el arbol JSON renderizado y verifica que ningun secreto aparezca en textos ni etiquetas. */
function afirmarSinSecretosEnArbol(
  nodo: unknown,
  secretos: readonly string[] = [HASH_PRUEBA, SAL_PRUEBA, PIN_CORRECTO, PIN_INCORRECTO],
) {
  const inspeccionar = (valor: unknown) => {
    if (typeof valor === 'string') {
      for (const secreto of secretos) {
        expect(valor).not.toContain(secreto);
      }
      return;
    }
    if (Array.isArray(valor)) {
      for (const item of valor) inspeccionar(item);
      return;
    }
    if (valor !== null && typeof valor === 'object') {
      const obj = valor as {
        props?: Record<string, unknown>;
        children?: unknown;
      };
      if (obj.props) {
        for (const clave of ['accessibilityLabel', 'accessibilityHint', 'placeholder']) {
          inspeccionar(obj.props[clave]);
        }
      }
      if (obj.children !== undefined) inspeccionar(obj.children);
    }
  };
  inspeccionar(nodo);
}

const modoCentroOriginal = process.env.EXPO_PUBLIC_MODO_EQUIPO_CENTRO;

describe('Reiniciar dispositivo (HU20, CU-12, CP-19, CP-20)', () => {
  let base: BaseDePrueba;
  let db: BaseDatos;
  let deps: Dependencias;
  let sesion: Sesion;
  let mockEnviarAhora: jest.Mock;
  let mockReiniciarDispositivo: jest.Mock;
  let mockActualizarCentro: jest.Mock;

  beforeEach(async () => {
    jest.clearAllMocks();
    process.env.EXPO_PUBLIC_MODO_EQUIPO_CENTRO = '1';
    instanteActual = Date.parse('2026-11-30T12:00:00.000Z');
    mockDimensiones = { width: 360, height: 640, scale: 2, fontScale: 1 };
    mockLimpiarFocoActual = null;
    oyenteAppState = null;

    jest.spyOn(AppState, 'addEventListener').mockImplementation((_tipo, oyente) => {
      oyenteAppState = oyente as (estado: string) => void;
      return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>;
    });

    vaciarAvisos();
    reiniciarSellosVistos();

    base = await crearBaseDePrueba();
    db = base.db;
    deps = dependenciasDePrueba();
    await cargarContenido(db, leerContenidoPrueba(), deps);
    sesion = (await iniciarSesion(db, deps)).sesion;

    mockEnviarAhora = jest.fn().mockResolvedValue(undefined);
    mockReiniciarDispositivo = jest.fn().mockImplementation(async () => {
      await reiniciarDispositivoLocal(db);
      return true;
    });
    mockActualizarCentro = jest.fn().mockResolvedValue({ estado: 'sin_pin' });

    mockDatos.db = db;
    mockDatos.dependencias = deps;
    mockDatos.sesion = sesion;
    mockDatos.refrescarSesion.mockReset().mockImplementation(async () => {
      const actual = await sesionActiva(db);
      mockDatos.sesion = actual;
      return actual;
    });

    mockSincronizacion = {
      ...VALOR_SIN_SINCRONIZADOR,
      urlConfigurada: true,
      enviarAhora: mockEnviarAhora,
      reiniciarDispositivo: mockReiniciarDispositivo,
    };
    mockActualizacion = {
      ...VALOR_SIN_ACTUALIZADOR,
      modoEquipoCentro: true,
      actualizarConfiguracionCentro: mockActualizarCentro,
    };
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    if (modoCentroOriginal === undefined) delete process.env.EXPO_PUBLIC_MODO_EQUIPO_CENTRO;
    else process.env.EXPO_PUBLIC_MODO_EQUIPO_CENTRO = modoCentroOriginal;
    await base.limpiar();
  });

  const instalarPin = () =>
    guardarPinCentro(db, { pin_reinicio_hash: HASH_PRUEBA, pin_sal: SAL_PRUEBA }, mockAhoraPrueba);

  const contar = async (tabla: string) =>
    (await db.primero<{ n: number }>(`SELECT COUNT(*) AS n FROM ${tabla}`))?.n ?? 0;

  const ingresarYValidar = async (pin: string) => {
    const campo = await screen.findByTestId('reinicio-campo-pin');
    await fireEvent.changeText(campo, pin);
    await fireEvent.press(screen.getByRole('button', { name: TEXTO_VALIDAR_PIN }));
  };

  it.each([undefined, '', '0', 'true', ' 1'])(
    'sin EXPO_PUBLIC_MODO_EQUIPO_CENTRO="1" (%p) redirige a /ajustes',
    async (valorBandera) => {
      if (valorBandera === undefined) delete process.env.EXPO_PUBLIC_MODO_EQUIPO_CENTRO;
      else process.env.EXPO_PUBLIC_MODO_EQUIPO_CENTRO = valorBandera;

      await render(<ReiniciarDispositivo />);
      expect(await screen.findByTestId('redireccion')).toHaveTextContent('/ajustes');
      expect(screen.queryByTestId('reinicio-campo-pin')).toBeNull();
    },
  );

  it('sin PIN recibido falla cerrado y permite consultar con «Actualizar configuración ahora»', async () => {
    const vista = await render(<ReiniciarDispositivo />);
    expect(await screen.findByText(TEXTO_SIN_PIN)).toBeTruthy();
    expect(screen.queryByTestId('reinicio-campo-pin')).toBeNull();
    expect(screen.queryByRole('button', { name: TEXTO_VALIDAR_PIN })).toBeNull();
    afirmarSinSecretosEnArbol(vista.toJSON());

    // Primer intento: el servidor aun no tiene PIN.
    await fireEvent.press(screen.getByRole('button', { name: TEXTO_ACTUALIZAR_CONFIG }));
    expect(mockActualizarCentro).toHaveBeenCalledWith({ ignorarIntervalo: true });
    expect(
      await screen.findByText('El centro aún no ha definido un PIN de reinicio.'),
    ).toBeTruthy();
    expect(screen.queryByTestId('reinicio-campo-pin')).toBeNull();

    // Segundo intento: llega el PIN y se habilita el formulario.
    mockActualizarCentro.mockImplementationOnce(async () => {
      await instalarPin();
      return { estado: 'actualizado', cambiado: true, bloqueoConservado: false };
    });
    await fireEvent.press(screen.getByRole('button', { name: TEXTO_ACTUALIZAR_CONFIG }));
    expect(await screen.findByTestId('reinicio-campo-pin')).toBeTruthy();
    afirmarSinSecretosEnArbol(vista.toJSON());
  });

  it('CP-19: 4 fallos muestran intentos restantes, el 5.º bloquea por 5 minutos y el avance queda intacto', async () => {
    await instalarPin();
    await registrarVisita(db, { entrada: '1', metodo: 'qr' }, deps);
    await registrarVisita(db, { entrada: '2', metodo: 'manual' }, deps);

    const vista = await render(<ReiniciarDispositivo />);
    const campo = await screen.findByTestId('reinicio-campo-pin');

    // Propiedades de seguridad y accesibilidad del campo PIN.
    expect(campo.props.secureTextEntry).toBe(true);
    expect(campo.props.keyboardType).toBe('number-pad');
    expect(campo.props.maxLength).toBe(8);
    expect(campo.props.autoComplete).toBe('off');
    expect(campo.props.autoCorrect).toBe(false);
    expect(campo.props.accessibilityLabel).toBe('PIN del centro');

    // 4 fallos consecutivos: intentos restantes 4, 3, 2, 1 y el PIN se borra tras cada intento.
    for (const restantes of [4, 3, 2, 1]) {
      await ingresarYValidar(PIN_INCORRECTO);
      const mensaje = textoPinIncorrecto(restantes);
      const alerta = await screen.findByTestId('reinicio-error-pin');
      expect(screen.getByText(mensaje)).toBeTruthy();
      expect(alerta.props.accessibilityRole).toBe('alert');
      expect(screen.getByTestId('region-alerta-pin').props.accessibilityLiveRegion).toBe(
        'assertive',
      );
      expect(screen.getByTestId('reinicio-alerta-pin-icono').props.accessibilityHint).toBe(
        'alert-circle',
      );
      expect(screen.getByTestId('reinicio-campo-pin').props.value).toBe('');
      afirmarSinSecretosEnArbol(vista.toJSON());
    }

    // 5.º fallo: bloquea por 5 minutos.
    await ingresarYValidar(PIN_INCORRECTO);
    const bloqueo = await screen.findByTestId('reinicio-bloqueo');
    expect(screen.getByText(textoBloqueoPin(5 * 60_000))).toBeTruthy();
    expect(bloqueo.props.accessibilityRole).toBe('alert');
    expect(screen.getByTestId('region-alerta-pin').props.accessibilityLiveRegion).toBe('assertive');
    expect(screen.getByTestId('reinicio-alerta-pin-icono').props.accessibilityHint).toBe(
      'lock-closed',
    );
    expect(screen.getByTestId('reinicio-campo-pin').props.editable).toBe(false);
    expect(screen.getByTestId('reinicio-campo-pin').props.value).toBe('');
    expect(screen.getByTestId('boton-validar-pin').props.accessibilityState).toMatchObject({
      disabled: true,
    });
    afirmarSinSecretosEnArbol(vista.toJSON());

    // Persistencia del bloqueo y avance 100 % intacto.
    const estadoPersistido = await consultarEstadoPin(db, mockAhoraPrueba);
    expect(estadoPersistido.bloqueado).toBe(true);
    expect(estadoPersistido.intentosFallidos).toBe(5);
    expect(await sesionActiva(db)).not.toBeNull();
    expect(await contar('visita_estacion')).toBe(2);
    expect(await contar('evento')).toBe(2);
    expect(mockReiniciarDispositivo).not.toHaveBeenCalled();
  });

  it('borra el PIN del estado y revoca un PIN validado al pasar a segundo plano o perder foco', async () => {
    await instalarPin();
    await render(<ReiniciarDispositivo />);

    // Escribir PIN y pasar a segundo plano -> se borra inmediatamente.
    const campo = await screen.findByTestId('reinicio-campo-pin');
    await fireEvent.changeText(campo, '123456');
    expect(screen.getByTestId('reinicio-campo-pin').props.value).toBe('123456');
    await act(async () => {
      oyenteAppState?.('background');
    });
    expect(screen.getByTestId('reinicio-campo-pin').props.value).toBe('');

    // Validar PIN correcto (sin pendientes -> pasa a confirmacion) y pasar a segundo plano -> revoca.
    await act(async () => {
      oyenteAppState?.('active');
    });
    await ingresarYValidar(PIN_CORRECTO);
    expect(await screen.findByTestId('reinicio-confirmacion')).toBeTruthy();

    await act(async () => {
      oyenteAppState?.('background');
    });
    expect(await screen.findByTestId('reinicio-campo-pin')).toBeTruthy();
    expect(screen.queryByTestId('reinicio-confirmacion')).toBeNull();
    expect(screen.getByTestId('reinicio-campo-pin').props.value).toBe('');

    // Validar nuevamente y perder foco de navegacion -> tambien revoca la validacion.
    await act(async () => {
      oyenteAppState?.('active');
    });
    await ingresarYValidar(PIN_CORRECTO);
    expect(await screen.findByTestId('reinicio-confirmacion')).toBeTruthy();

    await act(async () => {
      mockLimpiarFocoActual?.();
    });
    expect(await screen.findByTestId('reinicio-campo-pin')).toBeTruthy();
    expect(screen.queryByTestId('reinicio-confirmacion')).toBeNull();
  });

  it('pendientes de TODAS las sesiones con consentimiento: cuenta todo, permite sincronizar antes y pasa a confirmación', async () => {
    await instalarPin();
    // Sesion 1 cerrada con consentimiento aceptado y 2 eventos pendientes (visita + cierre_sesion).
    await guardarConsentimiento(db, sesion.uuid_sesion, 'aceptado');
    await registrarVisita(db, { entrada: '1', metodo: 'qr' }, deps);
    await cerrarSesion(db, sesion.uuid_sesion, deps);

    // Sesion 2 activa con consentimiento aceptado y 1 evento pendiente.
    const sesion2 = (await iniciarSesion(db, deps)).sesion;
    await guardarConsentimiento(db, sesion2.uuid_sesion, 'aceptado');
    await registrarVisita(db, { entrada: '2', metodo: 'manual' }, deps);
    mockDatos.sesion = sesion2;

    const vista = await render(<ReiniciarDispositivo />);
    await ingresarYValidar(PIN_CORRECTO);

    // 2 eventos de la sesion cerrada + 1 de la sesion activa = 3 registros pendientes.
    expect(await screen.findByTestId('reinicio-pendientes')).toBeTruthy();
    expect(
      screen.getByText('Hay 3 registros sin enviar al servidor. Si reinicias ahora, se perderán.'),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: TEXTO_SINCRONIZAR_ANTES })).toBeTruthy();
    expect(screen.getByRole('button', { name: TEXTO_REINICIAR_SIN_SINCRONIZAR })).toBeTruthy();
    afirmarSinSecretosEnArbol(vista.toJSON());

    // Primer intento de sincronizacion falla (quedan los 3 pendientes): informa y no avanza.
    await fireEvent.press(screen.getByRole('button', { name: TEXTO_SINCRONIZAR_ANTES }));
    expect(mockEnviarAhora).toHaveBeenCalledTimes(1);
    expect(
      await screen.findByText(
        'No se pudieron enviar todos los registros. Puedes intentar de nuevo o reiniciar sin sincronizar.',
      ),
    ).toBeTruthy();
    expect(screen.queryByTestId('reinicio-confirmacion')).toBeNull();

    // Segundo intento confirma todos los eventos en SQLite -> relee 0 y avanza a confirmacion.
    mockEnviarAhora.mockImplementationOnce(async () => {
      for (const uuid of [sesion.uuid_sesion, sesion2.uuid_sesion]) {
        const lote = await lotePendiente(db, uuid);
        if (lote.length > 0) {
          await aplicarResultadoLote(
            db,
            lote.map((e) => e.uuid_evento),
            { aceptados: lote.map((e) => e.uuid_evento), rechazados: [] },
            mockAhoraPrueba(),
          );
        }
      }
    });
    await fireEvent.press(screen.getByRole('button', { name: TEXTO_SINCRONIZAR_ANTES }));
    expect(await screen.findByTestId('reinicio-confirmacion')).toBeTruthy();
    expect(mockEnviarAhora).toHaveBeenCalledTimes(2);
    afirmarSinSecretosEnArbol(vista.toJSON());
  });

  it('pendientes sin consentimiento (RN09): solo advierte que se perderán, sin botón de sincronizar ni red', async () => {
    await instalarPin();
    await guardarConsentimiento(db, sesion.uuid_sesion, 'rechazado');
    await registrarVisita(db, { entrada: '1', metodo: 'qr' }, deps);

    const vista = await render(<ReiniciarDispositivo />);
    await ingresarYValidar(PIN_CORRECTO);

    expect(await screen.findByTestId('reinicio-pendientes')).toBeTruthy();
    expect(
      screen.getByText(
        'Hay 1 registro local sin enviar. Como no se aceptó el envío de datos, no se enviará al servidor y se perderá al reiniciar.',
      ),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: TEXTO_SINCRONIZAR_ANTES })).toBeNull();
    expect(mockEnviarAhora).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('button', { name: TEXTO_CONTINUAR_REINICIO }));
    expect(await screen.findByTestId('reinicio-confirmacion')).toBeTruthy();
    afirmarSinSecretosEnArbol(vista.toJSON());
  });

  it('pendientes con consentimiento pero sin URL configurada: advierte sin ofrecer sincronizar', async () => {
    await instalarPin();
    await guardarConsentimiento(db, sesion.uuid_sesion, 'aceptado');
    await registrarVisita(db, { entrada: '1', metodo: 'qr' }, deps);
    mockSincronizacion = { ...mockSincronizacion, urlConfigurada: false };

    await render(<ReiniciarDispositivo />);
    await ingresarYValidar(PIN_CORRECTO);

    expect(await screen.findByTestId('reinicio-pendientes')).toBeTruthy();
    expect(
      screen.getByText(
        'Hay 1 registro sin enviar y este equipo no tiene servidor configurado. Si reinicias ahora, se perderá.',
      ),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: TEXTO_SINCRONIZAR_ANTES })).toBeNull();
    expect(mockEnviarAhora).not.toHaveBeenCalled();
  });

  it('CP-20: confirmación explica borrado/conservación, limpia memoria y vuelve a Bienvenida SOLO por <Redirect>', async () => {
    await instalarPin();
    await guardarConsentimiento(db, sesion.uuid_sesion, 'aceptado');
    await registrarVisita(db, { entrada: '1', metodo: 'qr' }, deps);
    guardarAviso('EST-01', { sello: true, insignias: [] });
    registrarSelloNuevo('EST-01');

    function ContenedorConSesion() {
      const [sesionEstado, setSesionEstado] = useState<Sesion | null>(sesion);
      mockDatos.sesion = sesionEstado;
      mockDatos.refrescarSesion.mockImplementation(async () => {
        const actual = await sesionActiva(db);
        setSesionEstado(actual);
        return actual;
      });
      return <ReiniciarDispositivo />;
    }

    const vista = await render(<ContenedorConSesion />);
    await ingresarYValidar(PIN_CORRECTO);

    // Con pendientes y consentimiento: elegir «Reiniciar sin sincronizar».
    await fireEvent.press(
      await screen.findByRole('button', { name: TEXTO_REINICIAR_SIN_SINCRONIZAR }),
    );
    expect(await screen.findByTestId('reinicio-confirmacion')).toBeTruthy();
    expect(
      screen.getByText(
        'Se borrarán la sesión actual, todo el avance local y la cola de eventos de este dispositivo.',
      ),
    ).toBeTruthy();
    expect(screen.getByText('El contenido del recorrido se conservará intacto.')).toBeTruthy();
    afirmarSinSecretosEnArbol(vista.toJSON());

    await fireEvent.press(screen.getByRole('button', { name: TEXTO_CONFIRMAR_REINICIO }));

    expect(await screen.findByTestId('redireccion')).toHaveTextContent('/bienvenida');
    expect(mockReiniciarDispositivo).toHaveBeenCalledTimes(1);
    expect(mockDatos.refrescarSesion).toHaveBeenCalledTimes(1);
    expect(consumirAviso('EST-01')).toBeNull();
    expect(sellosPorEstampar(sesion.uuid_sesion, ['EST-01'])).toEqual([]);
    // Navegacion SOLO por <Redirect>, nunca reset ni replace (O1 de CP-12, commit b0364f0).
    expect(mockReset).not.toHaveBeenCalled();
    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(mockRouter.back).not.toHaveBeenCalled();
    expect(mockRouter.dismissAll).not.toHaveBeenCalled();
    // Contenido del recorrido intacto en SQLite.
    expect(await contar('estacion')).toBe(8);
    expect(await contar('sesion')).toBe(0);
  });

  it.each([
    ['devuelve false', () => Promise.resolve(false)],
    ['lanza un error', () => Promise.reject(new Error('Fallo SQLite'))],
  ])(
    'error de reinicio (%s): muestra error en texto y permanece en la pantalla',
    async (_caso, fn) => {
      await instalarPin();
      guardarAviso('EST-01', { sello: true, insignias: [] });
      mockReiniciarDispositivo.mockImplementationOnce(fn);

      const vista = await render(<ReiniciarDispositivo />);
      await ingresarYValidar(PIN_CORRECTO);
      expect(await screen.findByTestId('reinicio-confirmacion')).toBeTruthy();

      await fireEvent.press(screen.getByRole('button', { name: TEXTO_CONFIRMAR_REINICIO }));

      const alerta = await screen.findByTestId('reinicio-error');
      expect(alerta.props.accessibilityRole).toBe('alert');
      expect(screen.getByTestId('region-error-reinicio').props.accessibilityLiveRegion).toBe(
        'assertive',
      );
      expect(
        screen.getByText('No pudimos reiniciar el dispositivo. Intenta de nuevo.'),
      ).toBeTruthy();
      expect(screen.queryByTestId('redireccion')).toBeNull();
      expect(mockDatos.refrescarSesion).not.toHaveBeenCalled();
      expect(consumirAviso('EST-01')).toEqual({ sello: true, insignias: [] });
      afirmarSinSecretosEnArbol(vista.toJSON());
    },
  );

  it('RNF06: controles >= 44 pt sin alto fijo y soporte de texto al 200 %', async () => {
    await instalarPin();
    mockDimensiones = { width: 360, height: 640, scale: 2, fontScale: 2 };

    await render(<ReiniciarDispositivo />);
    const botonValidar = await screen.findByTestId('boton-validar-pin');
    const botonAtras = screen.getByTestId('reinicio-atras');
    const estiloValidar = StyleSheet.flatten(botonValidar.props.style);
    const estiloAtras = StyleSheet.flatten(botonAtras.props.style);

    expect(estiloValidar.minHeight as number).toBeGreaterThanOrEqual(tactilMinimo);
    expect(estiloValidar.height).toBeUndefined();
    expect(estiloAtras.width as number).toBeGreaterThanOrEqual(tactilMinimo);
    expect(estiloAtras.height as number).toBeGreaterThanOrEqual(tactilMinimo);
    await waitFor(() => expect(screen.getByTestId('reinicio-desplazable')).toBeTruthy());
  });

  it('I2: segundo plano durante «Sincronizar antes» con enviarAhora colgado deja operativos Atrás y «Validar PIN» al volver', async () => {
    await instalarPin();
    await guardarConsentimiento(db, sesion.uuid_sesion, 'aceptado');
    await registrarVisita(db, { entrada: '1', metodo: 'qr' }, deps);

    let liberarEnvio: () => void = () => undefined;
    mockEnviarAhora.mockImplementationOnce(
      () =>
        new Promise<void>((resolver) => {
          liberarEnvio = resolver;
        }),
    );

    await render(<ReiniciarDispositivo />);
    await ingresarYValidar(PIN_CORRECTO);
    expect(await screen.findByTestId('reinicio-pendientes')).toBeTruthy();

    // Inicia sincronizacion que queda colgada en vuelo.
    await fireEvent.press(screen.getByRole('button', { name: TEXTO_SINCRONIZAR_ANTES }));
    expect(mockEnviarAhora).toHaveBeenCalledTimes(1);

    // Pasa a segundo plano y vuelve mientras enviarAhora sigue pendiente.
    await act(async () => {
      oyenteAppState?.('background');
    });
    expect(await screen.findByTestId('reinicio-campo-pin')).toBeTruthy();
    await act(async () => {
      oyenteAppState?.('active');
    });

    // Al volver, Atras funciona aunque enviarAhora siga colgado.
    const botonAtras = screen.getByTestId('reinicio-atras');
    expect(botonAtras.props.accessibilityState).toMatchObject({ disabled: false });
    await fireEvent.press(botonAtras);
    expect(mockRouter.back).toHaveBeenCalledTimes(1);

    // Tambien «Validar PIN» funciona con enviarAhora todavia pendiente.
    await ingresarYValidar(PIN_CORRECTO);
    expect(await screen.findByTestId('reinicio-pendientes')).toBeTruthy();

    // Cuando finalmente resuelve el enviarAhora abandonado, no pisa el estado de la nueva generacion.
    await act(async () => {
      liberarEnvio();
    });
    expect(screen.getByTestId('reinicio-pendientes')).toBeTruthy();
    expect(screen.queryByTestId('reinicio-estado-sincronizacion')).toBeNull();
  });

  it('I2: segundo plano o pérdida de foco durante el reinicio no lo revierten y termina en Bienvenida por <Redirect>', async () => {
    await instalarPin();

    let liberarReinicio: () => void = () => undefined;
    mockReiniciarDispositivo.mockImplementationOnce(
      () =>
        new Promise<boolean>((resolver) => {
          liberarReinicio = () => {
            void reiniciarDispositivoLocal(db).then(() => resolver(true));
          };
        }),
    );

    function ContenedorConSesion() {
      const [sesionEstado, setSesionEstado] = useState<Sesion | null>(sesion);
      mockDatos.sesion = sesionEstado;
      mockDatos.refrescarSesion.mockImplementation(async () => {
        const actual = await sesionActiva(db);
        setSesionEstado(actual);
        return actual;
      });
      return <ReiniciarDispositivo />;
    }

    await render(<ContenedorConSesion />);
    await ingresarYValidar(PIN_CORRECTO);
    expect(await screen.findByTestId('reinicio-confirmacion')).toBeTruthy();

    // Confirmar reinicio queda en vuelo.
    await fireEvent.press(screen.getByRole('button', { name: TEXTO_CONFIRMAR_REINICIO }));
    expect(mockReiniciarDispositivo).toHaveBeenCalledTimes(1);

    // Paso a segundo plano y perdida de foco durante el reinicio no revierten a PIN ni lo abortan.
    await act(async () => {
      oyenteAppState?.('background');
      mockLimpiarFocoActual?.();
    });
    expect(screen.getByTestId('reinicio-confirmacion')).toBeTruthy();
    expect(screen.queryByTestId('reinicio-campo-pin')).toBeNull();

    // Al concluir el reinicio, termina en Bienvenida unicamente por <Redirect>.
    await act(async () => {
      liberarReinicio();
    });
    expect(await screen.findByTestId('redireccion')).toHaveTextContent('/bienvenida');
    expect(mockDatos.refrescarSesion).toHaveBeenCalledTimes(1);
    expect(mockReset).not.toHaveBeenCalled();
    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect(await contar('sesion')).toBe(0);
  });

  it('M1: refrescar la misma sesión con un objeto nuevo no revoca la validación ni borra el PIN', async () => {
    await instalarPin();

    let refrescarObjetoMismaSesion: () => void = () => undefined;
    function ContenedorRefresco() {
      const [sesionEstado, setSesionEstado] = useState<Sesion | null>(sesion);
      mockDatos.sesion = sesionEstado;
      refrescarObjetoMismaSesion = () => {
        setSesionEstado((prev) => (prev ? { ...prev } : null));
      };
      return <ReiniciarDispositivo />;
    }

    await render(<ContenedorRefresco />);
    const campo = await screen.findByTestId('reinicio-campo-pin');
    await fireEvent.changeText(campo, '123456');
    expect(screen.getByTestId('reinicio-campo-pin').props.value).toBe('123456');

    // Nuevo objeto con el mismo uuid_sesion no borra el PIN tecleado.
    await act(async () => {
      refrescarObjetoMismaSesion();
    });
    expect(screen.getByTestId('reinicio-campo-pin').props.value).toBe('123456');

    // Validar PIN y refrescar la misma sesion con objeto nuevo no revoca la validacion.
    await ingresarYValidar(PIN_CORRECTO);
    expect(await screen.findByTestId('reinicio-confirmacion')).toBeTruthy();
    await act(async () => {
      refrescarObjetoMismaSesion();
    });
    expect(screen.getByTestId('reinicio-confirmacion')).toBeTruthy();
    expect(screen.queryByTestId('reinicio-campo-pin')).toBeNull();
  });

  it('M2: doble toque en «Actualizar configuración» ejecuta una sola consulta y bloquea «Validar PIN» mientras actualiza', async () => {
    await instalarPin();

    await render(<ReiniciarDispositivo />);
    const campo = await screen.findByTestId('reinicio-campo-pin');
    // Al abrir ya consultó al servidor una vez, en silencio y sin esperar el intervalo.
    await waitFor(() => expect(mockActualizarCentro).toHaveBeenCalledTimes(1));
    expect(mockActualizarCentro).toHaveBeenCalledWith({ ignorarIntervalo: true });
    mockActualizarCentro.mockClear();

    let liberarActualizacion: () => void = () => undefined;
    mockActualizarCentro.mockImplementationOnce(
      () =>
        new Promise((resolver) => {
          liberarActualizacion = () => resolver({ estado: 'sin_cambios' });
        }),
    );
    await fireEvent.changeText(campo, PIN_CORRECTO);

    const botonActualizar = screen.getByTestId('boton-refrescar-config-centro');
    // Doble toque consecutivo: solo dispara una consulta mientras la primera sigue en curso.
    await fireEvent.press(botonActualizar);
    await fireEvent.press(botonActualizar);
    expect(mockActualizarCentro).toHaveBeenCalledTimes(1);

    // Mientras actualiza, campo y boton Validar PIN quedan deshabilitados y no corren.
    expect(screen.getByTestId('reinicio-campo-pin').props.editable).toBe(false);
    expect(screen.getByTestId('boton-validar-pin').props.accessibilityState).toMatchObject({
      disabled: true,
    });
    await fireEvent(screen.getByTestId('reinicio-campo-pin'), 'submitEditing');
    await fireEvent.press(screen.getByTestId('boton-validar-pin'));
    expect(screen.queryByTestId('reinicio-confirmacion')).toBeNull();
    expect(screen.getByTestId('reinicio-campo-pin').props.value).toBe(PIN_CORRECTO);

    await act(async () => {
      liberarActualizacion();
    });
    expect(await screen.findByText('La configuración del centro ya está al día.')).toBeTruthy();
    expect(screen.getByTestId('reinicio-campo-pin').props.editable).toBe(true);
    expect(screen.getByTestId('boton-validar-pin').props.accessibilityState).toMatchObject({
      disabled: false,
    });

    // Tras finalizar la actualizacion, Validar PIN vuelve a funcionar con normalidad.
    await fireEvent.press(screen.getByRole('button', { name: TEXTO_VALIDAR_PIN }));
    expect(await screen.findByTestId('reinicio-confirmacion')).toBeTruthy();
  });

  it('M3: en iOS anuncia por VoiceOver resultadoConfig no nulo y el aviso de sincronización parcial', async () => {
    const plataformaOriginal = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
    const anunciar = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => undefined);

    try {
      // 1) En paso sin_pin: resultadoConfig de error se anuncia en iOS.
      const vistaSinPin = await render(<ReiniciarDispositivo />);
      await fireEvent.press(await screen.findByRole('button', { name: TEXTO_ACTUALIZAR_CONFIG }));
      expect(
        await screen.findByText('El centro aún no ha definido un PIN de reinicio.'),
      ).toBeTruthy();
      expect(anunciar).toHaveBeenCalledWith('El centro aún no ha definido un PIN de reinicio.');
      vistaSinPin.unmount();

      // 2) En paso pendientes: sincronizacion parcial (sin error) tambien se anuncia en iOS.
      anunciar.mockClear();
      await instalarPin();
      // Sesion 1 cerrada sin consentimiento (1 visita + cierre = 2 eventos que no se envian).
      await guardarConsentimiento(db, sesion.uuid_sesion, 'rechazado');
      await registrarVisita(db, { entrada: '1', metodo: 'qr' }, deps);
      await cerrarSesion(db, sesion.uuid_sesion, deps);

      // Sesion 2 activa con consentimiento (1 evento que si se envia).
      const sesion2 = (await iniciarSesion(db, deps)).sesion;
      await guardarConsentimiento(db, sesion2.uuid_sesion, 'aceptado');
      await registrarVisita(db, { entrada: '2', metodo: 'manual' }, deps);
      mockDatos.sesion = sesion2;

      mockEnviarAhora.mockImplementationOnce(async () => {
        const lote = await lotePendiente(db, sesion2.uuid_sesion);
        await aplicarResultadoLote(
          db,
          lote.map((e) => e.uuid_evento),
          { aceptados: lote.map((e) => e.uuid_evento), rechazados: [] },
          mockAhoraPrueba(),
        );
      });

      await render(<ReiniciarDispositivo />);
      await ingresarYValidar(PIN_CORRECTO);
      expect(await screen.findByTestId('reinicio-pendientes')).toBeTruthy();

      await fireEvent.press(screen.getByRole('button', { name: TEXTO_SINCRONIZAR_ANTES }));
      const avisoParcial = 'Los registros con permiso de envío ya se enviaron al servidor.';
      expect(await screen.findByText(avisoParcial)).toBeTruthy();
      expect(anunciar).toHaveBeenCalledWith(avisoParcial);
    } finally {
      Object.defineProperty(Platform, 'OS', { value: plataformaOriginal, configurable: true });
    }
  });
});
