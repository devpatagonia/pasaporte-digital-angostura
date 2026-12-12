// Descarga atomica de imagenes en actualizaciones de contenido (parte 6f, RNF12, RN01):
// concurrencia acotada a 4, verificacion de tamano y SHA-256 binario, rollback total si falla
// cualquier imagen, tope total <= 80 MB y purga respetando versiones conservadas.
import type { BaseDatos } from '@/datos/baseDatos';
import { cargarContenido } from '@/datos/cargaContenido';
import { detalleEstacion } from '@/datos/consultas';
import type { Dependencias, DependenciasActualizacion } from '@/datos/dependencias';
import {
  crearBaseDePrueba,
  dependenciasDePrueba,
  leerContenidoPrueba,
  type BaseDePrueba,
} from '@/datos/pruebas/utilidades';
import { versionContenidoInstalada } from '@/datos/repoActualizacion';
import { cerrarSesion, iniciarSesion } from '@/datos/repoSesion';
import { registrarVisita } from '@/datos/repoVisitas';
import {
  CONCURRENCIA_DESCARGA_IMAGENES,
  nombreArchivoImagen,
  type ImagenManifiesto,
  type TipoMimeImagen,
} from '@/dominio/imagenes';
import { crearRelojFalso } from '@/sincronizacion/pruebas/servidorFalso';

import { buscarContenidoNuevo } from './actualizadorContenido';
import {
  crearAlmacenImagenesFalso,
  sha256BinarioNode,
  type AlmacenImagenesFalso,
} from './pruebas/almacenImagenesFalso';
import {
  crearServidorContenidoFalso,
  sha256Node,
  type ServidorContenidoFalso,
} from './pruebas/servidorContenidoFalso';

type Json = Record<string, any>;

function bytesSinteticos(etiqueta: string, tamano = 512): Uint8Array {
  const buf = new Uint8Array(tamano);
  const texto = Buffer.from(etiqueta, 'utf8');
  for (let i = 0; i < tamano; i += 1) {
    buf[i] = texto[i % texto.length] ^ (i & 0xff);
  }
  return buf;
}

interface EntradaImagenPrueba {
  bytes: Uint8Array;
  sha256: string;
  mime: TipoMimeImagen;
  manifiesto: ImagenManifiesto;
  nombre: string;
}

function imagenDePrueba(etiqueta: string, mime: TipoMimeImagen = 'image/png'): EntradaImagenPrueba {
  const bytes = bytesSinteticos(etiqueta, 600);
  const sha256 = sha256BinarioNode(bytes);
  return {
    bytes,
    sha256,
    mime,
    manifiesto: { sha256, tamano_bytes: bytes.byteLength, tipo_mime: mime },
    nombre: nombreArchivoImagen(sha256, mime),
  };
}

function paqueteConImagenes(
  numero: number,
  imagenesPorEstacion: EntradaImagenPrueba[],
  especieImg?: EntradaImagenPrueba,
): string {
  const contenido = leerContenidoPrueba() as Json;
  contenido.version = { numero, estado: 'PRUEBA' };
  for (const est of contenido.estaciones as Json[]) {
    est.imagen = null;
    est.licencia_imagen = null;
    est.origen_imagen = null;
    est.texto_alternativo = null;
  }
  for (const esp of contenido.especies as Json[]) {
    esp.imagen = null;
    esp.licencia_imagen = null;
    esp.origen_imagen = null;
    esp.texto_alternativo = null;
  }
  const manifiestoPorSha = new Map<string, ImagenManifiesto>();

  imagenesPorEstacion.forEach((img, idx) => {
    contenido.estaciones[idx].imagen = img.sha256;
    contenido.estaciones[idx].licencia_imagen = '[PRUEBA] CC BY 4.0';
    contenido.estaciones[idx].origen_imagen = '[PRUEBA] Equipo Angostura';
    contenido.estaciones[idx].texto_alternativo = `[PRUEBA] Vista estacion ${idx + 1}`;
    manifiestoPorSha.set(img.sha256, img.manifiesto);
  });

  if (especieImg !== undefined) {
    contenido.especies[0].imagen = especieImg.sha256;
    contenido.especies[0].licencia_imagen = '[PRUEBA] CC BY 4.0';
    contenido.especies[0].origen_imagen = '[PRUEBA] Arboretum Angostura';
    contenido.especies[0].texto_alternativo = '[PRUEBA] Especie nativa';
    manifiestoPorSha.set(especieImg.sha256, especieImg.manifiesto);
  }

  contenido.imagenes = [...manifiestoPorSha.values()].sort((a, b) =>
    a.sha256.localeCompare(b.sha256),
  );
  return JSON.stringify(contenido);
}

describe('descarga atomica de imagenes y purga RN01 (parte 6f)', () => {
  let base: BaseDePrueba;
  let db: BaseDatos;
  let deps: Dependencias;
  let servidor: ServidorContenidoFalso;
  let almacen: AlmacenImagenesFalso;
  let actualizacion: DependenciasActualizacion;

  beforeEach(async () => {
    base = await crearBaseDePrueba();
    db = base.db;
    deps = dependenciasDePrueba();
    await cargarContenido(db, leerContenidoPrueba(), deps);
    servidor = crearServidorContenidoFalso();
    almacen = crearAlmacenImagenesFalso();
    actualizacion = {
      fetch: servidor.fetch,
      sha256Hex: async (texto) => sha256Node(texto),
      almacenImagenes: almacen,
      ahora: () => '2026-11-30T12:00:00.000Z',
      programar: crearRelojFalso().programar,
      urlBase: 'http://127.0.0.1:8000',
    };
  });

  afterEach(async () => {
    await base.limpiar();
  });

  const buscar = () => buscarContenidoNuevo(db, actualizacion, { ignorarIntervalo: true });

  it('descarga integra con concurrencia acotada a 4, verifica SHA-256 binario y activa SQLite', async () => {
    const imgs = [1, 2, 3, 4, 5, 6].map((n) =>
      imagenDePrueba(`img-v4-${n}`, n % 2 === 0 ? 'image/jpeg' : 'image/webp'),
    );
    for (const img of imgs) {
      almacen.registrarBytes(img.bytes, 15);
    }

    servidor.publicar(4, paqueteConImagenes(4, imgs, imgs[0]));
    const resultado = await buscar();

    expect(resultado).toEqual({
      estado: 'instalada',
      numero: 4,
      numero_anterior: 3,
      conservadas: [],
    });
    expect(almacen.concurrenciaMaxima).toBeLessThanOrEqual(CONCURRENCIA_DESCARGA_IMAGENES);
    expect(almacen.concurrenciaMaxima).toBe(CONCURRENCIA_DESCARGA_IMAGENES);
    expect(almacen.temporales.size).toBe(0);
    expect(await almacen.listarArchivos()).toEqual(imgs.map((i) => i.nombre).sort());
    expect(await versionContenidoInstalada(db)).toBe(4);

    // Las peticiones HTTP no llevan credenciales ni datos del visitante.
    for (const llamada of servidor.llamadas) {
      expect(llamada.cabeceras.Authorization).toBeUndefined();
    }

    const { sesion } = await iniciarSesion(db, deps);
    await registrarVisita(db, { entrada: 'EST-01', metodo: 'manual' }, deps);
    const est01 = await detalleEstacion(db, sesion, 'EST-01');
    expect(est01).toMatchObject({
      imagen_sha256: imgs[0].sha256,
      tipo_mime: imgs[0].mime,
      licencia_imagen: '[PRUEBA] CC BY 4.0',
      origen_imagen: '[PRUEBA] Equipo Angostura',
      texto_alternativo: '[PRUEBA] Vista estacion 1',
    });
  });

  it('SHA-256 alterado (mismo tamano, bytes distintos): rechaza, limpia temporales y conserva v3', async () => {
    const img = imagenDePrueba('img-alterada', 'image/png');
    const alterada = Uint8Array.from(img.bytes);
    alterada[0] ^= 0xff;
    almacen.registrarRespuesta(img.sha256, { tipo: 'bytes', datos: alterada });

    servidor.publicar(4, paqueteConImagenes(4, [img]));
    const resultado = await buscar();

    expect(resultado).toEqual({ estado: 'error', causa: 'huella_incorrecta' });
    expect(almacen.temporales.size).toBe(0);
    expect(almacen.definitivos.size).toBe(0);
    expect(await versionContenidoInstalada(db)).toBe(3);
  });

  it('vuelve a descargar una imagen local con un byte cambiado y el mismo tamaño', async () => {
    const img = imagenDePrueba('archivo-local-dañado');
    const alterada = Uint8Array.from(img.bytes);
    alterada[0] ^= 0xff;
    almacen.definitivos.set(img.nombre, alterada);
    almacen.registrarBytes(img.bytes);
    servidor.publicar(4, paqueteConImagenes(4, [img]));

    expect(await buscar()).toMatchObject({ estado: 'instalada', numero: 4 });
    expect(almacen.descargas).toEqual([`${actualizacion.urlBase}/api/v1/imagenes/${img.sha256}`]);
    expect(almacen.definitivos.get(img.nombre)).toEqual(img.bytes);
  });

  it('tamano real distinto al declarado en el manifiesto: rechaza y conserva v3 intacta', async () => {
    const img = imagenDePrueba('img-tamano', 'image/jpeg');
    almacen.registrarRespuesta(img.sha256, {
      tipo: 'bytes',
      datos: img.bytes.subarray(0, img.bytes.byteLength - 10),
    });

    servidor.publicar(4, paqueteConImagenes(4, [img]));
    const resultado = await buscar();

    expect(resultado).toEqual({ estado: 'error', causa: 'tamano_incorrecto' });
    expect(almacen.temporales.size).toBe(0);
    expect(almacen.definitivos.size).toBe(0);
    expect(await versionContenidoInstalada(db)).toBe(3);
  });

  it('fallo a mitad de varias imagenes: descarta temporales y deja la version anterior intacta', async () => {
    const imgs = [1, 2, 3, 4, 5].map((n) => imagenDePrueba(`mitad-${n}`, 'image/png'));
    almacen.registrarBytes(imgs[0].bytes);
    almacen.registrarBytes(imgs[1].bytes);
    almacen.registrarBytes(imgs[2].bytes);
    almacen.registrarRespuesta(imgs[3].sha256, { tipo: 'servidor', estadoHttp: 500 });
    almacen.registrarBytes(imgs[4].bytes);

    servidor.publicar(4, paqueteConImagenes(4, imgs));
    const resultado = await buscar();

    expect(resultado).toEqual({ estado: 'error', causa: 'servidor', estado_http: 500 });
    expect(almacen.temporales.size).toBe(0);
    expect(almacen.definitivos.size).toBe(0);
    expect(await versionContenidoInstalada(db)).toBe(3);
  });

  it('purga solo archivos no referenciados por ninguna version conservada (RN01)', async () => {
    const soloV4 = imagenDePrueba('solo-v4', 'image/png');
    const compartida = imagenDePrueba('compartida-v4-v5', 'image/webp');
    const soloV5 = imagenDePrueba('solo-v5', 'image/jpeg');
    almacen.registrarBytes(soloV4.bytes);
    almacen.registrarBytes(compartida.bytes);
    almacen.registrarBytes(soloV5.bytes);

    // 1. Instalar v4 con soloV4 y compartida.
    servidor.publicar(4, paqueteConImagenes(4, [soloV4, compartida]));
    expect(await buscar()).toMatchObject({ estado: 'instalada', numero: 4 });
    expect(await almacen.listarArchivos()).toEqual([compartida.nombre, soloV4.nombre].sort());

    // 2. Iniciar sesion activa en v4 (RN01: v4 debe conservarse al instalar v5).
    const { sesion: sesionV4 } = await iniciarSesion(db, deps);
    await registrarVisita(db, { entrada: 'EST-01', metodo: 'qr' }, deps);

    // 3. Instalar v5 con compartida (ya esta en disco: no se redescarga) y soloV5.
    const descargasAntes = almacen.descargas.length;
    servidor.publicar(5, paqueteConImagenes(5, [compartida, soloV5]));
    expect(await buscar()).toEqual({
      estado: 'instalada',
      numero: 5,
      numero_anterior: 4,
      conservadas: [4],
    });
    // compartida no se descargo de nuevo; solo soloV5.
    expect(almacen.descargas.length).toBe(descargasAntes + 1);
    // Las tres siguen en disco porque v4 esta conservada para sesionV4!
    expect(await almacen.listarArchivos()).toEqual(
      [compartida.nombre, soloV4.nombre, soloV5.nombre].sort(),
    );

    // 4. Al eliminarse sesionV4 y llegar v6 (con solo soloV5), v4 se purga de SQLite y
    //    soloV4 y compartida se borran del disco; soloV5 se conserva.
    await cerrarSesion(db, sesionV4.uuid_sesion, deps);
    await db.ejecutar('DELETE FROM visita_estacion WHERE uuid_sesion = ?', [sesionV4.uuid_sesion]);
    await db.ejecutar('DELETE FROM sesion WHERE uuid_sesion = ?', [sesionV4.uuid_sesion]);

    servidor.publicar(6, paqueteConImagenes(6, [soloV5]));
    expect(await buscar()).toEqual({
      estado: 'instalada',
      numero: 6,
      numero_anterior: 5,
      conservadas: [],
    });
    expect(await almacen.listarArchivos()).toEqual([soloV5.nombre]);
  });

  it('la purga de A bloquea a B incluso si usa otra instancia del candado de búsqueda', async () => {
    const imagenA = imagenDePrueba('instalador-a');
    const imagenB = imagenDePrueba('instalador-b');
    almacen.registrarBytes(imagenA.bytes);
    almacen.registrarBytes(imagenB.bytes);
    servidor.publicar(4, paqueteConImagenes(4, [imagenA]));

    const inicioPurga = Promise.withResolvers<void>();
    const continuarPurga = Promise.withResolvers<void>();
    const listar = almacen.listarArchivos;
    jest.spyOn(almacen, 'listarArchivos').mockImplementationOnce(async () => {
      inicioPurga.resolve();
      await continuarPurga.promise;
      return listar();
    });
    const primera = buscar();
    await inicioPurga.promise;

    servidor.publicar(5, paqueteConImagenes(5, [imagenB]));
    // Otra identidad de BaseDatos accede a la misma SQLite y al mismo directorio.
    const segunda = buscarContenidoNuevo({ ...db }, actualizacion, { ignorarIntervalo: true }).then(
      async (resultado) => {
        const { sesion } = await iniciarSesion(db, deps);
        await registrarVisita(db, { entrada: 'EST-01', metodo: 'qr' }, deps);
        return { resultado, sesion };
      },
    );
    const versionDurantePurga = await Promise.race([
      segunda.then(({ sesion }) => sesion.id_version),
      new Promise<null>((resolver) => setImmediate(() => resolver(null))),
    ]);
    continuarPurga.resolve();
    expect(await primera).toMatchObject({ estado: 'instalada', numero: 4 });
    const { resultado, sesion } = await segunda;
    expect(versionDurantePurga).toBeNull();
    expect(resultado).toMatchObject({ estado: 'instalada', numero: 5 });
    expect(await detalleEstacion(db, sesion, 'EST-01')).toMatchObject({
      imagen_sha256: imagenB.sha256,
    });
    expect(await listar()).toEqual([imagenB.nombre]);
  });
});
