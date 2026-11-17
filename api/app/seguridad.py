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


def _no_autorizado() -> ErrorApi:
    return ErrorApi(401, MENSAJES_HTTP[401], {"WWW-Authenticate": "Bearer"})


def sesion_autenticada(
    bd: Annotated[Session, Depends(obtener_sesion_bd)],
    authorization: Annotated[
        str | None,
        Header(description="Bearer <token de la sesión>", include_in_schema=False),
    ] = None,
) -> SesionVisita:
    """Resuelve la sesion a partir de `Authorization: Bearer <token>`; si no calza, 401."""
    if not authorization:
        raise _no_autorizado()
    esquema, _, token = authorization.partition(" ")
    token = token.strip()
    if esquema.lower() != "bearer" or not token_valido(token):
        raise _no_autorizado()
    sesion = bd.scalar(select(SesionVisita).where(SesionVisita.token_hash == hash_token(token)))
    if sesion is None:
        raise _no_autorizado()
    return sesion
