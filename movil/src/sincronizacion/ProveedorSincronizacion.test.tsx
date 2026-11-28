// Proveedor y hook de la sincronizacion: disparadores (apertura, primer plano, evento con debounce,
// cambio de consentimiento) y estado para la interfaz. SQLite real, fetch y reloj falsos.
import { randomBytes } from 'node:crypto';

import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState, Pressable, Text } from 'react-native';

import { notificarColaCambiada } from '@/datos/avisosCola';
import type { BaseDatos } from '@/datos/baseDatos';
import { cargarContenido } from '@/datos/cargaContenido';
import type { Dependencias, DependenciasSincronizacion } from '@/datos/dependencias';
import {
  crearBaseDePrueba,
  dependenciasDePrueba,
  leerContenidoPrueba,
  type BaseDePrueba,
} from '@/datos/pruebas/utilidades';
import { borrarVisitaLocal } from '@/datos/repoBorrado';
import { marcarSesionRegistrada } from '@/datos/repoSincronizacion';
import {
  guardarConsentimiento,
  iniciarSesion,
  sesionActiva,
  type Sesion,
} from '@/datos/repoSesion';
import { registrarVisita } from '@/datos/repoVisitas';

import { ProveedorSincronizacion } from './expo/ProveedorSincronizacion';
import { crearRelojFalso, crearServidorFalso, type ServidorFalso } from './pruebas/servidorFalso';
import { crearAlmacenTokensMemoria } from './token';
import { useAvisoBorrado, useSincronizacion } from './useSincronizacion';

function Estado() {
  const { estado, pendientes, enviados, rechazados, ultimoEnvioCorrecto, enviarAhora } =
    useSincronizacion();
  return (
    <>
      <Text testID="estado">{`${estado}|${pendientes}|${enviados}|${rechazados}`}</Text>
      <Text testID="ultimo">{ultimoEnvioCorrecto ?? 'nunca'}</Text>
      <Pressable accessibilityRole="button" onPress={() => void enviarAhora()}>
        <Text>Enviar ahora</Text>
      </Pressable>
    </>
  );
}

describe('ProveedorSincronizacion + useSincronizacion', () => {
  let base: BaseDePrueba;
  let db: BaseDatos;
  let deps: Dependencias;
  let sesion: Sesion;
  let servidor: ServidorFalso;
  let reloj: ReturnType<typeof crearRelojFalso>;
  let dependencias: DependenciasSincronizacion;
  let alCambiarAppState: ((estado: string) => void) | null;

  beforeEach(async () => {
    base = await crearBaseDePrueba();
    db = base.db;
    deps = { ...dependenciasDePrueba(), alRegistrarEvento: notificarColaCambiada };
    await cargarContenido(db, leerContenidoPrueba(), deps);
    sesion = (await iniciarSesion(db, deps)).sesion;
    servidor = crearServidorFalso();
    reloj = crearRelojFalso();
    dependencias = {
      fetch: servidor.fetch,
      almacenTokens: crearAlmacenTokensMemoria(),
      bytesAleatorios: (n) => new Uint8Array(randomBytes(n)),
      ahora: deps.ahora,
      programar: reloj.programar,
      urlBase: 'http://127.0.0.1:8000',
      versionApp: '0.1.0',
      plataforma: 'ios',
    };
    alCambiarAppState = null;
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_tipo, oyente) => {
      alCambiarAppState = oyente as (estado: string) => void;
      return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>;
    });
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await base.limpiar();
  });

  /** Deja correr las promesas (SQLite y fetch falso) hasta que el texto cambie. */
  const esperarEstado = (texto: string) => screen.findByText(texto, {}, { timeout: 5000 });

  async function montar(s: Sesion | null) {
    const vista = await render(
      <ProveedorSincronizacion db={db} sesion={s} dependencias={dependencias}>
        <Estado />
      </ProveedorSincronizacion>,
    );
    return vista;
  }

  it('sin consentimiento: «desactivado» y ninguna llamada aunque se toque Enviar ahora', async () => {
    await registrarVisita(db, { entrada: '1', metodo: 'qr' }, deps);
    await montar(sesion);
    await esperarEstado('desactivado|1|0|0');
    await act(async () => fireEvent.press(screen.getByText('Enviar ahora')));
    expect(servidor.llamadas).toHaveLength(0);
  });

  it('al abrir envia lo pendiente; un evento nuevo se envia tras el debounce; vuelve a primer plano', async () => {
    await guardarConsentimiento(db, sesion.uuid_sesion, 'aceptado');
    await registrarVisita(db, { entrada: '1', metodo: 'qr' }, deps);
    await montar(await sesionActiva(db));
    await esperarEstado('al_dia|0|1|0');
    expect(screen.getByTestId('ultimo').props.children).toMatch(/^2026-/);

    // Evento nuevo: el contador sube de inmediato y el envio queda programado a ~2 s.
    await act(async () => {
      await registrarVisita(db, { entrada: '2', metodo: 'manual' }, deps);
    });
    await esperarEstado('enviando|1|1|0');
    expect(reloj.pendientes(2_000)).toHaveLength(1);
    await act(async () => reloj.ejecutar(2_000));
    await esperarEstado('al_dia|0|2|0');

    // Primer plano con red caida: estado sin conexion y reintento programado.
    await act(async () => {
      await registrarVisita(db, { entrada: '3', metodo: 'qr' }, deps);
    });
    servidor.forzar('red');
    const antes = servidor.llamadasA('eventos').length;
    await act(async () => alCambiarAppState?.('active'));
    await esperarEstado('sin_conexion|3|2|0'); // visita EST-03 + INS-01 + INS-02
    expect(servidor.llamadasA('eventos').length).toBeGreaterThan(antes);
    expect(reloj.pendientes(5_000)).toHaveLength(1);

    // «Enviar ahora» no espera los 5 s.
    await act(async () => fireEvent.press(screen.getByText('Enviar ahora')));
    await esperarEstado('al_dia|0|5|0');
  });

  it('aceptar el consentimiento (cambio de sesion) dispara el envio', async () => {
    await registrarVisita(db, { entrada: '1', metodo: 'qr' }, deps);
    const vista = await montar(sesion);
    await esperarEstado('desactivado|1|0|0');
    await guardarConsentimiento(db, sesion.uuid_sesion, 'aceptado');
    const actualizada = await sesionActiva(db);
    await vista.rerender(
      <ProveedorSincronizacion db={db} sesion={actualizada} dependencias={dependencias}>
        <Estado />
      </ProveedorSincronizacion>,
    );
    await esperarEstado('al_dia|0|1|0');
    expect(servidor.llamadasA('sesiones')).toHaveLength(1);
  });

  it('publica un fallo persistido al montar y permite descartarlo por cota desde useAvisoBorrado', async () => {
    await marcarSesionRegistrada(db, sesion.uuid_sesion, deps.ahora());
    await borrarVisitaLocal(db, sesion.uuid_sesion);
    await db.ejecutar("UPDATE borrado_pendiente SET fase = 'limpiar'");
    await db.ejecutar("INSERT INTO aviso_borrado (resultado) VALUES ('fallido')");
    await db.ejecutar('DELETE FROM borrado_pendiente');

    function LectorAviso() {
      const { aviso, descartar } = useAvisoBorrado();
      return (
        <>
          <Text testID="aviso-resumen">
            {`${aviso.pendientes}|${aviso.confirmados}|${aviso.fallidos}|${aviso.hastaIdFallido ?? 'nulo'}`}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              void descartar({
                hastaIdConfirmado: aviso.hastaIdConfirmado,
                hastaIdFallido: aviso.hastaIdFallido,
              })
            }
          >
            <Text>Descartar aviso</Text>
          </Pressable>
        </>
      );
    }

    await render(
      <ProveedorSincronizacion db={db} sesion={null} dependencias={dependencias}>
        <LectorAviso />
      </ProveedorSincronizacion>,
    );
    await esperarEstado('0|0|1|1');

    // Llega un fallo nuevo antes de descartar el primero: debe sobrevivir al descarte por cota.
    await db.ejecutar("INSERT INTO aviso_borrado (resultado) VALUES ('fallido')");
    await act(async () => fireEvent.press(screen.getByText('Descartar aviso')));
    await esperarEstado('0|0|1|2');

    await act(async () => fireEvent.press(screen.getByText('Descartar aviso')));
    await esperarEstado('0|0|0|nulo');
  });

  it('useSincronizacion fuera del proveedor lanza un error claro', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(render(<Estado />)).rejects.toThrow(/dentro de ProveedorDatos/);
  });
});
