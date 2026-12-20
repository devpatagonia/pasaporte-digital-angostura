"""Migracion 0015: avatar.version_respaldo, control optimista del respaldo (20-12-2026).

Corre sobre la base de pruebas comun (como la 0014): parte y termina sin avatares y en head,
aunque falle. Las guardias (pruebas/guardia_base.py) exigen el sufijo _pruebas antes de escribir.
"""

import uuid
from collections.abc import Iterator

import pytest
from alembic.config import Config
from alembic.script import ScriptDirectory
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from alembic import command
from app.bd import obtener_motor
from app.config import obtener_configuracion
from pruebas.guardia_base import config_alembic, config_alembic_de_pruebas, exigir_base_de_pruebas

HEAD = ScriptDirectory.from_config(config_alembic()).get_current_head()
CHECK = "ck_avatar_version_respaldo"
INSERTAR = (
    "INSERT INTO avatar (id_avatar, apodo, icono, codigo_sha256) "
    "VALUES (:i, 'Huala 1', 'huala', :h)"
)
RESPALDAR = (
    "UPDATE avatar SET respaldo = '{\"a\": 1}', version_contenido = 105, actualizado_en = now() "
    "WHERE codigo_sha256 = :h"
)


def _vaciar(bd: Session) -> None:
    bd.rollback()
    exigir_base_de_pruebas(bd)
    bd.execute(text("DELETE FROM avatar"))
    bd.commit()


def _cfg() -> Config:
    obtener_motor().dispose()
    return config_alembic_de_pruebas(obtener_configuracion().url_bd())


@pytest.fixture
def limpia(bd: Session) -> Iterator[Session]:
    _vaciar(bd)
    try:
        yield bd
    finally:
        bd.rollback()
        command.upgrade(_cfg(), "head")
        _vaciar(bd)


def _revision(bd: Session) -> str:
    bd.rollback()
    return str(bd.execute(text("SELECT version_num FROM alembic_version")).scalar_one())


def _tiene_columna(bd: Session) -> bool:
    bd.rollback()
    return bool(
        bd.execute(
            text(
                "SELECT count(*) FROM information_schema.columns "
                "WHERE table_name = 'avatar' AND column_name = 'version_respaldo'"
            )
        ).scalar_one()
    )


def _tiene_check(bd: Session) -> bool:
    bd.rollback()
    return bool(
        bd.execute(
            text("SELECT count(*) FROM pg_constraint WHERE conname = :n"), {"n": CHECK}
        ).scalar_one()
    )


def _insertar(bd: Session, huella: str) -> None:
    bd.execute(text(INSERTAR), {"i": uuid.uuid4(), "h": huella})
    bd.commit()


def _rechazo(error: pytest.ExceptionInfo[IntegrityError]) -> str | None:
    return error.value.orig.diag.constraint_name  # type: ignore[union-attr]


def test_la_cabeza_es_la_0015() -> None:
    assert HEAD == "0015"


def test_subida_rellena_1_con_respaldo_y_0_sin_respaldo(limpia: Session) -> None:
    bd = limpia
    assert _revision(bd) == "0015" and _tiene_columna(bd) and _tiene_check(bd)
    command.downgrade(_cfg(), "0014")
    assert _revision(bd) == "0014" and not _tiene_columna(bd) and not _tiene_check(bd)

    # Filas de antes de la 0015: una con respaldo y otra sin.
    exigir_base_de_pruebas(bd)
    con, sin = "c" * 64, "d" * 64
    _insertar(bd, con)
    _insertar(bd, sin)
    bd.execute(text(RESPALDAR), {"h": con})
    bd.commit()

    command.upgrade(_cfg(), "0015")
    assert _revision(bd) == "0015" and _tiene_columna(bd) and _tiene_check(bd)
    versiones = dict(
        bd.execute(text("SELECT codigo_sha256, version_respaldo FROM avatar")).tuples().all()
    )
    assert versiones == {con: 1, sin: 0}


def test_reversa_conserva_los_respaldos(limpia: Session) -> None:
    bd = limpia
    exigir_base_de_pruebas(bd)
    huella = "e" * 64
    _insertar(bd, huella)
    bd.execute(
        text(
            "UPDATE avatar SET respaldo = '{\"a\": 1}', version_contenido = 105, "
            "actualizado_en = now(), version_respaldo = 7 WHERE codigo_sha256 = :h"
        ),
        {"h": huella},
    )
    bd.commit()
    command.downgrade(_cfg(), "0014")
    assert _revision(bd) == "0014" and not _tiene_columna(bd)
    fila = bd.execute(text("SELECT respaldo, version_contenido FROM avatar")).one()
    assert (fila.respaldo, fila.version_contenido) == ({"a": 1}, 105)


def test_nueva_fila_parte_en_0(limpia: Session) -> None:
    exigir_base_de_pruebas(limpia)
    _insertar(limpia, "f" * 64)
    assert limpia.execute(text("SELECT version_respaldo FROM avatar")).scalar_one() == 0


@pytest.mark.parametrize(
    "asignacion",
    [
        # Con respaldo, la version debe ser >= 1.
        "respaldo = '{}', version_contenido = 1, actualizado_en = now(), version_respaldo = 0",
        # Sin respaldo, la version debe ser 0.
        "version_respaldo = 3",
        "version_respaldo = -1",
    ],
)
def test_restriccion_version_respaldo(limpia: Session, asignacion: str) -> None:
    exigir_base_de_pruebas(limpia)
    _insertar(limpia, "a" * 64)
    with pytest.raises(IntegrityError) as error:
        limpia.execute(text(f"UPDATE avatar SET {asignacion}"))
    assert _rechazo(error) == CHECK
    limpia.rollback()
