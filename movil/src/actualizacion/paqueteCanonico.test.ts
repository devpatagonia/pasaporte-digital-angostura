// Paquete canonico del servicio central (parte 6c): antes de que la API publique con su generador
// canonico (api/app/contenido.py: `serializar` + `canonico`), se comprueba que la app lo acepta.
// Forma del paquete canonico: JSON en una sola linea, claves ordenadas, sin espacios, UTF-8 sin
// escapar (ensure_ascii=False), SIN «aviso» ni «version.estado» (en «version» solo «numero»), con
// pos_x/pos_y como flotantes de Python (24.0, 12.5) y sin salto de linea final.
// Se cubre: (a) el validador lo acepta; (b) el actualizador lo instala en SQLite real con la huella
// SHA-256 y el tamano de sus bytes UTF-8 y deja leibles estaciones, especies e insignias; (c) las
// tildes y la ñ se conservan; (d) la misma version con «\n» final o con sangria tambien se acepta.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import type { BaseDatos } from '@/datos/baseDatos';
import { cargarContenido } from '@/datos/cargaContenido';
import { coleccionSesion, fichaEspecie } from '@/datos/coleccion';
import { detalleEstacion, estacionesDeVersion } from '@/datos/consultas';
import type { Dependencias, DependenciasActualizacion } from '@/datos/dependencias';
import { insigniasSesion } from '@/datos/insignias';
import {
  crearBaseDePrueba,
  dependenciasDePrueba,
  leerContenidoPrueba,
  type BaseDePrueba,
} from '@/datos/pruebas/utilidades';
import { versionContenidoInstalada } from '@/datos/repoActualizacion';
import { iniciarSesion } from '@/datos/repoSesion';
import { registrarVisita } from '@/datos/repoVisitas';
import { bytesUtf8 } from '@/dominio/actualizacion';
import { validarContenido } from '@/dominio/contenido';
import { crearRelojFalso } from '@/sincronizacion/pruebas/servidorFalso';

import { buscarContenidoNuevo } from './actualizadorContenido';
import {
  anuncioDe,
  crearServidorContenidoFalso,
  sha256Node,
  type ServidorContenidoFalso,
} from './pruebas/servidorContenidoFalso';

type Json = Record<string, any>;

// Claves que produce `serializar` en api/app/contenido.py (serializar_estacion, _desafio,
// _especie, _insignia). La fixture debe tener exactamente estas, ni una mas ni una menos.
const CLAVES_API = {
  raiz: ['especies', 'estaciones', 'insignias', 'version'],
  version: ['numero'],
  estacion: [
    'autoguiada',
    'codigo',
    'desafio',
    'especies',
    'fuente',
    'imagen',
    'licencia_imagen',
    'nombre',
    'orden',
    'pos_x',
    'pos_y',
    'tema',
    'texto',
  ],
  desafio: ['enunciado', 'opciones', 'retroalimentacion'],
  opcion: ['es_correcta', 'orden', 'texto'],
  especie: [
    'clave',
    'descripcion',
    'estado_conservacion',
    'grupo',
    'imagen',
    'licencia_imagen',
    'lugar_observacion',
    'nombre_cientifico',
    'nombre_comun',
  ],
  insignia: ['codigo', 'descripcion', 'nombre', 'tipo_regla', 'umbral'],
} as const;

/** numeric(5,2) -> float de Python -> json.dumps: 24 se escribe «24.0» y 12.5 «12.5». */
const CLAVES_FLOTANTES = new Set(['pos_x', 'pos_y']);

function flotantePython(numero: number): string {
  if (!Number.isFinite(numero)) throw new Error(`Numero no finito: ${numero}`);
  return Number.isInteger(numero) ? `${numero}.0` : String(numero);
}

/**
 * Equivalente en TS de `canonico` de la API: json.dumps(sort_keys=True, ensure_ascii=False,
 * separators=(",", ":")). JSON.stringify no sirve solo: escribiria 24.0 como «24». Los textos se
 * escapan con JSON.stringify, que (como Python con ensure_ascii=False) solo escapa comillas,
 * barra invertida y controles U+0000..U+001F; las claves son ASCII, asi que el orden de .sort()
 * coincide con el de Python.
 */
function canonico(valor: unknown, clave?: string): string {
  if (valor === null) return 'null';
  if (typeof valor === 'boolean') return valor ? 'true' : 'false';
  if (typeof valor === 'number') {
    return clave !== undefined && CLAVES_FLOTANTES.has(clave)
      ? flotantePython(valor)
      : String(valor);
  }
  if (typeof valor === 'string') return JSON.stringify(valor);
  if (Array.isArray(valor)) return `[${valor.map((elemento) => canonico(elemento)).join(',')}]`;
  if (typeof valor === 'object') {
    const objeto = valor as Record<string, unknown>;
    const pares = Object.keys(objeto)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonico(objeto[k], k)}`);
    return `{${pares.join(',')}}`;
  }
  throw new Error(`Tipo no serializable: ${typeof valor}`);
}

/** El original del repositorio (la app empaqueta una copia identica, ver copiaContenido.test). */
function leerContenidoOriginal(): Json {
  const ruta = resolve(__dirname, '../../../contenido/contenido_prueba.json');
  return JSON.parse(readFileSync(ruta, 'utf8')) as Json;
}

const porNumero = (a: number, b: number) => a - b;
const porTexto = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Objeto del paquete como lo arma `serializar` de la API, a partir de contenido_prueba.json:
 * sin «aviso» ni «version.estado»; estaciones por orden, especies e insignias por codigo,
 * opciones por orden y especies de cada estacion por codigo.
 */
function objetoCanonico(numero: number, cambiar: (c: Json) => void = () => undefined): Json {
  const c = leerContenidoOriginal();
  delete c.aviso;
  delete c.version.estado;
  c.version.numero = numero;
  cambiar(c);
  c.estaciones.sort((a: Json, b: Json) => porNumero(a.orden, b.orden));
  for (const estacion of c.estaciones) {
    estacion.especies.sort(porTexto);
    estacion.desafio?.opciones.sort((a: Json, b: Json) => porNumero(a.orden, b.orden));
  }
  c.especies.sort((a: Json, b: Json) => porTexto(a.clave, b.clave));
  c.insignias.sort((a: Json, b: Json) => porTexto(a.codigo, b.codigo));
  return c;
}

const NOMBRE_ESPECIE_CON_ENE = '[PRUEBA] Ñandú del ñirre';
const TEXTO_ESTACION_CON_ENE = '[PRUEBA] Montaña, pequeña cañada y años de historia — ¿qué ñuble?';

/** Con ñ y una posicion no entera, para cubrir «24.0» y «12.5» en el mismo paquete. */
const conEneYDecimal = (c: Json) => {
  c.especies[0].nombre_comun = NOMBRE_ESPECIE_CON_ENE;
  c.estaciones[1].texto = TEXTO_ESTACION_CON_ENE;
  c.estaciones[1].pos_x = 12.5;
};

/** Texto exacto que publicaria la API (una linea, sin \n final). */
const paqueteCanonico = (numero: number) => canonico(objetoCanonico(numero, conEneYDecimal));

describe('paquete canonico de la API (sin aviso ni estado)', () => {
  describe('la fixture tiene la forma del generador canonico', () => {
    const texto = paqueteCanonico(3);
    const datos = JSON.parse(texto) as Json;

    it('una linea, sin espacios fuera de los textos, sin \\n final y claves ordenadas', () => {
      expect(texto).not.toMatch(/[\r\n]/);
      expect(texto.endsWith('}')).toBe(true);
      expect(texto.startsWith('{"especies":[{"clave":"ESP-01","descripcion":')).toBe(true);
      // Re-serializar lo leido da exactamente el mismo texto: ya es canonico (claves ordenadas,
      // separadores «,» y «:» sin espacios).
      expect(canonico(datos)).toBe(texto);
    });

    it('no trae «aviso» ni «version.estado»; en «version» solo «numero»', () => {
      expect(Object.keys(datos).sort()).toEqual(CLAVES_API.raiz);
      expect(Object.keys(datos.version)).toEqual(CLAVES_API.version);
      expect(texto).not.toContain('"aviso"');
      expect(texto).not.toContain('"estado"');
      expect(texto).not.toContain('PRUEBA"}'); // el antiguo version.estado = "PRUEBA"
    });

    it('cada objeto tiene exactamente las claves que produce contenido.serializar', () => {
      for (const estacion of datos.estaciones) {
        expect(Object.keys(estacion).sort()).toEqual(CLAVES_API.estacion);
        if (estacion.desafio !== null) {
          expect(Object.keys(estacion.desafio).sort()).toEqual(CLAVES_API.desafio);
          for (const opcion of estacion.desafio.opciones) {
            expect(Object.keys(opcion).sort()).toEqual(CLAVES_API.opcion);
          }
        }
      }
      for (const especie of datos.especies) {
        expect(Object.keys(especie).sort()).toEqual(CLAVES_API.especie);
      }
      for (const insignia of datos.insignias) {
        expect(Object.keys(insignia).sort()).toEqual(CLAVES_API.insignia);
      }
    });

    it('las posiciones van como flotantes de Python (24.0, 12.5) y los enteros sin .0', () => {
      expect(texto).toContain('"pos_x":24.0,"pos_y":86.0');
      expect(texto).toContain('"pos_x":12.5,"pos_y":66.0');
      expect(texto).not.toMatch(/"pos_[xy]":\d+[,}]/);
      expect(texto).toContain('"version":{"numero":3}');
      expect(texto).toContain('"umbral":8');
      expect(texto).toContain('"orden":1');
    });

    it('UTF-8 sin escapar: tildes y ñ van tal cual y pesan mas bytes que caracteres', () => {
      expect(texto).toContain('Ñandú del ñirre');
      expect(texto).toContain('Santa Bárbara');
      expect(texto).not.toMatch(/\\u00/i);
      expect(bytesUtf8(texto)).toBe(Buffer.byteLength(texto, 'utf8'));
      expect(bytesUtf8(texto)).toBeGreaterThan(texto.length);
    });
  });

  describe('(a) validador de la app', () => {
    it('acepta el paquete canonico tal como llega (JSON.parse del texto exacto)', () => {
      const resultado = validarContenido(JSON.parse(paqueteCanonico(3)));
      expect(resultado).toMatchObject({ valido: true });
      if (!resultado.valido) return;
      expect(resultado.contenido.version).toEqual({ numero: 3 });
      expect(resultado.contenido.aviso).toBeUndefined();
      // JSON.parse('24.0') === 24: para la app no hay diferencia entre 24 y 24.0.
      expect(resultado.contenido.estaciones[0].pos_x).toBe(24);
      expect(resultado.contenido.estaciones[1].pos_x).toBe(12.5);
    });

    it('acepta el contenido de prueba solo sin «aviso», solo sin «estado» o sin ambos', () => {
      const sinAviso = leerContenidoOriginal();
      delete sinAviso.aviso;
      const sinEstado = leerContenidoOriginal();
      delete sinEstado.version.estado;
      expect(validarContenido(sinAviso)).toMatchObject({ valido: true });
      expect(validarContenido(sinEstado)).toMatchObject({ valido: true });
      expect(validarContenido(objetoCanonico(3))).toMatchObject({ valido: true });
    });
  });

  describe('(b, c, d) instalacion con el actualizador en SQLite real', () => {
    let base: BaseDePrueba;
    let db: BaseDatos;
    let deps: Dependencias;
    let servidor: ServidorContenidoFalso;
    let actualizacion: DependenciasActualizacion;

    beforeEach(async () => {
      base = await crearBaseDePrueba();
      db = base.db;
      deps = dependenciasDePrueba();
      servidor = crearServidorContenidoFalso();
      actualizacion = {
        fetch: servidor.fetch,
        sha256Hex: async (texto) => sha256Node(texto),
        ahora: () => '2026-11-24T10:00:00.000Z',
        programar: crearRelojFalso().programar,
        urlBase: 'http://127.0.0.1:8000',
      };
    });

    afterEach(async () => {
      await base.limpiar();
    });

    const buscar = () => buscarContenidoNuevo(db, actualizacion, { ignorarIntervalo: true });

    /** Anuncio calculado sobre los BYTES UTF-8 del texto (como lo haria el servidor). */
    function publicarSobreBytes(numero: number, texto: string) {
      const bytes = Buffer.from(texto, 'utf8');
      const anuncio = {
        tamano_bytes: bytes.length,
        sha256: createHash('sha256').update(bytes).digest('hex'),
      };
      // Resguardo: el anuncio del servidor falso coincide con el calculado sobre los bytes.
      expect(anuncioDe(numero, texto)).toEqual({ numero, ...anuncio });
      servidor.publicar(numero, texto, anuncio);
      return anuncio;
    }

    it('(b) base sin contenido: instala la version canonica y guarda la huella de sus bytes', async () => {
      const texto = paqueteCanonico(3);
      const anuncio = publicarSobreBytes(3, texto);
      expect(anuncio.tamano_bytes).toBeGreaterThan(texto.length);

      expect(await buscar()).toEqual({
        estado: 'instalada',
        numero: 3,
        numero_anterior: null,
        conservadas: [],
      });
      expect(await versionContenidoInstalada(db)).toBe(3);
      expect(
        await db.primero('SELECT numero, huella FROM version_recorrido ORDER BY numero'),
      ).toEqual({ numero: 3, huella: anuncio.sha256 });
    });

    it('(b) estaciones, especies e insignias quedan leibles para una sesion', async () => {
      publicarSobreBytes(3, paqueteCanonico(3));
      expect(await buscar()).toMatchObject({ estado: 'instalada', numero: 3 });

      const { sesion } = await iniciarSesion(db, deps);
      const estaciones = await estacionesDeVersion(db, sesion.id_version);
      expect(estaciones.map((e) => e.codigo)).toEqual([
        'EST-01',
        'EST-02',
        'EST-03',
        'EST-04',
        'EST-05',
        'EST-06',
        'EST-07',
        'EST-08',
      ]);
      expect(estaciones.slice(0, 2).map((e) => [e.pos_x, e.pos_y])).toEqual([
        [24, 86],
        [12.5, 66],
      ]);
      expect(estaciones.map((e) => e.tiene_desafio)).toEqual([...Array(7).fill(true), false]);
      expect(estaciones[7].autoguiada).toBe(false);

      expect(await registrarVisita(db, { entrada: '2', metodo: 'manual' }, deps)).toMatchObject({
        estado: 'registrada',
      });
      const detalle = await detalleEstacion(db, sesion, 'EST-02');
      expect(detalle).toMatchObject({
        codigo: 'EST-02',
        nombre: 'Flora local',
        texto: TEXTO_ESTACION_CON_ENE,
        tiene_desafio: true,
      });
      expect(detalle?.especies.map((e) => e.nombre_comun)).toEqual([
        '[PRUEBA] Especie 3',
        '[PRUEBA] Especie 4',
      ]);

      const coleccion = await coleccionSesion(db, sesion);
      expect(coleccion.conteo).toEqual({ descubiertas: 2, total: 14 });
      expect(coleccion.porGrupo).toEqual({
        flora: { descubiertas: 2, total: 7 },
        fauna: { descubiertas: 0, total: 7 },
      });

      const insignias = await insigniasSesion(db, sesion);
      expect(insignias.total).toBe(4);
      expect(insignias.insignias.map((i) => [i.nombre, i.tipo_regla, i.umbral])).toEqual([
        ['Primeros pasos', 'estaciones_visitadas', 3],
        ['Naturalista', 'especies_descubiertas', 6],
        ['Mente curiosa', 'desafios_respondidos', 4],
        ['Pasaporte completo', 'recorrido_completo', 8],
      ]);
    });

    it('(b) sobre el contenido empaquetado (v3) instala la v4 canonica', async () => {
      await cargarContenido(db, leerContenidoPrueba(), deps);
      const anuncio = publicarSobreBytes(4, paqueteCanonico(4));
      expect(await buscar()).toEqual({
        estado: 'instalada',
        numero: 4,
        numero_anterior: 3,
        conservadas: [],
      });
      expect(await db.consultar('SELECT numero, huella FROM version_recorrido')).toEqual([
        { numero: 4, huella: anuncio.sha256 },
      ]);
    });

    it('(c) tildes y ñ se conservan en SQLite tal como vienen en el paquete', async () => {
      const origen = objetoCanonico(3, conEneYDecimal);
      publicarSobreBytes(3, canonico(origen));
      expect(await buscar()).toMatchObject({ estado: 'instalada' });

      expect(
        await db.consultar(
          'SELECT codigo, nombre, tema, texto, fuente FROM estacion ORDER BY orden',
        ),
      ).toEqual(
        origen.estaciones.map((e: Json) => ({
          codigo: e.codigo,
          nombre: e.nombre,
          tema: e.tema,
          texto: e.texto,
          fuente: e.fuente,
        })),
      );
      expect(
        await db.consultar(
          'SELECT nombre_comun, descripcion FROM especie ORDER BY nombre_cientifico',
        ),
      ).toEqual(
        [...origen.especies]
          .sort((a: Json, b: Json) => porTexto(a.nombre_cientifico, b.nombre_cientifico))
          .map((e: Json) => ({ nombre_comun: e.nombre_comun, descripcion: e.descripcion })),
      );
      expect(await db.consultar('SELECT descripcion FROM insignia ORDER BY codigo')).toEqual(
        origen.insignias.map((i: Json) => ({ descripcion: i.descripcion })),
      );
      expect(await db.consultar('SELECT texto FROM opcion ORDER BY id_opcion LIMIT 1')).toEqual([
        { texto: '[PRUEBA] Opción A (correcta)' },
      ]);

      // Y se leen igual por las consultas de la app.
      const { sesion } = await iniciarSesion(db, deps);
      await registrarVisita(db, { entrada: '1', metodo: 'manual' }, deps);
      await registrarVisita(db, { entrada: '6', metodo: 'manual' }, deps);
      expect((await detalleEstacion(db, sesion, 'EST-06'))?.nombre).toBe('Comuna de Santa Bárbara');
      const ene = (await coleccionSesion(db, sesion)).especies.find(
        (e) => e.descubierta && e.nombre_comun === NOMBRE_ESPECIE_CON_ENE,
      );
      expect(ene).toBeDefined();
      expect(await fichaEspecie(db, sesion, ene?.id_especie ?? -1)).toMatchObject({
        descubierta: true,
        nombre_comun: NOMBRE_ESPECIE_CON_ENE,
        descripcion: '[PRUEBA] Descripción de la especie 1.',
      });
    });

    // (d) Formas no canonicas de la MISMA version: hoy se aceptan (el texto se verifica tal cual
    // llega y luego JSON.parse ignora espacios y saltos de linea).
    it.each([
      ['con \\n final', (o: Json) => `${canonico(o)}\n`],
      ['con \\r\\n final', (o: Json) => `${canonico(o)}\r\n`],
      ['con sangria de 2 espacios', (o: Json) => JSON.stringify(o, null, 2)],
      ['con sangria y \\n final', (o: Json) => `${JSON.stringify(o, null, 2)}\n`],
    ])('(d) %s: tambien se instala', async (_nombre, serializar) => {
      const origen = objetoCanonico(3, conEneYDecimal);
      const texto = serializar(origen);
      expect(validarContenido(JSON.parse(texto))).toMatchObject({ valido: true });
      const anuncio = publicarSobreBytes(3, texto);
      expect(await buscar()).toMatchObject({ estado: 'instalada', numero: 3 });
      expect(await db.primero('SELECT huella FROM version_recorrido')).toEqual({
        huella: anuncio.sha256,
      });
      expect(await db.primero('SELECT nombre_comun FROM especie ORDER BY id_especie')).toEqual({
        nombre_comun: NOMBRE_ESPECIE_CON_ENE,
      });
    });

    it('(d) la huella es la del texto exacto: el canonico con \\n anunciado sin \\n no se instala', async () => {
      const origen = objetoCanonico(3, conEneYDecimal);
      const sinSalto = canonico(origen);
      servidor.publicar(3, `${sinSalto}\n`, anuncioDe(3, sinSalto));
      expect(await buscar()).toEqual({ estado: 'error', causa: 'tamano_incorrecto' });
      expect(await versionContenidoInstalada(db)).toBeNull();
    });
  });
});
