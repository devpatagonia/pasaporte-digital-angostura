"""Registro de sesiones anonimas (decision C6: el token lo genera la app)."""

import hmac
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.errores import ErrorApi
from app.esquemas import SesionEntrada, SesionRegistrada
from app.modelos import SesionVisita, VersionRecorrido
from app.seguridad import hash_token, no_autorizado

# Una sesion solo puede ligarse a contenido que llego a publicarse (vigente o retirado):
# una app con contenido anterior sigue en su version hasta cerrar la sesion (RN01).
ESTADOS_VERSION_ADMITIDOS = ("publicada", "retirada")


def _registrada(sesion: SesionVisita, numero: int, nueva: bool) -> SesionRegistrada:
    return SesionRegistrada(
        uuid_sesion=sesion.uuid_sesion,
        numero_version=numero,
        plataforma=sesion.plataforma,
        version_app=sesion.version_app,
        version_aviso=sesion.version_aviso,
        nueva=nueva,
    )


def registrar_sesion(bd: Session, entrada: SesionEntrada) -> SesionRegistrada:
    """Crea la sesion o confirma la ya registrada con el mismo token, en una transaccion.

    - uuid_sesion nuevo: se crea (nueva = true).
    - mismo uuid_sesion y mismo token: sin cambios (nueva = false); devuelve lo registrado.
    - mismo uuid_sesion y otro token: 409.
    - version inexistente (o nunca publicada): 422.
    Si algo falla, el cierre de la sesion de base de datos revierte la transaccion.
    """
    huella = hash_token(entrada.token)
    version = bd.scalar(
        select(VersionRecorrido).where(
            VersionRecorrido.numero == entrada.numero_version,
            VersionRecorrido.estado.in_(ESTADOS_VERSION_ADMITIDOS),
        )
    )
    if version is None:
        raise ErrorApi(
            422, f"La versión de contenido {entrada.numero_version} no existe en el servidor."
        )

    try:
        insertada = bd.scalar(
            insert(SesionVisita)
            .values(
                uuid_sesion=entrada.uuid_sesion,
                id_version=version.id_version,
                token_hash=huella,
                plataforma=entrada.plataforma,
                version_app=entrada.version_app,
                version_aviso=entrada.version_aviso,
            )
            .on_conflict_do_nothing(index_elements=[SesionVisita.uuid_sesion])
            .returning(SesionVisita.uuid_sesion)
        )
    except IntegrityError as error:
        # token_hash es UNIQUE: un mismo token no puede servir a dos sesiones.
        raise ErrorApi(409, "La credencial ya está en uso por otra sesión.") from error

    sesion = bd.get_one(SesionVisita, entrada.uuid_sesion, populate_existing=True)
    if insertada is not None:
        bd.commit()
        return _registrada(sesion, version.numero, nueva=True)

    if not hmac.compare_digest(sesion.token_hash, huella):
        raise ErrorApi(409, "La sesión ya está registrada con otra credencial.")
    numero = bd.scalar(
        select(VersionRecorrido.numero).where(VersionRecorrido.id_version == sesion.id_version)
    )
    bd.commit()
    return _registrada(sesion, numero or 0, nueva=False)


def borrar_sesion(bd: Session, uuid: UUID, huella: str) -> None:
    """El bloqueo de fila serializa el borrado con los lotes y otros DELETE."""
    sesion = bd.get(SesionVisita, uuid, with_for_update=True)
    if sesion is None:
        return
    if not hmac.compare_digest(sesion.token_hash, huella):
        raise no_autorizado()
    bd.delete(sesion)
    bd.commit()
