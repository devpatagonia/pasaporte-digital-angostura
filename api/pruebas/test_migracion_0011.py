"""Migracion 0011: tabla imagen_contenido y metadatos de imagen (parte 6f, RNF12)."""

import hashlib
import io

import pytest
from PIL import Image
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from alembic import command
from app.bd import obtener_motor
from app.config import obtener_configuracion
from app.imagenes import TAMANO_MAXIMO_IMAGEN
from pruebas.guardia_base import config_alembic_de_pruebas, exigir_base_de_pruebas

VACIAR = (
    "TRUNCATE version_recorrido, estacion, especie, estacion_especie, desafio, opcion, "
    "insignia, sesion_visita, imagen_contenido CASCADE"
)


def _png_minimo() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (8, 8), (60, 108, 177)).save(buf, format="PNG")
    return buf.getvalue()


def _vaciar(bd: Session) -> None:
    bd.rollback()
    exigir_base_de_pruebas(bd)
    bd.execute(text(VACIAR))
    bd.commit()


def test_checks_y_trigger_inmutabilidad_en_imagen_contenido(bd: Session) -> None:
    _vaciar(bd)
    datos = _png_minimo()
    sha = hashlib.sha256(datos).hexdigest()
    try:
        # Insercion valida.
        bd.execute(
            text(
                "INSERT INTO imagen_contenido (sha256, datos, tipo_mime, tamano_bytes) "
                "VALUES (:sha, :datos, 'image/png', :tam)"
            ),
            {"sha": sha, "datos": datos, "tam": len(datos)},
        )
        bd.commit()

        # Trigger de inmutabilidad impide UPDATE.
        with pytest.raises(IntegrityError):
            bd.execute(
                text("UPDATE imagen_contenido SET tipo_mime = 'image/jpeg' WHERE sha256 = :sha"),
                {"sha": sha},
            )
            bd.commit()
        bd.rollback()

        # SHA-256 con mayusculas o formato invalido rechazado.
        with pytest.raises(IntegrityError):
            bd.execute(
                text(
                    "INSERT INTO imagen_contenido (sha256, datos, tipo_mime, tamano_bytes) "
                    "VALUES (:sha, :datos, 'image/png', :tam)"
                ),
                {"sha": sha.upper(), "datos": datos, "tam": len(datos)},
            )
            bd.commit()
        bd.rollback()

        # Tipo MIME prohibido (SVG) rechazado.
        with pytest.raises(IntegrityError):
            bd.execute(
                text(
                    "INSERT INTO imagen_contenido (sha256, datos, tipo_mime, tamano_bytes) "
                    "VALUES (:sha, :datos, 'image/svg+xml', :tam)"
                ),
                {"sha": "a" * 64, "datos": b"<svg/>", "tam": 6},
            )
            bd.commit()
        bd.rollback()

        # tamano_bytes > 307200 rechazado por CHECK.
        grande = b"\x00" * (TAMANO_MAXIMO_IMAGEN + 1)
        with pytest.raises(IntegrityError):
            bd.execute(
                text(
                    "INSERT INTO imagen_contenido (sha256, datos, tipo_mime, tamano_bytes) "
                    "VALUES (:sha, :datos, 'image/png', :tam)"
                ),
                {"sha": hashlib.sha256(grande).hexdigest(), "datos": grande, "tam": len(grande)},
            )
            bd.commit()
        bd.rollback()

        # SHA-256 que no coincide con datos rechazado por CHECK.
        otro = b"otro-contenido"
        with pytest.raises(IntegrityError):
            bd.execute(
                text(
                    "INSERT INTO imagen_contenido (sha256, datos, tipo_mime, tamano_bytes) "
                    "VALUES (:sha, :datos, 'image/png', :tam)"
                ),
                {"sha": "b" * 64, "datos": otro, "tam": len(otro)},
            )
            bd.commit()
        bd.rollback()
    finally:
        _vaciar(bd)


def test_migracion_0011_subida_y_reversa_limpia(bd: Session) -> None:
    _vaciar(bd)
    exigir_base_de_pruebas(bd)
    cfg = config_alembic_de_pruebas(obtener_configuracion().url_bd())
    obtener_motor().dispose()
    try:
        command.downgrade(cfg, "0010")
        with obtener_motor().connect() as conn:
            existe = conn.execute(text("SELECT to_regclass('imagen_contenido')")).scalar_one()
            assert existe is None

        command.upgrade(cfg, "0011")
        with obtener_motor().connect() as conn:
            existe = conn.execute(text("SELECT to_regclass('imagen_contenido')")).scalar_one()
            assert existe is not None
    finally:
        command.upgrade(cfg, "head")


def test_reversa_0011_se_niega_si_hay_imagenes(bd: Session) -> None:
    _vaciar(bd)
    datos = _png_minimo()
    sha = hashlib.sha256(datos).hexdigest()
    bd.execute(
        text(
            "INSERT INTO imagen_contenido (sha256, datos, tipo_mime, tamano_bytes) "
            "VALUES (:sha, :datos, 'image/png', :tam)"
        ),
        {"sha": sha, "datos": datos, "tam": len(datos)},
    )
    bd.commit()
    cfg = config_alembic_de_pruebas(obtener_configuracion().url_bd())
    try:
        with pytest.raises(RuntimeError, match="Reversa de la migracion 0011 rechazada"):
            command.downgrade(cfg, "0010")
    finally:
        _vaciar(bd)
