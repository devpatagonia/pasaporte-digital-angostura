// Proveedor y hook de la actualizacion de contenido: disparadores (apertura, primer plano con el
// intervalo de 1 hora, boton con ignorarIntervalo) y estado para la interfaz. SQLite real.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { StrictMode } from 'react';
import { AppState, Pressable, Text } from 'react-native';

import type { BaseDatos } from '@/datos/baseDatos';
import { cargarContenido } from '@/datos/cargaContenido';
import type { DependenciasActualizacion } from '@/datos/dependencias';
import {
  crearBaseDePrueba,
  dependenciasDePrueba,
  leerContenidoPrueba,
  type BaseDePrueba,
} from '@/datos/pruebas/utilidades';
import { crearRelojFalso } from '@/sincronizacion/pruebas/servidorFalso';

import { ProveedorActualizacion } from './expo/ProveedorActualizacion';
import { crearAlmacenConImagenesPrueba } from './pruebas/almacenImagenesFalso';
import {
  crearServidorContenidoFalso,
  sha256Node,
  type ServidorContenidoFalso,
} from './pruebas/servidorContenidoFalso';
import { useActualizacionContenido } from './useActualizacionContenido';

function Estado() {
  const { versionInstalada, buscando, ultimoResultado, buscarContenidoNuevo } =
    useActualizacionContenido();
  const resultado =
    ultimoResultado === null
      ? 'nada'
      : ultimoResultado.estado === 'error'
        ? `error:${ultimoResultado.causa}`
        : ultimoResultado.estado === 'sin_novedad'
          ? `sin_novedad:${ultimoResultado.motivo}`
          : `instalada:${ultimoResultado.numero}`;
  return (
    <>
      <Text testID="estado">{`v${versionInstalada ?? '-'}|${buscando ? 'buscando' : 'quieto'}|${resultado}`}</Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => void buscarContenidoNuevo({ ignorarIntervalo: true })}
      >
        <Text>Buscar contenido nuevo</Text>
      </Pressable>
    </>
  );
}

const paquete = (numero: number) => {
  const contenido = leerContenidoPrueba() as Record<string, any>;
  contenido.version = { numero, estado: 'PRUEBA' };
  return JSON.stringify(contenido);
};

describe('ProveedorActualizacion + useActualizacionContenido', () => {
  let base: BaseDePrueba;
  let db: BaseDatos;
  let servidor: ServidorContenidoFalso;
  let instante: number;
  let dependencias: DependenciasActualizacion;
  let alCambiarAppState: ((estado: string) => void) | null;

  beforeEach(async () => {
    base = await crearBaseDePrueba();
    db = base.db;
    await cargarContenido(db, leerContenidoPrueba(), dependenciasDePrueba());
    servidor = crearServidorContenidoFalso();
    instante = Date.parse('2026-11-21T10:00:00.000Z');
    dependencias = {
      fetch: servidor.fetch,
      sha256Hex: async (texto) => sha256Node(texto),
      almacenImagenes: crearAlmacenConImagenesPrueba(),
      ahora: () => new Date(instante).toISOString(),
      programar: crearRelojFalso().programar,
      urlBase: 'http://127.0.0.1:8000',
    };
    alCambiarAppState = null;
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_tipo, oyente) => {
      alCambiarAppState = oyente as (estado: string) => void;
      return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>;
    });
    // Aviso de desarrollo del proveedor (solo dice version o causa; nada del visitante).
    jest.spyOn(console, 'info').mockImplementation(() => undefined);
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await base.limpiar();
  });

  const montar = () =>
    // RNTL 14: render es asincrono.
    render(
      <ProveedorActualizacion db={db} dependencias={dependencias}>
        <Estado />
      </ProveedorActualizacion>,
    );

  it('al abrir la app consulta e instala la version nueva; la interfaz ve la version', async () => {
    servidor.publicar(4, paquete(4));
    await montar();
    expect(await screen.findByText('v4|quieto|instalada:4')).toBeTruthy();
    expect(servidor.llamadasA('paquete')).toHaveLength(1);
  });

  it('primer plano respeta 1 hora; el boton (ignorarIntervalo) consulta igual', async () => {
    servidor.publicar(3, paquete(3));
    await montar();
    expect(await screen.findByText('v3|quieto|sin_novedad:al_dia')).toBeTruthy();
    expect(servidor.llamadasA('version')).toHaveLength(1);

    // Vuelta a primer plano a los 10 minutos: no consulta.
    instante += 10 * 60 * 1000;
    servidor.publicar(4, paquete(4));
    await act(async () => alCambiarAppState?.('active'));
    expect(await screen.findByText('v3|quieto|sin_novedad:consultado_hace_poco')).toBeTruthy();
    expect(servidor.llamadasA('version')).toHaveLength(1);

    // Ir a segundo plano no dispara nada.
    await act(async () => alCambiarAppState?.('background'));
    expect(servidor.llamadasA('version')).toHaveLength(1);

    // El boton salta el intervalo e instala.
    await act(async () =>
      fireEvent.press(screen.getByRole('button', { name: 'Buscar contenido nuevo' })),
    );
    expect(await screen.findByText('v4|quieto|instalada:4')).toBeTruthy();
    expect(servidor.llamadasA('version')).toHaveLength(2);
  });

  it('primer plano pasada la hora vuelve a consultar', async () => {
    servidor.publicar(3, paquete(3));
    await montar();
    expect(await screen.findByText('v3|quieto|sin_novedad:al_dia')).toBeTruthy();
    instante += 60 * 60 * 1000;
    servidor.publicar(4, paquete(4));
    await act(async () => alCambiarAppState?.('active'));
    expect(await screen.findByText('v4|quieto|instalada:4')).toBeTruthy();
  });

  it('red caida: la interfaz sigue con lo instalado y muestra la causa', async () => {
    servidor.publicar(4, paquete(4));
    servidor.forzar('red');
    await montar();
    expect(await screen.findByText('v3|quieto|error:red')).toBeTruthy();
    // El error no consumio el intervalo: el siguiente primer plano reintenta e instala.
    await act(async () => alCambiarAppState?.('active'));
    expect(await screen.findByText('v4|quieto|instalada:4')).toBeTruthy();
  });

  /** Mensajes «Contenido vN instalado desde el servidor» enviados a la consola. */
  const avisosInstalado = () =>
    (console.info as jest.Mock).mock.calls.filter(([mensaje]) =>
      String(mensaje).includes('instalado desde el servidor'),
    );

  // Caso del emulador (captura 11d): al recargar, la apertura y el 'active' de Android
  // (onHostResume) llegan mientras la primera busqueda descarga.
  it('apertura y vuelta a primer plano a la vez: una descarga, una instalacion y UN aviso', async () => {
    servidor.publicar(4, paquete(4));
    let soltar: () => void = () => undefined;
    const espera = new Promise<void>((resolver) => {
      soltar = resolver;
    });
    dependencias.fetch = async (url, opciones) => {
      const respuesta = await servidor.fetch(url, opciones);
      if (url.endsWith('/paquete')) await espera;
      return respuesta;
    };
    await montar();
    await waitFor(() => expect(servidor.llamadasA('paquete')).toHaveLength(1));

    await act(async () => alCambiarAppState?.('active'));
    await act(async () => soltar());
    expect(await screen.findByText('v4|quieto|instalada:4')).toBeTruthy();

    expect(servidor.llamadasA('version')).toHaveLength(1);
    expect(servidor.llamadasA('paquete')).toHaveLength(1);
    expect(avisosInstalado()).toEqual([['Contenido v4 instalado desde el servidor']]);
  });

  it('doble montaje de desarrollo (StrictMode): una sola descarga y un solo aviso', async () => {
    servidor.publicar(4, paquete(4));
    await render(
      <StrictMode>
        <ProveedorActualizacion db={db} dependencias={dependencias}>
          <Estado />
        </ProveedorActualizacion>
      </StrictMode>,
    );
    // «quieto» solo aparece cuando termino la busqueda del montaje vigente.
    expect(await screen.findByText('v4|quieto|instalada:4')).toBeTruthy();
    expect(servidor.llamadasA('version')).toHaveLength(1);
    expect(servidor.llamadasA('paquete')).toHaveLength(1);
    expect(avisosInstalado()).toHaveLength(1);
  });

  it('en modo equipo del centro descarga el PIN al abrir y permite refrescarlo bajo demanda', async () => {
    const hash = 'dc12316db4ef89cff143e5b15819180ecf503322c44dd22c1be7c904da446ca5';
    const sal = '0123456789abcdef0123456789abcdef';
    servidor.publicar(3, paquete(3));
    servidor.configurarPin({ pin_reinicio_hash: hash, pin_sal: sal });

    function BotonCentro() {
      const { modoEquipoCentro, actualizarConfiguracionCentro } = useActualizacionContenido();
      return (
        <>
          <Text testID="modo-centro">{modoEquipoCentro ? 'centro' : 'visitante'}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => void actualizarConfiguracionCentro({ ignorarIntervalo: true })}
          >
            <Text>Actualizar PIN</Text>
          </Pressable>
        </>
      );
    }

    await render(
      <ProveedorActualizacion db={db} dependencias={{ ...dependencias, modoEquipoCentro: true }}>
        <Estado />
        <BotonCentro />
      </ProveedorActualizacion>,
    );
    expect(await screen.findByText('v3|quieto|sin_novedad:al_dia')).toBeTruthy();
    expect(screen.getByTestId('modo-centro').props.children).toBe('centro');
    expect(servidor.llamadasA('centro')).toHaveLength(1);

    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Actualizar PIN' })));
    expect(servidor.llamadasA('centro')).toHaveLength(2);
    expect(servidor.llamadasA('centro')[1].cabeceras['If-None-Match']).toBeDefined();
  });

  it('el hook fuera del proveedor lanza un error claro', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(render(<Estado />)).rejects.toThrow(/dentro de ProveedorDatos/);
  });
});
