// HU14 y HU20 olvidan el avatar del telefono (fila y codigo) sin tocar su respaldo en el servidor, y los
// avisos de avance tras visita, ronda y Gran Travesia (despues del COMMIT, sin romper la accion).
import type { BaseDatos } from '@/datos/baseDatos';
import { cargarContenido } from '@/datos/cargaContenido';
import type { Dependencias, DependenciasSincronizacion, RespuestaHttp } from '@/datos/dependencias';
import {
  crearBaseDePrueba,
  dependenciasDePrueba,
  leerContenidoReal,
  superarRonda,
  type BaseDePrueba,
} from '@/datos/pruebas/utilidades';
import { guardarAvatarLocal } from '@/datos/repoAvatar';
import { registrarGranTravesia } from '@/datos/repoGranTravesia';
import { registrarRonda } from '@/datos/repoRondas';
import { iniciarSesion, type Sesion } from '@/datos/repoSesion';
import { registrarVisita } from '@/datos/repoVisitas';
import { crearSincronizador } from '@/sincronizacion/sincronizador';
import { crearAlmacenTokensMemoria } from '@/sincronizacion/token';

import { CLAVE_CODIGO_AVATAR, guardarCodigoAvatar } from './almacenCodigo';

const CON_DESAFIO = ['EST-01', 'EST-02', 'EST-03', 'EST-04', 'EST-05', 'EST-06', 'EST-07'];

async function vaciarCola() {
  for (let i = 0; i < 20; i += 1) await new Promise((r) => setImmediate(r));
}

describe('HU14 y HU20 olvidan el avatar en este telefono', () => {
  let base: BaseDePrueba;
  let db: BaseDatos;
  let datos: Dependencias;
  let sesion: Sesion;
  let deps: DependenciasSincronizacion;
  let almacen: ReturnType<typeof crearAlmacenTokensMemoria>;
  let fetch: jest.Mock;

  beforeEach(async () => {
    base = await crearBaseDePrueba();
    db = base.db;
    datos = dependenciasDePrueba();
    await cargarContenido(db, leerContenidoReal(), datos);
    sesion = (await iniciarSesion(db, datos)).sesion;
    await registrarVisita(db, { entrada: 'EST-01', metodo: 'qr' }, datos);
    await db.transaccion((tx) =>
      guardarAvatarLocal(tx, {
        id_avatar: '7',
        uuid_sesion: sesion.uuid_sesion,
        apodo: 'Huala del Biobío 4821',
        icono: 'huala',
        creado_en: '2026-12-20T10:00:00.000Z',
        respaldado_en: null,
      }),
    );
    almacen = crearAlmacenTokensMemoria();
    await guardarCodigoAvatar(almacen, '7', 'ABCD-EFGH-JKMN-PQRS');
    fetch = jest.fn(async (): Promise<RespuestaHttp> => ({ status: 204, json: async () => null }));
    deps = {
      fetch,
      ahora: datos.ahora,
      almacenTokens: almacen,
      bytesAleatorios: (cantidad) => new Uint8Array(cantidad).fill(1),
      programar: jest.fn(() => () => undefined),
      plataforma: 'android',
      versionApp: '1.0.0',
      urlBase: 'https://pasaporte.ejemplo',
    };
  });
  afterEach(() => base.limpiar());

  const contar = async (tabla: string) =>
    (await db.primero<{ n: number }>(`SELECT COUNT(*) AS n FROM ${tabla}`))?.n ?? 0;

  it('«Borrar mis datos de este teléfono» borra avatar_local y el codigo; no llama a /avatares', async () => {
    const sincronizador = crearSincronizador(db, deps);
    try {
      expect(await sincronizador.borrarVisita(sesion.uuid_sesion)).toBe(true);
      await vaciarCola();
      expect(await contar('avatar_local')).toBe(0);
      expect(almacen.claves()).not.toContain(CLAVE_CODIGO_AVATAR);
      // Visita local sin consentimiento: ninguna llamada; en ningun caso se borra el respaldo de la nube.
      for (const [url] of fetch.mock.calls) expect(String(url)).not.toContain('/avatares');
    } finally {
      sincronizador.detener();
    }
  });

  it('HU14 tambien borra el avatar de una visita anterior ya cerrada', async () => {
    await db.ejecutar('UPDATE sesion SET cerrada_en = ?', ['2026-12-20T11:00:00.000Z']);
    const otra = (await iniciarSesion(db, datos)).sesion;
    const sincronizador = crearSincronizador(db, deps);
    try {
      expect(await sincronizador.borrarVisita(otra.uuid_sesion)).toBe(true);
      await vaciarCola();
      expect(await contar('avatar_local')).toBe(0);
      expect(almacen.claves()).not.toContain(CLAVE_CODIGO_AVATAR);
    } finally {
      sincronizador.detener();
    }
  });

  it('HU20 (reinicio del equipo) borra el avatar del grupo anterior', async () => {
    const sincronizador = crearSincronizador(db, deps);
    try {
      expect(await sincronizador.reiniciarDispositivo()).toBe(true);
      await vaciarCola();
      expect(await contar('avatar_local')).toBe(0);
      expect(almacen.claves()).not.toContain(CLAVE_CODIGO_AVATAR);
    } finally {
      sincronizador.detener();
    }
  });
});

describe('aviso de avance tras el COMMIT (respaldo automatico)', () => {
  let base: BaseDePrueba;
  let db: BaseDatos;
  let avisos: number;
  let deps: Dependencias;

  beforeEach(async () => {
    base = await crearBaseDePrueba();
    db = base.db;
    avisos = 0;
    deps = { ...dependenciasDePrueba(), alRegistrarAvance: () => (avisos += 1) };
    await cargarContenido(db, leerContenidoReal(), deps);
    await iniciarSesion(db, deps);
  });
  afterEach(() => base.limpiar());

  it('avisa tras visita, ronda (superada o no) y Gran Travesia; no tras revisitas ni invalidos', async () => {
    await registrarVisita(db, { entrada: 'EST-01', metodo: 'qr' }, deps);
    expect(avisos).toBe(1);
    await registrarVisita(db, { entrada: 'EST-01', metodo: 'qr' }, deps);
    await registrarVisita(db, { entrada: 'EST-99', metodo: 'qr' }, deps);
    expect(avisos).toBe(1);
    await superarRonda(db, 'EST-01', deps, { superada: false, plumas: 0, gotas_restantes: 0 });
    expect(avisos).toBe(2);
    expect(
      await registrarRonda(
        db,
        {
          codigo_estacion: 'EST-02',
          modo: 'explorador',
          cantidad: 5,
          aciertos: 1,
          errores: 0,
          gotas_restantes: 1,
          plumas: 0,
          superada: false,
          mejor_racha: 1,
          falladas: [],
        },
        deps,
      ),
    ).toEqual({ estado: 'estacion_no_visitada' });
    expect(avisos).toBe(2);
    for (const codigo of CON_DESAFIO) {
      await registrarVisita(db, { entrada: codigo, metodo: 'qr' }, deps);
      await superarRonda(db, codigo, deps);
    }
    const antes = avisos;
    await registrarGranTravesia(
      db,
      {
        modo: 'explorador',
        aciertos: 20,
        errores: 0,
        gotas_restantes: 3,
        mejor_racha: 20,
        plumas: 3,
        superada: true,
        falladas: [],
      },
      deps,
    );
    expect(avisos).toBe(antes + 1);
  });

  it('un oyente que falla no rompe la accion (ya confirmada)', async () => {
    const conFallo: Dependencias = {
      ...deps,
      alRegistrarAvance: () => {
        throw new Error('sin red');
      },
    };
    expect(await registrarVisita(db, { entrada: 'EST-01', metodo: 'qr' }, conFallo)).toMatchObject({
      estado: 'registrada',
    });
    expect(await superarRonda(db, 'EST-01', conFallo)).toMatchObject({ estado: 'registrada' });
    expect(await db.primero('SELECT COUNT(*) AS n FROM visita_estacion')).toEqual({ n: 1 });
  });
});
