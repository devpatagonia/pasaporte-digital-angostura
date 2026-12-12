// Integración real SQLite + ProveedorSincronizacion + Bienvenida (HU14, M3 e I6):
// verifica la transición en vivo de pendiente a confirmado sin remontar Bienvenida, la conservación
// simultánea de otros fallos y pendientes, y la ausencia de identificadores técnicos en todo el árbol.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import Bienvenida from '@/app/bienvenida';
import { cargarContenido } from '@/datos/cargaContenido';
import type { BaseDatos } from '@/datos/baseDatos';
import type { Dependencias, DependenciasSincronizacion, RespuestaHttp } from '@/datos/dependencias';
import {
  crearBaseDePrueba,
  dependenciasDePrueba,
  leerContenidoPrueba,
  type BaseDePrueba,
} from '@/datos/pruebas/utilidades';
import { borrarVisitaLocal } from '@/datos/repoBorrado';
import { iniciarSesion } from '@/datos/repoSesion';
import { marcarSesionRegistrada } from '@/datos/repoSincronizacion';
import { ProveedorSincronizacion } from '@/sincronizacion/expo/ProveedorSincronizacion';
import { claveToken, crearAlmacenTokensMemoria, generarToken } from '@/sincronizacion/token';

const mockUseDatos = jest.fn();

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    Redirect: ({ href }: { href: string }) => <Text testID="redireccion">{href}</Text>,
  };
});
jest.mock('@/datos/expo/ProveedorDatos', () => ({ useDatos: () => mockUseDatos() }));

function recolectarTextosYEtiquetas(nodo: unknown, acumulador: string[] = []): string[] {
  if (nodo === null || nodo === undefined || typeof nodo === 'boolean') return acumulador;
  if (typeof nodo === 'string' || typeof nodo === 'number') {
    acumulador.push(String(nodo));
    return acumulador;
  }
  if (Array.isArray(nodo)) {
    for (const hijo of nodo) recolectarTextosYEtiquetas(hijo, acumulador);
    return acumulador;
  }
  if (typeof nodo === 'object') {
    const elemento = nodo as {
      props?: { accessibilityLabel?: unknown; accessibilityHint?: unknown };
      children?: unknown[];
    };
    if (typeof elemento.props?.accessibilityLabel === 'string') {
      acumulador.push(elemento.props.accessibilityLabel);
    }
    if (typeof elemento.props?.accessibilityHint === 'string') {
      acumulador.push(elemento.props.accessibilityHint);
    }
    if (Array.isArray(elemento.children)) {
      for (const hijo of elemento.children) recolectarTextosYEtiquetas(hijo, acumulador);
    }
  }
  return acumulador;
}

describe('Bienvenida + ProveedorSincronizacion · transición en vivo y ausencia de datos técnicos (M3)', () => {
  let base: BaseDePrueba;
  let db: BaseDatos;
  let depsDatos: Dependencias;

  beforeEach(async () => {
    jest.clearAllMocks();
    base = await crearBaseDePrueba();
    db = base.db;
    depsDatos = dependenciasDePrueba();
    await cargarContenido(db, leerContenidoPrueba(), depsDatos);
    mockUseDatos.mockReturnValue({
      db,
      dependencias: depsDatos,
      sesion: null,
      refrescarSesion: jest.fn().mockResolvedValue(null),
    });
  });

  afterEach(async () => {
    await base.limpiar();
  });

  it('transiciona pendiente a confirmado en vivo sin remontar, conserva fallos y pendientes, y omite datos técnicos en todo el árbol', async () => {
    const almacenTokens = crearAlmacenTokensMemoria();
    // Visita A: registrada sin credencial -> fallo permanente (id_aviso = 1).
    const uuidFallida = (await iniciarSesion(db, depsDatos)).sesion.uuid_sesion;
    await marcarSesionRegistrada(db, uuidFallida, depsDatos.ahora());
    await borrarVisitaLocal(db, uuidFallida);

    // Visita B: registrada con credencial -> DELETE retenido inicialmente, luego 204 (id_aviso = 2).
    const uuidConfirmada = (await iniciarSesion(db, depsDatos)).sesion.uuid_sesion;
    const tokenConfirmada = generarToken((n) => new Uint8Array(n).fill(11));
    await marcarSesionRegistrada(db, uuidConfirmada, depsDatos.ahora());
    await almacenTokens.guardar(claveToken(uuidConfirmada), tokenConfirmada);
    await borrarVisitaLocal(db, uuidConfirmada);

    // Visita C: sin registrada_en con credencial -> tras primer 204 queda en reconfirmar (pendiente).
    const uuidPendiente = (await iniciarSesion(db, depsDatos)).sesion.uuid_sesion;
    const tokenPendiente = generarToken((n) => new Uint8Array(n).fill(22));
    await almacenTokens.guardar(claveToken(uuidPendiente), tokenPendiente);
    await borrarVisitaLocal(db, uuidPendiente);

    let avisarDeleteB = () => {};
    const deleteBIniciado = new Promise<void>((resolver) => {
      avisarDeleteB = resolver;
    });
    let resolverDeleteB: (r: RespuestaHttp) => void = () => {};
    const promesaDeleteB = new Promise<RespuestaHttp>((resolver) => {
      resolverDeleteB = resolver;
    });

    const fetchMock: DependenciasSincronizacion['fetch'] = jest.fn(async (url) => {
      if (url.endsWith(uuidConfirmada)) {
        avisarDeleteB();
        return promesaDeleteB;
      }
      return { status: 204, json: async () => null };
    });

    const depsSinc: DependenciasSincronizacion = {
      fetch: fetchMock,
      ahora: depsDatos.ahora,
      almacenTokens,
      bytesAleatorios: (n) => new Uint8Array(n).fill(33),
      programar: jest.fn(() => () => undefined),
      plataforma: 'android',
      versionApp: '0.5.0',
      urlBase: 'https://pasaporte.prueba',
    };

    const vista = await render(
      <ProveedorSincronizacion db={db} sesion={null} dependencias={depsSinc}>
        <Bienvenida />
      </ProveedorSincronizacion>,
    );

    // Esperar a que DELETE de B quede en vuelo: A ya falló y B figura pendiente (C aún tiene
    // evidencia_envio = 0 hasta que el bucle avance a C tras resolverse B).
    await deleteBIniciado;
    expect(await screen.findByText('1 borrado no se pudo confirmar en el servidor.')).toBeTruthy();
    expect(await screen.findByText('1 borrado pendiente en el servidor.')).toBeTruthy();
    expect(screen.queryByText('1 borrado confirmado por el servidor.')).toBeNull();

    // Resolver DELETE de B sin desmontar, cerrar ni remontar Bienvenida.
    await act(async () => {
      resolverDeleteB({ status: 204, json: async () => null });
    });

    // Bienvenida se actualiza en vivo mostrando las tres categorías simultáneamente.
    expect(await screen.findByText('1 borrado confirmado por el servidor.')).toBeTruthy();
    expect(screen.getByText('1 borrado no se pudo confirmar en el servidor.')).toBeTruthy();
    expect(screen.getByText('1 borrado pendiente en el servidor.')).toBeTruthy();
    expect(screen.getByRole('alert').props.accessibilityLabel).toBe(
      '1 borrado no se pudo confirmar en el servidor. 1 borrado pendiente en el servidor. 1 borrado confirmado por el servidor.',
    );

    // Ningún UUID, token, cota ni identificador técnico aparece en todo el árbol accesible.
    const todoVisible = recolectarTextosYEtiquetas(vista.toJSON()).join(' | ');
    for (const sensible of [
      uuidFallida,
      uuidConfirmada,
      uuidPendiente,
      tokenConfirmada,
      tokenPendiente,
      'id_aviso',
      'hastaId',
      '204',
      '401',
    ]) {
      expect(todoVisible).not.toContain(sensible);
    }

    // Al pulsar «Entendido» en la misma instancia montada, se descartan fallo y confirmación
    // y permanece visible el borrado pendiente de reconfirmación.
    await fireEvent.press(screen.getByRole('button', { name: 'Entendido' }));
    await waitFor(() => {
      expect(screen.queryByText('1 borrado no se pudo confirmar en el servidor.')).toBeNull();
      expect(screen.queryByText('1 borrado confirmado por el servidor.')).toBeNull();
      expect(screen.queryByRole('button', { name: 'Entendido' })).toBeNull();
    });
    expect(screen.getByText('1 borrado pendiente en el servidor.')).toBeTruthy();
    expect(await db.consultar('SELECT id_aviso, resultado FROM aviso_borrado')).toEqual([]);
    expect(
      await db.consultar('SELECT uuid_sesion, evidencia_envio, fase FROM borrado_pendiente'),
    ).toEqual([{ uuid_sesion: uuidPendiente, evidencia_envio: 1, fase: 'reconfirmar' }]);
  });
});
