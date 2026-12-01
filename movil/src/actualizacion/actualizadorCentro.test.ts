// Descarga de /api/v1/configuracion-centro con ETag/304, bandera EXPO_PUBLIC_MODO_EQUIPO_CENTRO,
// integracion en el ciclo de actualizacion, 404 sin PIN y rotacion sin romper bloqueo.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import type { BaseDatos } from '@/datos/baseDatos';
import { cargarContenido } from '@/datos/cargaContenido';
import type { DependenciasActualizacion } from '@/datos/dependencias';
import {
  crearBaseDePrueba,
  dependenciasDePrueba,
  leerContenidoPrueba,
  type BaseDePrueba,
} from '@/datos/pruebas/utilidades';
import {
  CLAVE_ULTIMA_CONSULTA_CENTRO,
  leerAjuste,
  versionContenidoInstalada,
} from '@/datos/repoActualizacion';
import { leerConfiguracionLocal, verificarPinLocal } from '@/datos/repoPin';
import { DURACION_BLOQUEO_PIN_MS, ESTADO_PIN_VACIO } from '@/dominio/pin';
import { crearRelojFalso } from '@/sincronizacion/pruebas/servidorFalso';

import { actualizarConfiguracionCentro } from './actualizadorCentro';
import { buscarContenidoNuevo } from './actualizadorContenido';
import { dependenciasActualizacionExpo } from './expo/dependenciasActualizacionExpo';
import { crearAlmacenConImagenesPrueba } from './pruebas/almacenImagenesFalso';
import {
  crearServidorContenidoFalso,
  sha256Node,
  type ServidorContenidoFalso,
} from './pruebas/servidorContenidoFalso';

interface VectorPin {
  pin: string;
  pin_incorrecto: string;
  pin_sal: string;
  pin_reinicio_hash: string;
  etag: string;
}

const VECTORES = (
  JSON.parse(
    readFileSync(resolve(__dirname, '../../../api/pruebas/vectores_pin.json'), 'utf8'),
  ) as { vectores: VectorPin[] }
).vectores;

const HORA = 60 * 60 * 1000;
const INICIO = Date.parse('2026-11-29T18:00:00.000Z');

const paqueteVersion = (numero: number): string => {
  const contenido = leerContenidoPrueba() as Record<string, unknown>;
  contenido.version = { numero, estado: 'PRUEBA' };
  return JSON.stringify(contenido);
};

describe('HU20 · descarga del PIN desde /api/v1/configuracion-centro', () => {
  let base: BaseDePrueba;
  let db: BaseDatos;
  let servidor: ServidorContenidoFalso;
  let reloj: ReturnType<typeof crearRelojFalso>;
  let instante: number;
  let deps: DependenciasActualizacion;
  const v1 = VECTORES[0];
  const v2 = VECTORES[4];

  beforeEach(async () => {
    base = await crearBaseDePrueba();
    db = base.db;
    await cargarContenido(db, leerContenidoPrueba(), dependenciasDePrueba());
    servidor = crearServidorContenidoFalso();
    reloj = crearRelojFalso();
    instante = INICIO;
    deps = {
      fetch: servidor.fetch,
      sha256Hex: async (texto) => sha256Node(texto),
      almacenImagenes: crearAlmacenConImagenesPrueba(),
      ahora: () => new Date(instante).toISOString(),
      programar: reloj.programar,
      urlBase: 'http://127.0.0.1:8000',
      modoEquipoCentro: true,
    };
  });

  afterEach(async () => {
    await base.limpiar();
  });

  describe('bandera EXPO_PUBLIC_MODO_EQUIPO_CENTRO', () => {
    const banderaOriginal = process.env.EXPO_PUBLIC_MODO_EQUIPO_CENTRO;

    afterEach(() => {
      if (banderaOriginal === undefined) {
        delete process.env.EXPO_PUBLIC_MODO_EQUIPO_CENTRO;
      } else {
        process.env.EXPO_PUBLIC_MODO_EQUIPO_CENTRO = banderaOriginal;
      }
    });

    it.each([undefined, '', '0', 'true', ' 1', '1 ', '2'])(
      'con EXPO_PUBLIC_MODO_EQUIPO_CENTRO=%p nunca consulta configuracion-centro ni guarda hash o sal',
      async (valor) => {
        if (valor === undefined) {
          delete process.env.EXPO_PUBLIC_MODO_EQUIPO_CENTRO;
        } else {
          process.env.EXPO_PUBLIC_MODO_EQUIPO_CENTRO = valor;
        }
        const expoDeps = dependenciasActualizacionExpo();
        expect(expoDeps.modoEquipoCentro).toBe(false);

        servidor.publicar(3, paqueteVersion(3));
        servidor.configurarPin({ pin_reinicio_hash: v1.pin_reinicio_hash, pin_sal: v1.pin_sal });

        const depsSinBandera: DependenciasActualizacion = {
          ...deps,
          modoEquipoCentro: expoDeps.modoEquipoCentro,
        };
        expect(await buscarContenidoNuevo(db, depsSinBandera, { ignorarIntervalo: true })).toEqual({
          estado: 'sin_novedad',
          motivo: 'al_dia',
          numero_instalado: 3,
        });
        expect(
          await actualizarConfiguracionCentro(db, depsSinBandera, { ignorarIntervalo: true }),
        ).toEqual({ estado: 'desactivado' });

        expect(servidor.llamadasA('centro')).toHaveLength(0);
        expect(await leerConfiguracionLocal(db)).toEqual(ESTADO_PIN_VACIO);
        expect(await leerAjuste(db, CLAVE_ULTIMA_CONSULTA_CENTRO)).toBeNull();
      },
    );

    it('solo EXPO_PUBLIC_MODO_EQUIPO_CENTRO === "1" activa modoEquipoCentro en dependencias Expo', () => {
      process.env.EXPO_PUBLIC_MODO_EQUIPO_CENTRO = '1';
      expect(dependenciasActualizacionExpo().modoEquipoCentro).toBe(true);
    });
  });

  it('dentro del ciclo de actualizacion descarga el PIN, envia ETag y aprovecha 304 sin Authorization', async () => {
    servidor.publicar(3, paqueteVersion(3));
    servidor.configurarPin({ pin_reinicio_hash: v1.pin_reinicio_hash, pin_sal: v1.pin_sal });

    expect(await buscarContenidoNuevo(db, deps)).toEqual({
      estado: 'sin_novedad',
      motivo: 'al_dia',
      numero_instalado: 3,
    });
    expect(servidor.llamadasA('centro')).toHaveLength(1);
    expect(servidor.llamadasA('centro')[0].cabeceras).toEqual({
      Accept: 'application/json',
      'Cache-Control': 'no-cache',
    });
    expect(await leerConfiguracionLocal(db)).toEqual({
      pin_reinicio_hash: v1.pin_reinicio_hash,
      pin_sal: v1.pin_sal,
      intentos_fallidos: 0,
      bloqueado_hasta: null,
      bloqueado_desde: null,
    });

    // Dentro de la hora, una llamada automatica no vuelve a consultar.
    instante += 10 * 60 * 1000;
    expect(await actualizarConfiguracionCentro(db, deps)).toEqual({
      estado: 'consultado_hace_poco',
    });
    expect(servidor.llamadasA('centro')).toHaveLength(1);

    // Bajo demanda (o pasada la hora), envia If-None-Match con el ETag exacto y recibe 304.
    expect(await actualizarConfiguracionCentro(db, deps, { ignorarIntervalo: true })).toEqual({
      estado: 'sin_cambios',
    });
    expect(servidor.llamadasA('centro')).toHaveLength(2);
    expect(servidor.llamadasA('centro')[1].cabeceras).toEqual({
      Accept: 'application/json',
      'Cache-Control': 'no-cache',
      'If-None-Match': v1.etag,
    });

    // Pasada una hora, el ciclo automatico vuelve a revalidar con el ETag.
    instante += HORA;
    await buscarContenidoNuevo(db, deps);
    expect(servidor.llamadasA('centro')).toHaveLength(3);
    expect(servidor.llamadasA('centro')[2].cabeceras['If-None-Match']).toBe(v1.etag);
  });

  it('maneja 404 sin PIN sin guardar nada y sin impedir la actualizacion de contenido', async () => {
    servidor.publicar(4, paqueteVersion(4));
    servidor.configurarPin(null);

    expect(await buscarContenidoNuevo(db, deps)).toEqual({
      estado: 'instalada',
      numero: 4,
      numero_anterior: 3,
      conservadas: [],
    });
    expect(await versionContenidoInstalada(db)).toBe(4);
    expect(servidor.llamadasA('centro')).toHaveLength(1);
    expect(await leerConfiguracionLocal(db)).toEqual(ESTADO_PIN_VACIO);

    expect(await actualizarConfiguracionCentro(db, deps, { ignorarIntervalo: true })).toEqual({
      estado: 'sin_pin',
    });
    expect(await leerConfiguracionLocal(db)).toEqual(ESTADO_PIN_VACIO);
  });

  it('descarga el PIN aunque /version-vigente responda 404 (independencia del contrato)', async () => {
    servidor.retirar();
    servidor.configurarPin({ pin_reinicio_hash: v1.pin_reinicio_hash, pin_sal: v1.pin_sal });

    expect(await buscarContenidoNuevo(db, deps)).toEqual({
      estado: 'sin_novedad',
      motivo: 'sin_publicacion',
      numero_instalado: 3,
    });
    expect(await leerConfiguracionLocal(db)).toMatchObject({
      pin_reinicio_hash: v1.pin_reinicio_hash,
      pin_sal: v1.pin_sal,
    });
  });

  it('rotacion en el servidor actualiza hash y sal sin romper un bloqueo vigente', async () => {
    servidor.configurarPin({ pin_reinicio_hash: v1.pin_reinicio_hash, pin_sal: v1.pin_sal });
    expect(await actualizarConfiguracionCentro(db, deps)).toEqual({
      estado: 'actualizado',
      cambiado: true,
      bloqueoConservado: false,
    });

    // Provocar bloqueo de 5 minutos con 5 fallos locales.
    const inicioBloqueo = instante;
    for (let i = 0; i < 5; i += 1) {
      await verificarPinLocal(db, v1.pin_incorrecto, {
        sha256Hex: deps.sha256Hex,
        ahora: deps.ahora,
      });
    }

    // El administrador rota el PIN en el panel (cambia sal, hash y ETag).
    servidor.configurarPin({ pin_reinicio_hash: v2.pin_reinicio_hash, pin_sal: v2.pin_sal });
    instante = inicioBloqueo + 60_000;
    expect(await actualizarConfiguracionCentro(db, deps, { ignorarIntervalo: true })).toEqual({
      estado: 'actualizado',
      cambiado: true,
      bloqueoConservado: true,
    });
    expect(servidor.llamadasA('centro')[1].cabeceras['If-None-Match']).toBe(v1.etag);

    // El bloqueo persiste tras reabrir SQLite y sigue impidiendo validar incluso el PIN nuevo.
    const reabierta = await base.reabrir();
    expect(await leerConfiguracionLocal(reabierta)).toEqual({
      pin_reinicio_hash: v2.pin_reinicio_hash,
      pin_sal: v2.pin_sal,
      intentos_fallidos: 5,
      bloqueado_desde: new Date(inicioBloqueo).toISOString(),
      bloqueado_hasta: new Date(inicioBloqueo + DURACION_BLOQUEO_PIN_MS).toISOString(),
    });
    expect(
      await verificarPinLocal(reabierta, v2.pin, { sha256Hex: deps.sha256Hex, ahora: deps.ahora }),
    ).toMatchObject({ estado: 'bloqueado', recienBloqueado: false });

    // Al vencer los 5 minutos, valida contra el nuevo hash+sal.
    instante = inicioBloqueo + DURACION_BLOQUEO_PIN_MS;
    expect(
      await verificarPinLocal(reabierta, v2.pin, { sha256Hex: deps.sha256Hex, ahora: deps.ahora }),
    ).toEqual({ estado: 'valido' });
  });

  it('rotacion sin bloqueo reinicia el contador de intentos a 0', async () => {
    servidor.configurarPin({ pin_reinicio_hash: v1.pin_reinicio_hash, pin_sal: v1.pin_sal });
    await actualizarConfiguracionCentro(db, deps);
    await verificarPinLocal(db, v1.pin_incorrecto, {
      sha256Hex: deps.sha256Hex,
      ahora: deps.ahora,
    });
    await verificarPinLocal(db, v1.pin_incorrecto, {
      sha256Hex: deps.sha256Hex,
      ahora: deps.ahora,
    });
    expect((await leerConfiguracionLocal(db)).intentos_fallidos).toBe(2);

    servidor.configurarPin({ pin_reinicio_hash: v2.pin_reinicio_hash, pin_sal: v2.pin_sal });
    expect(await actualizarConfiguracionCentro(db, deps, { ignorarIntervalo: true })).toEqual({
      estado: 'actualizado',
      cambiado: true,
      bloqueoConservado: false,
    });
    expect((await leerConfiguracionLocal(db)).intentos_fallidos).toBe(0);
  });

  it('errores de red, servidor o cuerpo invalido no guardan nada ni consumen el intervalo', async () => {
    servidor.configurarPin({ pin_reinicio_hash: v1.pin_reinicio_hash, pin_sal: v1.pin_sal });
    servidor.forzar(
      'red',
      { estadoHttp: 503, texto: '' },
      { estadoHttp: 200, texto: '<html></html>' },
    );

    expect(await actualizarConfiguracionCentro(db, deps)).toEqual({
      estado: 'error',
      causa: 'red',
    });
    expect(await actualizarConfiguracionCentro(db, deps)).toEqual({
      estado: 'error',
      causa: 'servidor',
      estado_http: 503,
    });
    expect(await actualizarConfiguracionCentro(db, deps)).toEqual({
      estado: 'error',
      causa: 'respuesta_invalida',
    });
    expect(await leerConfiguracionLocal(db)).toEqual(ESTADO_PIN_VACIO);
    expect(await leerAjuste(db, CLAVE_ULTIMA_CONSULTA_CENTRO)).toBeNull();

    // Sin consumir intervalo: la siguiente llamada automatica se ejecuta y guarda el PIN.
    expect(await actualizarConfiguracionCentro(db, deps)).toEqual({
      estado: 'actualizado',
      cambiado: true,
      bloqueoConservado: false,
    });
  });

  it('dos consultas simultaneas comparten el candado y sin URL devuelve sin_configurar sin red', async () => {
    expect(await actualizarConfiguracionCentro(db, { ...deps, urlBase: null })).toEqual({
      estado: 'error',
      causa: 'sin_configurar',
    });
    expect(servidor.llamadasA('centro')).toHaveLength(0);

    servidor.configurarPin({ pin_reinicio_hash: v1.pin_reinicio_hash, pin_sal: v1.pin_sal });
    const [a, b] = await Promise.all([
      actualizarConfiguracionCentro(db, deps),
      actualizarConfiguracionCentro(db, deps),
    ]);
    expect(a).toEqual({ estado: 'actualizado', cambiado: true, bloqueoConservado: false });
    expect(b).toBe(a);
    expect(servidor.llamadasA('centro')).toHaveLength(1);
  });
});
