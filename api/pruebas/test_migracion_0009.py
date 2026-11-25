"""Migracion 0009: accion «consultar» e indice ix_sesion_visita_creada_en (HU18, parte 6d).

Subida y reversa en una base TEMPORAL propia (<POSTGRES_DB>_m0009_pruebas), creada y borrada por
esta prueba (por su nombre exacto) desde la base de mantenimiento: la base de pruebas comun no se
baja ni se sube. Las guardias (pruebas/guardia_base.py) exigen el sufijo _pruebas antes de migrar
o escribir.
"""

from collections.abc import Iterator

import pytest
from alembic.config import Config
from sqlalchemy import Engine, create_engine, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.pool import NullPool

from alembic import command
from app.config import obtener_configuracion
from pruebas.conftest import BASE_DESARROLLO, BASE_MANTENIMIENTO
from pruebas.guardia_base import (
    base_actual,
    config_alembic_de_pruebas,
    detener,
    es_base_de_pruebas,
    exigir_base_de_pruebas,
)

BASE_TEMPORAL = f"{BASE_DESARROLLO}_m0009_pruebas"
INDICE = "ix_sesion_visita_creada_en"
CHECK = "ck_registro_auditoria_accion"
INSERTAR = (
    "INSERT INTO registro_auditoria (accion, entidad, id_entidad, ocurrido_en) "
    "VALUES (:accion, 'indicadores', '2026-11', now())"
)


def _administrar(sentencia: str) -> None:
    """CREATE o DROP de la base temporal desde la de mantenimiento (nunca la de desarrollo)."""
    if not es_base_de_pruebas(BASE_TEMPORAL) or BASE_TEMPORAL == BASE_DESARROLLO:
        detener(BASE_TEMPORAL, "nombre de la base temporal")
    url = obtener_configuracion().url_bd(BASE_MANTENIMIENTO)
    motor = create_engine(url, isolation_level="AUTOCOMMIT", poolclass=NullPool)
    try:
        with motor.connect() as conexion:
            if base_actual(conexion) != BASE_MANTENIMIENTO:
                detener(base_actual(conexion), "conexión administrativa")
            conexion.execute(text(sentencia))
    finally:
        motor.dispose()


@pytest.fixture
def temporal() -> Iterator[tuple[Engine, Config]]:
    """La base temporal migrada a 0009; al terminar se borra (solo esa, por su nombre exacto)."""
    _administrar(f'DROP DATABASE IF EXISTS "{BASE_TEMPORAL}" WITH (FORCE)')
    _administrar(f'CREATE DATABASE "{BASE_TEMPORAL}"')
    url = obtener_configuracion().url_bd(BASE_TEMPORAL)
    configuracion = config_alembic_de_pruebas(url)
    motor = create_engine(url, poolclass=NullPool, hide_parameters=True)
    try:
        exigir_base_de_pruebas(motor)
        command.upgrade(configuracion, "0009")
        yield motor, configuracion
    finally:
        motor.dispose()
        _administrar(f'DROP DATABASE IF EXISTS "{BASE_TEMPORAL}" WITH (FORCE)')


def _uno(motor: Engine, sql: str) -> object:
    with motor.connect() as conexion:
        return conexion.execute(text(sql)).scalar()


def _revision(motor: Engine) -> str:
    return str(_uno(motor, "SELECT version_num FROM alembic_version"))


def _hay_indice(motor: Engine) -> bool:
    return _uno(motor, f"SELECT count(*) FROM pg_indexes WHERE indexname = '{INDICE}'") == 1


def _definicion_indice(motor: Engine) -> str:
    return str(_uno(motor, f"SELECT indexdef FROM pg_indexes WHERE indexname = '{INDICE}'"))


def _admite(motor: Engine, accion: str) -> bool:
    """¿El CHECK admite la accion? Todo se revierte."""
    exigir_base_de_pruebas(motor)
    with motor.connect() as conexion:
        transaccion = conexion.begin()
        try:
            with conexion.begin_nested():
                conexion.execute(text(INSERTAR), {"accion": accion})
            return True
        except IntegrityError as error:
            assert error.orig.diag.constraint_name == CHECK  # type: ignore[union-attr]
            return False
        finally:
            transaccion.rollback()


def test_subida_reversa_y_subida_en_una_base_temporal(temporal: tuple[Engine, Config]) -> None:
    motor, configuracion = temporal
    assert _uno(motor, "SELECT current_database()") == BASE_TEMPORAL
    assert _revision(motor) == "0009"
    assert _hay_indice(motor)
    assert "ON public.sesion_visita USING btree (creada_en)" in _definicion_indice(motor)
    assert _admite(motor, "consultar")
    assert _admite(motor, "exportar")
    assert _admite(motor, "devolver")
    assert not _admite(motor, "Consultar")

    command.downgrade(configuracion, "0008")
    assert _revision(motor) == "0008"
    assert not _hay_indice(motor)
    assert not _admite(motor, "consultar")
    assert _admite(motor, "exportar")
    assert _admite(motor, "devolver")

    command.upgrade(configuracion, "0009")
    assert _revision(motor) == "0009"
    assert _hay_indice(motor)
    assert _admite(motor, "consultar")


def test_la_reversa_falla_sin_cambiar_nada_si_hay_filas_consultar(
    temporal: tuple[Engine, Config],
) -> None:
    motor, configuracion = temporal
    exigir_base_de_pruebas(motor)
    with motor.begin() as conexion:
        conexion.execute(text(INSERTAR), {"accion": "consultar"})
        conexion.execute(text(INSERTAR), {"accion": "consultar"})
        conexion.execute(text(INSERTAR), {"accion": "exportar"})

    with pytest.raises(RuntimeError) as error:
        command.downgrade(configuracion, "0008")
    mensaje = str(error.value)
    assert "hay 2 fila(s)" in mensaje and "'consultar'" in mensaje
    assert "No se cambio nada" in mensaje
    # Nada cambio: revision, indice, CHECK y filas siguen.
    assert _revision(motor) == "0009"
    assert _hay_indice(motor)
    assert _admite(motor, "consultar")
    assert _uno(motor, "SELECT count(*) FROM registro_auditoria") == 3

    # Sin las filas «consultar» la reversa se aplica (las de «exportar» se conservan).
    exigir_base_de_pruebas(motor)
    with motor.begin() as conexion:
        conexion.execute(text("DELETE FROM registro_auditoria WHERE accion = 'consultar'"))
    command.downgrade(configuracion, "0008")
    assert _revision(motor) == "0008"
    assert _uno(motor, "SELECT count(*) FROM registro_auditoria WHERE accion = 'exportar'") == 1
