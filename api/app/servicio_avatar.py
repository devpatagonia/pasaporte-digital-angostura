"""Avatar del pasaporte: codigo de recuperacion, respaldo del avance y su borrado (08_avatar.md).

El codigo lo genera el servidor con `secrets` (16 simbolos de un alfabeto de 31, unos 79 bits) y
solo se entrega en la respuesta de creacion. En la base queda su SHA-256 hex del codigo
normalizado; el codigo en claro nunca se registra ni se guarda. Las operaciones con el codigo son
una sola sentencia (UPDATE/DELETE ... RETURNING): sin carrera entre comprobar y escribir.
"""

import hashlib
import secrets
import socket
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import delete, func, select, update
from sqlalchemy.exc import DataError
from sqlalchemy.orm import Session
from starlette.requests import Request
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.config import obtener_configuracion
from app.errores import ErrorApi, respuesta_error
from app.esquemas import ALFABETO_CODIGO
from app.modelos import Avatar

SIMBOLOS_CODIGO = 16
TAMANO_GRUPO = 4
MAXIMO_CUERPO_RESPALDO = 256 * 1024  # bytes del cuerpo completo de PUT /avatares/respaldo
RUTA_RESPALDO = "/api/v1/avatares/respaldo"
CABECERA_IP = "x-ip-cliente"
MENSAJE_401 = "Código de recuperación inválido o ausente."
_VALIDOS = frozenset(ALFABETO_CODIGO)


# ---------------------------------------------------------------------------
# Codigo de recuperacion
# ---------------------------------------------------------------------------
def generar_codigo() -> str:
    """XXXX-XXXX-XXXX-XXXX con simbolos elegidos por `secrets` (sin 0/O/1/I/L)."""
    simbolos = "".join(secrets.choice(ALFABETO_CODIGO) for _ in range(SIMBOLOS_CODIGO))
    return "-".join(simbolos[i : i + TAMANO_GRUPO] for i in range(0, SIMBOLOS_CODIGO, TAMANO_GRUPO))


def normalizar_codigo(texto: str) -> str | None:
    """Mayusculas, sin espacios ni guiones; None si no son 16 simbolos del alfabeto."""
    limpio = "".join(c for c in texto.upper() if c not in " -\t")
    if len(limpio) != SIMBOLOS_CODIGO or not set(limpio) <= _VALIDOS:
        return None
    return limpio


def huella_codigo(texto: str) -> str | None:
    """SHA-256 hex del codigo normalizado, o None si el texto no es un codigo valido."""
    normalizado = normalizar_codigo(texto)
    if normalizado is None:
        return None
    return hashlib.sha256(normalizado.encode("ascii")).hexdigest()


def huella_desde_bearer(authorization: str | None) -> str | None:
    if not authorization:
        return None
    esquema, _, codigo = authorization.partition(" ")
    if esquema.lower() != "bearer":
        return None
    return huella_codigo(codigo)


def no_autorizado() -> ErrorApi:
    return ErrorApi(401, MENSAJE_401, {"WWW-Authenticate": "Bearer"})


# ---------------------------------------------------------------------------
# Operaciones en la base
# ---------------------------------------------------------------------------
@dataclass(frozen=True)
class AvatarNuevo:
    id_avatar: uuid.UUID
    apodo: str
    icono: str
    codigo: str


def crear_avatar(bd: Session, icono: str, apodo: str) -> AvatarNuevo:
    codigo = generar_codigo()
    huella = huella_codigo(codigo)
    assert huella is not None
    avatar = Avatar(id_avatar=uuid.uuid4(), apodo=apodo, icono=icono, codigo_sha256=huella)
    bd.add(avatar)
    bd.commit()
    return AvatarNuevo(avatar.id_avatar, apodo, icono, codigo)


def guardar_respaldo(
    bd: Session, huella: str, version_contenido: int, respaldo: dict[str, Any]
) -> bool:
    """Reemplaza el respaldo; False si no hay avatar con esa huella."""
    try:
        fila = bd.execute(
            update(Avatar)
            .where(Avatar.codigo_sha256 == huella)
            .values(
                respaldo=respaldo, version_contenido=version_contenido, actualizado_en=func.now()
            )
            .returning(Avatar.id_avatar)
        ).first()
    except DataError:
        # PostgreSQL rechaza en JSONB lo que JSON admite (p. ej. \u0000 en un texto).
        bd.rollback()
        raise ErrorApi(422, "El respaldo contiene valores que no se pueden guardar.") from None
    bd.commit()
    return fila is not None


@dataclass(frozen=True)
class AvatarGuardado:
    id_avatar: uuid.UUID
    apodo: str
    icono: str
    version_contenido: int | None
    respaldo: dict[str, Any] | None
    actualizado_en: datetime | None


def recuperar_avatar(bd: Session, huella: str) -> AvatarGuardado | None:
    fila = bd.execute(
        select(
            Avatar.id_avatar,
            Avatar.apodo,
            Avatar.icono,
            Avatar.version_contenido,
            Avatar.respaldo,
            Avatar.actualizado_en,
        ).where(Avatar.codigo_sha256 == huella)
    ).first()
    if fila is None:
        return None
    actualizado = fila.actualizado_en.astimezone(UTC) if fila.actualizado_en else None
    return AvatarGuardado(
        fila.id_avatar, fila.apodo, fila.icono, fila.version_contenido, fila.respaldo, actualizado
    )


def borrar_avatar(bd: Session, huella: str) -> bool:
    fila = bd.execute(
        delete(Avatar).where(Avatar.codigo_sha256 == huella).returning(Avatar.id_avatar)
    ).first()
    bd.commit()
    return fila is not None


# ---------------------------------------------------------------------------
# IP del cliente (solo para las cuotas en memoria; nunca se guarda ni se registra)
# ---------------------------------------------------------------------------
def _ips_proxy(nombre: str) -> set[str]:
    try:
        return {str(info[4][0]) for info in socket.getaddrinfo(nombre, None)}
    except OSError:
        return set()


def ip_cliente(request: Request) -> str:
    """IP de la conexion; X-IP-Cliente solo se acepta si la conexion viene de Caddy.

    Caddy la fija (reemplazando la que mande el cliente) solo en /api/v1/avatares*. Cualquier otro
    origen (el puerto 127.0.0.1:8000, otro contenedor) no puede suplantar una IP con la cabecera.
    """
    directa = request.client.host if request.client else "sin-ip"
    reenviada = request.headers.get(CABECERA_IP)
    if reenviada and directa in _ips_proxy(obtener_configuracion().proxy_confiable):
        return reenviada.strip()[:64] or directa
    return directa


# ---------------------------------------------------------------------------
# Tope del cuerpo de PUT /avatares/respaldo (413 antes de leer JSON)
# ---------------------------------------------------------------------------
class LimiteCuerpoRespaldo:
    """Lee el cuerpo de PUT /avatares/respaldo hasta el tope y lo reenvia; si se pasa, 413."""

    def __init__(self, app: ASGIApp, maximo: int = MAXIMO_CUERPO_RESPALDO) -> None:
        self.app = app
        self.maximo = maximo

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if not (
            scope["type"] == "http"
            and scope["method"] == "PUT"
            and scope["path"].rstrip("/") == RUTA_RESPALDO
        ):
            await self.app(scope, receive, send)
            return
        demasiado = respuesta_error(
            413,
            "El respaldo supera el máximo de 256 KiB.",
            cabeceras={"Content-Type": "application/json; charset=utf-8"},
        )
        for nombre, valor in scope.get("headers", []):
            if nombre == b"content-length":
                try:
                    if int(valor) > self.maximo:
                        await demasiado(scope, receive, send)
                        return
                except ValueError:
                    pass
        partes: list[bytes] = []
        total = 0
        while True:
            mensaje = await receive()
            if mensaje["type"] == "http.disconnect":
                return
            trozo = mensaje.get("body", b"")
            total += len(trozo)
            if total > self.maximo:
                await demasiado(scope, receive, send)
                return
            partes.append(trozo)
            if not mensaje.get("more_body", False):
                break
        cuerpo = b"".join(partes)
        entregado = False

        async def reenviar() -> Message:
            nonlocal entregado
            if not entregado:
                entregado = True
                return {"type": "http.request", "body": cuerpo, "more_body": False}
            return await receive()

        await self.app(scope, reenviar, send)
