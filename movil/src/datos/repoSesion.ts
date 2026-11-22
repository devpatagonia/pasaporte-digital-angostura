// Sesion anonima de visita (HU01, RN01, RN09, RN11). Sin datos personales (RNF09):
// la sesion es solo un UUID v4 asociado a la version de contenido instalada.
import { esUuidV4 } from '@/dominio/uuid';

import { avisarEventoRegistrado } from './avisosCola';
import { ErrorDatos, type BaseDatos, type Ejecutor } from './baseDatos';
import { versionVigente } from './cargaContenido';
import type { Dependencias } from './dependencias';
import { insertarEvento } from './eventos';

/** Version del aviso de datos mostrado al visitante (RN09). */
export const VERSION_AVISO = 'v1';

export type Consentimiento = 'aceptado' | 'rechazado';

/**
 * Vista de la sesion para la app. El token no esta aqui: vive solo en expo-secure-store
 * (src/sincronizacion/token.ts) y la columna sesion.token queda en desuso (siempre NULL).
 */
export interface Sesion {
  uuid_sesion: string;
  id_version: number;
  creada_en: string;
  consentimiento: Consentimiento | null;
  version_aviso: string | null;
  cerrada_en: string | null;
}

const COLUMNAS_SESION =
  'uuid_sesion, id_version, creada_en, consentimiento, version_aviso, cerrada_en';

/** Sesion sin cerrar (a lo mas una, garantizado por uq_sesion_activa). */
export function sesionActiva(ejecutor: Ejecutor): Promise<Sesion | null> {
  return ejecutor.primero<Sesion>(`SELECT ${COLUMNAS_SESION} FROM sesion WHERE cerrada_en IS NULL`);
}

export interface ResultadoInicio {
  sesion: Sesion;
  /** false si ya habia una sesion activa y se devolvio esa (doble toque en «Comenzar»). */
  nueva: boolean;
}

/**
 * Inicia una sesion anonima asociada a la version instalada (RN01). Si ya hay una activa,
 * la devuelve sin crear otra: solo una sesion activa a la vez.
 */
export function iniciarSesion(db: BaseDatos, dependencias: Dependencias): Promise<ResultadoInicio> {
  return db.transaccion(async (tx) => {
    const activa = await sesionActiva(tx);
    if (activa !== null) {
      return { sesion: activa, nueva: false };
    }
    const version = await versionVigente(tx);
    if (version === null) {
      throw new ErrorDatos('sin_contenido', 'No hay contenido instalado para iniciar la sesion');
    }
    const uuidSesion = dependencias.generarUuid();
    if (!esUuidV4(uuidSesion)) {
      throw new ErrorDatos('uuid_invalido', 'El UUID de la sesion no es un UUID v4');
    }
    const sesion: Sesion = {
      uuid_sesion: uuidSesion,
      id_version: version.id_version,
      creada_en: dependencias.ahora(),
      consentimiento: null,
      version_aviso: null,
      cerrada_en: null,
    };
    await tx.ejecutar('INSERT INTO sesion (uuid_sesion, id_version, creada_en) VALUES (?, ?, ?)', [
      sesion.uuid_sesion,
      sesion.id_version,
      sesion.creada_en,
    ]);
    return { sesion, nueva: true };
  });
}

/**
 * Guarda la decision del aviso de datos (RN09) en la sesion activa, con la version del aviso.
 * Puede cambiarse despues (revocacion). No genera evento: no es una accion del recorrido.
 */
export async function guardarConsentimiento(
  db: BaseDatos,
  uuidSesion: string,
  decision: Consentimiento,
): Promise<void> {
  if (decision !== 'aceptado' && decision !== 'rechazado') {
    throw new ErrorDatos('dato_invalido', 'Decision de consentimiento no valida');
  }
  const { cambios } = await db.ejecutar(
    `UPDATE sesion SET consentimiento = ?, version_aviso = ?
      WHERE uuid_sesion = ? AND cerrada_en IS NULL`,
    [decision, VERSION_AVISO, uuidSesion],
  );
  if (cambios === 0) {
    throw new ErrorDatos('sin_sesion_activa', 'La sesion no existe o ya esta cerrada');
  }
}

/**
 * Cierra la sesion: evento cierre_sesion + sesion.cerrada_en en la misma transaccion.
 * Devuelve false (sin escribir nada) si la sesion no existe o ya estaba cerrada.
 */
export function cerrarSesion(
  db: BaseDatos,
  uuidSesion: string,
  dependencias: Dependencias,
): Promise<boolean> {
  const cierre = db.transaccion(async (tx) => {
    const sesion = await tx.primero<{ uuid_sesion: string }>(
      'SELECT uuid_sesion FROM sesion WHERE uuid_sesion = ? AND cerrada_en IS NULL',
      [uuidSesion],
    );
    if (sesion === null) {
      return false;
    }
    const ocurridoEn = dependencias.ahora();
    await insertarEvento(tx, {
      uuid_evento: dependencias.generarUuid(),
      uuid_sesion: uuidSesion,
      carga: { tipo: 'cierre_sesion' },
      ocurrido_en: ocurridoEn,
    });
    await tx.ejecutar('UPDATE sesion SET cerrada_en = ? WHERE uuid_sesion = ?', [
      ocurridoEn,
      uuidSesion,
    ]);
    return true;
  });
  // Fuera de la transaccion, ya confirmada: avisa que hay un evento nuevo en la cola.
  return cierre.then((cerrada) => {
    if (cerrada) avisarEventoRegistrado(dependencias);
    return cerrada;
  });
}
