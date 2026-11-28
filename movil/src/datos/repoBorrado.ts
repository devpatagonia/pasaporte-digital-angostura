import type { BaseDatos, Ejecutor } from './baseDatos';
import { purgarVersionesSinUso, versionVigente } from './cargaContenido';
import { borrarAjuste, guardarAjuste, leerAjuste } from './repoActualizacion';
import { CLAVE_ULTIMO_ENVIO } from './repoSincronizacion';

const CLAVE_AVISO = 'privacidad.resultado_borrado';

type ResultadoCentral = 'confirmado' | 'fallido';
export type AvisoBorrado = 'pendiente' | ResultadoCentral | null;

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

/** Elimina solo la visita activa solicitada y deja el trabajo de SecureStore registrado. */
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
    await borrarAjuste(tx, CLAVE_AVISO);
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

/** Confirma el resultado antes de tocar SecureStore para poder reanudar tras un cierre. */
export function prepararLimpiezaToken(
  db: BaseDatos,
  uuidSesion: string,
  resultado: ResultadoCentral | null,
): Promise<void> {
  return db.transaccion(async (tx) => {
    await tx.ejecutar(
      "UPDATE borrado_pendiente SET fase = 'limpiar', reconfirmar_en = NULL WHERE uuid_sesion = ?",
      [uuidSesion],
    );
    if (resultado !== null) await guardarAjuste(tx, CLAVE_AVISO, resultado);
  });
}

export async function terminarLimpiezaToken(db: BaseDatos, uuidSesion: string): Promise<void> {
  await db.ejecutar('DELETE FROM borrado_pendiente WHERE uuid_sesion = ?', [uuidSesion]);
}

export function leerAvisoBorrado(db: BaseDatos): Promise<AvisoBorrado> {
  return db.transaccion(async (tx) => {
    const pendiente = await tx.primero(
      "SELECT 1 FROM borrado_pendiente WHERE fase <> 'limpiar' AND evidencia_envio = 1 LIMIT 1",
    );
    if (pendiente !== null) return 'pendiente';
    const resultado = await leerAjuste(tx, CLAVE_AVISO);
    return resultado === 'confirmado' || resultado === 'fallido' ? resultado : null;
  });
}
