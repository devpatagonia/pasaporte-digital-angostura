"""Version vigente y paquete de contenido por numero (etapa 5c).

Solo se entregan versiones publicadas o retiradas que tengan paquete; un borrador o un numero
inexistente es 404. Nada de esto lee ni guarda datos del visitante: no hay sesion, token, IP ni
cabeceras en la base ni en los registros.
"""

from dataclasses import dataclass

from sqlalchemy import ColumnElement, select
from sqlalchemy.orm import Session

from app.errores import ErrorApi
from app.modelos import VersionRecorrido

ESTADOS_ENTREGABLES = ("publicada", "retirada")
SIN_VERSION_PUBLICADA = "No hay ninguna versión de contenido publicada."
PAQUETE_NO_DISPONIBLE = "La versión solicitada no existe o no está publicada."
MAXIMO_INTEGER = 2**31 - 1


@dataclass(frozen=True)
class DatosVersion:
    numero: int
    tamano_bytes: int
    sha256: str

    @property
    def etag(self) -> str:
        return etag_de(self.sha256)


def etag_de(sha256: str) -> str:
    return f'"{sha256}"'


def coincide_etag(if_none_match: str | None, etag: str) -> bool:
    """Comparacion debil de If-None-Match (RFC 9110, 13.1.2): lista separada por comas, W/ y *."""
    if not if_none_match:
        return False
    for parte in if_none_match.split(","):
        valor = parte.strip()
        if valor == "*":
            return True
        if valor.startswith("W/"):
            valor = valor[2:]
        if valor == etag:
            return True
    return False


def version_vigente(bd: Session) -> DatosVersion:
    fila = bd.execute(
        select(
            VersionRecorrido.numero,
            VersionRecorrido.tamano_bytes,
            VersionRecorrido.huella_sha256,
        ).where(
            VersionRecorrido.estado == "publicada",
            # Defensa: desde la migracion 0003 la base ya no admite una publicada sin paquete.
            VersionRecorrido.tamano_bytes.is_not(None),
        )
    ).one_or_none()
    if fila is None or fila.huella_sha256 is None or fila.tamano_bytes is None:
        raise ErrorApi(404, SIN_VERSION_PUBLICADA)
    return DatosVersion(fila.numero, fila.tamano_bytes, fila.huella_sha256)


def _condicion_entregable(numero: int) -> tuple[ColumnElement[bool], ...]:
    return (
        VersionRecorrido.numero == numero,
        VersionRecorrido.estado.in_(ESTADOS_ENTREGABLES),
        VersionRecorrido.tamano_bytes.is_not(None),
    )


def datos_paquete(bd: Session, numero: int) -> DatosVersion:
    """Huella y tamano del paquete, sin leer sus bytes (basta para responder 304)."""
    if not 1 <= numero <= MAXIMO_INTEGER:
        # Fuera del rango de la columna integer: no existe (y no llega a PostgreSQL como error).
        raise ErrorApi(404, PAQUETE_NO_DISPONIBLE)
    fila = bd.execute(
        select(VersionRecorrido.tamano_bytes, VersionRecorrido.huella_sha256).where(
            *_condicion_entregable(numero)
        )
    ).one_or_none()
    if fila is None or fila.huella_sha256 is None or fila.tamano_bytes is None:
        raise ErrorApi(404, PAQUETE_NO_DISPONIBLE)
    return DatosVersion(numero, fila.tamano_bytes, fila.huella_sha256)


def bytes_paquete(bd: Session, numero: int) -> bytes:
    paquete = bd.scalar(select(VersionRecorrido.paquete).where(*_condicion_entregable(numero)))
    if paquete is None:
        raise ErrorApi(404, PAQUETE_NO_DISPONIBLE)
    return paquete
