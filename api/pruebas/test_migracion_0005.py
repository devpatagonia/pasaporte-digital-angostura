"""Migracion 0005: «eliminar», un borrador, especie.codigo (relleno desde el paquete) y triggers.

Las pruebas bajan la base de pruebas a 0004 y la dejan otra vez en head al terminar, aunque fallen.
Parten y terminan sin contenido ni administracion: las demas pruebas vuelven a cargar la v3.
"""

import hashlib
import json
from collections.abc import Callable, Iterator
from pathlib import Path
from typing import Any

import pytest
from alembic.config import Config
from alembic.script import ScriptDirectory
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from alembic import command
from app.cargar_contenido import cargar_archivo
from app.config import obtener_configuracion
from herramientas_dev.generar_contenido_v4 import RUTA_V4
from pruebas.conftest import vaciar_administracion
from pruebas.guardia_base import config_alembic, config_alembic_de_pruebas, exigir_base_de_pruebas

RUTA_V3 = Path(obtener_configuracion().ruta_contenido)
VACIAR = (
    "TRUNCATE version_recorrido, estacion, especie, estacion_especie, desafio, opcion, "
    "insignia, sesion_visita CASCADE"
)
TRIGGERS = {
    "tg_estacion_solo_en_borrador",
    "tg_especie_solo_en_borrador",
    "tg_insignia_solo_en_borrador",
    "tg_desafio_solo_en_borrador",
    "tg_opcion_solo_en_borrador",
    "tg_estacion_especie_solo_en_borrador",
    "tg_version_recorrido_inmutable",
}


def _config_alembic() -> Config:
    # Guardia: comprueba (conectando) que la base es *_pruebas antes de cualquier upgrade/downgrade.
    return config_alembic_de_pruebas(obtener_configuracion().url_bd())


HEAD = ScriptDirectory.from_config(config_alembic()).get_current_head()


def _vaciar(bd: Session) -> None:
    bd.rollback()
    exigir_base_de_pruebas(bd)
    vaciar_administracion(bd)
    bd.execute(text(VACIAR))
    bd.commit()


def _revision(bd: Session) -> str:
    bd.rollback()
    return bd.execute(text("SELECT version_num FROM alembic_version")).scalar_one()


def _triggers(bd: Session) -> set[str]:
    bd.rollback()
    consulta = text("SELECT tgname FROM pg_trigger WHERE NOT tgisinternal")
    return set(bd.execute(consulta).scalars())


def _tiene_codigo(bd: Session) -> bool:
    bd.rollback()
    consulta = text(
        "SELECT count(*) FROM information_schema.columns "
        "WHERE table_name = 'especie' AND column_name = 'codigo'"
    )
    return bd.execute(consulta).scalar_one() == 1


def _indice_borrador(bd: Session) -> bool:
    bd.rollback()
    consulta = text("SELECT count(*) FROM pg_indexes WHERE indexname = :n")
    return bd.execute(consulta, {"n": "uq_version_recorrido_borrador"}).scalar_one() == 1


@pytest.fixture
def en_0004(bd: Session) -> Iterator[Session]:
    """v3 (retirada) y v4 (publicada) cargadas en head y la base bajada a 0004."""
    _vaciar(bd)
    cargar_archivo(bd, RUTA_V3)
    cargar_archivo(bd, RUTA_V4)
    bd.rollback()
    command.downgrade(_config_alembic(), "0004")
    try:
        yield bd
    finally:
        _vaciar(bd)
        command.upgrade(_config_alembic(), "head")


def _codigos_por_estacion(bd: Session, numero: int) -> dict[str, set[str]]:
    filas = bd.execute(
        text(
            "SELECT e.codigo, s.codigo FROM estacion_especie ee "
            "JOIN estacion e ON e.id_estacion = ee.id_estacion "
            "JOIN especie s ON s.id_especie = ee.id_especie "
            "JOIN version_recorrido v ON v.id_version = e.id_version WHERE v.numero = :n"
        ),
        {"n": numero},
    ).all()
    resultado: dict[str, set[str]] = {}
    for estacion, especie in filas:
        resultado.setdefault(estacion, set()).add(especie)
    return resultado


def test_bajar_a_0004_quita_todo_y_subir_rellena_los_codigos_desde_el_paquete(
    en_0004: Session,
) -> None:
    bd = en_0004
    assert _revision(bd) == "0004"
    assert not _tiene_codigo(bd)
    assert not (TRIGGERS & _triggers(bd))
    assert not _indice_borrador(bd)
    # En 0004 el CHECK no admite «eliminar».
    with pytest.raises(IntegrityError, match="ck_registro_auditoria_accion"):
        bd.execute(
            text(
                "INSERT INTO registro_auditoria (accion, entidad, id_entidad, ocurrido_en) "
                "VALUES ('eliminar', 'version_recorrido', '1', now())"
            )
        )
    bd.rollback()

    command.upgrade(_config_alembic(), "head")
    assert _revision(bd) == HEAD
    assert _tiene_codigo(bd)
    assert _triggers(bd) >= TRIGGERS
    assert _indice_borrador(bd)
    for ruta in (RUTA_V3, RUTA_V4):
        paquete = json.loads(ruta.read_bytes())
        numero = paquete["version"]["numero"]
        # Cada especie quedo con la clave del paquete cuyos campos coinciden con su fila.
        filas = {
            codigo: (comun, cientifico, descripcion)
            for codigo, comun, cientifico, descripcion in bd.execute(
                text(
                    "SELECT s.codigo, s.nombre_comun, s.nombre_cientifico, s.descripcion "
                    "FROM especie s JOIN version_recorrido v USING (id_version) "
                    "WHERE v.numero = :n"
                ),
                {"n": numero},
            ).all()
        }
        assert filas == {
            e["clave"]: (e["nombre_comun"], e["nombre_cientifico"], e["descripcion"])
            for e in paquete["especies"]
        }
        assert _codigos_por_estacion(bd, numero) == {
            e["codigo"]: set(e["especies"]) for e in paquete["estaciones"] if e["especies"]
        }


def _rehacer_paquete(bd: Session, numero: int, cambiar: Callable[[dict[str, Any]], None]) -> None:
    """Reemplaza el paquete de una version (solo posible en 0004, sin triggers)."""
    crudo = bd.execute(
        text("SELECT paquete FROM version_recorrido WHERE numero = :n"), {"n": numero}
    ).scalar_one()
    datos = json.loads(bytes(crudo))
    cambiar(datos)
    nuevo = json.dumps(datos, ensure_ascii=False).encode()
    bd.execute(
        text(
            "UPDATE version_recorrido SET paquete = :p, tamano_bytes = :t, huella_sha256 = :h "
            "WHERE numero = :n"
        ),
        {"p": nuevo, "t": len(nuevo), "h": hashlib.sha256(nuevo).hexdigest(), "n": numero},
    )
    bd.commit()


def _cambiar_clave(datos: dict[str, Any]) -> None:
    datos["especies"][0]["clave"] = "especie-1"


def _quitar_claves(datos: dict[str, Any]) -> None:
    for especie in datos["especies"]:
        especie.pop("clave")


def _cambiar_relacion(datos: dict[str, Any]) -> None:
    datos["estaciones"][0]["especies"] = list(reversed(datos["estaciones"][1]["especies"]))


@pytest.mark.parametrize(
    ("preparar", "detalle"),
    [
        (
            lambda bd: bd.execute(
                text(
                    "UPDATE especie SET nombre_comun = 'otro' WHERE id_especie = "
                    "(SELECT min(id_especie) FROM especie s JOIN version_recorrido v "
                    "USING (id_version) WHERE v.numero = 3)"
                )
            ),
            "3 (retirada, el paquete no coincide)",
        ),
        (
            lambda bd: _rehacer_paquete(bd, 4, _cambiar_clave),
            "4 (publicada, el paquete no coincide)",
        ),
        (
            lambda bd: _rehacer_paquete(bd, 4, _quitar_claves),
            "4 (publicada, el paquete no coincide)",
        ),
        (
            lambda bd: _rehacer_paquete(bd, 3, _cambiar_relacion),
            "3 (retirada, el paquete no coincide)",
        ),
        (
            lambda bd: bd.execute(
                text(
                    "WITH v AS (INSERT INTO version_recorrido (numero, estado, origen) "
                    "VALUES (60, 'borrador', 'archivo') RETURNING id_version) "
                    "INSERT INTO especie (id_version, nombre_comun, nombre_cientifico, grupo, "
                    "descripcion) SELECT id_version, 'n', 'c', 'flora', 'd' FROM v"
                )
            ),
            "60 (borrador, sin paquete)",
        ),
        (
            lambda bd: bd.execute(
                text(
                    "INSERT INTO version_recorrido (numero, estado, origen) "
                    "VALUES (61, 'borrador', 'archivo'), (62, 'borrador', 'archivo')"
                )
            ),
            "hay mas de un borrador (versiones 61, 62)",
        ),
    ],
    ids=[
        "fila-distinta",
        "clave-invalida",
        "sin-claves",
        "relacion-distinta",
        "sin-paquete",
        "dos-borradores",
    ],
)
def test_0005_no_se_aplica_si_no_puede_rellenar_sin_inventar(
    en_0004: Session, preparar: Callable[[Session], object], detalle: str
) -> None:
    bd = en_0004
    preparar(bd)
    bd.commit()
    with pytest.raises(RuntimeError, match="Migracion 0005 no aplicada") as error:
        command.upgrade(_config_alembic(), "head")
    assert detalle in str(error.value)
    assert "No se cambio nada." in str(error.value)
    assert "otro" not in str(error.value)  # ningun texto del contenido en el mensaje
    assert _revision(bd) == "0004"
    assert not _tiene_codigo(bd)
    assert not (TRIGGERS & _triggers(bd))
    assert not _indice_borrador(bd)


@pytest.fixture
def en_head(bd: Session) -> Iterator[Session]:
    _vaciar(bd)
    cargar_archivo(bd, RUTA_V3)
    bd.rollback()
    try:
        yield bd
    finally:
        _vaciar(bd)
        command.upgrade(_config_alembic(), "head")


def test_la_reversa_no_se_aplica_con_auditoria_eliminar(en_head: Session) -> None:
    bd = en_head
    bd.execute(
        text(
            "INSERT INTO registro_auditoria (accion, entidad, id_entidad, ocurrido_en) VALUES "
            "('eliminar', 'version_recorrido', '7', now()), "
            "('eliminar', 'estacion', '7:EST-01', now())"
        )
    )
    bd.commit()
    with pytest.raises(RuntimeError, match="Reversa de la migracion 0005 no aplicada") as error:
        command.downgrade(_config_alembic(), "0004")
    assert "2 fila(s) de registro_auditoria con accion 'eliminar'" in str(error.value)
    assert "EST-01" not in str(error.value)  # solo el conteo
    assert _revision(bd) == HEAD
    assert _tiene_codigo(bd) and _triggers(bd) >= TRIGGERS


def test_la_reversa_no_se_aplica_con_especies_en_un_borrador(en_head: Session) -> None:
    bd = en_head
    id_version = bd.execute(
        text(
            "INSERT INTO version_recorrido (numero, estado, origen) "
            "VALUES (70, 'borrador', 'archivo') RETURNING id_version"
        )
    ).scalar_one()
    bd.execute(
        text(
            "INSERT INTO especie (id_version, codigo, nombre_comun, nombre_cientifico, grupo, "
            "descripcion) VALUES (:v, 'ESP-01', 'n', 'c', 'fauna', 'd')"
        ),
        {"v": id_version},
    )
    bd.commit()
    with pytest.raises(RuntimeError, match="Reversa de la migracion 0005 no aplicada") as error:
        command.downgrade(_config_alembic(), "0004")
    assert "1 especie(s) en un borrador" in str(error.value)
    assert _revision(bd) == HEAD
    assert _tiene_codigo(bd)


def test_especie_codigo_es_obligatorio_y_unico_por_version(en_head: Session) -> None:
    bd = en_head
    id_version = bd.execute(text("SELECT id_version FROM version_recorrido")).scalar_one()
    borrador = bd.execute(
        text(
            "INSERT INTO version_recorrido (numero, estado, origen) "
            "VALUES (71, 'borrador', 'archivo') RETURNING id_version"
        )
    ).scalar_one()
    bd.commit()
    insertar = text(
        "INSERT INTO especie (id_version, codigo, nombre_comun, nombre_cientifico, grupo, "
        "descripcion) VALUES (:v, :c, 'n', 'c', 'fauna', 'd')"
    )
    with pytest.raises(IntegrityError, match="codigo"):
        bd.execute(insertar, {"v": borrador, "c": None})
    bd.rollback()
    bd.execute(insertar, {"v": borrador, "c": "ESP-01"})
    with pytest.raises(IntegrityError, match="uq_especie_id_version_codigo"):
        bd.execute(insertar, {"v": borrador, "c": "ESP-01"})
    bd.rollback()
    # El mismo codigo en otra version si (la v3 ya tiene ESP-01).
    assert (
        bd.execute(
            text("SELECT count(*) FROM especie WHERE codigo = 'ESP-01' AND id_version = :v"),
            {"v": id_version},
        ).scalar_one()
        == 1
    )
