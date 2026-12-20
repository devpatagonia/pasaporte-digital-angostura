// Cliente del avatar con SQLite real (contenido 105) y fetch simulado.
import type { BaseDatos } from '@/datos/baseDatos';
import { cargarContenido } from '@/datos/cargaContenido';
import type { Dependencias, RespuestaHttp } from '@/datos/dependencias';
import {
  crearBaseDePrueba,
  dependenciasDePrueba,
  leerContenidoReal,
  superarRonda,
  type BaseDePrueba,
} from '@/datos/pruebas/utilidades';
import { leerAvatarLocal } from '@/datos/repoAvatar';
import { iniciarSesion, sesionActiva, type Sesion } from '@/datos/repoSesion';
import { registrarVisita } from '@/datos/repoVisitas';
import { exportarRespaldo } from '@/datos/respaldoAvatar';
import { crearAlmacenTokensMemoria } from '@/sincronizacion/token';

import { CLAVE_CODIGO_AVATAR, guardarCodigoAvatar, leerCodigoGuardado } from './almacenCodigo';
import {
  avatarActivo,
  borrarAvatar,
  crearAvatar,
  crearRespaldoAutomatico,
  importarAvatarRecuperado,
  leerCodigoDeSesion,
  leerEstadoAvatar,
  olvidarAvatarLocal,
  recuperar,
  reiniciarEstadoRespaldo,
  respaldarAvatarSiCorresponde,
  type DependenciasAvatar,
} from './clienteAvatar';

const CODIGO = 'ABCD-EFGH-JKMN-PQRS';
const URL = 'https://pasaporte.ejemplo';

function respuesta(
  status: number,
  cuerpo: unknown = null,
  cabeceras: Record<string, string> = {},
): RespuestaHttp {
  return {
    status,
    json: async () => {
      if (cuerpo === undefined) throw new Error('sin cuerpo');
      return cuerpo;
    },
    headers: { get: (nombre) => cabeceras[nombre] ?? null },
  };
}

describe('clienteAvatar', () => {
  let base: BaseDePrueba;
  let db: BaseDatos;
  let datos: Dependencias;
  let sesion: Sesion;
  let reloj: number;
  let fetch: jest.Mock;
  let programar: jest.Mock;
  let almacen: ReturnType<typeof crearAlmacenTokensMemoria>;
  let deps: DependenciasAvatar;

  beforeEach(async () => {
    base = await crearBaseDePrueba();
    db = base.db;
    datos = dependenciasDePrueba();
    await cargarContenido(db, leerContenidoReal(), datos);
    sesion = (await iniciarSesion(db, datos)).sesion;
    reloj = Date.parse('2026-12-20T10:00:00.000Z');
    fetch = jest.fn();
    programar = jest.fn(() => () => undefined);
    almacen = crearAlmacenTokensMemoria();
    deps = {
      fetch,
      almacen,
      urlBase: URL,
      ahora: () => new Date(reloj).toISOString(),
      programar,
    };
  });
  afterEach(async () => {
    reiniciarEstadoRespaldo(db);
    await base.limpiar();
  });

  const contar = async (tabla: string) =>
    (await db.primero<{ n: number }>(`SELECT COUNT(*) AS n FROM ${tabla}`))?.n ?? 0;

  /** Crea el avatar respondiendo 201. */
  async function conAvatar(): Promise<void> {
    fetch.mockResolvedValueOnce(
      respuesta(201, {
        id_avatar: 7,
        apodo: 'Huala del Biobío 4821',
        icono: 'huala',
        codigo: CODIGO,
      }),
    );
    expect(
      await crearAvatar(db, { icono: 'huala', apodo: 'Huala del Biobío 4821' }, deps),
    ).toMatchObject({
      tipo: 'ok',
    });
    fetch.mockReset();
  }

  it('avatarActivo solo con EXPO_PUBLIC_AVATAR_ACTIVO = 1', () => {
    expect(avatarActivo('1')).toBe(true);
    expect(avatarActivo(' 1 ')).toBe(true);
    for (const valor of [undefined, '', '0', 'true', 'si']) expect(avatarActivo(valor)).toBe(false);
  });

  describe('crearAvatar', () => {
    it('POST sin Authorization; guarda la fila y el codigo SOLO en SecureStore', async () => {
      fetch.mockResolvedValueOnce(
        respuesta(201, {
          id_avatar: 7,
          apodo: 'Huala del Biobío 4821',
          icono: 'huala',
          codigo: 'abcd efgh jkmn pqrs',
        }),
      );
      const resultado = await crearAvatar(
        db,
        { icono: 'huala', apodo: 'Huala del Biobío 4821' },
        deps,
      );
      expect(resultado).toMatchObject({
        tipo: 'ok',
        codigo: CODIGO,
        avatar: { id_avatar: '7', icono: 'huala' },
      });
      const [url, opciones] = fetch.mock.calls[0];
      expect(url).toBe(`${URL}/api/v1/avatares`);
      expect(opciones.method).toBe('POST');
      expect(opciones.headers.Authorization).toBeUndefined();
      expect(JSON.parse(opciones.body)).toEqual({ icono: 'huala', apodo: 'Huala del Biobío 4821' });
      expect(await leerAvatarLocal(db)).toMatchObject({
        id_avatar: '7',
        uuid_sesion: sesion.uuid_sesion,
        apodo: 'Huala del Biobío 4821',
        respaldado_en: null,
      });
      expect(await leerCodigoGuardado(almacen)).toEqual({ id_avatar: '7', codigo: CODIGO });
      // El codigo no esta en ninguna tabla.
      const volcado = JSON.stringify(await db.consultar('SELECT * FROM avatar_local'));
      expect(volcado).not.toContain('ABCD');
      expect(await leerEstadoAvatar(db, sesion, deps)).toMatchObject({
        tipo: 'con_avatar',
        tieneCodigo: true,
      });
      expect(await leerCodigoDeSesion(db, sesion, deps)).toBe(CODIGO);
      // No crea eventos (independiente de la cola y de RN09).
      expect(await contar('evento')).toBe(0);
    });

    it('rechaza apodos de texto libre e iconos fuera de la lista sin llamar a la red', async () => {
      expect(await crearAvatar(db, { icono: 'huala', apodo: 'Juan Pérez' }, deps)).toEqual({
        tipo: 'error',
      });
      expect(
        await crearAvatar(db, { icono: 'pudu' as never, apodo: 'Pudú del Biobío 1234' }, deps),
      ).toEqual({ tipo: 'error' });
      expect(fetch).not.toHaveBeenCalled();
    });

    it('sin sesion, con avatar ya creado, sin URL, sin red, 429 y 500: no escribe nada', async () => {
      const entrada = { icono: 'garza' as const, apodo: 'Garza del Biobío 1000' };
      expect(await crearAvatar(db, entrada, { ...deps, urlBase: null })).toEqual({
        tipo: 'sin_conexion',
      });
      fetch.mockRejectedValueOnce(new TypeError('Network request failed'));
      expect(await crearAvatar(db, entrada, deps)).toEqual({ tipo: 'sin_conexion' });
      fetch.mockResolvedValueOnce(respuesta(429, null, { 'Retry-After': '60' }));
      expect(await crearAvatar(db, entrada, deps)).toEqual({ tipo: 'limite', esperaSegundos: 60 });
      fetch.mockResolvedValueOnce(respuesta(500));
      expect(await crearAvatar(db, entrada, deps)).toEqual({ tipo: 'error' });
      fetch.mockResolvedValueOnce(respuesta(201, { id_avatar: 7, codigo: 'corto' }));
      expect(await crearAvatar(db, entrada, deps)).toEqual({ tipo: 'error' });
      expect(await contar('avatar_local')).toBe(0);
      expect(almacen.claves()).toEqual([]);

      await conAvatar();
      expect(await crearAvatar(db, entrada, deps)).toEqual({ tipo: 'ya_tiene_avatar' });
      await db.ejecutar('UPDATE sesion SET cerrada_en = ?', ['2026-12-20T11:00:00.000Z']);
      expect(await crearAvatar(db, entrada, deps)).toEqual({ tipo: 'sin_sesion' });
      expect(fetch).not.toHaveBeenCalled();
    });

    it('tiempo agotado = sin_conexion', async () => {
      fetch.mockImplementationOnce(() => new Promise(() => undefined));
      const promesa = crearAvatar(db, { icono: 'yeco', apodo: 'Yeco del Biobío 2000' }, deps);
      await new Promise((r) => setImmediate(r));
      const [tarea, ms] = programar.mock.calls[0];
      expect(ms).toBe(15_000);
      tarea();
      expect(await promesa).toEqual({ tipo: 'sin_conexion' });
    });

    it('si falla SQLite tras responder el servidor, no queda el codigo', async () => {
      fetch.mockResolvedValueOnce(
        respuesta(201, {
          id_avatar: 7,
          apodo: 'Huala del Biobío 4821',
          icono: 'huala',
          codigo: CODIGO,
        }),
      );
      base.fallo.patron = /INSERT INTO avatar_local/;
      expect(
        await crearAvatar(db, { icono: 'huala', apodo: 'Huala del Biobío 4821' }, deps),
      ).toEqual({
        tipo: 'error',
      });
      base.fallo.patron = null;
      expect(await contar('avatar_local')).toBe(0);
      expect(almacen.claves()).toEqual([]);
    });
  });

  describe('respaldo', () => {
    it('PUT con Bearer y {version_contenido, respaldo}; anota respaldado_en', async () => {
      await conAvatar();
      await registrarVisita(db, { entrada: 'EST-01', metodo: 'qr' }, datos);
      fetch.mockResolvedValueOnce(respuesta(204, undefined));
      const resultado = await respaldarAvatarSiCorresponde(db, sesion, deps);
      expect(resultado).toEqual({ tipo: 'ok', respaldado_en: '2026-12-20T10:00:00.000Z' });
      const [url, opciones] = fetch.mock.calls[0];
      expect(url).toBe(`${URL}/api/v1/avatares/respaldo`);
      expect(opciones.method).toBe('PUT');
      expect(opciones.headers.Authorization).toBe(`Bearer ${CODIGO}`);
      const cuerpo = JSON.parse(opciones.body);
      expect(cuerpo.version_contenido).toBe(105);
      expect(cuerpo.respaldo).toMatchObject({
        formato: 1,
        visitas: [{ codigo_estacion: 'EST-01' }],
      });
      expect(opciones.body).not.toContain(sesion.uuid_sesion);
      expect((await leerAvatarLocal(db))?.respaldado_en).toBe('2026-12-20T10:00:00.000Z');
    });

    it('401 codigo_invalido, 413 demasiado_grande, 429 limite; ningun resultado contiene el codigo', async () => {
      await conAvatar();
      const resultados = [];
      for (const [estado, esperado] of [
        [401, { tipo: 'codigo_invalido' }],
        [413, { tipo: 'demasiado_grande' }],
        [429, { tipo: 'limite', esperaSegundos: null }],
        [500, { tipo: 'error' }],
      ] as const) {
        fetch.mockResolvedValueOnce(respuesta(estado));
        const r = await respaldarAvatarSiCorresponde(db, sesion, deps, { forzar: true });
        expect(r).toEqual(esperado);
        resultados.push(r);
      }
      expect(JSON.stringify(resultados)).not.toContain('ABCD');
      expect((await leerAvatarLocal(db))?.respaldado_en).toBeNull();
    });

    it('un respaldo de mas de 256 KB no se envia', async () => {
      await conAvatar();
      await registrarVisita(db, { entrada: 'EST-01', metodo: 'qr' }, datos);
      await db.transaccion(async (tx) => {
        for (let i = 0; i < 1600; i += 1) {
          await tx.ejecutar(
            `INSERT INTO ronda_quiz (id, uuid_sesion, id_estacion, modo, cantidad, aciertos, errores,
                                     gotas_restantes, plumas, superada, mejor_racha, ocurrido_en)
             SELECT ?, ?, id_estacion, 'guardaparques', 20, 10, 10, 0, 0, 0, 3, '2026-12-20T10:00:00.000Z'
               FROM estacion WHERE codigo = 'EST-01'`,
            [`r-${i}`, sesion.uuid_sesion],
          );
        }
      });
      expect(await respaldarAvatarSiCorresponde(db, sesion, deps)).toEqual({
        tipo: 'demasiado_grande',
      });
      expect(fetch).not.toHaveBeenCalled();
    });

    it('sin avatar, avatar de otra sesion o sin codigo: nada que respaldar y sin red', async () => {
      expect(await respaldarAvatarSiCorresponde(db, sesion, deps)).toEqual({ tipo: 'sin_avatar' });
      expect(await respaldarAvatarSiCorresponde(db, null, deps)).toEqual({ tipo: 'sin_avatar' });
      await conAvatar();
      const otra = {
        uuid_sesion: '3b241101-e2bb-4255-8caf-4136c566a962',
        id_version: sesion.id_version,
      };
      expect(await respaldarAvatarSiCorresponde(db, otra, deps)).toEqual({ tipo: 'sin_avatar' });
      await almacen.borrar(CLAVE_CODIGO_AVATAR);
      expect(await respaldarAvatarSiCorresponde(db, sesion, deps, { forzar: true })).toEqual({
        tipo: 'sin_avatar',
      });
      expect(fetch).not.toHaveBeenCalled();
    });

    it('candado: dos llamadas simultaneas hacen un solo envio y reciben el mismo resultado', async () => {
      await conAvatar();
      let responder: (r: RespuestaHttp) => void = () => undefined;
      fetch.mockImplementationOnce(() => new Promise((r) => (responder = r)));
      const a = respaldarAvatarSiCorresponde(db, sesion, deps);
      const b = respaldarAvatarSiCorresponde(db, sesion, deps, { forzar: true });
      expect(b).toBe(a);
      await new Promise((r) => setImmediate(r));
      responder(respuesta(204));
      expect(await a).toEqual(await b);
      expect(fetch).toHaveBeenCalledTimes(1);
    });

    it('como maximo uno cada 30 s salvo forzar; un reloj que retrocede no frena', async () => {
      await conAvatar();
      fetch.mockResolvedValue(respuesta(204));
      expect(await respaldarAvatarSiCorresponde(db, sesion, deps)).toMatchObject({ tipo: 'ok' });
      reloj += 10_000;
      expect(await respaldarAvatarSiCorresponde(db, sesion, deps)).toEqual({
        tipo: 'frenado',
        esperaMs: 20_000,
      });
      expect(await respaldarAvatarSiCorresponde(db, sesion, deps, { forzar: true })).toMatchObject({
        tipo: 'ok',
      });
      reloj += 30_000;
      expect(await respaldarAvatarSiCorresponde(db, sesion, deps)).toMatchObject({ tipo: 'ok' });
      reloj -= 3_600_000;
      expect(await respaldarAvatarSiCorresponde(db, sesion, deps)).toMatchObject({ tipo: 'ok' });
      expect(fetch).toHaveBeenCalledTimes(4);
    });

    it('sin red responde sin_conexion y no anota respaldo', async () => {
      await conAvatar();
      fetch.mockRejectedValueOnce(new TypeError('Network request failed'));
      expect(await respaldarAvatarSiCorresponde(db, sesion, deps)).toEqual({
        tipo: 'sin_conexion',
      });
      expect((await leerAvatarLocal(db))?.respaldado_en).toBeNull();
    });

    it('automatico: un aviso dentro del intervalo programa un solo intento al vencerlo', async () => {
      await conAvatar();
      fetch.mockResolvedValue(respuesta(204));
      const terminados: string[] = [];
      const auto = crearRespaldoAutomatico(
        db,
        () => sesion,
        deps,
        (r) => terminados.push(r.tipo),
      );
      auto.avisar();
      await new Promise((r) => setTimeout(r, 50));
      reloj += 5_000;
      auto.avisar();
      auto.avisar();
      await new Promise((r) => setTimeout(r, 50));
      expect(fetch).toHaveBeenCalledTimes(1);
      const programados = programar.mock.calls.filter(([, ms]) => ms === 25_000);
      expect(programados).toHaveLength(1);
      reloj += 25_000;
      programados[0][0]();
      await new Promise((r) => setTimeout(r, 50));
      expect(fetch).toHaveBeenCalledTimes(2);
      expect(terminados).toEqual(['ok', 'frenado', 'frenado', 'ok']);
      auto.detener();
    });
  });

  describe('control de version del respaldo (409 respaldo_desactualizado)', () => {
    const cuerpoDe = (indice: number) => JSON.parse(fetch.mock.calls[indice][1].body);
    const ok200 = (version: unknown) =>
      respuesta(200, { version_respaldo: version, actualizado_en: '2026-12-20T10:00:00Z' });

    it('crear guarda version 0; cada 200 guarda la version y la manda como version_base', async () => {
      await conAvatar();
      expect(await leerAvatarLocal(db)).toMatchObject({ version_respaldo: 0, desplazado: false });
      fetch.mockResolvedValueOnce(ok200(1)).mockResolvedValueOnce(ok200(2));
      expect(await respaldarAvatarSiCorresponde(db, sesion, deps)).toMatchObject({ tipo: 'ok' });
      expect(cuerpoDe(0).version_base).toBe(0);
      expect((await leerAvatarLocal(db))?.version_respaldo).toBe(1);
      expect(await respaldarAvatarSiCorresponde(db, sesion, deps, { forzar: true })).toMatchObject({
        tipo: 'ok',
      });
      expect(cuerpoDe(1).version_base).toBe(1);
      expect((await leerAvatarLocal(db))?.version_respaldo).toBe(2);
    });

    it('compatibilidad: 204 (servidor antiguo) y 200 sin version valida = ok sin cambiar la version', async () => {
      await conAvatar();
      fetch
        .mockResolvedValueOnce(ok200(3))
        .mockResolvedValueOnce(respuesta(204, undefined))
        .mockResolvedValueOnce(ok200('x'))
        .mockResolvedValueOnce(respuesta(200, undefined));
      expect(await respaldarAvatarSiCorresponde(db, sesion, deps)).toMatchObject({ tipo: 'ok' });
      for (let i = 1; i <= 3; i += 1) {
        reloj += 1_000;
        expect(await respaldarAvatarSiCorresponde(db, sesion, deps, { forzar: true })).toEqual({
          tipo: 'ok',
          respaldado_en: new Date(reloj).toISOString(),
        });
        expect(cuerpoDe(i).version_base).toBe(3);
      }
      expect(await leerAvatarLocal(db)).toMatchObject({
        version_respaldo: 3,
        respaldado_en: new Date(reloj).toISOString(),
      });
    });

    it('409: marca desplazado, no escribe respaldo y deja de llamar a la red (forzar y automatico)', async () => {
      await conAvatar();
      fetch.mockResolvedValueOnce(
        respuesta(409, {
          detalle: 'El respaldo cambio en otro telefono',
          errores: null,
          codigo: 'respaldo_desactualizado',
          version_actual: 2,
        }),
      );
      expect(await respaldarAvatarSiCorresponde(db, sesion, deps)).toEqual({ tipo: 'desplazado' });
      expect(await leerAvatarLocal(db)).toMatchObject({
        desplazado: true,
        version_respaldo: 0,
        respaldado_en: null,
      });
      expect(await leerEstadoAvatar(db, sesion, deps)).toMatchObject({
        tipo: 'con_avatar',
        avatar: { desplazado: true },
      });
      expect(fetch).toHaveBeenCalledTimes(1);

      // Ni «Respaldar ahora» (forzar), ni dentro ni fuera del intervalo, ni el automatico tras un avance.
      reloj += 120_000;
      expect(await respaldarAvatarSiCorresponde(db, sesion, deps, { forzar: true })).toEqual({
        tipo: 'desplazado',
      });
      expect(await respaldarAvatarSiCorresponde(db, sesion, deps)).toEqual({ tipo: 'desplazado' });
      const terminados: string[] = [];
      const auto = crearRespaldoAutomatico(
        db,
        () => sesion,
        deps,
        (r) => terminados.push(r.tipo),
      );
      await registrarVisita(db, { entrada: 'EST-01', metodo: 'qr' }, datos);
      auto.avisar();
      await new Promise((r) => setTimeout(r, 50));
      auto.detener();
      expect(terminados).toEqual(['desplazado']);
      expect(programar.mock.calls.filter(([, ms]) => ms !== 15_000)).toHaveLength(0);
      expect(fetch).toHaveBeenCalledTimes(1);

      // Olvidarlo en este telefono limpia la fila y el codigo.
      await olvidarAvatarLocal(db, deps);
      expect(await contar('avatar_local')).toBe(0);
      expect(almacen.claves()).toEqual([]);
    });

    it('un 409 con otro codigo es error y no desplaza', async () => {
      await conAvatar();
      fetch.mockResolvedValueOnce(respuesta(409, { codigo: 'otra_cosa' }));
      expect(await respaldarAvatarSiCorresponde(db, sesion, deps)).toEqual({ tipo: 'error' });
      expect((await leerAvatarLocal(db))?.desplazado).toBe(false);
    });

    it('recuperar sin version_respaldo (servidor antiguo): el primer PUT va sin version_base', async () => {
      await db.ejecutar('UPDATE sesion SET cerrada_en = ?', ['2026-12-20T11:00:00.000Z']);
      fetch.mockResolvedValueOnce(
        respuesta(200, {
          id_avatar: 9,
          apodo: 'Yeco del Biobío 1111',
          icono: 'yeco',
          respaldo: null,
        }),
      );
      const recuperado = await recuperar(CODIGO, deps);
      if (recuperado.tipo !== 'ok') throw new Error('no recuperado');
      expect(recuperado.avatar.version_respaldo).toBeNull();
      const importado = await importarAvatarRecuperado(db, recuperado.avatar, deps, datos);
      if (importado.tipo !== 'ok') throw new Error('no importado');
      expect((await leerAvatarLocal(db))?.version_respaldo).toBeNull();
      fetch.mockResolvedValueOnce(ok200(6));
      expect(
        await respaldarAvatarSiCorresponde(db, importado.sesion, deps, { forzar: true }),
      ).toMatchObject({ tipo: 'ok' });
      expect(cuerpoDe(1)).not.toHaveProperty('version_base');
      expect((await leerAvatarLocal(db))?.version_respaldo).toBe(6);
    });
  });

  describe('recuperar e importar', () => {
    it('codigo mal escrito: codigo_invalido sin llamar a la red', async () => {
      expect(await recuperar('ABCD-EFGH-0000', deps)).toEqual({ tipo: 'codigo_invalido' });
      expect(fetch).not.toHaveBeenCalled();
    });

    it('404, 429 con Retry-After, 422, sin red y respaldo corrupto', async () => {
      fetch.mockResolvedValueOnce(respuesta(404));
      expect(await recuperar(CODIGO, deps)).toEqual({ tipo: 'no_encontrado' });
      fetch.mockResolvedValueOnce(respuesta(429, null, { 'Retry-After': '30' }));
      expect(await recuperar(CODIGO, deps)).toEqual({ tipo: 'limite', esperaSegundos: 30 });
      fetch.mockResolvedValueOnce(respuesta(422));
      expect(await recuperar(CODIGO, deps)).toEqual({ tipo: 'codigo_invalido' });
      fetch.mockRejectedValueOnce(new TypeError('Network request failed'));
      expect(await recuperar(CODIGO, deps)).toEqual({ tipo: 'sin_conexion' });
      fetch.mockResolvedValueOnce(
        respuesta(200, {
          id_avatar: 7,
          apodo: 'Huala del Biobío 4821',
          icono: 'huala',
          respaldo: { formato: 9 },
        }),
      );
      expect(await recuperar(CODIGO, deps)).toEqual({ tipo: 'error' });
      expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ codigo: CODIGO });
    });

    it('de un telefono a otro: el avance, el avatar y el codigo llegan; sin eventos', async () => {
      // Telefono original.
      await conAvatar();
      for (const codigo of ['EST-01', 'EST-02', 'EST-03']) {
        await registrarVisita(db, { entrada: codigo, metodo: 'qr' }, datos);
      }
      await superarRonda(db, 'EST-01', datos, { plumas: 3 });
      const respaldo = await exportarRespaldo(db, sesion);

      // Telefono nuevo, en Bienvenida (sin sesion).
      const nuevo = await crearBaseDePrueba();
      try {
        await cargarContenido(nuevo.db, leerContenidoReal(), datos);
        const almacenNuevo = crearAlmacenTokensMemoria();
        const depsNuevo = { ...deps, almacen: almacenNuevo };
        fetch.mockResolvedValueOnce(
          respuesta(200, {
            id_avatar: 7,
            apodo: 'Huala del Biobío 4821',
            icono: 'huala',
            version_contenido: 105,
            respaldo,
            actualizado_en: '2026-12-20T09:59:00.000Z',
            version_respaldo: 5,
          }),
        );
        const recuperado = await recuperar('abcd-efgh-jkmn-pqrs', depsNuevo);
        expect(recuperado).toMatchObject({
          tipo: 'ok',
          avatar: {
            apodo: 'Huala del Biobío 4821',
            descripcion: { estacionesVisitadas: 3, estacionesSuperadas: 1, plumas: 3 },
          },
        });
        if (recuperado.tipo !== 'ok') throw new Error('no recuperado');
        expect(almacenNuevo.claves()).toEqual([]); // recuperar no escribe nada

        const importado = await importarAvatarRecuperado(
          nuevo.db,
          recuperado.avatar,
          depsNuevo,
          datos,
        );
        expect(importado).toMatchObject({
          tipo: 'ok',
          importados: { visitas: 3, rondas: 1 },
          omitidos: 0,
        });
        const sesionNueva = await sesionActiva(nuevo.db);
        expect(await leerEstadoAvatar(nuevo.db, sesionNueva, depsNuevo)).toMatchObject({
          tipo: 'con_avatar',
          tieneCodigo: true,
          avatar: {
            id_avatar: '7',
            respaldado_en: '2026-12-20T09:59:00.000Z',
            version_respaldo: 5,
            desplazado: false,
          },
        });
        expect(await nuevo.db.primero('SELECT COUNT(*) AS n FROM evento')).toEqual({ n: 0 });

        // El telefono nuevo respalda con la version recibida y pasa a la 6.
        fetch.mockResolvedValueOnce(
          respuesta(200, { version_respaldo: 6, actualizado_en: '2026-12-20T10:00:00Z' }),
        );
        expect(
          await respaldarAvatarSiCorresponde(nuevo.db, sesionNueva, depsNuevo, { forzar: true }),
        ).toMatchObject({ tipo: 'ok' });
        expect(JSON.parse(fetch.mock.calls.at(-1)[1].body).version_base).toBe(5);
        expect((await leerAvatarLocal(nuevo.db))?.version_respaldo).toBe(6);
        reiniciarEstadoRespaldo(nuevo.db);

        // El telefono original, con la version 0, queda desplazado en su proximo intento.
        fetch.mockResolvedValueOnce(
          respuesta(409, { codigo: 'respaldo_desactualizado', version_actual: 6, errores: null }),
        );
        expect(await respaldarAvatarSiCorresponde(db, sesion, deps, { forzar: true })).toEqual({
          tipo: 'desplazado',
        });
        expect(JSON.parse(fetch.mock.calls.at(-1)[1].body).version_base).toBe(0);

        // Una segunda importacion (ya hay sesion) no escribe nada.
        expect(
          await importarAvatarRecuperado(nuevo.db, recuperado.avatar, depsNuevo, datos),
        ).toEqual({
          tipo: 'hay_sesion_activa',
        });
      } finally {
        await nuevo.limpiar();
      }
    });

    it('con una sesion activa no importa ni guarda el codigo', async () => {
      fetch.mockResolvedValueOnce(
        respuesta(200, {
          id_avatar: 9,
          apodo: 'Yeco del Biobío 1111',
          icono: 'yeco',
          respaldo: null,
        }),
      );
      const recuperado = await recuperar(CODIGO, deps);
      if (recuperado.tipo !== 'ok') throw new Error('no recuperado');
      expect(await importarAvatarRecuperado(db, recuperado.avatar, deps, datos)).toEqual({
        tipo: 'hay_sesion_activa',
      });
      expect(almacen.claves()).toEqual([]);
    });
  });

  describe('borrar', () => {
    it('sin conexion no borra nada y lo dice', async () => {
      await conAvatar();
      fetch.mockRejectedValueOnce(new TypeError('Network request failed'));
      expect(await borrarAvatar(db, deps)).toEqual({ tipo: 'sin_conexion' });
      expect(await borrarAvatar(db, { ...deps, urlBase: null })).toEqual({ tipo: 'sin_conexion' });
      expect(await contar('avatar_local')).toBe(1);
      expect(almacen.claves()).toEqual([CLAVE_CODIGO_AVATAR]);
    });

    it('204: borra en el servidor y luego lo local; el avance de la visita queda', async () => {
      await conAvatar();
      await registrarVisita(db, { entrada: 'EST-01', metodo: 'qr' }, datos);
      fetch.mockResolvedValueOnce(respuesta(204));
      expect(await borrarAvatar(db, deps)).toEqual({ tipo: 'ok' });
      const [url, opciones] = fetch.mock.calls[0];
      expect(url).toBe(`${URL}/api/v1/avatares`);
      expect(opciones.method).toBe('DELETE');
      expect(opciones.headers.Authorization).toBe(`Bearer ${CODIGO}`);
      expect(await contar('avatar_local')).toBe(0);
      expect(almacen.claves()).toEqual([]);
      expect(await contar('visita_estacion')).toBe(1);
    });

    it('401: el servidor ya no lo reconoce; conserva lo local hasta olvidarlo a mano', async () => {
      await conAvatar();
      fetch.mockResolvedValueOnce(respuesta(401));
      expect(await borrarAvatar(db, deps)).toEqual({ tipo: 'codigo_invalido' });
      expect(await contar('avatar_local')).toBe(1);
      await olvidarAvatarLocal(db, deps);
      expect(await contar('avatar_local')).toBe(0);
      expect(almacen.claves()).toEqual([]);
      expect(await borrarAvatar(db, deps)).toEqual({ tipo: 'sin_avatar' });
    });
  });

  it('leerEstadoAvatar limpia un codigo huerfano y no muestra el avatar de otra visita', async () => {
    await guardarCodigoAvatar(almacen, '99', CODIGO);
    expect(await leerEstadoAvatar(db, sesion, deps)).toEqual({ tipo: 'sin_avatar' });
    expect(almacen.claves()).toEqual([]);

    await conAvatar();
    // Otra visita en el mismo telefono (RN11): el avatar anterior no se muestra ni se respalda.
    await db.ejecutar('UPDATE sesion SET cerrada_en = ?', ['2026-12-20T11:00:00.000Z']);
    const otra = (await iniciarSesion(db, datos)).sesion;
    expect(await leerEstadoAvatar(db, otra, deps)).toEqual({ tipo: 'sin_avatar' });
    expect(await leerCodigoDeSesion(db, otra, deps)).toBeNull();
    // Un codigo de otro avatar no se confunde con el actual.
    await guardarCodigoAvatar(almacen, '8', 'ZZZZ-ZZZZ-ZZZZ-ZZZZ');
    expect(await leerEstadoAvatar(db, sesion, deps)).toMatchObject({
      tipo: 'con_avatar',
      tieneCodigo: false,
    });
  });
});
