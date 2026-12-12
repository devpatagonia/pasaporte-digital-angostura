// Paquete canonico del servicio central (I1): la app se prueba contra los BYTES EXACTOS que genera
// la API (`generar_paquete` en api/app/contenido.py), guardados en contenido/referencia/:
//   - paquete_canonico.json: el paquete tal cual (UTF-8 sin BOM, una linea, claves ordenadas,
//     flotantes de Python como 46.0, sin salto de linea final);
//   - paquete_canonico.sha256.json: su huella SHA-256 y su tamano en bytes.
// La API regenera y compara esos archivos en sus pruebas (api/pruebas/test_paquete_referencia.py);
// aqui se leen como Buffer, sin re-serializar en TypeScript: si la API cambia su salida, cambia la
// referencia y estas pruebas la vuelven a pasar por el camino real del actualizador.
// Que detecta cada lado si alguien edita los archivos de referencia a mano:
//   - Jest detecta que el paquete cambie SIN recalcular paquete_canonico.sha256.json (la huella o el
//     tamano ya no coinciden) y que el cambio toque algo que la app lee o compara (claves, estaciones,
//     especies, insignias, opciones, textos que se guardan en SQLite).
//   - Solo pytest detecta que el paquete y su huella se editen de forma coherente entre si, o que se
//     cambie algo que Jest no compara (fuente, enunciado, retroalimentacion, licencia, lugar de
//     observacion), o que se edite contenido_fuente.json: pytest es la guarda de la fuente y de la
//     salida de `generar_paquete` (test_generar_paquete_da_exactamente_los_bytes_de_referencia).
// Se cubre: (1) los bytes del archivo coinciden con la huella y el tamano registrados; (2) el validador acepta el paquete y el actualizador lo instala
// en SQLite real con tildes, ñ y U+20BB7 intactos; (3) un byte alterado en memoria se rechaza
// (huella_incorrecta o tamano_incorrecto) sin instalar nada; (4) la misma version con «\n» final o
// con sangria tambien se acepta, pero la huella es siempre la del texto exacto.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import type { BaseDatos } from '@/datos/baseDatos';
import { coleccionSesion, fichaEspecie } from '@/datos/coleccion';
import { detalleEstacion, estacionesDeVersion } from '@/datos/consultas';
import type { Dependencias, DependenciasActualizacion } from '@/datos/dependencias';
import { insigniasSesion } from '@/datos/insignias';
import {
  crearBaseDePrueba,
  dependenciasDePrueba,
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
  crearAlmacenImagenesFalso,
  type AlmacenImagenesFalso,
} from './pruebas/almacenImagenesFalso';
import {
  crearServidorContenidoFalso,
  type ServidorContenidoFalso,
} from './pruebas/servidorContenidoFalso';

type Json = Record<string, any>;

const DIR_REFERENCIA = resolve(__dirname, '../../../contenido/referencia');
const RUTA_PAQUETE = resolve(DIR_REFERENCIA, 'paquete_canonico.json');
const RUTA_HUELLA = resolve(DIR_REFERENCIA, 'paquete_canonico.sha256.json');
const RUTA_IMAGEN_REFERENCIA = resolve(
  __dirname,
  '../../../contenido/imagenes/prueba_estacion_01.png',
);

/** Bytes del archivo tal cual estan en disco (sin decodificar ni normalizar). */
const leerBytesReferencia = (): Buffer => readFileSync(RUTA_PAQUETE);

interface HuellaRegistrada {
  sha256: string;
  tamano_bytes: number;
}

const leerHuellaRegistrada = (): HuellaRegistrada =>
  JSON.parse(readFileSync(RUTA_HUELLA, 'utf8')) as HuellaRegistrada;

const sha256Bytes = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');

/**
 * Decodifica como lo haria `respuesta.text()` del fetch: UTF-8 con reemplazo (U+FFFD) de las
 * secuencias invalidas. `ignoreBOM: true` deja un BOM eventual en el texto (no lo descarta), para
 * que nunca pase inadvertido.
 */
const decodificarComoFetch = (bytes: Uint8Array): string =>
  new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes);

/** Contenido de prueba v3 del repositorio (la app ya no lo empaqueta: empaqueta contenido_real). */
function leerContenidoOriginal(): Json {
  const ruta = resolve(__dirname, '../../../contenido/contenido_prueba.json');
  return JSON.parse(readFileSync(ruta, 'utf8')) as Json;
}

// Claves que produce `serializar` en api/app/contenido.py. Es el contrato de forma que la app
// espera; si la API agrega o quita una clave, la referencia cambia y esta prueba lo hace visible.
const CLAVES_API = {
  raiz: ['especies', 'estaciones', 'imagenes', 'insignias', 'version'],
  version: ['numero'],
  imagen: ['sha256', 'tamano_bytes', 'tipo_mime'],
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
    'origen_imagen',
    'pos_x',
    'pos_y',
    'tema',
    'texto',
    'texto_alternativo',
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
    'origen_imagen',
    'texto_alternativo',
  ],
  insignia: ['codigo', 'descripcion', 'nombre', 'tipo_regla', 'umbral'],
} as const;

// Textos esperados del contenido de referencia. El caracter de 4 bytes va escapado (U+20BB7, un
// ideograma CJK que NO es emoji) para no depender de como el editor guarde este archivo.
const CJK = '\u{20BB7}';
const NOMBRE_EST_01 = `[PRUEBA] Ñandú, pingüino y ${CJK}`;
const TEMA_EST_01 = '[PRUEBA] Acentos: á é í ó ú ü ñ Á É Í Ó Ú Ü Ñ ¿¡';
const TEXTO_EST_01 = `[PRUEBA] Texto de la estación 1 con un carácter de 4 bytes (${CJK}, U+20BB7) que no es emoji.`;
const TEXTO_EST_02 =
  '[PRUEBA] Línea uno con «comillas» y "dobles".\nLínea dos con barra \\ y tabulación\tfinal.';
const DESCRIPCION_ESP_02 = `[PRUEBA] Descripción con ñ y ${CJK}.`;
const OPCION_B = `[PRUEBA] Opción B con ${CJK}`;
/** U+20BB7 en UTF-8. */
const HEX_CJK = 'F0A0AEB7';

describe('paquete canonico de referencia (bytes exactos de la API)', () => {
  describe('(1) el archivo de referencia coincide con su huella registrada', () => {
    it('SHA-256 y tamano calculados sobre los bytes del archivo = paquete_canonico.sha256.json', () => {
      const bytes = leerBytesReferencia();
      const registrada = leerHuellaRegistrada();
      expect(registrada.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect({ sha256: sha256Bytes(bytes), tamano_bytes: bytes.length }).toEqual(registrada);
    });

    it('UTF-8 valido, sin BOM, una linea sin salto final y U+20BB7 en 4 bytes', () => {
      const bytes = leerBytesReferencia();
      expect([...bytes.subarray(0, 3)]).not.toEqual([0xef, 0xbb, 0xbf]);
      // Lanza si hay alguna secuencia UTF-8 invalida.
      const texto = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
      expect(texto.startsWith('{"especies":[')).toBe(true);
      expect(texto.endsWith('}')).toBe(true);
      expect(texto).not.toMatch(/[\r\n]/);
      expect(bytes.toString('hex').toUpperCase()).toContain(HEX_CJK);
      // El contador de bytes de la app da lo mismo que el archivo.
      expect(bytesUtf8(texto)).toBe(bytes.length);
      expect(bytesUtf8(texto)).toBeGreaterThan(texto.length);
    });

    it('trae exactamente las claves de contenido.serializar y los flotantes como 46.0', () => {
      const texto = decodificarComoFetch(leerBytesReferencia());
      const datos = JSON.parse(texto) as Json;
      expect(Object.keys(datos)).toEqual(CLAVES_API.raiz);
      expect(Object.keys(datos.version)).toEqual(CLAVES_API.version);
      for (const estacion of datos.estaciones) {
        expect(Object.keys(estacion)).toEqual(CLAVES_API.estacion);
        if (estacion.desafio !== null) {
          expect(Object.keys(estacion.desafio)).toEqual(CLAVES_API.desafio);
          for (const opcion of estacion.desafio.opciones) {
            expect(Object.keys(opcion)).toEqual(CLAVES_API.opcion);
          }
        }
      }
      for (const especie of datos.especies) {
        expect(Object.keys(especie)).toEqual(CLAVES_API.especie);
      }
      expect(datos.imagenes.length).toBeGreaterThan(0);
      for (const imagen of datos.imagenes) {
        expect(Object.keys(imagen)).toEqual(CLAVES_API.imagen);
      }
      for (const insignia of datos.insignias) {
        expect(Object.keys(insignia)).toEqual(CLAVES_API.insignia);
      }
      expect(texto).toContain('"pos_x":46.0,"pos_y":12.5');
      expect(texto).toContain('"pos_x":24.75,"pos_y":0.0');
      expect(texto).not.toMatch(/"pos_[xy]":\d+[,}]/);
    });
  });

  describe('validador de la app', () => {
    it('acepta el paquete de referencia tal como llega (JSON.parse del texto exacto)', () => {
      const resultado = validarContenido(JSON.parse(decodificarComoFetch(leerBytesReferencia())));
      if (!resultado.valido) {
        throw new Error(`El validador rechaza la referencia: ${resultado.errores.join(' | ')}`);
      }
      expect(resultado.contenido.version).toEqual({ numero: 1 });
      expect(resultado.contenido.aviso).toBeUndefined();
      // JSON.parse('46.0') === 46: para la app no hay diferencia entre 46 y 46.0.
      expect(resultado.contenido.estaciones.map((e) => [e.pos_x, e.pos_y])).toEqual([
        [24.75, 0],
        [46, 12.5],
      ]);
    });

    it('acepta el contenido de prueba completo solo sin «aviso», solo sin «estado» o sin ambos', () => {
      const sinAviso = leerContenidoOriginal();
      delete sinAviso.aviso;
      const sinEstado = leerContenidoOriginal();
      delete sinEstado.version.estado;
      const sinAmbos = leerContenidoOriginal();
      delete sinAmbos.aviso;
      delete sinAmbos.version.estado;
      expect(validarContenido(sinAviso)).toMatchObject({ valido: true });
      expect(validarContenido(sinEstado)).toMatchObject({ valido: true });
      expect(validarContenido(sinAmbos)).toMatchObject({ valido: true });
    });
  });

  describe('instalacion con el actualizador en SQLite real', () => {
    let base: BaseDePrueba;
    let db: BaseDatos;
    let deps: Dependencias;
    let servidor: ServidorContenidoFalso;
    let almacenImagenes: AlmacenImagenesFalso;
    let actualizacion: DependenciasActualizacion;

    beforeEach(async () => {
      base = await crearBaseDePrueba();
      db = base.db;
      deps = dependenciasDePrueba();
      servidor = crearServidorContenidoFalso();
      almacenImagenes = crearAlmacenImagenesFalso();
      almacenImagenes.registrarBytes(readFileSync(RUTA_IMAGEN_REFERENCIA));
      actualizacion = {
        fetch: servidor.fetch,
        // Como la app: SHA-256 de los bytes UTF-8 del texto recibido.
        sha256Hex: async (texto) => sha256Bytes(Buffer.from(texto, 'utf8')),
        almacenImagenes,
        ahora: () => '2026-11-24T10:00:00.000Z',
        programar: crearRelojFalso().programar,
        urlBase: 'http://127.0.0.1:8000',
      };
    });

    afterEach(async () => {
      await base.limpiar();
    });

    const buscar = () => buscarContenidoNuevo(db, actualizacion, { ignorarIntervalo: true });

    /**
     * Publica en el servidor falso el texto decodificado de `bytes`, anunciando la huella y el
     * tamano calculados sobre esos mismos bytes (como hace el servidor real).
     */
    function publicarBytes(bytes: Uint8Array) {
      const anuncio = { tamano_bytes: bytes.length, sha256: sha256Bytes(bytes) };
      servidor.publicar(1, decodificarComoFetch(bytes), anuncio);
      return anuncio;
    }

    async function nadaInstalado() {
      expect(await versionContenidoInstalada(db)).toBeNull();
      for (const tabla of ['version_recorrido', 'estacion', 'especie', 'insignia', 'opcion']) {
        expect(await db.primero(`SELECT COUNT(*) AS n FROM ${tabla}`)).toEqual({ n: 0 });
      }
    }

    it('(2) base sin contenido: instala la referencia y guarda la huella registrada', async () => {
      const anuncio = publicarBytes(leerBytesReferencia());
      expect(anuncio).toEqual(leerHuellaRegistrada());

      expect(await buscar()).toEqual({
        estado: 'instalada',
        numero: 1,
        numero_anterior: null,
        conservadas: [],
      });
      expect(await versionContenidoInstalada(db)).toBe(1);
      expect(await db.consultar('SELECT numero, huella FROM version_recorrido')).toEqual([
        { numero: 1, huella: anuncio.sha256 },
      ]);
    });

    it('(2) estaciones, especies e insignias quedan leibles para una sesion', async () => {
      publicarBytes(leerBytesReferencia());
      expect(await buscar()).toMatchObject({ estado: 'instalada', numero: 1 });

      const { sesion } = await iniciarSesion(db, deps);
      const estaciones = await estacionesDeVersion(db, sesion.id_version);
      expect(
        estaciones.map((e) => [e.codigo, e.pos_x, e.pos_y, e.autoguiada, e.tiene_desafio]),
      ).toEqual([
        ['EST-01', 24.75, 0, true, true],
        ['EST-02', 46, 12.5, false, false],
      ]);

      expect(await registrarVisita(db, { entrada: '1', metodo: 'manual' }, deps)).toMatchObject({
        estado: 'registrada',
      });
      const detalle = await detalleEstacion(db, sesion, 'EST-01');
      expect(detalle).toMatchObject({
        codigo: 'EST-01',
        nombre: NOMBRE_EST_01,
        tema: TEMA_EST_01,
        texto: TEXTO_EST_01,
        tiene_desafio: true,
      });
      expect(detalle?.especies.map((e) => e.nombre_comun)).toEqual([
        '[PRUEBA] Especie uno (flora)',
        '[PRUEBA] Especie dos (fauna)',
      ]);

      const coleccion = await coleccionSesion(db, sesion);
      expect(coleccion.conteo).toEqual({ descubiertas: 2, total: 2 });
      const fauna = coleccion.especies.find(
        (e) => e.descubierta && e.nombre_comun === '[PRUEBA] Especie dos (fauna)',
      );
      expect(fauna).toBeDefined();
      expect(await fichaEspecie(db, sesion, fauna?.id_especie ?? -1)).toMatchObject({
        descubierta: true,
        descripcion: DESCRIPCION_ESP_02,
        estado_conservacion: null,
      });

      const insignias = await insigniasSesion(db, sesion);
      expect(insignias.total).toBe(2);
      expect(insignias.insignias.map((i) => [i.nombre, i.tipo_regla, i.umbral])).toEqual([
        ['[PRUEBA] Primeros pasos', 'estaciones_visitadas', 1],
        ['[PRUEBA] Recorrido completo', 'recorrido_completo', 2],
      ]);
    });

    it('(2) tildes, ñ, U+20BB7, comillas, \\n, \\t y \\ se conservan en SQLite', async () => {
      publicarBytes(leerBytesReferencia());
      expect(await buscar()).toMatchObject({ estado: 'instalada' });

      expect(
        await db.consultar('SELECT codigo, nombre, tema, texto FROM estacion ORDER BY orden'),
      ).toEqual([
        { codigo: 'EST-01', nombre: NOMBRE_EST_01, tema: TEMA_EST_01, texto: TEXTO_EST_01 },
        {
          codigo: 'EST-02',
          nombre: '[PRUEBA] Estación guiada',
          tema: '[PRUEBA] Cierre sin desafío',
          texto: TEXTO_EST_02,
        },
      ]);
      // SQLite guarda U+20BB7 como un solo caracter de 4 bytes UTF-8 (no como dos sustitutos).
      expect(
        await db.primero(
          "SELECT length(nombre) AS caracteres, hex(nombre) AS hexa FROM estacion WHERE codigo = 'EST-01'",
        ),
      ).toEqual({
        caracteres: [...NOMBRE_EST_01].length,
        hexa: Buffer.from(NOMBRE_EST_01, 'utf8').toString('hex').toUpperCase(),
      });
      expect(Buffer.from(NOMBRE_EST_01, 'utf8').toString('hex').toUpperCase()).toContain(HEX_CJK);

      expect(
        await db.consultar('SELECT descripcion FROM especie ORDER BY nombre_cientifico'),
      ).toEqual([
        { descripcion: DESCRIPCION_ESP_02 },
        { descripcion: '[PRUEBA] Descripción de la especie uno.' },
      ]);
      expect(await db.consultar('SELECT texto FROM opcion ORDER BY orden')).toEqual([
        { texto: '[PRUEBA] Opción A (correcta)' },
        { texto: OPCION_B },
        { texto: '[PRUEBA] Opción C' },
      ]);
    });

    // (3) Se altera UNA copia en memoria; el archivo en disco no se toca (se comprueba al final).
    // El anuncio es el registrado para la referencia, como si el servidor entregara un paquete
    // distinto del que anuncio.
    it.each([
      [
        'una letra ASCII cambiada: mismo tamano, otra huella',
        (bytes: Buffer) => bytes.indexOf('Genus speciesuno'),
        0x47 ^ 0x67, // «G» -> «g»
        'huella_incorrecta',
      ],
      [
        'un byte de continuacion de U+20BB7 roto: el texto decodificado pesa otra cosa',
        (bytes: Buffer) => bytes.indexOf(Buffer.from(HEX_CJK, 'hex')) + 1,
        0xa0 ^ 0x58, // 0xA0 -> «X»: F0 58 AE B7 deja de ser UTF-8 valido
        'tamano_incorrecto',
      ],
    ] as const)(
      '(3) %s: se rechaza y no instala nada',
      async (_nombre, posicion, mascara, causa) => {
        const original = leerBytesReferencia();
        const registrada = leerHuellaRegistrada();
        const alterado = Buffer.from(original);
        const indice = posicion(alterado);
        expect(indice).toBeGreaterThan(0);
        alterado[indice] ^= mascara;
        expect(alterado.length).toBe(original.length);
        expect(Buffer.compare(alterado, original)).not.toBe(0);

        servidor.publicar(1, decodificarComoFetch(alterado), registrada);
        expect(await buscar()).toEqual({ estado: 'error', causa });
        await nadaInstalado();

        // El archivo en disco sigue intacto.
        expect(sha256Bytes(leerBytesReferencia())).toBe(registrada.sha256);
      },
    );

    // (4) Formas no canonicas de la MISMA version: hoy se aceptan (el texto se verifica tal cual
    // llega y luego JSON.parse ignora espacios y saltos de linea).
    it.each([
      ['con \\n final', (t: string) => `${t}\n`],
      ['con \\r\\n final', (t: string) => `${t}\r\n`],
      ['con sangria de 2 espacios', (t: string) => JSON.stringify(JSON.parse(t), null, 2)],
      ['con sangria y \\n final', (t: string) => `${JSON.stringify(JSON.parse(t), null, 2)}\n`],
    ])('(4) %s: tambien se instala', async (_nombre, reescribir) => {
      const texto = reescribir(decodificarComoFetch(leerBytesReferencia()));
      expect(validarContenido(JSON.parse(texto))).toMatchObject({ valido: true });
      const anuncio = publicarBytes(Buffer.from(texto, 'utf8'));
      expect(anuncio.sha256).not.toBe(leerHuellaRegistrada().sha256);
      expect(await buscar()).toMatchObject({ estado: 'instalada', numero: 1 });
      expect(await db.primero('SELECT huella FROM version_recorrido')).toEqual({
        huella: anuncio.sha256,
      });
      expect(await db.primero("SELECT nombre FROM estacion WHERE codigo = 'EST-01'")).toEqual({
        nombre: NOMBRE_EST_01,
      });
    });

    it('(4) la huella es la del texto exacto: la referencia con \\n final y su anuncio registrado no se instala', async () => {
      const texto = `${decodificarComoFetch(leerBytesReferencia())}\n`;
      servidor.publicar(1, texto, leerHuellaRegistrada());
      expect(await buscar()).toEqual({ estado: 'error', causa: 'tamano_incorrecto' });
      await nadaInstalado();
    });
  });
});
