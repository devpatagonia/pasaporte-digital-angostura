// Fila local del avatar del pasaporte (migracion 014; docs/especificacion/08_avatar.md).
// A lo mas una fila (id = 1). El codigo de recuperacion NO esta aqui: vive solo en expo-secure-store
// (src/avatar/almacenCodigo.ts). El avatar queda ligado a la sesion en que se creo o recupero.
// Sin datos personales (RNF09): id del servidor, apodo generado e icono.
import { esIconoAvatar, type IconoAvatar } from '@/dominio/avatar';

import { ErrorDatos, type Ejecutor } from './baseDatos';

export interface AvatarLocal {
  id_avatar: string;
  uuid_sesion: string;
  apodo: string;
  icono: IconoAvatar;
  creado_en: string;
  respaldado_en: string | null;
}

export function leerAvatarLocal(ejecutor: Ejecutor): Promise<AvatarLocal | null> {
  return ejecutor.primero<AvatarLocal>(
    `SELECT id_avatar, uuid_sesion, apodo, icono, creado_en, respaldado_en
       FROM avatar_local WHERE id = 1`,
  );
}

/** Guarda (o reemplaza) el avatar del telefono. Llamar dentro de una transaccion. */
export async function guardarAvatarLocal(tx: Ejecutor, avatar: AvatarLocal): Promise<void> {
  if (!esIconoAvatar(avatar.icono)) {
    throw new ErrorDatos('dato_invalido', 'Icono de avatar no valido');
  }
  await tx.ejecutar(
    `INSERT INTO avatar_local (id, id_avatar, uuid_sesion, apodo, icono, creado_en, respaldado_en)
     VALUES (1, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET
       id_avatar = excluded.id_avatar, uuid_sesion = excluded.uuid_sesion, apodo = excluded.apodo,
       icono = excluded.icono, creado_en = excluded.creado_en, respaldado_en = excluded.respaldado_en`,
    [
      avatar.id_avatar,
      avatar.uuid_sesion,
      avatar.apodo,
      avatar.icono,
      avatar.creado_en,
      avatar.respaldado_en,
    ],
  );
}

/** Anota el ultimo respaldo aceptado, solo si el avatar sigue siendo el mismo. */
export async function marcarAvatarRespaldado(
  ejecutor: Ejecutor,
  idAvatar: string,
  cuando: string,
): Promise<void> {
  await ejecutor.ejecutar(
    'UPDATE avatar_local SET respaldado_en = ? WHERE id = 1 AND id_avatar = ?',
    [cuando, idAvatar],
  );
}

/** Borra el avatar local (todo, sea de la sesion que sea). */
export async function borrarAvatarLocal(ejecutor: Ejecutor): Promise<void> {
  await ejecutor.ejecutar('DELETE FROM avatar_local');
}
