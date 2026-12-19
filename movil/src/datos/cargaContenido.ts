// Carga del contenido del recorrido en SQLite (HU02) y recarga por version (Informe 2, SP2.4).
// Valida primero (logica pura) y luego escribe todo en UNA transaccion: si algo falla, la base
// queda exactamente como estaba (la version anterior completa).
//
// Versiones (RN01): las tablas de contenido guardan varias versiones a la vez, separadas por
// id_version. Al instalar una version MAS RECIENTE:
//   1. se inserta completa con un id_version nuevo (los id de estacion, especie, desafio, opcion
//      e insignia son nuevos; los de la version anterior no se tocan);
//   2. se eliminan las versiones anteriores que ya nadie usa (purgarVersionesSinUso).
// Una version anterior que alguna sesion (activa o cerrada) usa se CONSERVA: sus visitas,
// respuestas e insignias obtenidas apuntan a esas filas por clave foranea, y la sesion sigue en
// su version hasta cerrarse. Las sesiones nuevas toman la version vigente (la de mayor numero).
// Nunca se modifican ni borran datos del visitante (sesion, visitas, respuestas, insignias
// obtenidas, eventos).
import { bytesUtf8, TAMANO_MAXIMO_PAQUETE } from '@/dominio/actualizacion';
import { validarContenido, type ContenidoRecorrido } from '@/dominio/contenido';
import { tamanoTotalImagenes, type TipoMimeImagen } from '@/dominio/imagenes';

import type { BaseDatos, Ejecutor } from './baseDatos';
import type { Dependencias } from './dependencias';

export type ResultadoCarga =
  /** Se instalo la version del paquete. `conservadas`: numeros anteriores que siguen en uso. */
  | { estado: 'instalada'; id_version: number; numero: number; conservadas: number[] }
  /** El paquete trae la misma versión vigente. Puede completar las imágenes empaquetadas de v3. */
  | { estado: 'ya_instalada'; id_version: number; numero: number }
  /**
   * El paquete no se instala y se conserva la version vigente (id_version, numero): es mas
   * antiguo que lo instalado o no es valido. La app sigue funcionando con lo instalado.
   */
  | {
      estado: 'descartada';
      motivo: 'version_anterior';
      id_version: number;
      numero: number;
      numero_paquete: number;
    }
  | {
      estado: 'descartada';
      motivo: 'contenido_invalido';
      id_version: number;
      numero: number;
      errores: string[];
    }
  /** Contenido invalido y no hay nada instalado: error de arranque. */
  | { estado: 'invalido'; errores: string[] };

export interface VersionVigente {
  id_version: number;
  numero: number;
}

const aEntero = (valor: boolean): number => (valor ? 1 : 0);

/**
 * Version vigente: la de mayor numero (solo se instalan versiones mas recientes). Unica consulta
 * de la version vigente; la usan la carga de contenido y el inicio de sesion (RN01).
 * Devuelve null si aun no hay contenido instalado.
 */
export function versionVigente(ejecutor: Ejecutor): Promise<VersionVigente | null> {
  return ejecutor.primero<VersionVigente>(
    'SELECT id_version, numero FROM version_recorrido ORDER BY numero DESC LIMIT 1',
  );
}

async function insertarContenido(
  tx: Ejecutor,
  contenido: ContenidoRecorrido,
  instaladaEn: string,
  huella: string | null,
): Promise<number> {
  const { ultimoId: idVersion } = await tx.ejecutar(
    'INSERT INTO version_recorrido (numero, huella, instalada_en) VALUES (?, ?, ?)',
    [contenido.version.numero, huella, instaladaEn],
  );

  const mimePorSha = new Map<string, TipoMimeImagen>(
    (contenido.imagenes ?? []).map((img) => [img.sha256, img.tipo_mime]),
  );

  const idPorClave = new Map<string, number>();
  for (const especie of contenido.especies) {
    const sha = especie.imagen;
    const mime = sha !== null ? (mimePorSha.get(sha) ?? null) : null;
    const { ultimoId } = await tx.ejecutar(
      `INSERT INTO especie (id_version, nombre_comun, nombre_cientifico, grupo, estado_conservacion,
                            descripcion, lugar_observacion, imagen, imagen_sha256, tipo_mime,
                            licencia_imagen, origen_imagen, texto_alternativo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        idVersion,
        especie.nombre_comun,
        especie.nombre_cientifico,
        especie.grupo,
        especie.estado_conservacion,
        especie.descripcion,
        especie.lugar_observacion,
        sha,
        sha,
        mime,
        especie.licencia_imagen ?? null,
        especie.origen_imagen ?? null,
        especie.texto_alternativo ?? null,
      ],
    );
    idPorClave.set(especie.clave, ultimoId);
  }

  for (const estacion of contenido.estaciones) {
    const sha = estacion.imagen;
    const mime = sha !== null ? (mimePorSha.get(sha) ?? null) : null;
    const { ultimoId: idEstacion } = await tx.ejecutar(
      `INSERT INTO estacion (id_version, codigo, nombre, tema, orden, autoguiada, pos_x, pos_y,
                             texto, fuente, imagen, imagen_sha256, tipo_mime,
                             licencia_imagen, origen_imagen, texto_alternativo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        idVersion,
        estacion.codigo,
        estacion.nombre,
        estacion.tema,
        estacion.orden,
        aEntero(estacion.autoguiada),
        estacion.pos_x,
        estacion.pos_y,
        estacion.texto,
        estacion.fuente,
        sha,
        sha,
        mime,
        estacion.licencia_imagen ?? null,
        estacion.origen_imagen ?? null,
        estacion.texto_alternativo ?? null,
      ],
    );
    for (const clave of estacion.especies) {
      // La validacion garantiza que la clave existe.
      await tx.ejecutar('INSERT INTO estacion_especie (id_estacion, id_especie) VALUES (?, ?)', [
        idEstacion,
        idPorClave.get(clave) ?? null,
      ]);
    }
    if (estacion.desafio !== null) {
      const { ultimoId: idDesafio } = await tx.ejecutar(
        'INSERT INTO desafio (id_estacion, enunciado, retroalimentacion) VALUES (?, ?, ?)',
        [idEstacion, estacion.desafio.enunciado, estacion.desafio.retroalimentacion],
      );
      for (const opcion of estacion.desafio.opciones) {
        await tx.ejecutar(
          'INSERT INTO opcion (id_desafio, orden, texto, es_correcta) VALUES (?, ?, ?, ?)',
          [idDesafio, opcion.orden, opcion.texto, aEntero(opcion.es_correcta)],
        );
      }
    }
  }

  for (const insignia of contenido.insignias) {
    await tx.ejecutar(
      `INSERT INTO insignia (id_version, codigo, nombre, descripcion, tipo_regla, umbral)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        idVersion,
        insignia.codigo,
        insignia.nombre,
        insignia.descripcion,
        insignia.tipo_regla,
        insignia.umbral,
      ],
    );
  }
  return idVersion;
}

/**
 * Elimina el contenido de las versiones distintas de `idVigente` que ya nadie usa: ninguna sesion
 * (activa o cerrada) las tiene asociadas y ningun registro del visitante apunta a sus filas.
 * La segunda condicion es redundante con la primera (los repositorios solo registran contra la
 * version de la sesion), pero garantiza que la purga nunca rompa una clave foranea.
 * Debe llamarse dentro de una transaccion. Devuelve los numeros de version eliminados.
 * Tambien sirve tras borrar sesiones (HU14, etapa 6).
 */
export async function purgarVersionesSinUso(tx: Ejecutor, idVigente: number): Promise<number[]> {
  const purgables = await tx.consultar<VersionVigente>(
    `SELECT v.id_version, v.numero FROM version_recorrido v
      WHERE v.id_version <> ?
        AND NOT EXISTS (SELECT 1 FROM sesion s WHERE s.id_version = v.id_version)
        AND NOT EXISTS (SELECT 1 FROM visita_estacion x
                          JOIN estacion e ON e.id_estacion = x.id_estacion
                         WHERE e.id_version = v.id_version)
        AND NOT EXISTS (SELECT 1 FROM respuesta_desafio r
                          JOIN opcion o ON o.id_opcion = r.id_opcion
                          JOIN desafio d ON d.id_desafio = o.id_desafio
                          JOIN estacion e ON e.id_estacion = d.id_estacion
                         WHERE e.id_version = v.id_version)
        AND NOT EXISTS (SELECT 1 FROM respuesta_desafio r
                          JOIN desafio d ON d.id_desafio = r.id_desafio
                          JOIN estacion e ON e.id_estacion = d.id_estacion
                         WHERE e.id_version = v.id_version)
        AND NOT EXISTS (SELECT 1 FROM insignia_obtenida io
                          JOIN insignia i ON i.id_insignia = io.id_insignia
                         WHERE i.id_version = v.id_version)
        AND NOT EXISTS (SELECT 1 FROM ronda_quiz q
                          JOIN estacion e ON e.id_estacion = q.id_estacion
                         WHERE e.id_version = v.id_version)
      ORDER BY v.numero`,
    [idVigente],
  );
  for (const { id_version: id } of purgables) {
    // Hijos antes que padres (claves foraneas activas).
    await tx.ejecutar(
      `DELETE FROM opcion WHERE id_desafio IN
         (SELECT d.id_desafio FROM desafio d JOIN estacion e ON e.id_estacion = d.id_estacion
           WHERE e.id_version = ?)`,
      [id],
    );
    await tx.ejecutar(
      'DELETE FROM desafio WHERE id_estacion IN (SELECT id_estacion FROM estacion WHERE id_version = ?)',
      [id],
    );
    await tx.ejecutar(
      `DELETE FROM estacion_especie
        WHERE id_estacion IN (SELECT id_estacion FROM estacion WHERE id_version = ?)
           OR id_especie IN (SELECT id_especie FROM especie WHERE id_version = ?)`,
      [id, id],
    );
    await tx.ejecutar('DELETE FROM estacion WHERE id_version = ?', [id]);
    await tx.ejecutar('DELETE FROM especie WHERE id_version = ?', [id]);
    await tx.ejecutar('DELETE FROM insignia WHERE id_version = ?', [id]);
    await tx.ejecutar('DELETE FROM version_recorrido WHERE id_version = ?', [id]);
  }
  return purgables.map((version) => version.numero);
}

export interface ReferenciaImagenLocal {
  sha256: string;
  tipo_mime: TipoMimeImagen;
}

/**
 * Imagenes referenciadas por TODAS las versiones conservadas en SQLite (vigente y anteriores en
 * uso por sesiones, RN01). Sirve para purgar solo los archivos locales sin ninguna referencia.
 */
export function imagenesReferenciadasEnBase(ejecutor: Ejecutor): Promise<ReferenciaImagenLocal[]> {
  return ejecutor.consultar<ReferenciaImagenLocal>(
    `SELECT DISTINCT imagen_sha256 AS sha256, tipo_mime FROM estacion
      WHERE imagen_sha256 IS NOT NULL AND tipo_mime IS NOT NULL
     UNION
     SELECT DISTINCT imagen_sha256 AS sha256, tipo_mime FROM especie
      WHERE imagen_sha256 IS NOT NULL AND tipo_mime IS NOT NULL
     ORDER BY sha256`,
  );
}

async function completarImagenesV3(tx: Ejecutor, contenido: ContenidoRecorrido): Promise<void> {
  const manifiesto = contenido.imagenes ?? [];
  if (manifiesto.length === 0) return;
  // Una versión instalada por descarga tiene huella y conserva su contenido publicado (RN01).
  const version = await tx.primero<{ id_version: number }>(
    'SELECT id_version FROM version_recorrido WHERE numero = 3 AND huella IS NULL',
  );
  if (version === null) return;
  const mimePorSha = new Map(manifiesto.map((imagen) => [imagen.sha256, imagen.tipo_mime]));

  for (const estacion of contenido.estaciones) {
    if (estacion.imagen === null) continue;
    await tx.ejecutar(
      `UPDATE estacion SET imagen = ?, imagen_sha256 = ?, tipo_mime = ?,
          licencia_imagen = ?, origen_imagen = ?, texto_alternativo = ?
        WHERE id_version = ? AND codigo = ? AND imagen_sha256 IS NULL`,
      [
        estacion.imagen,
        estacion.imagen,
        mimePorSha.get(estacion.imagen) ?? null,
        estacion.licencia_imagen ?? null,
        estacion.origen_imagen ?? null,
        estacion.texto_alternativo ?? null,
        version.id_version,
        estacion.codigo,
      ],
    );
  }
  for (const especie of contenido.especies) {
    if (especie.imagen === null) continue;
    // SQLite no guarda la clave del JSON. La v3 empaquetada identifica esta especie por sus nombres y grupo.
    await tx.ejecutar(
      `UPDATE especie SET imagen = ?, imagen_sha256 = ?, tipo_mime = ?,
          licencia_imagen = ?, origen_imagen = ?, texto_alternativo = ?
        WHERE id_version = ? AND nombre_comun = ? AND nombre_cientifico = ? AND grupo = ?
          AND imagen_sha256 IS NULL`,
      [
        especie.imagen,
        especie.imagen,
        mimePorSha.get(especie.imagen) ?? null,
        especie.licencia_imagen ?? null,
        especie.origen_imagen ?? null,
        especie.texto_alternativo ?? null,
        version.id_version,
        especie.nombre_comun,
        especie.nombre_cientifico,
        especie.grupo,
      ],
    );
  }
}

export interface OpcionesCarga {
  /**
   * SHA-256 (hex) del paquete descargado del servidor, ya verificado (etapa 5c). Se guarda en
   * version_recorrido.huella; el contenido empaquetado en la app no tiene huella (NULL).
   */
  huella?: string | null;
  /** Largo del JSON descargado. El contenido empaquetado se mide como JSON compacto UTF-8. */
  tamanoJsonBytes?: number;
  /** Solo en el arranque con contenido empaquetado. */
  completarImagenesEmpaquetadas?: boolean;
}

/**
 * Instala el contenido si no hay version instalada o si el paquete es MAS RECIENTE que la
 * vigente (ver encabezado). En el arranque puede completar las imágenes de la v3 empaquetada.
 * Paquete mas antiguo o invalido con
 * algo instalado: lo descarta y conserva lo instalado. Invalido sin nada instalado: 'invalido'.
 * Un error de SQLite a mitad revierte la transaccion completa (queda la version anterior
 * intacta) y se propaga. Es el UNICO cargador: lo usan el arranque (JSON empaquetado) y la
 * actualizacion desde el servidor (src/actualizacion), con la misma validacion y las mismas reglas.
 */
export async function cargarContenido(
  db: BaseDatos,
  datos: unknown,
  dependencias: Pick<Dependencias, 'ahora'>,
  opciones: OpcionesCarga = {},
): Promise<ResultadoCarga> {
  let validacion = validarContenido(datos);
  if (validacion.valido) {
    const tamanoJson = opciones.tamanoJsonBytes ?? bytesUtf8(JSON.stringify(datos));
    if (
      tamanoJson + tamanoTotalImagenes(validacion.contenido.imagenes ?? []) >
      TAMANO_MAXIMO_PAQUETE
    ) {
      validacion = { valido: false, errores: ['El paquete con sus imágenes supera 80 MiB'] };
    }
  }
  return db.transaccion<ResultadoCarga>(async (tx) => {
    const vigente = await versionVigente(tx);
    if (!validacion.valido) {
      return vigente === null
        ? { estado: 'invalido', errores: validacion.errores }
        : {
            estado: 'descartada',
            motivo: 'contenido_invalido',
            ...vigente,
            errores: validacion.errores,
          };
    }
    const numero = validacion.contenido.version.numero;
    if (numero === 3 && opciones.completarImagenesEmpaquetadas === true) {
      await completarImagenesV3(tx, validacion.contenido);
    }
    if (vigente !== null && numero === vigente.numero) {
      return { estado: 'ya_instalada', ...vigente };
    }
    if (vigente !== null && numero < vigente.numero) {
      return {
        estado: 'descartada',
        motivo: 'version_anterior',
        ...vigente,
        numero_paquete: numero,
      };
    }
    const idVersion = await insertarContenido(
      tx,
      validacion.contenido,
      dependencias.ahora(),
      opciones.huella ?? null,
    );
    await purgarVersionesSinUso(tx, idVersion);
    const conservadas = await tx.consultar<{ numero: number }>(
      'SELECT numero FROM version_recorrido WHERE id_version <> ? ORDER BY numero',
      [idVersion],
    );
    return {
      estado: 'instalada',
      id_version: idVersion,
      numero,
      conservadas: conservadas.map((fila) => fila.numero),
    };
  });
}
