"""Migracion 0014: tabla avatar (20-12-2026, docs/especificacion/08_avatar.md).

Corre sobre la base de pruebas comun: parte y termina sin avatares y en head, aunque falle. Las
guardias (pruebas/guardia_base.py) exigen el sufijo _pruebas antes de escribir o migrar.
"""

import uuid
from collections.abc import Iterator

import pytest
from alembic.script import ScriptDirectory
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from alembic import command
from app.bd import obtener_motor
from app.config import obtener_configuracion
from pruebas.guardia_base import config_alembic, config_alembic_de_pruebas, exigir_base_de_pruebas

# Desde la 0015 la cabeza ya no es 0014: las pruebas comparan con head.
HEAD = ScriptDirectory.from_config(config_alembic()).get_current_head()
HUELLA = "a" * 64
INSERTAR = "INSERT INTO avatar (id_avatar, apodo, icono, codigo_sha256) VALUES (:i, :a, :c, :h)"


def _vaciar(bd: Session) -> None:
    bd.rollback()
    exigir_base_de_pruebas(bd)
    bd.execute(text("DELETE FROM avatar"))
    bd.commit()


@pytest.fixture
def limpia(bd: Session) -> Iterator[Session]:
    _vaciar(bd)
    try:
        yield bd
    finally:
        bd.rollback()
        obtener_motor().dispose()
        command.upgrade(config_alembic_de_pruebas(obtener_configuracion().url_bd()), "head")
        _vaciar(bd)


def _revision(bd: Session) -> str:
    bd.rollback()
    return str(bd.execute(text("SELECT version_num FROM alembic_version")).scalar_one())


def _existe_tabla(bd: Session) -> bool:
    bd.rollback()
    return bd.execute(text("SELECT to_regclass('public.avatar') IS NOT NULL")).scalar_one()


def _insertar(bd: Session, **cambios: object) -> None:
    valores = {"i": uuid.uuid4(), "a": "Huala 1", "c": "huala", "h": HUELLA, **cambios}
    bd.execute(text(INSERTAR), valores)
    bd.commit()


def _rechazo(error: pytest.ExceptionInfo[IntegrityError]) -> str | None:
    return error.value.orig.diag.constraint_name  # type: ignore[union-attr]


def test_subida_y_reversa_con_la_tabla_vacia(limpia: Session) -> None:
    bd = limpia
    assert _revision(bd) == HEAD and _existe_tabla(bd)
    cfg = config_alembic_de_pruebas(obtener_configuracion().url_bd())
    obtener_motor().dispose()
    command.downgrade(cfg, "0013")
    assert _revision(bd) == "0013" and not _existe_tabla(bd)
    obtener_motor().dispose()
    command.upgrade(cfg, "0014")
    assert _revision(bd) == "0014" and _existe_tabla(bd)


def test_reversa_se_niega_si_hay_avatares(limpia: Session) -> None:
    bd = limpia
    _insertar(bd)
    cfg = config_alembic_de_pruebas(obtener_configuracion().url_bd())
    obtener_motor().dispose()
    with pytest.raises(RuntimeError) as error:
        command.downgrade(cfg, "0013")
    assert "Reversa de la migracion 0014 rechazada" in str(error.value)
    assert "(avatares=1)" in str(error.value)
    # La reversa corre en una sola transaccion: tambien se deshace la de la 0015 (sigue en head).
    assert _revision(bd) == HEAD
    assert bd.execute(text("SELECT count(*) FROM avatar")).scalar_one() == 1


@pytest.mark.parametrize(
    ("cambios", "restriccion"),
    [
        ({"c": "pudu"}, "ck_avatar_icono"),
        ({"a": "ab"}, "ck_avatar_apodo"),
        ({"h": "A" * 64}, "ck_avatar_codigo_hex"),
        ({"h": "z" * 64}, "ck_avatar_codigo_hex"),
    ],
)
def test_restricciones_al_insertar(
    limpia: Session, cambios: dict[str, object], restriccion: str
) -> None:
    with pytest.raises(IntegrityError) as error:
        _insertar(limpia, **cambios)
    assert _rechazo(error) == restriccion
    limpia.rollback()


def test_huella_unica(limpia: Session) -> None:
    _insertar(limpia)
    with pytest.raises(IntegrityError) as error:
        _insertar(limpia)
    assert _rechazo(error) == "uq_avatar_codigo_sha256"
    limpia.rollback()


@pytest.mark.parametrize(
    ("asignacion", "restriccion"),
    [
        ("respaldo = '[1]', version_contenido = 1, actualizado_en = now()", "respaldo_objeto"),
        ("respaldo = '{}', version_contenido = 0, actualizado_en = now()", "version"),
        ("respaldo = '{}'", "respaldo_completo"),
        ("version_contenido = 3", "respaldo_completo"),
    ],
)
def test_respaldo_objeto_y_completo(limpia: Session, asignacion: str, restriccion: str) -> None:
    _insertar(limpia)
    with pytest.raises(IntegrityError) as error:
        limpia.execute(text(f"UPDATE avatar SET {asignacion}"))
    assert _rechazo(error) == f"ck_avatar_{restriccion}"
    limpia.rollback()
    limpia.execute(
        text(
            "UPDATE avatar SET respaldo = '{}', version_contenido = 1, actualizado_en = now(), "
            "version_respaldo = 1"
        )
    )
    limpia.commit()
