// Proveedor y hook del avatar: bandera, estado para la interfaz, respaldo automatico tras un avance y
// recuperacion que refresca la sesion. SQLite real y fetch falso.
import { act, render, screen, waitFor } from '@testing-library/react-native';
import { useEffect } from 'react';
import { Text } from 'react-native';

import { notificarAvanceRegistrado } from '@/datos/avisosAvance';
import type { BaseDatos } from '@/datos/baseDatos';
import { cargarContenido } from '@/datos/cargaContenido';
import type { Dependencias, RespuestaHttp } from '@/datos/dependencias';
import {
  crearBaseDePrueba,
  dependenciasDePrueba,
  leerContenidoReal,
  type BaseDePrueba,
} from '@/datos/pruebas/utilidades';
import { guardarAvatarLocal, leerAvatarLocal } from '@/datos/repoAvatar';
import { iniciarSesion, sesionActiva, type Sesion } from '@/datos/repoSesion';
import { crearAlmacenTokensMemoria } from '@/sincronizacion/token';

import { guardarCodigoAvatar } from './almacenCodigo';
import { reiniciarEstadoRespaldo, type DependenciasAvatar } from './clienteAvatar';
import { ProveedorAvatar } from './ProveedorAvatar';
import { useAvatar, VALOR_SIN_AVATAR, type ValorAvatar } from './useAvatar';

let ultimo: ValorAvatar | null = null;
function capturar(valor: ValorAvatar) {
  ultimo = valor;
}
function Estado() {
  const avatar = useAvatar();
  useEffect(() => capturar(avatar));
  const e = avatar.estado;
  return (
    <Text testID="estado">
      {e.tipo === 'con_avatar'
        ? `con_avatar|${e.apodo}|${e.respaldado_en ?? 'nunca'}${e.desplazado ? '|desplazado' : ''}`
        : e.tipo}
    </Text>
  );
}

describe('ProveedorAvatar + useAvatar', () => {
  let base: BaseDePrueba;
  let db: BaseDatos;
  let datos: Dependencias;
  let sesion: Sesion;
  let fetch: jest.Mock;
  let almacen: ReturnType<typeof crearAlmacenTokensMemoria>;
  let crearDependencias: jest.Mock<DependenciasAvatar, []>;

  beforeEach(async () => {
    base = await crearBaseDePrueba();
    db = base.db;
    datos = dependenciasDePrueba();
    await cargarContenido(db, leerContenidoReal(), datos);
    sesion = (await iniciarSesion(db, datos)).sesion;
    fetch = jest.fn(async (): Promise<RespuestaHttp> => ({ status: 204, json: async () => null }));
    almacen = crearAlmacenTokensMemoria();
    const deps: DependenciasAvatar = {
      fetch,
      almacen,
      urlBase: 'https://pasaporte.ejemplo',
      ahora: () => new Date().toISOString(),
      programar: (tarea, ms) => {
        const id = setTimeout(tarea, ms);
        return () => clearTimeout(id);
      },
      intervaloRespaldoMs: 0,
    };
    crearDependencias = jest.fn(() => deps);
    ultimo = null;
  });
  afterEach(async () => {
    reiniciarEstadoRespaldo(db);
    await base.limpiar();
  });

  async function conAvatar() {
    await db.transaccion((tx) =>
      guardarAvatarLocal(tx, {
        id_avatar: '7',
        uuid_sesion: sesion.uuid_sesion,
        apodo: 'Garza del Biobío 1234',
        icono: 'garza',
        creado_en: '2026-12-20T10:00:00.000Z',
        respaldado_en: null,
      }),
    );
    await guardarCodigoAvatar(almacen, '7', 'ABCD-EFGH-JKMN-PQRS');
  }

  function montar(
    activo: boolean,
    sesionActual: Sesion | null = sesion,
    refrescarSesion = jest.fn(),
  ) {
    return render(
      <ProveedorAvatar
        db={db}
        sesion={sesionActual}
        dependencias={datos}
        refrescarSesion={refrescarSesion}
        activo={activo}
        crearDependencias={crearDependencias}
      >
        <Estado />
      </ProveedorAvatar>,
    );
  }

  it('sin la bandera: valor neutro, nada se crea ni se llama', async () => {
    await conAvatar();
    await montar(false);
    expect(screen.getByTestId('estado').props.children).toBe('desactivado');
    expect(ultimo).toBe(VALOR_SIN_AVATAR);
    await act(async () => {
      notificarAvanceRegistrado();
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(crearDependencias).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('fuera del proveedor el hook devuelve el valor neutro', async () => {
    await render(<Estado />);
    expect(ultimo).toBe(VALOR_SIN_AVATAR);
  });

  it('con la bandera: muestra el avatar, respalda al abrir y tras cada avance', async () => {
    await conAvatar();
    await montar(true);
    await waitFor(() =>
      expect(screen.getByTestId('estado').props.children).toMatch(
        /^con_avatar\|Garza del Biobío 1234\|20/,
      ),
    );
    expect(fetch).toHaveBeenCalledTimes(1);
    await act(async () => {
      notificarAvanceRegistrado();
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls[1][1].method).toBe('PUT');
    expect(await ultimo!.leerCodigo()).toBe('ABCD-EFGH-JKMN-PQRS');
  });

  it('sin avatar: estado sin_avatar y ninguna llamada a la red', async () => {
    await montar(true);
    await waitFor(() => expect(screen.getByTestId('estado').props.children).toBe('sin_avatar'));
    await act(async () => {
      notificarAvanceRegistrado();
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('importar desde Bienvenida crea la sesion y la refresca', async () => {
    await db.ejecutar('UPDATE sesion SET cerrada_en = ?', ['2026-12-20T11:00:00.000Z']);
    const refrescarSesion = jest.fn(async () => sesionActiva(db));
    await montar(true, null, refrescarSesion);
    await waitFor(() => expect(screen.getByTestId('estado').props.children).toBe('sin_avatar'));
    fetch.mockResolvedValueOnce({
      status: 200,
      json: async () => ({
        id_avatar: 9,
        apodo: 'Yeco del Biobío 5555',
        icono: 'yeco',
        respaldo: null,
        version_respaldo: 3,
      }),
    });
    let resultado: unknown;
    await act(async () => {
      const recuperado = await ultimo!.recuperar('abcd efgh jkmn pqrs');
      if (recuperado.tipo !== 'ok') throw new Error('no recuperado');
      resultado = await ultimo!.importar(recuperado.avatar);
    });
    expect(resultado).toMatchObject({ tipo: 'ok', omitidos: 0 });
    expect(refrescarSesion).toHaveBeenCalled();
    expect(await sesionActiva(db)).not.toBeNull();
    // Toma el control al tiro: un PUT forzado con la version recibida como version_base.
    await waitFor(() => expect(fetch.mock.calls.some((c) => c[1].method === 'PUT')).toBe(true));
    const put = fetch.mock.calls.find((c) => c[1].method === 'PUT');
    expect(JSON.parse(put[1].body).version_base).toBe(3);
  });

  it('importar sin red: el respaldo queda pendiente y lo sube el reintento', async () => {
    await db.ejecutar('UPDATE sesion SET cerrada_en = ?', ['2026-12-20T11:00:00.000Z']);
    let sesionActual: Sesion | null = null;
    const refrescarSesion = jest.fn(async () => {
      sesionActual = await sesionActiva(db);
      return sesionActual;
    });
    const arbol = (actual: Sesion | null) => (
      <ProveedorAvatar
        db={db}
        sesion={actual}
        dependencias={datos}
        refrescarSesion={refrescarSesion}
        activo
        crearDependencias={crearDependencias}
        intervaloReintentoMs={40}
      >
        <Estado />
      </ProveedorAvatar>
    );
    const { rerender } = await render(arbol(null));
    await waitFor(() => expect(screen.getByTestId('estado').props.children).toBe('sin_avatar'));
    fetch.mockResolvedValueOnce({
      status: 200,
      json: async () => ({
        id_avatar: 9,
        apodo: 'Yeco del Biobío 5555',
        icono: 'yeco',
        respaldo: null,
        version_respaldo: 3,
      }),
    });
    await act(async () => {
      const recuperado = await ultimo!.recuperar('abcd efgh jkmn pqrs');
      if (recuperado.tipo !== 'ok') throw new Error('no recuperado');
      fetch.mockRejectedValue(new Error('sin red'));
      await ultimo!.importar(recuperado.avatar);
    });
    expect(sesionActual).not.toBeNull();
    // En la app, ProveedorDatos entrega la sesion refrescada al proveedor.
    await act(async () => {
      await rerender(arbol(sesionActual));
    });
    await waitFor(() => expect(fetch.mock.calls.some((c) => c[1].method === 'PUT')).toBe(true));
    // Vuelve la red: el reintento cada minuto (40 ms aqui) sube el respaldo con version_base 3.
    fetch.mockReset();
    fetch.mockResolvedValue({
      status: 200,
      json: async () => ({ version_respaldo: 4, actualizado_en: '2026-12-20T12:00:00Z' }),
    });
    await waitFor(() => expect(fetch).toHaveBeenCalled(), { timeout: 2000 });
    expect(JSON.parse(fetch.mock.calls[0][1].body).version_base).toBe(3);
    await waitFor(async () => expect((await leerAvatarLocal(db))?.version_respaldo).toBe(4));
  });

  it('desplazado (409): lo expone en el estado y deja de respaldar (avance, reintento y «Respaldar ahora»)', async () => {
    await conAvatar();
    fetch.mockResolvedValue({
      status: 409,
      json: async () => ({
        detalle: 'desactualizado',
        errores: null,
        codigo: 'respaldo_desactualizado',
        version_actual: 5,
      }),
    });
    render(
      <ProveedorAvatar
        db={db}
        sesion={sesion}
        dependencias={datos}
        refrescarSesion={jest.fn()}
        activo
        crearDependencias={crearDependencias}
        intervaloReintentoMs={40}
      >
        <Estado />
      </ProveedorAvatar>,
    );
    await waitFor(() =>
      expect(screen.getByTestId('estado').props.children).toMatch(/\|desplazado$/),
    );
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(ultimo!.estado).toMatchObject({ tipo: 'con_avatar', desplazado: true });
    await act(async () => {
      notificarAvanceRegistrado();
      await new Promise((r) => setTimeout(r, 200));
    });
    let resultado: unknown;
    await act(async () => {
      resultado = await ultimo!.respaldarAhora();
    });
    expect(resultado).toEqual({ tipo: 'desplazado' });
    expect(fetch).toHaveBeenCalledTimes(1);
    // olvidarEnEsteTelefono sigue funcionando y deja el estado sin avatar.
    await act(async () => {
      await ultimo!.olvidarEnEsteTelefono();
    });
    expect(screen.getByTestId('estado').props.children).toBe('sin_avatar');
    expect(await leerAvatarLocal(db)).toBeNull();
  });

  it('autoguardado: al crear el avatar respalda al tiro, sin esperar otra acción', async () => {
    await montar(true);
    await waitFor(() => expect(screen.getByTestId('estado').props.children).toBe('sin_avatar'));
    fetch.mockResolvedValueOnce({
      status: 201,
      json: async () => ({
        id_avatar: 7,
        apodo: 'Huala del Biobío 4821',
        icono: 'huala',
        codigo: 'ABCD-EFGH-JKMN-PQRS',
      }),
    });
    await act(async () => {
      await ultimo!.crear('huala', 'Huala del Biobío 4821');
    });
    await waitFor(() => expect(fetch.mock.calls.some((c) => c[1].method === 'PUT')).toBe(true));
    await waitFor(() =>
      expect(screen.getByTestId('estado').props.children).toMatch(/^con_avatar\|Huala.*\|20/),
    );
  });

  it('autoguardado: si no había red, reintenta solo hasta subir el avance', async () => {
    await conAvatar();
    fetch.mockRejectedValue(new Error('sin red'));
    render(
      <ProveedorAvatar
        db={db}
        sesion={sesion}
        dependencias={datos}
        refrescarSesion={jest.fn()}
        activo
        crearDependencias={crearDependencias}
        intervaloReintentoMs={40}
      >
        <Estado />
      </ProveedorAvatar>,
    );
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    expect(screen.getByTestId('estado').props.children).toMatch(/\|nunca$/);
    // Vuelve la red: el reintento periódico sube el avance sin que nadie toque nada.
    fetch.mockReset();
    fetch.mockResolvedValue({ status: 204, json: async () => null });
    await waitFor(
      () => expect(screen.getByTestId('estado').props.children).toMatch(/^con_avatar\|.*\|20/),
      { timeout: 2000 },
    );
    const llamadas = fetch.mock.calls.length;
    // Ya sin pendiente, no vuelve a llamar a la red.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 200));
    });
    expect(fetch.mock.calls.length).toBe(llamadas);
  });
});
