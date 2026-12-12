"""Migracion 0007: observaciones de revision, accion «devolver» y transiciones endurecidas.

Subida y reversa en una base TEMPORAL propia (<POSTGRES_DB>_m0007_pruebas), creada y borrada por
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

BASE_TEMPORAL = f"{BASE_DESARROLLO}_m0007_pruebas"
FUNCIONES = (
    "contenido_versiones",
    "tg_contenido_solo_en_borrador",
    "tg_version_recorrido_inmutable",
)
INMUTABLE = "tg_version_recorrido_inmutable"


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
    """La base temporal migrada a 0007 (no a head: la 0008 tiene su propia prueba).

    Al terminar se borra (solo esa, por su nombre exacto).
    """
    _administrar(f'DROP DATABASE IF EXISTS "{BASE_TEMPORAL}" WITH (FORCE)')
    _administrar(f'CREATE DATABASE "{BASE_TEMPORAL}"')
    url = obtener_configuracion().url_bd(BASE_TEMPORAL)
    configuracion = config_alembic_de_pruebas(url)
    motor = create_engine(url, poolclass=NullPool, hide_parameters=True)
    try:
        exigir_base_de_pruebas(motor)
        command.upgrade(configuracion, "0007")
        yield motor, configuracion
    finally:
        motor.dispose()
        _administrar(f'DROP DATABASE IF EXISTS "{BASE_TEMPORAL}" WITH (FORCE)')


def _uno(motor: Engine, sql: str, **parametros: object) -> object:
    with motor.connect() as conexion:
        return conexion.execute(text(sql), parametros).scalar()


def _escribir(motor: Engine, *sentencias: str) -> None:
    exigir_base_de_pruebas(motor)
    with motor.begin() as conexion:
        for sentencia in sentencias:
            conexion.execute(text(sentencia))


def _revision(motor: Engine) -> str:
    return str(_uno(motor, "SELECT version_num FROM alembic_version"))


def _existe_tabla(motor: Engine) -> bool:
    return _uno(motor, "SELECT to_regclass('observacion_revision') IS NOT NULL") is True


def _configuraciones(motor: Engine) -> dict[str, str | None]:
    with motor.connect() as conexion:
        filas = conexion.execute(
            text(
                "SELECT proname, array_to_string(proconfig, ';') FROM pg_proc "
                "WHERE proname = ANY(:nombres)"
            ),
            {"nombres": list(FUNCIONES)},
        )
        return dict(filas.tuples().all())


def _admite_devolver(motor: Engine) -> bool:
    exigir_base_de_pruebas(motor)
    with motor.connect() as conexion:
        transaccion = conexion.begin()
        try:
            conexion.execute(
                text(
                    "INSERT INTO registro_auditoria (accion, entidad, id_entidad, ocurrido_en) "
                    "VALUES ('devolver', 'version_recorrido', '1', now())"
                )
            )
            return True
        except IntegrityError:
            return False
        finally:
            transaccion.rollback()


def _retirada_vuelve_a_publicarse(motor: Engine) -> bool:
    """¿La base deja pasar retirada -> publicada? (0006 si; 0007 no)."""
    exigir_base_de_pruebas(motor)
    with motor.connect() as conexion:
        transaccion = conexion.begin()
        try:
            conexion.execute(
                text(
                    "INSERT INTO version_recorrido (numero, estado, origen, paquete, "
                    "tamano_bytes, huella_sha256) VALUES (70, 'retirada', 'archivo', "
                    "'x'::bytea, 1, encode(sha256('x'::bytea), 'hex'))"
                )
            )
            conexion.execute(
                text("UPDATE version_recorrido SET estado = 'publicada' WHERE numero = 70")
            )
            return True
        except IntegrityError as error:
            assert error.orig.diag.constraint_name == INMUTABLE  # type: ignore[union-attr]
            return False
        finally:
            transaccion.rollback()


DATOS = (
    "INSERT INTO usuario_admin (correo, hash_contrasena, activo) "
    "VALUES ('revisa@ejemplo.cl', 'x', true)",
    "INSERT INTO version_recorrido (numero, estado, origen) VALUES (80, 'borrador', 'archivo')",
)


def test_subida_reversa_y_subida_en_una_base_temporal(temporal: tuple[Engine, Config]) -> None:
    motor, configuracion = temporal
    assert _uno(motor, "SELECT current_database()") == BASE_TEMPORAL
    assert _revision(motor) == "0007"
    assert _existe_tabla(motor)
    assert _admite_devolver(motor)
    assert not _retirada_vuelve_a_publicarse(motor)
    assert _configuraciones(motor) == dict.fromkeys(FUNCIONES, "search_path=public, pg_temp")
    trigger = "tg_observacion_revision_solo_en_borrador"
    assert _uno(motor, "SELECT count(*) FROM pg_trigger WHERE tgname = :t", t=trigger) == 1

    # Datos de antes: la reversa y la nueva subida no los tocan.
    _escribir(motor, *DATOS)
    command.downgrade(configuracion, "0006")
    assert _revision(motor) == "0006"
    assert not _existe_tabla(motor)
    assert not _admite_devolver(motor)
    assert _retirada_vuelve_a_publicarse(motor)  # el trigger de la 0006
    assert _configuraciones(motor) == dict.fromkeys(FUNCIONES, "search_path=public, pg_temp")

    command.upgrade(configuracion, "0007")
    assert _revision(motor) == "0007"
    assert _existe_tabla(motor) and _admite_devolver(motor)
    assert not _retirada_vuelve_a_publicarse(motor)
    assert _uno(motor, "SELECT count(*) FROM version_recorrido WHERE numero = 80") == 1
    assert _uno(motor, "SELECT count(*) FROM usuario_admin") == 1


@pytest.mark.parametrize("que", ["devolver", "observacion"])
def test_la_reversa_falla_sin_cambiar_nada_si_hay_devoluciones_u_observaciones(
    temporal: tuple[Engine, Config], que: str
) -> None:
    motor, configuracion = temporal
    _escribir(motor, *DATOS)
    if que == "devolver":
        _escribir(
            motor,
            "INSERT INTO registro_auditoria (accion, entidad, id_entidad, ocurrido_en) "
            "VALUES ('devolver', 'version_recorrido', '1', now())",
        )
        esperado = r"1 fila\(s\) de registro_auditoria con accion 'devolver'"
    else:
        _escribir(
            motor,
            "INSERT INTO observacion_revision (id_version, id_autor, texto) SELECT "
            "(SELECT id_version FROM version_recorrido), (SELECT id_usuario FROM usuario_admin), "
            "'[PRUEBA] texto que no debe aparecer en el mensaje'",
        )
        esperado = r"1 observacion\(es\) de revision"
    with pytest.raises(RuntimeError, match=esperado) as error:
        command.downgrade(configuracion, "0006")
    assert "No se cambio nada" in str(error.value)
    assert "no debe aparecer" not in str(error.value)
    # Nada cambio: sigue en 0007, con la tabla, el CHECK nuevo y los datos.
    assert _revision(motor) == "0007"
    assert _existe_tabla(motor) and _admite_devolver(motor)
    assert not _retirada_vuelve_a_publicarse(motor)
    tabla = {
        "devolver": "registro_auditoria WHERE accion = 'devolver'",
        "observacion": "observacion_revision",
    }[que]
    assert _uno(motor, f"SELECT count(*) FROM {tabla}") == 1
