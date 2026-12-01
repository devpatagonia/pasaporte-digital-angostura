// Actualizacion de contenido desde el servidor (etapa 5c) contra SQLite real y fetch falso.
// Cubre: version nueva instalada; igual o menor sin descarga; huella, tamano, JSON, version y
// validacion incorrectos sin instalar; red caida, tiempo agotado y 5xx; RN01 (la sesion en curso
// conserva su version, la nueva usa la mas alta); intervalo de 1 hora con reloj inyectable y
// ignorarIntervalo; sin datos del visitante en las peticiones.
import type { BaseDatos, Ejecutor } from '@/datos/baseDatos';
import { cargarContenido } from '@/datos/cargaContenido';
import { coleccionSesion } from '@/datos/coleccion';
import { detalleEstacion } from '@/datos/consultas';
import type { Dependencias, DependenciasActualizacion } from '@/datos/dependencias';
import {
  crearBaseDePrueba,
  dependenciasDePrueba,
  leerContenidoPrueba,
  type BaseDePrueba,
} from '@/datos/pruebas/utilidades';
import {
  CLAVE_PAQUETE_DESCARTADO,
  CLAVE_ULTIMA_CONSULTA,
  leerAjuste,
  versionContenidoInstalada,
} from '@/datos/repoActualizacion';
import {
  guardarConsentimiento,
  cerrarSesion,
  iniciarSesion,
  sesionActiva,
} from '@/datos/repoSesion';
import { registrarVisita } from '@/datos/repoVisitas';
import { crearRelojFalso } from '@/sincronizacion/pruebas/servidorFalso';

import { buscarContenidoNuevo, crearActualizadorContenido } from './actualizadorContenido';
import { crearAlmacenConImagenesPrueba } from './pruebas/almacenImagenesFalso';
import {
  crearServidorContenidoFalso,
  sha256Node,
  type ServidorContenidoFalso,
} from './pruebas/servidorContenidoFalso';

type Json = Record<string, any>;

const TABLAS_CONTENIDO = [
  'version_recorrido',
  'estacion',
  'especie',
  'estacion_especie',
  'desafio',
  'opcion',
  'insignia',
] as const;
const TABLAS_VISITANTE = [
  'sesion',
  'visita_estacion',
  'respuesta_desafio',
  'insignia_obtenida',
  'evento',
] as const;

const HORA = 60 * 60 * 1000;
const INICIO = Date.parse('2026-11-21T10:00:00.000Z');

/** Contenido de prueba con otro numero (y cambios opcionales). */
function contenidoVersion(numero: number, cambiar: (c: Json) => void = () => undefined): Json {
  const contenido = leerContenidoPrueba() as Json;
  contenido.version = { numero, estado: 'PRUEBA' };
  cambiar(contenido);
  return contenido;
}

/** Texto del paquete como lo serviria el servidor (con acentos y un emoji: bytes UTF-8 > largo). */
function paquete(numero: number, cambiar: (c: Json) => void = () => undefined): string {
  return JSON.stringify(
    contenidoVersion(numero, (c) => {
      c.estaciones[0].nombre = `[PRUEBA] Ciclo de la vida v${numero} — ñandú \u{1F33F}`;
      cambiar(c);
    }),
    null,
    2,
  );
}

async function fotografia(ejecutor: Ejecutor, tablas: readonly string[]) {
  const resultado: Record<string, unknown[]> = {};
  for (const tabla of tablas) {
    resultado[tabla] = await ejecutor.consultar(`SELECT * FROM ${tabla} ORDER BY rowid`);
  }
  return resultado;
}

/** Cede el turno hasta que se cumpla la condicion (operaciones asincronas de SQLite). */
async function esperarHasta(condicion: () => boolean): Promise<void> {
  for (let i = 0; i < 200 && !condicion(); i += 1) {
    await new Promise((resolver) => setImmediate(resolver));
  }
  if (!condicion()) throw new Error('La condicion no se cumplio a tiempo');
}

describe('buscarContenidoNuevo', () => {
  let base: BaseDePrueba;
  let db: BaseDatos;
  let deps: Dependencias;
  let servidor: ServidorContenidoFalso;
  let reloj: ReturnType<typeof crearRelojFalso>;
  let instante: number;
  let actualizacion: DependenciasActualizacion;

  beforeEach(async () => {
    base = await crearBaseDePrueba();
    db = base.db;
    deps = dependenciasDePrueba();
    // Punto de partida sin conexion: el contenido empaquetado (v3).
    await cargarContenido(db, leerContenidoPrueba(), deps);
    servidor = crearServidorContenidoFalso();
    reloj = crearRelojFalso();
    instante = INICIO;
    actualizacion = {
      fetch: servidor.fetch,
      sha256Hex: async (texto) => sha256Node(texto),
      almacenImagenes: crearAlmacenConImagenesPrueba(),
      ahora: () => new Date(instante).toISOString(),
      programar: reloj.programar,
      urlBase: 'http://127.0.0.1:8000',
    };
  });

  afterEach(async () => {
    await base.limpiar();
  });

  const buscar = (opciones?: { ignorarIntervalo?: boolean }) =>
    buscarContenidoNuevo(db, actualizacion, opciones);

  describe('version nueva', () => {
    it('el paquete de prueba trae un caracter de 4 bytes UTF-8 (par sustituto)', () => {
      // Resguardo: las pruebas de tamano solo cubren el par sustituto si el paquete lo contiene.
      const caracteres = Array.from(paquete(4));
      expect(caracteres.some((c) => Buffer.byteLength(c, 'utf8') === 4)).toBe(true);
    });

    it('descarga, verifica e instala una version mayor y guarda su huella', async () => {
      const texto = paquete(4);
      servidor.publicar(4, texto);

      expect(await buscar()).toEqual({
        estado: 'instalada',
        numero: 4,
        numero_anterior: 3,
        conservadas: [],
      });
      expect(servidor.llamadas.map((l) => l.url)).toEqual([
        'http://127.0.0.1:8000/api/v1/version-vigente',
        'http://127.0.0.1:8000/api/v1/versiones/4/paquete',
      ]);
      expect(await versionContenidoInstalada(db)).toBe(4);
      const version = await db.primero<{ huella: string; instalada_en: string }>(
        'SELECT huella, instalada_en FROM version_recorrido WHERE numero = 4',
      );
      expect(version).toEqual({
        huella: sha256Node(texto),
        instalada_en: '2026-11-21T10:00:00.000Z',
      });
      // Sin sesiones, la v3 ya no la usa nadie y se purga en la misma transaccion.
      expect(await db.consultar('SELECT numero FROM version_recorrido ORDER BY numero')).toEqual([
        { numero: 4 },
      ]);
      expect(await db.primero('SELECT nombre FROM estacion WHERE codigo = ? ', ['EST-01'])).toEqual(
        { nombre: '[PRUEBA] Ciclo de la vida v4 — ñandú \u{1F33F}' },
      );
      // Consulta terminada: consume el intervalo.
      expect(await leerAjuste(db, CLAVE_ULTIMA_CONSULTA)).toBe('2026-11-21T10:00:00.000Z');
    });

    it('no envia token, sesion ni datos del visitante (no requiere consentimiento)', async () => {
      const { sesion } = await iniciarSesion(db, deps);
      await guardarConsentimiento(db, sesion.uuid_sesion, 'aceptado');
      servidor.publicar(4, paquete(4));

      expect(await buscar()).toMatchObject({ estado: 'instalada' });
      expect(servidor.llamadas).toHaveLength(2);
      for (const llamada of servidor.llamadas) {
        expect(Object.keys(llamada.cabeceras).map((c) => c.toLowerCase())).not.toContain(
          'authorization',
        );
        const todo = JSON.stringify(llamada);
        expect(todo).not.toContain(sesion.uuid_sesion);
        expect(todo).not.toMatch(/bearer|token/i);
        expect(new URL(llamada.url).search).toBe('');
      }
    });

    it('la sesion en curso conserva su version y la sesion nueva usa la nueva (RN01)', async () => {
      const visitar = (entrada: string) => registrarVisita(db, { entrada, metodo: 'manual' }, deps);
      const { sesion } = await iniciarSesion(db, deps);
      await visitar('1');
      await visitar('2');
      const visitanteAntes = await fotografia(db, TABLAS_VISITANTE);
      const coleccionAntes = await coleccionSesion(db, sesion);

      // La v4 renombra EST-01 y quita la especie ESP-14.
      servidor.publicar(
        4,
        paquete(4, (c) => {
          c.especies.pop();
          c.estaciones[6].especies = ['ESP-13'];
        }),
      );
      expect(await buscar()).toEqual({
        estado: 'instalada',
        numero: 4,
        numero_anterior: 3,
        conservadas: [3],
      });

      // Datos del visitante intactos; la sesion activa sigue en la v3 con su contenido.
      expect(await fotografia(db, TABLAS_VISITANTE)).toEqual(visitanteAntes);
      expect(await db.consultar('PRAGMA foreign_key_check')).toEqual([]);
      expect((await sesionActiva(db))?.id_version).toBe(sesion.id_version);
      expect(await coleccionSesion(db, sesion)).toEqual(coleccionAntes);
      expect((await detalleEstacion(db, sesion, 'EST-01'))?.nombre).toBe('Ciclo de la vida');
      expect(await visitar('7')).toMatchObject({ estado: 'registrada' });
      expect((await coleccionSesion(db, sesion)).conteo.total).toBe(14);

      // Al cerrar, la sesion nueva toma la v4 (la mas alta instalada).
      expect(await cerrarSesion(db, sesion.uuid_sesion, deps)).toBe(true);
      const nueva = (await iniciarSesion(db, deps)).sesion;
      const v4 = await db.primero<{ id_version: number }>(
        'SELECT id_version FROM version_recorrido WHERE numero = 4',
      );
      expect(nueva.id_version).toBe(v4?.id_version);
      expect(nueva.id_version).not.toBe(sesion.id_version);
      expect((await coleccionSesion(db, nueva)).conteo).toEqual({ descubiertas: 0, total: 13 });
      await visitar('1');
      expect((await detalleEstacion(db, nueva, 'EST-01'))?.nombre).toBe(
        '[PRUEBA] Ciclo de la vida v4 — ñandú \u{1F33F}',
      );
      // La v3 se conserva: la sesion cerrada puede tener eventos por enviar.
      expect(await db.consultar('SELECT numero FROM version_recorrido ORDER BY numero')).toEqual([
        { numero: 3 },
        { numero: 4 },
      ]);
    });

    it('al reiniciar la app, el paquete empaquetado (v3) no reemplaza la v4 descargada', async () => {
      servidor.publicar(4, paquete(4));
      await buscar();
      expect(await cargarContenido(db, leerContenidoPrueba(), deps)).toMatchObject({
        estado: 'descartada',
        motivo: 'version_anterior',
        numero: 4,
      });
      const otra = await base.reabrir();
      expect(await versionContenidoInstalada(otra)).toBe(4);
    });
  });

  describe('sin novedad', () => {
    it('version igual a la instalada: no descarga', async () => {
      servidor.publicar(3, paquete(3));
      expect(await buscar()).toEqual({
        estado: 'sin_novedad',
        motivo: 'al_dia',
        numero_instalado: 3,
      });
      expect(servidor.llamadasA('paquete')).toHaveLength(0);
      expect(await leerAjuste(db, CLAVE_ULTIMA_CONSULTA)).not.toBeNull();
    });

    it('version menor que la instalada: no descarga', async () => {
      servidor.publicar(2, paquete(2));
      expect(await buscar()).toMatchObject({ estado: 'sin_novedad', motivo: 'al_dia' });
      expect(servidor.llamadasA('paquete')).toHaveLength(0);
      expect(await versionContenidoInstalada(db)).toBe(3);
    });

    it('sin version publicada (404): sin novedad y consume el intervalo', async () => {
      servidor.retirar();
      expect(await buscar()).toEqual({
        estado: 'sin_novedad',
        motivo: 'sin_publicacion',
        numero_instalado: 3,
      });
      expect(await leerAjuste(db, CLAVE_ULTIMA_CONSULTA)).not.toBeNull();
    });

    it('sin URL configurada: no llama a la red', async () => {
      actualizacion.urlBase = null;
      expect(await buscar({ ignorarIntervalo: true })).toEqual({
        estado: 'error',
        causa: 'sin_configurar',
      });
      expect(servidor.llamadas).toHaveLength(0);
    });
  });

  describe('paquete que no se instala (la app sigue como estaba)', () => {
    let antes: Record<string, unknown[]>;

    beforeEach(async () => {
      antes = await fotografia(db, [...TABLAS_CONTENIDO, ...TABLAS_VISITANTE]);
    });

    const sinCambios = async () => {
      expect(await fotografia(db, [...TABLAS_CONTENIDO, ...TABLAS_VISITANTE])).toEqual(antes);
      // Un error no consume el intervalo: se reintenta en la proxima apertura o primer plano.
      expect(await leerAjuste(db, CLAVE_ULTIMA_CONSULTA)).toBeNull();
    };

    it('huella (SHA-256) incorrecta', async () => {
      servidor.publicar(4, paquete(4), { sha256: sha256Node('otro contenido') });
      expect(await buscar()).toEqual({ estado: 'error', causa: 'huella_incorrecta' });
      await sinCambios();
    });

    it('un byte cambiado con el mismo tamano: lo detecta la huella', async () => {
      const texto = paquete(4);
      servidor.publicar(4, texto.replace('Ciclo', 'Cicla'), {
        sha256: sha256Node(texto),
      });
      expect(await buscar()).toEqual({ estado: 'error', causa: 'huella_incorrecta' });
      await sinCambios();
    });

    it('tamano incorrecto (bytes UTF-8 distintos de tamano_bytes)', async () => {
      const texto = paquete(4);
      // El largo en caracteres no sirve: con acentos y emoji, los bytes UTF-8 son mas.
      servidor.publicar(4, texto, { tamano_bytes: texto.length });
      expect(await buscar()).toEqual({ estado: 'error', causa: 'tamano_incorrecto' });
      await sinCambios();
    });

    it('descarga incompleta: tamano incorrecto', async () => {
      const texto = paquete(4);
      servidor.publicar(4, texto);
      servidor.forzar('normal', { estadoHttp: 200, texto: texto.slice(0, 1000) });
      expect(await buscar()).toEqual({ estado: 'error', causa: 'tamano_incorrecto' });
      await sinCambios();
    });

    it('paquete anunciado de mas de 80 MB: no se descarga', async () => {
      servidor.publicar(4, paquete(4), { tamano_bytes: 80 * 1024 * 1024 + 1 });
      expect(await buscar()).toEqual({ estado: 'error', causa: 'paquete_demasiado_grande' });
      expect(servidor.llamadasA('paquete')).toHaveLength(0);
      await sinCambios();
    });

    it('paquete invalido (mismo validador que el empaquetado): no instala e informa', async () => {
      servidor.publicar(
        4,
        paquete(4, (c) => {
          c.estaciones[2].desafio.opciones[0].orden = 2;
        }),
      );
      const resultado = await buscar();
      expect(resultado).toMatchObject({ estado: 'error', causa: 'contenido_invalido' });
      expect(resultado.estado === 'error' && resultado.errores?.join(' ')).toMatch(/orden/);
      await sinCambios();
    });

    it('paquete que no es JSON', async () => {
      servidor.publicar(4, '<html>portal cautivo</html>');
      expect(await buscar()).toEqual({
        estado: 'error',
        causa: 'contenido_invalido',
        errores: ['El paquete no es JSON valido'],
      });
      await sinCambios();
    });

    it('el paquete declara otra version que la anunciada', async () => {
      servidor.publicar(4, paquete(5));
      expect(await buscar()).toEqual({ estado: 'error', causa: 'version_distinta' });
      await sinCambios();
    });

    it('un paquete invalido ya revisado no se vuelve a descargar en las consultas automaticas', async () => {
      const invalido = paquete(4, (c) => {
        c.insignias[0].codigo = 'X';
      });
      servidor.publicar(4, invalido);
      expect(await buscar()).toMatchObject({ causa: 'contenido_invalido' });
      expect(await leerAjuste(db, CLAVE_PAQUETE_DESCARTADO)).toBe(`4:${sha256Node(invalido)}`);

      // Automatica: consulta (no consumio el intervalo) pero no descarga el mismo paquete.
      expect(await buscar()).toMatchObject({ estado: 'error', causa: 'contenido_invalido' });
      expect(servidor.llamadasA('version')).toHaveLength(2);
      expect(servidor.llamadasA('paquete')).toHaveLength(1);

      // Manual (ignorarIntervalo): lo descarga otra vez.
      expect(await buscar({ ignorarIntervalo: true })).toMatchObject({
        causa: 'contenido_invalido',
      });
      expect(servidor.llamadasA('paquete')).toHaveLength(2);

      // El servidor corrige y publica otra huella para la v4: se descarga e instala.
      servidor.publicar(4, paquete(4));
      expect(await buscar()).toMatchObject({ estado: 'instalada', numero: 4 });
      expect(await leerAjuste(db, CLAVE_PAQUETE_DESCARTADO)).toBeNull();
    });

    it('red caida al consultar version-vigente', async () => {
      servidor.publicar(4, paquete(4));
      servidor.forzar('red');
      expect(await buscar()).toEqual({ estado: 'error', causa: 'red' });
      await sinCambios();
      // Vuelve la red: en la siguiente consulta se instala.
      expect(await buscar()).toMatchObject({ estado: 'instalada', numero: 4 });
    });

    it('red caida durante la descarga del paquete', async () => {
      servidor.publicar(4, paquete(4));
      servidor.forzar('normal', 'red');
      expect(await buscar()).toEqual({ estado: 'error', causa: 'red' });
      await sinCambios();
    });

    it('cuerpo del paquete cortado a mitad de lectura', async () => {
      servidor.publicar(4, paquete(4));
      servidor.forzar('normal', 'cortar_cuerpo');
      expect(await buscar()).toEqual({ estado: 'error', causa: 'red' });
      await sinCambios();
    });

    it('tiempo agotado (15 s en la consulta, 300 s en la descarga)', async () => {
      servidor.publicar(4, paquete(4));
      servidor.forzar('colgar');
      let resultado = buscar();
      await esperarHasta(() => reloj.pendientes(15_000).length > 0);
      reloj.ejecutar(15_000);
      expect(await resultado).toEqual({ estado: 'error', causa: 'tiempo' });

      servidor.forzar('normal', 'colgar');
      resultado = buscar();
      await esperarHasta(() => reloj.pendientes(300_000).length > 0);
      reloj.ejecutar(300_000);
      expect(await resultado).toEqual({ estado: 'error', causa: 'tiempo' });
      await sinCambios();
      expect(reloj.pendientes()).toHaveLength(0);
    });

    it('error del servidor (5xx) y respuesta sin la forma del contrato', async () => {
      servidor.publicar(4, paquete(4));
      servidor.forzar({ estadoHttp: 503, texto: '' });
      expect(await buscar()).toEqual({ estado: 'error', causa: 'servidor', estado_http: 503 });
      servidor.forzar({ estadoHttp: 200, texto: '<html>Inicia sesion en el wifi</html>' });
      expect(await buscar()).toEqual({ estado: 'error', causa: 'respuesta_invalida' });
      servidor.forzar({ estadoHttp: 200, texto: '{"numero":4,"tamano_bytes":10,"sha256":"x"}' });
      expect(await buscar()).toEqual({ estado: 'error', causa: 'respuesta_invalida' });
      servidor.forzar('normal', { estadoHttp: 404, texto: '' });
      expect(await buscar()).toEqual({ estado: 'error', causa: 'servidor', estado_http: 404 });
      await sinCambios();
    });

    it('fallo de SQLite a mitad de la instalacion: se revierte y queda la v3', async () => {
      servidor.publicar(4, paquete(4));
      base.fallo.patron = /INSERT INTO insignia/;
      expect(await buscar()).toEqual({ estado: 'error', causa: 'almacenamiento' });
      base.fallo.patron = null;
      await sinCambios();
      expect(await buscar()).toMatchObject({ estado: 'instalada', numero: 4 });
    });

    it('fallo al calcular la huella', async () => {
      servidor.publicar(4, paquete(4));
      actualizacion.sha256Hex = async () => {
        throw new Error('crypto no disponible');
      };
      expect(await buscar()).toEqual({ estado: 'error', causa: 'interno' });
      await sinCambios();
    });
  });

  describe('intervalo de 1 hora', () => {
    it('las consultas automaticas esperan 1 h; ignorarIntervalo lo salta', async () => {
      servidor.publicar(3, paquete(3));
      expect(await buscar()).toMatchObject({ motivo: 'al_dia' });
      expect(servidor.llamadasA('version')).toHaveLength(1);

      instante = INICIO + 30 * 60 * 1000;
      expect(await buscar()).toEqual({
        estado: 'sin_novedad',
        motivo: 'consultado_hace_poco',
        numero_instalado: 3,
      });
      instante = INICIO + HORA - 1;
      expect(await buscar()).toMatchObject({ motivo: 'consultado_hace_poco' });
      expect(servidor.llamadasA('version')).toHaveLength(1);

      // Manual: consulta aunque no haya pasado la hora (y reinicia el intervalo).
      servidor.publicar(4, paquete(4));
      instante = INICIO + 40 * 60 * 1000;
      expect(await buscar({ ignorarIntervalo: true })).toMatchObject({
        estado: 'instalada',
        numero: 4,
      });
      expect(servidor.llamadasA('version')).toHaveLength(2);

      instante = INICIO + 40 * 60 * 1000 + HORA - 1;
      expect(await buscar()).toMatchObject({ motivo: 'consultado_hace_poco' });
      instante = INICIO + 40 * 60 * 1000 + HORA;
      expect(await buscar()).toMatchObject({ motivo: 'al_dia', numero_instalado: 4 });
      expect(servidor.llamadasA('version')).toHaveLength(3);
    });

    it('una consulta fallida no consume el intervalo', async () => {
      servidor.publicar(3, paquete(3));
      servidor.forzar('red');
      expect(await buscar()).toMatchObject({ causa: 'red' });
      instante = INICIO + 60 * 1000;
      expect(await buscar()).toMatchObject({ motivo: 'al_dia' });
      expect(servidor.llamadasA('version')).toHaveLength(2);
    });

    it('si el reloj del dispositivo retrocede, vuelve a consultar', async () => {
      servidor.publicar(3, paquete(3));
      await buscar();
      instante = INICIO - 24 * HORA;
      expect(await buscar()).toMatchObject({ motivo: 'al_dia' });
      expect(servidor.llamadasA('version')).toHaveLength(2);
    });

    it('la hora de la ultima consulta sobrevive a reabrir la app (SQLite)', async () => {
      servidor.publicar(3, paquete(3));
      await buscar();
      const otra = await base.reabrir();
      instante = INICIO + 10 * 60 * 1000;
      expect(await buscarContenidoNuevo(otra, actualizacion)).toMatchObject({
        motivo: 'consultado_hace_poco',
      });
    });
  });

  describe('crearActualizadorContenido', () => {
    it('dos busquedas simultaneas hacen una sola consulta y una sola descarga', async () => {
      servidor.publicar(4, paquete(4));
      const actualizador = crearActualizadorContenido(db, actualizacion);
      const [a, b] = await Promise.all([
        actualizador.buscarContenidoNuevo(),
        actualizador.buscarContenidoNuevo(),
      ]);
      expect(a).toEqual(b);
      expect(a).toMatchObject({ estado: 'instalada', numero: 4 });
      expect(servidor.llamadasA('version')).toHaveLength(1);
      expect(servidor.llamadasA('paquete')).toHaveLength(1);
    });

    it('un pedido manual durante uno automatico frenado por el intervalo consulta de verdad', async () => {
      servidor.publicar(3, paquete(3));
      const actualizador = crearActualizadorContenido(db, actualizacion);
      await actualizador.buscarContenidoNuevo();
      servidor.publicar(4, paquete(4));
      const [automatica, manual] = await Promise.all([
        actualizador.buscarContenidoNuevo(),
        actualizador.buscarContenidoNuevo({ ignorarIntervalo: true }),
      ]);
      expect(automatica).toMatchObject({ motivo: 'consultado_hace_poco' });
      expect(manual).toMatchObject({ estado: 'instalada', numero: 4 });
    });
  });

  // Candado de MODULO por base (no por instancia): todas las busquedas sobre la misma base
  // comparten una sola en curso, aunque vengan de actualizadores o proveedores distintos.
  describe('candado de busqueda (una sola descarga e instalacion)', () => {
    /**
     * Retiene la respuesta del paquete hasta `soltar()`: deja la busqueda «en curso» con la
     * descarga ya pedida (la llamada queda registrada en el servidor falso).
     */
    function retenerPaquete() {
      let soltar: () => void = () => undefined;
      const espera = new Promise<void>((resolver) => {
        soltar = resolver;
      });
      const fetchOriginal = actualizacion.fetch;
      actualizacion.fetch = async (url, opciones) => {
        const respuesta = await fetchOriginal(url, opciones);
        if (url.endsWith('/paquete')) await espera;
        return respuesta;
      };
      return { soltar: () => soltar() };
    }

    const versionesInstaladas = () =>
      db.consultar<{ numero: number }>('SELECT numero FROM version_recorrido ORDER BY numero');

    it('dos llamadas simultaneas a buscarContenidoNuevo: un fetch del paquete, una instalacion', async () => {
      servidor.publicar(4, paquete(4));
      const [a, b] = await Promise.all([buscar(), buscar()]);
      expect(a).toEqual({ estado: 'instalada', numero: 4, numero_anterior: 3, conservadas: [] });
      // El MISMO resultado (mismo objeto): quien lo muestre lo anuncia una vez.
      expect(b).toBe(a);
      expect(servidor.llamadasA('version')).toHaveLength(1);
      expect(servidor.llamadasA('paquete')).toHaveLength(1);
      expect(await versionesInstaladas()).toEqual([{ numero: 4 }]);
    });

    it('dos instancias del actualizador con la misma base, a la vez: una sola descarga', async () => {
      servidor.publicar(4, paquete(4));
      // Como el doble montaje de desarrollo (StrictMode) o dos proveedores montados.
      const primero = crearActualizadorContenido(db, actualizacion);
      const segundo = crearActualizadorContenido(db, actualizacion);
      const [a, b] = await Promise.all([
        primero.buscarContenidoNuevo(),
        segundo.buscarContenidoNuevo(),
      ]);
      expect(a).toMatchObject({ estado: 'instalada', numero: 4 });
      expect(b).toBe(a);
      expect(servidor.llamadasA('version')).toHaveLength(1);
      expect(servidor.llamadasA('paquete')).toHaveLength(1);
    });

    it('el boton (ignorarIntervalo) durante una automatica que descarga: no duplica la descarga', async () => {
      servidor.publicar(4, paquete(4));
      const retenido = retenerPaquete();
      const actualizador = crearActualizadorContenido(db, actualizacion);
      const automatica = actualizador.buscarContenidoNuevo();
      await esperarHasta(() => servidor.llamadasA('paquete').length === 1);

      const manual = crearActualizadorContenido(db, actualizacion).buscarContenidoNuevo({
        ignorarIntervalo: true,
      });
      retenido.soltar();
      const [a, m] = await Promise.all([automatica, manual]);
      expect(a).toMatchObject({ estado: 'instalada', numero: 4 });
      expect(m).toBe(a);
      expect(servidor.llamadasA('version')).toHaveLength(1);
      expect(servidor.llamadasA('paquete')).toHaveLength(1);
    });

    it('una llamada secuencial inmediata tras instalar no descarga de nuevo', async () => {
      servidor.publicar(4, paquete(4));
      const actualizador = crearActualizadorContenido(db, actualizacion);
      expect(await actualizador.buscarContenidoNuevo()).toMatchObject({ estado: 'instalada' });

      // Automatica: el intervalo se guardo DENTRO de la seccion critica, antes de soltar el candado.
      expect(await actualizador.buscarContenidoNuevo()).toEqual({
        estado: 'sin_novedad',
        motivo: 'consultado_hace_poco',
        numero_instalado: 4,
      });
      // Manual: consulta version-vigente, pero la v4 ya esta instalada.
      expect(await actualizador.buscarContenidoNuevo({ ignorarIntervalo: true })).toEqual({
        estado: 'sin_novedad',
        motivo: 'al_dia',
        numero_instalado: 4,
      });
      expect(servidor.llamadasA('version')).toHaveLength(2);
      expect(servidor.llamadasA('paquete')).toHaveLength(1);
      expect(await versionesInstaladas()).toEqual([{ numero: 4 }]);
    });

    it('comprobacion doble: si otro camino instalo la version mientras se consultaba, no descarga', async () => {
      const texto = paquete(4);
      servidor.publicar(4, texto);
      // Un escritor fuera del candado (p. ej. un modulo reevaluado por Fast Refresh) instala la v4
      // justo despues de que esta busqueda leyo la version instalada.
      const fetchOriginal = actualizacion.fetch;
      actualizacion.fetch = async (url, opciones) => {
        const respuesta = await fetchOriginal(url, opciones);
        if (url.endsWith('/version-vigente')) {
          await cargarContenido(db, JSON.parse(texto), deps, { huella: sha256Node(texto) });
        }
        return respuesta;
      };
      expect(await buscar()).toEqual({
        estado: 'sin_novedad',
        motivo: 'al_dia',
        numero_instalado: 4,
      });
      expect(servidor.llamadasA('paquete')).toHaveLength(0);
      expect(await versionesInstaladas()).toEqual([{ numero: 4 }]);
    });

    it('instalacion idempotente: la misma version con la misma huella no se reinstala', async () => {
      const texto = paquete(4);
      const datos = JSON.parse(texto);
      const huella = sha256Node(texto);
      expect(await cargarContenido(db, datos, deps, { huella })).toMatchObject({
        estado: 'instalada',
      });
      const antes = await fotografia(db, TABLAS_CONTENIDO);
      expect(await cargarContenido(db, datos, deps, { huella })).toMatchObject({
        estado: 'ya_instalada',
        numero: 4,
      });
      expect(await fotografia(db, TABLAS_CONTENIDO)).toEqual(antes);
    });

    it('bases distintas no se bloquean entre si y el candado se libera tras un error', async () => {
      servidor.publicar(3, paquete(3));
      servidor.forzar('red');
      expect(await buscar()).toEqual({ estado: 'error', causa: 'red' });
      // Liberado: la siguiente consulta corre (no se queda con el error anterior).
      expect(await buscar()).toMatchObject({ motivo: 'al_dia' });

      const otra = await crearBaseDePrueba();
      try {
        await cargarContenido(otra.db, leerContenidoPrueba(), deps);
        const [a, b] = await Promise.all([
          buscar({ ignorarIntervalo: true }),
          buscarContenidoNuevo(otra.db, actualizacion),
        ]);
        expect(a).not.toBe(b);
        expect(servidor.llamadasA('version')).toHaveLength(4);
      } finally {
        await otra.limpiar();
      }
    });
  });
});
