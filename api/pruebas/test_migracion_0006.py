"""Migracion 0006: triggers de la 0005 endurecidos (borrador fijo en origen y creador, search_path).

La prueba baja la base de pruebas a 0005 y la deja otra vez en head al terminar, aunque falle.
Parte y termina sin contenido ni administracion: las demas pruebas vuelven a cargar la v3.
"""

from collections.abc import Iterator

import pytest
from alembic.config import Config
from alembic.script import ScriptDirectory
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from alembic import command
from app.config import obtener_configuracion
from pruebas.conftest import vaciar_administracion
from pruebas.guardia_base import config_alembic, config_alembic_de_pruebas, exigir_base_de_pruebas

HEAD = ScriptDirectory.from_config(config_alembic()).get_current_head()
VACIAR = (
    "TRUNCATE version_recorrido, estacion, especie, estacion_especie, desafio, opcion, "
    "insignia, sesion_visita CASCADE"
)
FUNCIONES = (
    "contenido_versiones",
    "tg_contenido_solo_en_borrador",
    "tg_version_recorrido_inmutable",
)


def _config_alembic() -> Config:
    # Guardia: comprueba (conectando) que la base es *_pruebas antes de cualquier upgrade/downgrade.
    return config_alembic_de_pruebas(obtener_configuracion().url_bd())


def _vaciar(bd: Session) -> None:
    bd.rollback()
    exigir_base_de_pruebas(bd)
    vaciar_administracion(bd)
    bd.execute(text(VACIAR))
    bd.commit()


def _revision(bd: Session) -> str:
    bd.rollback()
    return bd.execute(text("SELECT version_num FROM alembic_version")).scalar_one()


def _configuraciones(bd: Session) -> dict[str, str | None]:
    bd.rollback()
    filas = bd.execute(
        text(
            "SELECT proname, array_to_string(proconfig, ';') FROM pg_proc "
            "WHERE proname = ANY(:nombres)"
        ),
        {"nombres": list(FUNCIONES)},
    )
    return dict(filas.tuples().all())


def _cambiar_creador_de_un_borrador(bd: Session) -> None:
    bd.rollback()
    borrador = bd.execute(
        text(
            "INSERT INTO version_recorrido (numero, estado, origen) "
            "VALUES (60, 'borrador', 'archivo') RETURNING id_version"
        )
    ).scalar_one()
    try:
        bd.execute(
            text("UPDATE version_recorrido SET id_creador = 999999 WHERE id_version = :b"),
            {"b": borrador},
        )
    finally:
        bd.rollback()


def _restriccion(error: pytest.ExceptionInfo[IntegrityError]) -> str | None:
    return error.value.orig.diag.constraint_name  # type: ignore[union-attr]


@pytest.fixture
def en_0005(bd: Session) -> Iterator[Session]:
    _vaciar(bd)
    command.downgrade(_config_alembic(), "0005")
    try:
        yield bd
    finally:
        _vaciar(bd)
        command.upgrade(_config_alembic(), "head")


def test_bajar_a_0005_y_volver_a_subir(en_0005: Session) -> None:
    bd = en_0005
    assert _revision(bd) == "0005"
    # En 0005: sin search_path propio, y el creador de un borrador se podia cambiar (la FK lo
    # rechaza despues del trigger: llega a la clave foranea, no al trigger).
    assert _configuraciones(bd) == dict.fromkeys(FUNCIONES)
    with pytest.raises(IntegrityError) as error:
        _cambiar_creador_de_un_borrador(bd)
    assert _restriccion(error) == "fk_version_recorrido_id_creador_usuario_admin"

    # Solo la 0006 (la 0007 la prueba test_migracion_0007.py); la fixture vuelve a head.
    command.upgrade(_config_alembic(), "0006")
    assert _revision(bd) == "0006"
    assert _configuraciones(bd) == dict.fromkeys(FUNCIONES, "search_path=public, pg_temp")
    with pytest.raises(IntegrityError) as error:
        _cambiar_creador_de_un_borrador(bd)
    assert _restriccion(error) == "tg_version_recorrido_inmutable"
    command.upgrade(_config_alembic(), "head")
    assert _revision(bd) == HEAD
    assert _configuraciones(bd) == dict.fromkeys(FUNCIONES, "search_path=public, pg_temp")
