"""Version vigente y paquete de contenido por numero (etapa 5c).

Solo se entregan versiones publicadas o retiradas que tengan paquete; un borrador o un numero
inexistente es 404. Nada de esto lee ni guarda datos del visitante: no hay sesion, token, IP ni
cabeceras en la base ni en los registros.
"""

from dataclasses import dataclass

from sqlalchemy import ColumnElement, exists, select
from sqlalchemy.orm import Session

from app.errores import ErrorApi
from app.imagenes import PATRON_SHA256
from app.modelos import Especie, Estacion, ImagenContenido, VersionRecorrido

ESTADOS_ENTREGABLES = ("publicada", "retirada")
SIN_VERSION_PUBLICADA = "No hay ninguna versión de contenido publicada."
PAQUETE_NO_DISPONIBLE = "La versión solicitada no existe o no está publicada."
IMAGEN_NO_DISPONIBLE = "La imagen solicitada no existe o no está publicada."
MAXIMO_INTEGER = 2**31 - 1


@dataclass(frozen=True)
class DatosVersion:
    numero: int
    tamano_bytes: int
    sha256: str

    @property
    def etag(self) -> str:
        return etag_de(self.sha256)


@dataclass(frozen=True)
class DatosImagen:
    sha256: str
    tipo_mime: str
    tamano_bytes: int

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


def _imagen_referenciada_en_entregables(bd: Session, sha256: str) -> bool:
    """True si el sha256 lo referencia alguna estacion o especie de una version publicada/retirada.

    Las imagenes usadas solo en un borrador (o huerfanas) nunca son visibles en /api/v1.
    """
    en_estacion = select(
        exists().where(
            Estacion.imagen_sha256 == sha256,
            Estacion.id_version == VersionRecorrido.id_version,
            VersionRecorrido.estado.in_(ESTADOS_ENTREGABLES),
        )
    )
    if bd.scalar(en_estacion):
        return True
    en_especie = select(
        exists().where(
            Especie.imagen_sha256 == sha256,
            Especie.id_version == VersionRecorrido.id_version,
            VersionRecorrido.estado.in_(ESTADOS_ENTREGABLES),
        )
    )
    return bool(bd.scalar(en_especie))


def datos_imagen_publica(bd: Session, sha256: str) -> DatosImagen:
    """Metadatos de una imagen publicada/retirada sin leer sus bytes (basta para 304)."""
    if not PATRON_SHA256.fullmatch(sha256) or not _imagen_referenciada_en_entregables(bd, sha256):
        raise ErrorApi(404, IMAGEN_NO_DISPONIBLE)
    fila = bd.execute(
        select(ImagenContenido.tipo_mime, ImagenContenido.tamano_bytes).where(
            ImagenContenido.sha256 == sha256
        )
    ).one_or_none()
    if fila is None:
        raise ErrorApi(404, IMAGEN_NO_DISPONIBLE)
    return DatosImagen(sha256=sha256, tipo_mime=fila.tipo_mime, tamano_bytes=fila.tamano_bytes)


def bytes_imagen_publica(bd: Session, sha256: str) -> bytes:
    datos = bd.scalar(select(ImagenContenido.datos).where(ImagenContenido.sha256 == sha256))
    if datos is None:
        raise ErrorApi(404, IMAGEN_NO_DISPONIBLE)
    return bytes(datos)


def imagen_de_version(bd: Session, id_version: int, sha256: str) -> tuple[str, bytes] | None:
    """(tipo_mime, datos) si `sha256` pertenece a una estacion o especie de `id_version` (panel)."""
    if not PATRON_SHA256.fullmatch(sha256):
        return None
    en_estacion = select(
        exists().where(Estacion.id_version == id_version, Estacion.imagen_sha256 == sha256)
    )
    en_especie = select(
        exists().where(Especie.id_version == id_version, Especie.imagen_sha256 == sha256)
    )
    if not bd.scalar(en_estacion) and not bd.scalar(en_especie):
        return None
    fila = bd.execute(
        select(ImagenContenido.tipo_mime, ImagenContenido.datos).where(
            ImagenContenido.sha256 == sha256
        )
    ).one_or_none()
    if fila is None:
        return None
    return fila.tipo_mime, bytes(fila.datos)
