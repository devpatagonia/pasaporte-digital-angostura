"""Migracion 0008: la excepcion del DELETE sin version queda solo para observacion_revision (M1).

Subida y reversa en una base TEMPORAL propia (<POSTGRES_DB>_m0008_pruebas), creada y borrada por
esta prueba (por su nombre exacto) desde la base de mantenimiento: la base de pruebas comun no se
baja ni se sube. Las guardias (pruebas/guardia_base.py) exigen el sufijo _pruebas antes de migrar
o escribir. Las demas reglas del trigger (contenido de una publicada o retirada, publicar y
descartar con observaciones) tambien las prueban test_contenido_inmutable.py y test_devolucion.py
sobre la base de pruebas comun, que esta en head.
"""

from collections.abc import Iterator

import pytest
from alembic.config import Config
from sqlalchemy import Connection, Engine, create_engine, text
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

BASE_TEMPORAL = f"{BASE_DESARROLLO}_m0008_pruebas"
SOLO_BORRADOR = "tg_contenido_solo_en_borrador"
EXCEPCION_0008 = "TG_TABLE_NAME = 'observacion_revision'"
PUBLICAR = (
    "UPDATE version_recorrido SET estado = 'publicada', paquete = 'x'::bytea, tamano_bytes = 1, "
    "huella_sha256 = encode(sha256('x'::bytea), 'hex') WHERE id_version = :v"
)
RETIRAR = "UPDATE version_recorrido SET estado = 'retirada' WHERE id_version = :v"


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
    """La base temporal migrada a 0008; al terminar se borra (solo esa, por su nombre exacto)."""
    _administrar(f'DROP DATABASE IF EXISTS "{BASE_TEMPORAL}" WITH (FORCE)')
    _administrar(f'CREATE DATABASE "{BASE_TEMPORAL}"')
    url = obtener_configuracion().url_bd(BASE_TEMPORAL)
    configuracion = config_alembic_de_pruebas(url)
    motor = create_engine(url, poolclass=NullPool, hide_parameters=True)
    try:
        exigir_base_de_pruebas(motor)
        command.upgrade(configuracion, "0008")
        yield motor, configuracion
    finally:
        motor.dispose()
        _administrar(f'DROP DATABASE IF EXISTS "{BASE_TEMPORAL}" WITH (FORCE)')


def _uno(motor: Engine, sql: str) -> object:
    with motor.connect() as conexion:
        return conexion.execute(text(sql)).scalar()


def _revision(motor: Engine) -> str:
    return str(_uno(motor, "SELECT version_num FROM alembic_version"))


def _cuerpo(motor: Engine) -> str:
    return str(_uno(motor, "SELECT prosrc FROM pg_proc WHERE proname = '" + SOLO_BORRADOR + "'"))


def _search_path(motor: Engine) -> str:
    return str(
        _uno(
            motor,
            "SELECT array_to_string(proconfig, ';') FROM pg_proc "
            "WHERE proname = '" + SOLO_BORRADOR + "'",
        )
    )


def _rechazo(error: pytest.ExceptionInfo[IntegrityError]) -> str | None:
    return error.value.orig.diag.constraint_name  # type: ignore[union-attr]


def _contenido(conexion: Connection, numero: int) -> dict[str, int]:
    """Un borrador con una fila en cada tabla del contenido (ids devueltos por nombre)."""
    ids: dict[str, int] = {}

    def insertar(nombre: str, sql: str) -> None:
        ids[nombre] = conexion.execute(text(sql), ids).scalar_one()

    insertar(
        "v",
        "INSERT INTO version_recorrido (numero, estado, origen) "
        f"VALUES ({numero}, 'borrador', 'archivo') RETURNING id_version",
    )
    insertar(
        "e",
        "INSERT INTO estacion (id_version, codigo, nombre, tema, orden, pos_x, pos_y, autoguiada, "
        "texto, fuente) VALUES (:v, 'EST-01', 'n', 't', 1, 1, 1, true, 'x', 'f') "
        "RETURNING id_estacion",
    )
    insertar(
        "s",
        "INSERT INTO especie (id_version, codigo, nombre_comun, nombre_cientifico, grupo, "
        "descripcion) VALUES (:v, 'ESP-01', 'n', 'c', 'flora', 'd') RETURNING id_especie",
    )
    insertar(
        "r",
        "INSERT INTO estacion_especie (id_estacion, id_especie) VALUES (:e, :s) "
        "RETURNING id_estacion",
    )
    insertar(
        "d",
        "INSERT INTO desafio (id_estacion, enunciado, retroalimentacion) VALUES (:e, 'e', 'r') "
        "RETURNING id_desafio",
    )
    insertar(
        "o",
        "INSERT INTO opcion (id_desafio, orden, texto, es_correcta) VALUES (:d, 1, 't', true) "
        "RETURNING id_opcion",
    )
    insertar(
        "i",
        "INSERT INTO insignia (id_version, codigo, nombre, descripcion, tipo_regla, umbral) "
        "VALUES (:v, 'INS-01', 'n', 'd', 'estaciones_visitadas', 1) RETURNING id_insignia",
    )
    return ids


BORRADOS = {
    "opcion": "DELETE FROM opcion WHERE id_opcion = :o",
    "desafio": "DELETE FROM desafio WHERE id_desafio = :d",
    "estacion_especie": "DELETE FROM estacion_especie WHERE id_estacion = :e",
    "insignia": "DELETE FROM insignia WHERE id_insignia = :i",
    "especie": "DELETE FROM especie WHERE id_especie = :s",
    "estacion": "DELETE FROM estacion WHERE id_estacion = :e",
}


def _delete_huerfano_pasa(motor: Engine, tabla: str) -> bool:
    """¿La base deja borrar una fila de `tabla` cuya version ya no existe?

    Datos huerfanos fabricados a proposito en la base temporal: con session_replication_role =
    replica (superusuario) se borra la version sin disparar las claves foraneas ni los triggers;
    luego, con los triggers otra vez activos, se intenta el DELETE. Todo se revierte.
    """
    exigir_base_de_pruebas(motor)
    with motor.connect() as conexion:
        transaccion = conexion.begin()
        try:
            ids = _contenido(conexion, 90)
            conexion.execute(text("SET LOCAL session_replication_role = replica"))
            conexion.execute(text("DELETE FROM version_recorrido WHERE id_version = :v"), ids)
            conexion.execute(text("SET LOCAL session_replication_role = origin"))
            # Sin hijos que lo detengan antes: se borra la fila pedida, de las hojas hacia arriba.
            for nombre, sql in BORRADOS.items():
                if nombre == tabla:
                    break
                conexion.execute(text("SET LOCAL session_replication_role = replica"))
                conexion.execute(text(sql), ids)
                conexion.execute(text("SET LOCAL session_replication_role = origin"))
            try:
                with conexion.begin_nested():
                    conexion.execute(text(BORRADOS[tabla]), ids)
                return True
            except IntegrityError as error:
                assert error.orig.diag.constraint_name == SOLO_BORRADOR  # type: ignore[union-attr]
                return False
        finally:
            transaccion.rollback()


def test_es_superusuario_para_fabricar_huerfanos(temporal: tuple[Engine, Config]) -> None:
    motor, _configuracion = temporal
    assert _uno(motor, "SELECT rolsuper FROM pg_roles WHERE rolname = current_user") is True


def test_subida_reversa_y_subida_en_una_base_temporal(temporal: tuple[Engine, Config]) -> None:
    motor, configuracion = temporal
    assert _uno(motor, "SELECT current_database()") == BASE_TEMPORAL
    assert _revision(motor) == "0008"
    assert EXCEPCION_0008 in _cuerpo(motor)
    assert _search_path(motor) == "search_path=public, pg_temp"
    assert not any(_delete_huerfano_pasa(motor, t) for t in BORRADOS)

    command.downgrade(configuracion, "0007")
    assert _revision(motor) == "0007"
    assert EXCEPCION_0008 not in _cuerpo(motor)
    assert "CONTINUE WHEN NOT FOUND AND TG_OP = 'DELETE';" in _cuerpo(motor)
    assert _search_path(motor) == "search_path=public, pg_temp"
    # Con la 0007 el DELETE de una fila huerfana pasaba en cualquier tabla del contenido.
    assert all(_delete_huerfano_pasa(motor, t) for t in BORRADOS)

    command.upgrade(configuracion, "0008")
    assert _revision(motor) == "0008"
    assert EXCEPCION_0008 in _cuerpo(motor)
    assert _search_path(motor) == "search_path=public, pg_temp"
    assert not any(_delete_huerfano_pasa(motor, t) for t in BORRADOS)


@pytest.mark.parametrize("estado", ["publicada", "retirada"])
@pytest.mark.parametrize("tabla", list(BORRADOS))
def test_el_contenido_de_una_publicada_o_retirada_no_se_borra(
    temporal: tuple[Engine, Config], tabla: str, estado: str
) -> None:
    motor, _configuracion = temporal
    exigir_base_de_pruebas(motor)
    with motor.connect() as conexion:
        transaccion = conexion.begin()
        try:
            ids = _contenido(conexion, 80)
            conexion.execute(text(PUBLICAR), ids)
            if estado == "retirada":
                conexion.execute(text(RETIRAR), ids)
            conexion.execute(text("SET LOCAL session_replication_role = replica"))
            for nombre, sql in BORRADOS.items():  # sin hijos que lo detengan antes
                if nombre == tabla:
                    break
                conexion.execute(text(sql), ids)
            conexion.execute(text("SET LOCAL session_replication_role = origin"))
            with pytest.raises(IntegrityError) as error:
                conexion.execute(text(BORRADOS[tabla]), ids)
            assert _rechazo(error) == SOLO_BORRADOR
        finally:
            transaccion.rollback()


def _con_observacion(conexion: Connection) -> int:
    conexion.execute(
        text(
            "INSERT INTO usuario_admin (correo, hash_contrasena, activo) "
            "VALUES ('revisa@ejemplo.cl', 'x', true)"
        )
    )
    id_version = conexion.execute(
        text(
            "INSERT INTO version_recorrido (numero, estado, origen) "
            "VALUES (70, 'borrador', 'archivo') RETURNING id_version"
        )
    ).scalar_one()
    conexion.execute(
        text(
            "INSERT INTO observacion_revision (id_version, id_autor, texto) "
            "SELECT :v, id_usuario, '[PRUEBA] revisar' FROM usuario_admin"
        ),
        {"v": id_version},
    )
    return id_version


def test_descartar_el_borrador_sigue_borrando_sus_observaciones(
    temporal: tuple[Engine, Config],
) -> None:
    """La cascada del descarte: la version ya no existe cuando se borra la observacion."""
    motor, _configuracion = temporal
    exigir_base_de_pruebas(motor)
    with motor.begin() as conexion:
        id_version = _con_observacion(conexion)
    exigir_base_de_pruebas(motor)
    with motor.begin() as conexion:
        conexion.execute(
            text("DELETE FROM version_recorrido WHERE id_version = :v"), {"v": id_version}
        )
    assert _uno(motor, "SELECT count(*) FROM observacion_revision") == 0
    assert _uno(motor, "SELECT count(*) FROM version_recorrido") == 0


def test_publicar_sigue_borrando_las_observaciones(temporal: tuple[Engine, Config]) -> None:
    motor, _configuracion = temporal
    exigir_base_de_pruebas(motor)
    with motor.begin() as conexion:
        id_version = _con_observacion(conexion)
    exigir_base_de_pruebas(motor)
    with motor.begin() as conexion:
        conexion.execute(
            text("DELETE FROM observacion_revision WHERE id_version = :v"), {"v": id_version}
        )
        conexion.execute(text(PUBLICAR), {"v": id_version})
    assert _uno(motor, "SELECT count(*) FROM observacion_revision") == 0
    assert _uno(motor, "SELECT estado FROM version_recorrido") == "publicada"
