"""Migracion 0013: reglas vuelo_perfecto, racha_maxima y gran_travesia (RN07, 19-12-2026).

Corre sobre la base de pruebas comun (como la 0012): parte y termina sin contenido y en head,
aunque falle. Las guardias (pruebas/guardia_base.py) exigen el sufijo _pruebas antes de escribir.
"""

from collections.abc import Iterator

import pytest
from alembic.script import ScriptDirectory
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from alembic import command
from app.bd import obtener_motor
from app.config import obtener_configuracion
from pruebas.contenido_ayuda import vaciar_todo
from pruebas.guardia_base import config_alembic, config_alembic_de_pruebas, exigir_base_de_pruebas

HEAD = ScriptDirectory.from_config(config_alembic()).get_current_head()
CHECK = "ck_insignia_tipo_regla"
NUEVOS = ("vuelo_perfecto", "racha_maxima", "gran_travesia")
TIPOS = (
    "estaciones_visitadas",
    "recorrido_completo",
    "especies_descubiertas",
    "desafios_respondidos",
    "rondas_superadas",
    "plumas_obtenidas",
    *NUEVOS,
)
INSERTAR_INSIGNIA = (
    "INSERT INTO insignia (id_version, codigo, nombre, descripcion, tipo_regla, umbral) "
    "VALUES (:v, :c, 'n', 'd', :t, 1)"
)


@pytest.fixture
def limpia(bd: Session) -> Iterator[Session]:
    """Sin contenido; al terminar vuelve a head y vacia, aunque la prueba falle."""
    vaciar_todo(bd)
    try:
        yield bd
    finally:
        bd.rollback()
        obtener_motor().dispose()
        command.upgrade(config_alembic_de_pruebas(obtener_configuracion().url_bd()), "head")
        vaciar_todo(bd)


def _borrador(bd: Session) -> int:
    exigir_base_de_pruebas(bd)
    id_version = bd.execute(
        text(
            "INSERT INTO version_recorrido (numero, estado, origen) "
            "VALUES (90, 'borrador', 'archivo') RETURNING id_version"
        )
    ).scalar_one()
    bd.commit()
    return int(id_version)


def _definicion(bd: Session) -> str:
    bd.rollback()
    return str(
        bd.execute(
            text("SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conname = :n"),
            {"n": CHECK},
        ).scalar_one()
    )


def _revision(bd: Session) -> str:
    bd.rollback()
    return str(bd.execute(text("SELECT version_num FROM alembic_version")).scalar_one())


def _rechazo(error: pytest.ExceptionInfo[IntegrityError]) -> str | None:
    return error.value.orig.diag.constraint_name  # type: ignore[union-attr]


def test_en_head_acepta_los_nueve_tipos_y_rechaza_uno_desconocido(limpia: Session) -> None:
    bd = limpia
    assert _revision(bd) == HEAD
    id_version = _borrador(bd)
    for n, tipo in enumerate(TIPOS, start=1):
        bd.execute(text(INSERTAR_INSIGNIA), {"v": id_version, "c": f"INS-{n:02d}", "t": tipo})
    bd.commit()
    guardados = bd.execute(
        text("SELECT tipo_regla FROM insignia WHERE id_version = :v"), {"v": id_version}
    ).scalars()
    assert set(guardados) == set(TIPOS)

    with pytest.raises(IntegrityError) as error:
        bd.execute(text(INSERTAR_INSIGNIA), {"v": id_version, "c": "INS-99", "t": "racha"})
    assert _rechazo(error) == CHECK
    bd.rollback()


def test_subida_y_reversa_sin_insignias_de_tipo_nuevo(limpia: Session) -> None:
    bd = limpia
    cfg = config_alembic_de_pruebas(obtener_configuracion().url_bd())
    obtener_motor().dispose()

    command.downgrade(cfg, "0012")
    assert _revision(bd) == "0012"
    assert "vuelo_perfecto" not in _definicion(bd)
    assert "plumas_obtenidas" in _definicion(bd)
    id_version = _borrador(bd)
    for tipo in NUEVOS:
        with pytest.raises(IntegrityError) as error:
            bd.execute(text(INSERTAR_INSIGNIA), {"v": id_version, "c": "INS-01", "t": tipo})
        assert _rechazo(error) == CHECK
        bd.rollback()
    # Una insignia de tipo anterior sobrevive la subida.
    bd.execute(text(INSERTAR_INSIGNIA), {"v": id_version, "c": "INS-01", "t": "rondas_superadas"})
    bd.commit()

    obtener_motor().dispose()
    command.upgrade(cfg, "0013")
    assert _revision(bd) == "0013"
    definicion = _definicion(bd)
    assert all(f"'{t}'" in definicion for t in TIPOS)
    assert bd.execute(text("SELECT count(*) FROM insignia")).scalar_one() == 1


@pytest.mark.parametrize("tipo", NUEVOS)
def test_reversa_se_niega_si_hay_insignias_de_tipo_nuevo(limpia: Session, tipo: str) -> None:
    bd = limpia
    id_version = _borrador(bd)
    bd.execute(text(INSERTAR_INSIGNIA), {"v": id_version, "c": "INS-16", "t": tipo})
    bd.commit()
    cfg = config_alembic_de_pruebas(obtener_configuracion().url_bd())
    obtener_motor().dispose()

    with pytest.raises(RuntimeError) as error:
        command.downgrade(cfg, "0012")
    mensaje = str(error.value)
    assert "Reversa de la migracion 0013 rechazada" in mensaje
    assert "(insignias=1)" in mensaje and "No se cambio nada" in mensaje
    assert _revision(bd) == HEAD
    assert all(f"'{t}'" in _definicion(bd) for t in NUEVOS)
    assert bd.execute(text("SELECT count(*) FROM insignia")).scalar_one() == 1
