import type { BaseDatos, Ejecutor } from './baseDatos';
import { purgarVersionesSinUso, versionVigente } from './cargaContenido';
import { borrarAjuste } from './repoActualizacion';
import { CLAVE_ULTIMO_ENVIO } from './repoSincronizacion';

type ResultadoCentral = 'confirmado' | 'fallido';

export interface AvisoBorrado {
  pendientes: number;
  confirmados: number;
  fallidos: number;
  /** Cotas internas (nunca visibles en la interfaz) para descartar sin perder resultados nuevos. */
  hastaIdConfirmado: number | null;
  hastaIdFallido: number | null;
}

export interface CotasDescarteBorrado {
  hastaIdConfirmado?: number | null;
  hastaIdFallido?: number | null;
}

export const AVISO_BORRADO_VACIO: AvisoBorrado = {
  pendientes: 0,
  confirmados: 0,
  fallidos: 0,
  hastaIdConfirmado: null,
  hastaIdFallido: null,
};

export interface BorradoPendiente {
  uuid_sesion: string;
  evidencia_envio: 0 | 1;
  fase: 'pendiente' | 'reconfirmar' | 'limpiar';
}

interface RegistroPorBorrar {
  registro_posiblemente_despachado: 0 | 1;
  registrada_en: string | null;
  reconfirmar_en: string | null;
}

interface FilaPendientes {
  total: number;
}

interface FilaResumenAvisos {
  resultado: ResultadoCentral;
  total: number;
  hasta_id: number;
}

function esCotaValida(valor: number | null | undefined): valor is number {
  return typeof valor === 'number' && Number.isSafeInteger(valor) && valor > 0;
}

/** Elimina solo la visita activa solicitada y conserva avisos previos de borrado sin comunicar. */
export function borrarVisitaLocal(db: BaseDatos, uuidSesion: string): Promise<boolean> {
  return db.transaccion(async (tx) => {
    const { cambios } = await tx.ejecutar(
      `INSERT INTO borrado_pendiente (
         uuid_sesion, evidencia_envio, registro_posiblemente_despachado, registrada_en, fase
       )
       SELECT s.uuid_sesion,
         d.uuid_sesion IS NOT NULL OR s.registrada_en IS NOT NULL OR EXISTS (
           SELECT 1 FROM evento e WHERE e.uuid_sesion = s.uuid_sesion
             AND (e.estado = 'confirmado' OR e.intentos > 0)
         ), d.uuid_sesion IS NOT NULL, s.registrada_en, 'pendiente'
       FROM sesion s LEFT JOIN registro_sesion_despachado d ON d.uuid_sesion = s.uuid_sesion
       WHERE s.uuid_sesion = ? AND s.cerrada_en IS NULL`,
      [uuidSesion],
    );
    if (cambios === 0) return false;
    await tx.ejecutar('DELETE FROM sesion WHERE uuid_sesion = ?', [uuidSesion]);
    await borrarAjuste(tx, CLAVE_ULTIMO_ENVIO);
    const vigente = await versionVigente(tx);
    if (vigente !== null) await purgarVersionesSinUso(tx, vigente.id_version);
    return true;
  });
}

export function borradosPendientes(ejecutor: Ejecutor): Promise<BorradoPendiente[]> {
  return ejecutor.consultar<BorradoPendiente>(
    'SELECT uuid_sesion, evidencia_envio, fase FROM borrado_pendiente ORDER BY rowid',
  );
}

export function leerRegistroPorBorrar(
  ejecutor: Ejecutor,
  uuidSesion: string,
): Promise<RegistroPorBorrar | null> {
  return ejecutor.primero<RegistroPorBorrar>(
    `SELECT registro_posiblemente_despachado, registrada_en, reconfirmar_en
       FROM borrado_pendiente WHERE uuid_sesion = ?`,
    [uuidSesion],
  );
}

export async function programarReconfirmacion(
  db: BaseDatos,
  uuidSesion: string,
  cuando: string,
): Promise<void> {
  await db.ejecutar(
    "UPDATE borrado_pendiente SET fase = 'reconfirmar', reconfirmar_en = ? WHERE uuid_sesion = ?",
    [cuando, uuidSesion],
  );
}

export async function marcarEvidenciaEnvio(db: BaseDatos, uuidSesion: string): Promise<void> {
  await db.ejecutar(
    `UPDATE borrado_pendiente
        SET evidencia_envio = 1, registro_posiblemente_despachado = 1
      WHERE uuid_sesion = ?`,
    [uuidSesion],
  );
}

/** Confirma el resultado antes de tocar SecureStore de forma atómica e idempotente. */
export function prepararLimpiezaToken(
  db: BaseDatos,
  uuidSesion: string,
  resultado: ResultadoCentral | null,
): Promise<void> {
  return db.transaccion(async (tx) => {
    const { cambios } = await tx.ejecutar(
      "UPDATE borrado_pendiente SET fase = 'limpiar', reconfirmar_en = NULL WHERE uuid_sesion = ? AND fase <> 'limpiar'",
      [uuidSesion],
    );
    if (cambios > 0 && resultado !== null) {
      await tx.ejecutar('INSERT INTO aviso_borrado (resultado) VALUES (?)', [resultado]);
    }
  });
}

export async function terminarLimpiezaToken(db: BaseDatos, uuidSesion: string): Promise<void> {
  await db.ejecutar('DELETE FROM borrado_pendiente WHERE uuid_sesion = ?', [uuidSesion]);
}

export function leerAvisoBorrado(db: BaseDatos): Promise<AvisoBorrado> {
  return db.transaccion(async (tx) => {
    const filaPendientes = await tx.primero<FilaPendientes>(
      "SELECT COUNT(*) AS total FROM borrado_pendiente WHERE fase <> 'limpiar' AND evidencia_envio = 1",
    );
    const filas = await tx.consultar<FilaResumenAvisos>(
      `SELECT resultado, COUNT(*) AS total, MAX(id_aviso) AS hasta_id
         FROM aviso_borrado
        GROUP BY resultado`,
    );
    let confirmados = 0;
    let fallidos = 0;
    let hastaIdConfirmado: number | null = null;
    let hastaIdFallido: number | null = null;
    for (const fila of filas) {
      if (fila.resultado === 'confirmado') {
        confirmados = fila.total;
        hastaIdConfirmado = fila.hasta_id;
      } else if (fila.resultado === 'fallido') {
        fallidos = fila.total;
        hastaIdFallido = fila.hasta_id;
      }
    }
    return {
      pendientes: filaPendientes?.total ?? 0,
      confirmados,
      fallidos,
      hastaIdConfirmado,
      hastaIdFallido,
    };
  });
}

/** Descarta solo los avisos finalizados hasta las cotas indicadas; nunca toca pendientes ni nuevos. */
export function descartarAvisosBorrado(db: BaseDatos, cotas: CotasDescarteBorrado): Promise<void> {
  const cotaConfirmado = esCotaValida(cotas.hastaIdConfirmado) ? cotas.hastaIdConfirmado : null;
  const cotaFallido = esCotaValida(cotas.hastaIdFallido) ? cotas.hastaIdFallido : null;
  if (cotaConfirmado === null && cotaFallido === null) return Promise.resolve();
  return db.transaccion(async (tx) => {
    if (cotaConfirmado !== null) {
      await tx.ejecutar(
        "DELETE FROM aviso_borrado WHERE resultado = 'confirmado' AND id_aviso <= ?",
        [cotaConfirmado],
      );
    }
    if (cotaFallido !== null) {
      await tx.ejecutar("DELETE FROM aviso_borrado WHERE resultado = 'fallido' AND id_aviso <= ?", [
        cotaFallido,
      ]);
    }
  });
}
