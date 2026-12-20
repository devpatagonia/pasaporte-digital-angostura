// Fila local del avatar del pasaporte (migraciones 014 y 015; docs/especificacion/08_avatar.md).
// A lo mas una fila (id = 1). El codigo de recuperacion NO esta aqui: vive solo en expo-secure-store
// (src/avatar/almacenCodigo.ts). El avatar queda ligado a la sesion en que se creo o recupero.
// Sin datos personales (RNF09): id del servidor, apodo generado, icono y la version del respaldo.
import { esIconoAvatar, type IconoAvatar } from '@/dominio/avatar';

import { ErrorDatos, type Ejecutor } from './baseDatos';

export interface AvatarLocal {
  id_avatar: string;
  uuid_sesion: string;
  apodo: string;
  icono: IconoAvatar;
  creado_en: string;
  respaldado_en: string | null;
  /**
   * Ultima version_respaldo confirmada por el servidor (se manda como version_base). null = desconocida
   * (fila anterior a la migracion 015): el siguiente PUT va sin version_base.
   */
  version_respaldo: number | null;
  /** true tras un 409 respaldo_desactualizado: otro telefono tomo el pasaporte; no se respalda mas. */
  desplazado: boolean;
}

/** Para guardar: version y desplazado son opcionales (por omision null y false). */
export type EntradaAvatarLocal = Omit<AvatarLocal, 'version_respaldo' | 'desplazado'> &
  Partial<Pick<AvatarLocal, 'version_respaldo' | 'desplazado'>>;

interface FilaAvatar extends Omit<AvatarLocal, 'desplazado'> {
  desplazado: number;
}

export async function leerAvatarLocal(ejecutor: Ejecutor): Promise<AvatarLocal | null> {
  const fila = await ejecutor.primero<FilaAvatar>(
    `SELECT id_avatar, uuid_sesion, apodo, icono, creado_en, respaldado_en, version_respaldo, desplazado
       FROM avatar_local WHERE id = 1`,
  );
  if (fila === null) return null;
  return {
    ...fila,
    version_respaldo: fila.version_respaldo === null ? null : Number(fila.version_respaldo),
    desplazado: Number(fila.desplazado) === 1,
  };
}

function esVersionValida(valor: number | null): boolean {
  return valor === null || (Number.isSafeInteger(valor) && valor >= 0);
}

/** Guarda (o reemplaza) el avatar del telefono. Llamar dentro de una transaccion. */
export async function guardarAvatarLocal(tx: Ejecutor, avatar: EntradaAvatarLocal): Promise<void> {
  if (!esIconoAvatar(avatar.icono)) {
    throw new ErrorDatos('dato_invalido', 'Icono de avatar no valido');
  }
  const version = avatar.version_respaldo ?? null;
  if (!esVersionValida(version)) {
    throw new ErrorDatos('dato_invalido', 'Version de respaldo no valida');
  }
  await tx.ejecutar(
    `INSERT INTO avatar_local (id, id_avatar, uuid_sesion, apodo, icono, creado_en, respaldado_en,
                               version_respaldo, desplazado)
     VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET
       id_avatar = excluded.id_avatar, uuid_sesion = excluded.uuid_sesion, apodo = excluded.apodo,
       icono = excluded.icono, creado_en = excluded.creado_en, respaldado_en = excluded.respaldado_en,
       version_respaldo = excluded.version_respaldo, desplazado = excluded.desplazado`,
    [
      avatar.id_avatar,
      avatar.uuid_sesion,
      avatar.apodo,
      avatar.icono,
      avatar.creado_en,
      avatar.respaldado_en,
      version,
      avatar.desplazado === true ? 1 : 0,
    ],
  );
}

/**
 * Anota el ultimo respaldo aceptado y, si el servidor la informo, su version (null = 204 de un servidor
 * antiguo: la version guardada no cambia). Solo si el avatar sigue siendo el mismo.
 */
export async function marcarAvatarRespaldado(
  ejecutor: Ejecutor,
  idAvatar: string,
  cuando: string,
  versionRespaldo: number | null = null,
): Promise<void> {
  if (versionRespaldo !== null && !esVersionValida(versionRespaldo)) {
    throw new ErrorDatos('dato_invalido', 'Version de respaldo no valida');
  }
  await ejecutor.ejecutar(
    `UPDATE avatar_local
        SET respaldado_en = ?, version_respaldo = COALESCE(?, version_respaldo)
      WHERE id = 1 AND id_avatar = ?`,
    [cuando, versionRespaldo, idAvatar],
  );
}

/** Marca el avatar como desplazado (409 respaldo_desactualizado), solo si sigue siendo el mismo. */
export async function marcarAvatarDesplazado(ejecutor: Ejecutor, idAvatar: string): Promise<void> {
  await ejecutor.ejecutar('UPDATE avatar_local SET desplazado = 1 WHERE id = 1 AND id_avatar = ?', [
    idAvatar,
  ]);
}

/** Borra el avatar local (todo, sea de la sesion que sea). */
export async function borrarAvatarLocal(ejecutor: Ejecutor): Promise<void> {
  await ejecutor.ejecutar('DELETE FROM avatar_local');
}
