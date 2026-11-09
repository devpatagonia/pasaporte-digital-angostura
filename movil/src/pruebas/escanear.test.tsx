import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import Escanear from '@/app/(tabs)/escanear';
import { cargarContenido } from '@/datos/cargaContenido';
import type { BaseDatos } from '@/datos/baseDatos';
import type { Dependencias } from '@/datos/dependencias';
import { eventosDeSesion } from '@/datos/eventos';
import {
  crearBaseDePrueba,
  dependenciasDePrueba,
  leerContenidoPrueba,
  type BaseDePrueba,
} from '@/datos/pruebas/utilidades';
import { iniciarSesion, type Sesion } from '@/datos/repoSesion';
import * as repoVisitas from '@/datos/repoVisitas';
import { consumirAviso, vaciarAvisos } from '@/estado/avisosEstacion';

const mockPush = jest.fn();
const mockDatos: { db: unknown; dependencias: unknown; sesion: unknown } = {
  db: null,
  dependencias: null,
  sesion: null,
};
let mockEnfocada = true;
let mockPermiso: { granted: boolean; status: string; canAskAgain: boolean } | null = null;
const mockPedirPermiso = jest.fn();
const mockAbrirAjustes = jest.fn();
let mockPropsCamara: { onBarcodeScanned: (e: { data: string }) => void } | null = null;
let mockMontajes = 0;
let mockDesmontajes = 0;

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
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
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useIsFocused: () => mockEnfocada,
  Redirect: () => null,
}));
jest.mock('@/datos/expo/ProveedorDatos', () => ({ useDatos: () => mockDatos }));
jest.mock('expo-camera', () => {
  const { View } = jest.requireActual('react-native');
  const { useEffect } = jest.requireActual('react');
  return {
    useCameraPermissions: () => [mockPermiso, mockPedirPermiso],
    CameraView: (props: { onBarcodeScanned: (e: { data: string }) => void }) => {
      mockPropsCamara = props;
      useEffect(() => {
        mockMontajes += 1;
        return () => {
          mockDesmontajes += 1;
        };
      }, []);
      return <View testID="camara" />;
    },
  };
});

const concedido = { granted: true, status: 'granted', canAskAgain: true };
const denegado = { granted: false, status: 'denied', canAskAgain: false };
const denegadoPreguntable = { granted: false, status: 'denied', canAskAgain: true };
const sinPreguntar = { granted: false, status: 'undetermined', canAskAgain: true };

const MENSAJE = 'Ese código no corresponde a una estación del recorrido';
const QR_EST01 = 'https://pasaporte.ejemplo.cl/e/EST-01';
const QR_AJENO = 'https://otro.sitio/e/EST-01';

describe('Escanear (CP-02, CP-03)', () => {
  let base: BaseDePrueba;
  let db: BaseDatos;
  let deps: Dependencias;
  let sesion: Sesion;
  let ajustes: jest.SpyInstance;

  beforeEach(async () => {
    jest.clearAllMocks();
    vaciarAvisos();
    mockEnfocada = true;
    mockPermiso = concedido;
    mockPropsCamara = null;
    mockMontajes = 0;
    mockDesmontajes = 0;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Linking } = require('react-native');
    ajustes = jest.spyOn(Linking, 'openSettings').mockImplementation(mockAbrirAjustes);
    base = await crearBaseDePrueba();
    db = base.db;
    deps = dependenciasDePrueba();
    await cargarContenido(db, leerContenidoPrueba(), deps);
    sesion = (await iniciarSesion(db, deps)).sesion;
    mockDatos.db = db;
    mockDatos.dependencias = deps;
    mockDatos.sesion = sesion;
  });
  afterEach(async () => {
    ajustes.mockRestore();
    await base.limpiar();
  });

  const contar = async (tabla: string) =>
    (await db.primero<{ n: number }>(`SELECT COUNT(*) AS n FROM ${tabla}`))?.n;

  const escanear = async (data: string) => {
    await act(async () => {
      mockPropsCamara?.onBarcodeScanned({ data });
    });
  };

  it('CP-02: un QR de EST-01 registra visita y evento, deja el aviso y abre la estación', async () => {
    await render(<Escanear />);
    expect(screen.getByText('Buscando código…')).toBeTruthy();
    await escanear(QR_EST01);
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/estacion/EST-01'));

    expect(await contar('visita_estacion')).toBe(1);
    const eventos = await eventosDeSesion(db, sesion.uuid_sesion);
    expect(eventos).toHaveLength(1);
    expect(eventos[0].tipo).toBe('visita_estacion');
    expect(screen.getByText('Código reconocido')).toBeTruthy();
    expect(consumirAviso('EST-01')).toEqual({ sello: true, insignias: [] });
  });

  it('el seguro evita procesar el mismo QR dos veces', async () => {
    await render(<Escanear />);
    await act(async () => {
      for (let i = 0; i < 3; i += 1) mockPropsCamara?.onBarcodeScanned({ data: QR_EST01 });
    });
    await waitFor(() => expect(mockPush).toHaveBeenCalledTimes(1));
    expect(await contar('visita_estacion')).toBe(1);
    expect(await contar('evento')).toBe(1);
  });

  it('CP-03: un QR de otro sitio muestra el mensaje en el visor y no registra nada', async () => {
    await render(<Escanear />);
    await escanear(QR_AJENO);
    expect(await screen.findByText(MENSAJE)).toBeTruthy();
    expect(screen.getByText('Código no reconocido')).toBeTruthy();
    expect(mockPush).not.toHaveBeenCalled();
    expect(await contar('visita_estacion')).toBe(0);
    expect(await contar('evento')).toBe(0);
  });

  it('«Ingresar código» abre la pantalla dedicada y Escanear ya no tiene campo de texto', async () => {
    await render(<Escanear />);
    expect(screen.queryByLabelText('Código de la estación')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: /ingresar código/i }));
    expect(mockPush).toHaveBeenCalledWith('/ingresar-codigo');
  });

  it('con la cámara denegada no hay cámara: se ofrece «Ingresar código» y «Abrir ajustes»', async () => {
    mockPermiso = denegado;
    await render(<Escanear />);
    expect(screen.queryByTestId('camara')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: /ajustes/i }));
    expect(mockAbrirAjustes).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: /ingresar código/i }));
    expect(mockPush).toHaveBeenCalledWith('/ingresar-codigo');
  });

  it('antes del permiso: explicación, «Ingresar código» disponible y el permiso se pide solo al tocar', async () => {
    mockPermiso = sinPreguntar;
    await render(<Escanear />);
    expect(screen.queryByTestId('camara')).toBeNull();
    expect(mockPedirPermiso).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /ingresar código/i })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: /permitir cámara/i }));
    expect(mockPedirPermiso).toHaveBeenCalledTimes(1);
  });

  it('si el sistema aún deja pedir el permiso se ofrece antes que «Abrir ajustes»', async () => {
    mockPermiso = denegadoPreguntable;
    await render(<Escanear />);
    expect(screen.queryByTestId('camara')).toBeNull();
    expect(screen.queryByRole('button', { name: /ajustes/i })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: /permitir cámara/i }));
    expect(mockPedirPermiso).toHaveBeenCalledTimes(1);
  });

  it('monta la cámara solo con la pestaña enfocada y la desmonta al salir', async () => {
    const { rerender } = await render(<Escanear />);
    expect(screen.getByTestId('camara')).toBeTruthy();
    expect(mockMontajes).toBe(1);

    mockEnfocada = false;
    await rerender(<Escanear />);
    expect(screen.queryByTestId('camara')).toBeNull();
    expect(mockDesmontajes).toBe(1);

    mockEnfocada = true;
    await rerender(<Escanear />);
    expect(screen.getByTestId('camara')).toBeTruthy();
    expect(mockMontajes).toBe(2);
  });

  describe('seguros y enfriamiento por código', () => {
    let ahora: number;
    let reloj: jest.SpyInstance;

    beforeEach(() => {
      ahora = Date.now();
      reloj = jest.spyOn(Date, 'now').mockImplementation(() => ahora);
    });
    afterEach(() => reloj.mockRestore());

    it('un QR inválido que sigue en cuadro no se reprocesa ni se vuelve a anunciar', async () => {
      const registrar = jest.spyOn(repoVisitas, 'registrarVisita');
      await render(<Escanear />);
      await escanear(QR_AJENO);
      expect(await screen.findByText('Código no reconocido')).toBeTruthy();
      for (let i = 0; i < 5; i += 1) {
        ahora += 300;
        await escanear(QR_AJENO);
      }
      expect(registrar).toHaveBeenCalledTimes(1);
      expect(screen.getByText(MENSAJE)).toBeTruthy();
      registrar.mockRestore();
    });

    it('al salir del cuadro el visor vuelve a «Buscando código…» y el mensaje se limpia', async () => {
      await render(<Escanear />);
      await escanear(QR_AJENO);
      expect(await screen.findByText('Código no reconocido')).toBeTruthy();
      // Sin lecturas durante 2 s dispara el temporizador de salida del cuadro (tiempo real, breve).
      expect(await screen.findByText('Buscando código…', {}, { timeout: 3500 })).toBeTruthy();
      expect(screen.queryByText(MENSAJE)).toBeNull();
    });

    it('un QR válido tras uno inválido se procesa una sola vez y el temporizador no lo libera', async () => {
      const registrar = jest.spyOn(repoVisitas, 'registrarVisita');
      await render(<Escanear />);
      await escanear(QR_AJENO); // arma el temporizador de salida del cuadro
      await act(async () => {
        for (let i = 0; i < 3; i += 1) mockPropsCamara?.onBarcodeScanned({ data: QR_EST01 });
      });
      await waitFor(() => expect(mockPush).toHaveBeenCalledTimes(1));
      await act(async () => {
        await new Promise((resolver) => setTimeout(resolver, 2300));
      });
      await escanear(QR_EST01);
      expect(mockPush).toHaveBeenCalledTimes(1);
      expect(registrar).toHaveBeenCalledTimes(2); // el inválido y el válido
      registrar.mockRestore();
    });

    it('al volver a Escanear el último código se ignora mientras siga en cuadro y se acepta tras salir', async () => {
      const { rerender } = await render(<Escanear />);
      await escanear(QR_EST01);
      await waitFor(() => expect(mockPush).toHaveBeenCalledTimes(1));

      mockEnfocada = false;
      await rerender(<Escanear />);
      mockEnfocada = true;
      await rerender(<Escanear />);

      // El panel sigue enfrente: la cámara vuelve a entregar el mismo código y no reabre la estación.
      for (let i = 0; i < 4; i += 1) {
        ahora += 500;
        await escanear(QR_EST01);
      }
      expect(mockPush).toHaveBeenCalledTimes(1);

      // Sale del cuadro (más de 2 s sin verlo) y lo apunta de nuevo: se acepta (ya visitada).
      ahora += 2500;
      await escanear(QR_EST01);
      await waitFor(() => expect(mockPush).toHaveBeenCalledTimes(2));
      expect(await contar('visita_estacion')).toBe(1);
    });
  });
});
