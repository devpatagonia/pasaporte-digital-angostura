"""Migracion 0010: fila unica y CHECK hex en configuracion_centro (HU20, parte 6g).

Subida y reversa en una base TEMPORAL propia (<POSTGRES_DB>_m0010_pruebas), creada y borrada por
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

BASE_TEMPORAL = f"{BASE_DESARROLLO}_m0010_pruebas"
INDICE = "uq_configuracion_centro_unica"
CHECK_HASH = "ck_configuracion_centro_hash_hex"
CHECK_SAL = "ck_configuracion_centro_sal_hex"
HASH_VALIDO = "a" * 64
SAL_VALIDA = "b" * 32
HASH_VALIDO_2 = "c" * 64
SAL_VALIDA_2 = "d" * 32

INSERTAR_CONFIG = (
    "INSERT INTO configuracion_centro "
    "(pin_reinicio_hash, pin_sal, actualizado_por, actualizado_en) "
    "VALUES (:h, :s, :u, now())"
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
    """Base temporal migrada a 0010; al terminar se borra solo esa, por su nombre exacto."""
    _administrar(f'DROP DATABASE IF EXISTS "{BASE_TEMPORAL}" WITH (FORCE)')
    _administrar(f'CREATE DATABASE "{BASE_TEMPORAL}"')
    url = obtener_configuracion().url_bd(BASE_TEMPORAL)
    configuracion = config_alembic_de_pruebas(url)
    motor = create_engine(url, poolclass=NullPool, hide_parameters=True)
    try:
        exigir_base_de_pruebas(motor)
        command.upgrade(configuracion, "0010")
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


def _restricciones(motor: Engine) -> set[str]:
    with motor.connect() as conexion:
        filas = conexion.execute(
            text(
                "SELECT conname FROM pg_constraint "
                "WHERE conrelid = 'configuracion_centro'::regclass"
            )
        ).scalars()
        return set(filas)


def _crear_admin(motor: Engine) -> int:
    exigir_base_de_pruebas(motor)
    with motor.begin() as conexion:
        return int(
            conexion.execute(
                text(
                    "INSERT INTO usuario_admin (correo, hash_contrasena, activo) "
                    "VALUES ('admin.m0010@ejemplo.cl', 'x', true) RETURNING id_usuario"
                )
            ).scalar_one()
        )


def test_subida_reversa_y_subida_en_una_base_temporal(temporal: tuple[Engine, Config]) -> None:
    motor, configuracion = temporal
    assert _uno(motor, "SELECT current_database()") == BASE_TEMPORAL
    assert _revision(motor) == "0010"
    assert _hay_indice(motor)
    assert "UNIQUE INDEX" in _definicion_indice(motor)
    assert "(true)" in _definicion_indice(motor).lower()
    assert {CHECK_HASH, CHECK_SAL} <= _restricciones(motor)

    id_admin = _crear_admin(motor)
    with motor.begin() as conexion:
        conexion.execute(text(INSERTAR_CONFIG), {"h": HASH_VALIDO, "s": SAL_VALIDA, "u": id_admin})

    # Segunda fila rechazada por el indice unico de fila.
    with motor.connect() as conexion, pytest.raises(IntegrityError) as error:
        conexion.execute(
            text(INSERTAR_CONFIG), {"h": HASH_VALIDO_2, "s": SAL_VALIDA_2, "u": id_admin}
        )
    assert error.value.orig.diag.constraint_name == INDICE  # type: ignore[union-attr]

    # Downgrade a 0009 conserva la fila y quita indice y CHECK.
    command.downgrade(configuracion, "0009")
    assert _revision(motor) == "0009"
    assert not _hay_indice(motor)
    assert not ({CHECK_HASH, CHECK_SAL} & _restricciones(motor))
    assert _uno(motor, "SELECT count(*) FROM configuracion_centro") == 1

    # Subida de vuelta a 0010 conserva la fila valida y restaura restricciones.
    command.upgrade(configuracion, "0010")
    assert _revision(motor) == "0010"
    assert _hay_indice(motor)
    assert {CHECK_HASH, CHECK_SAL} <= _restricciones(motor)
    assert _uno(motor, "SELECT count(*) FROM configuracion_centro") == 1


@pytest.mark.parametrize(
    ("pin_hash", "pin_sal", "restriccion"),
    [
        ("A" * 64, SAL_VALIDA, CHECK_HASH),
        ("a" * 63, SAL_VALIDA, CHECK_HASH),
        ("g" * 64, SAL_VALIDA, CHECK_HASH),
        (" " + "a" * 63, SAL_VALIDA, CHECK_HASH),
        (HASH_VALIDO, "B" * 32, CHECK_SAL),
        (HASH_VALIDO, "b" * 31, CHECK_SAL),
        (HASH_VALIDO, "z" * 32, CHECK_SAL),
        (HASH_VALIDO, " " + "b" * 31, CHECK_SAL),
    ],
)
def test_check_rechaza_hash_o_sal_no_hex_minusculas(
    temporal: tuple[Engine, Config], pin_hash: str, pin_sal: str, restriccion: str
) -> None:
    motor, _configuracion = temporal
    id_admin = _crear_admin(motor)
    with motor.connect() as conexion, pytest.raises(IntegrityError) as error:
        conexion.execute(text(INSERTAR_CONFIG), {"h": pin_hash, "s": pin_sal, "u": id_admin})
    assert error.value.orig.diag.constraint_name == restriccion  # type: ignore[union-attr]


def test_0010_falla_sin_cambiar_nada_si_hay_mas_de_una_fila(
    temporal: tuple[Engine, Config],
) -> None:
    motor, configuracion = temporal
    command.downgrade(configuracion, "0009")
    id_admin = _crear_admin(motor)
    with motor.begin() as conexion:
        conexion.execute(text(INSERTAR_CONFIG), {"h": HASH_VALIDO, "s": SAL_VALIDA, "u": id_admin})
        conexion.execute(
            text(INSERTAR_CONFIG), {"h": HASH_VALIDO_2, "s": SAL_VALIDA_2, "u": id_admin}
        )

    with pytest.raises(RuntimeError) as error:
        command.upgrade(configuracion, "0010")
    mensaje = str(error.value)
    assert "Migracion 0010 no aplicada" in mensaje
    assert "hay 2 filas en configuracion_centro" in mensaje
    assert "No se cambio nada" in mensaje
    assert HASH_VALIDO not in mensaje and SAL_VALIDA not in mensaje
    assert _revision(motor) == "0009"
    assert not _hay_indice(motor)
    assert not ({CHECK_HASH, CHECK_SAL} & _restricciones(motor))
    assert _uno(motor, "SELECT count(*) FROM configuracion_centro") == 2


@pytest.mark.parametrize(
    ("pin_hash", "pin_sal", "esperado"),
    [
        ("A" * 64, SAL_VALIDA, "pin_reinicio_hash invalido (id_config): "),
        (HASH_VALIDO, "Z" * 32, "pin_sal invalida (id_config): "),
        ("corto", "corto", "pin_reinicio_hash invalido (id_config): "),
    ],
)
def test_0010_falla_sin_cambiar_nada_si_hay_hash_o_sal_invalido(
    temporal: tuple[Engine, Config], pin_hash: str, pin_sal: str, esperado: str
) -> None:
    motor, configuracion = temporal
    command.downgrade(configuracion, "0009")
    id_admin = _crear_admin(motor)
    with motor.begin() as conexion:
        id_config = conexion.execute(
            text(INSERTAR_CONFIG + " RETURNING id_config"),
            {"h": pin_hash, "s": pin_sal, "u": id_admin},
        ).scalar_one()

    with pytest.raises(RuntimeError) as error:
        command.upgrade(configuracion, "0010")
    mensaje = str(error.value)
    assert "Migracion 0010 no aplicada" in mensaje
    assert f"{esperado}{id_config}" in mensaje
    assert "No se cambio nada" in mensaje
    # Nunca expone los valores almacenados.
    assert pin_hash not in mensaje
    assert pin_sal not in mensaje
    assert _revision(motor) == "0009"
    assert not _hay_indice(motor)
    assert not ({CHECK_HASH, CHECK_SAL} & _restricciones(motor))
