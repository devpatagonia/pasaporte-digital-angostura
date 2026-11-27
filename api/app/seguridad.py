"""Credencial de sesion: solo se guarda y compara su SHA-256; el token nunca se registra."""

import hashlib
from typing import Annotated

from fastapi import Depends, Header
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.bd import obtener_sesion_bd
from app.errores import MENSAJES_HTTP, ErrorApi
from app.esquemas import token_valido
from app.modelos import SesionVisita


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("ascii")).hexdigest()


def no_autorizado() -> ErrorApi:
    return ErrorApi(401, MENSAJES_HTTP[401], {"WWW-Authenticate": "Bearer"})


CabeceraSesion = Annotated[
    str | None, Header(description="Bearer <token de la sesión>", include_in_schema=False)
]


def huella_bearer(authorization: str | None) -> str | None:
    if not authorization:
        return None
    esquema, _, token = authorization.partition(" ")
    token = token.strip()
    if esquema.lower() != "bearer" or not token_valido(token):
        return None
    return hash_token(token)


def sesion_autenticada(
    bd: Annotated[Session, Depends(obtener_sesion_bd)],
    authorization: CabeceraSesion = None,
) -> SesionVisita:
    """Autentica y bloquea la sesion hasta terminar el lote, en exclusion con HU14."""
    huella = huella_bearer(authorization)
    if huella is None:
        raise no_autorizado()
    # Buscar por igualdad del hash en SQL (indice unico) es aceptable: lo que se compara es el
    # SHA-256 de un token aleatorio de 256 bits, no el secreto, que nunca se almacena. Medir el
    # tiempo de la busqueda solo revelaria prefijos del hash, y con ellos no se puede construir un
    # token que lo produzca (preimagen de SHA-256), asi que no hay ataque de temporizacion util.
    sesion = bd.scalar(
        select(SesionVisita).where(SesionVisita.token_hash == huella).with_for_update()
    )
    if sesion is None:
        raise no_autorizado()
    return sesion
