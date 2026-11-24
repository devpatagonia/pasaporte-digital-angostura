"""Migracion 0003: toda version publicada o retirada tiene paquete, huella y tamano.

Las pruebas que necesitan el estado anterior a la 0003 bajan la base de pruebas a 0002 y la dejan
otra vez en head al terminar, aunque fallen. Todas parten y terminan con las tablas de contenido
vacias: las demas pruebas vuelven a cargar la v3 con la fixture `contenido`.
"""

import hashlib
from collections.abc import Iterator
from pathlib import Path

import pytest
from alembic.config import Config
from alembic.script import ScriptDirectory
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from alembic import command
from app.cargar_contenido import ErrorContenido, cargar_archivo
from app.config import obtener_configuracion
from app.contenido import generar_paquete, leer_version
from app.modelos import VersionRecorrido
from pruebas.guardia_base import config_alembic, config_alembic_de_pruebas, exigir_base_de_pruebas

RUTA = Path(obtener_configuracion().ruta_contenido)
CHECK = "ck_version_recorrido_paquete_publicada"
VIGENTE = "/api/v1/version-vigente"


def _vaciar(bd: Session) -> None:
    bd.rollback()
    exigir_base_de_pruebas(bd)
    bd.execute(
        text(
            "TRUNCATE version_recorrido, estacion, especie, estacion_especie, desafio, opcion, "
            "insignia, sesion_visita CASCADE"
        )
    )
    bd.commit()


def _config_alembic() -> Config:
    # Guardia: comprueba (conectando) que la base es *_pruebas antes de cualquier upgrade/downgrade.
    return config_alembic_de_pruebas(obtener_configuracion().url_bd())


# Ultima migracion (hoy 0004): «head» ya no es 0003. Solo lee las revisiones (sin URL).
HEAD = ScriptDirectory.from_config(config_alembic()).get_current_head()


def _revision(bd: Session) -> str:
    bd.rollback()
    return bd.execute(text("SELECT version_num FROM alembic_version")).scalar_one()


def _existe_check(bd: Session) -> bool:
    bd.rollback()
    consulta = text("SELECT count(*) FROM pg_constraint WHERE conname = :nombre")
    return bd.execute(consulta, {"nombre": CHECK}).scalar_one() == 1


def _sin_paquete(bd: Session) -> None:
    """Deja las versiones como quedaban al cargarlas antes de la migracion 0002.

    Sin paquete ni tamano y con la huella de los bytes del ARCHIVO, como la calculaba entonces el
    comando (hoy la carga guarda el paquete canonico, con otra huella).
    """
    bd.execute(
        text(
            "UPDATE version_recorrido SET paquete = NULL, tamano_bytes = NULL, huella_sha256 = :h"
        ),
        {"h": hashlib.sha256(RUTA.read_bytes()).hexdigest()},
    )
    bd.commit()


@pytest.fixture
def vacia(bd: Session) -> Iterator[Session]:
    _vaciar(bd)
    yield bd
    _vaciar(bd)


@pytest.fixture
def en_0002(bd: Session) -> Iterator[Session]:
    """Base de pruebas en la revision 0002; al terminar se vacia y vuelve a head."""
    _vaciar(bd)  # sin transaccion abierta: el DDL de Alembic no queda esperando un bloqueo
    command.downgrade(_config_alembic(), "0002")
    try:
        yield bd
    finally:
        _vaciar(bd)
        command.upgrade(_config_alembic(), "head")


@pytest.fixture
def v3_en_0002(bd: Session) -> Iterator[Session]:
    """La v3 cargada y la base bajada a 0002.

    Desde la 0005 el comando carga especie.codigo, que no existe en 0002: la carga se hace en head
    y luego se baja. Con la base en 0002 el comando solo se usa para guardar el paquete de una
    version ya cargada (no inserta especies).
    """
    _vaciar(bd)
    cargar_archivo(bd, RUTA)
    bd.rollback()
    command.downgrade(_config_alembic(), "0002")
    try:
        yield bd
    finally:
        _vaciar(bd)
        command.upgrade(_config_alembic(), "head")


# ---------------------------------------------------------------------------
# La regla en la base (revision head)
# ---------------------------------------------------------------------------
@pytest.mark.parametrize("estado", ["publicada", "retirada"])
def test_publicada_o_retirada_sin_paquete_no_se_inserta(vacia: Session, estado: str) -> None:
    vacia.add(VersionRecorrido(numero=5, estado=estado, origen="archivo"))
    with pytest.raises(IntegrityError, match=CHECK):
        vacia.commit()
    vacia.rollback()


@pytest.mark.parametrize(
    ("estado", "restriccion"),
    # Desde la 0007 un borrador nunca pasa directo a retirada: lo rechaza antes el trigger.
    [("publicada", CHECK), ("retirada", "tg_version_recorrido_inmutable")],
)
def test_un_borrador_sin_paquete_no_se_puede_publicar_ni_retirar(
    vacia: Session, estado: str, restriccion: str
) -> None:
    vacia.add(VersionRecorrido(numero=6, estado="borrador", origen="archivo"))
    vacia.commit()
    with pytest.raises(IntegrityError, match=restriccion):
        vacia.execute(text("UPDATE version_recorrido SET estado = :e"), {"e": estado})
    vacia.rollback()


def test_un_borrador_sin_paquete_si_se_inserta(vacia: Session) -> None:
    vacia.add(VersionRecorrido(numero=7, estado="borrador", origen="archivo"))
    vacia.commit()
    fila = vacia.execute(
        text("SELECT estado, paquete, huella_sha256, tamano_bytes FROM version_recorrido")
    ).one()
    assert tuple(fila) == ("borrador", None, None, None)


@pytest.mark.parametrize("estado", ["publicada", "retirada"])
def test_publicada_o_retirada_con_paquete_valido_si_se_inserta(vacia: Session, estado: str) -> None:
    crudo = b'{"version": {"numero": 8}}'
    vacia.add(
        VersionRecorrido(
            numero=8,
            estado=estado,
            origen="archivo",
            paquete=crudo,
            tamano_bytes=len(crudo),
            huella_sha256=hashlib.sha256(crudo).hexdigest(),
        )
    )
    vacia.commit()
    assert vacia.execute(text("SELECT estado FROM version_recorrido")).scalar_one() == estado


def test_la_carga_siempre_publica_con_paquete_huella_y_tamano(vacia: Session) -> None:
    assert cargar_archivo(vacia, RUTA).resultado == "cargada"
    vacia.rollback()
    id_version = vacia.execute(text("SELECT id_version FROM version_recorrido")).scalar_one()
    contenido = leer_version(vacia, id_version)
    assert contenido is not None
    crudo = generar_paquete(contenido)  # el paquete canonico (C1, parte 6c)
    fila = vacia.execute(
        text("SELECT estado, paquete, huella_sha256, tamano_bytes FROM version_recorrido")
    ).one()
    assert tuple(fila) == ("publicada", crudo, hashlib.sha256(crudo).hexdigest(), len(crudo))


# ---------------------------------------------------------------------------
# Migracion 0003 (upgrade / downgrade)
# ---------------------------------------------------------------------------
def test_upgrade_downgrade_upgrade(en_0002: Session) -> None:
    bd = en_0002
    assert _revision(bd) == "0002"
    assert not _existe_check(bd)
    command.upgrade(_config_alembic(), "head")
    assert _revision(bd) == HEAD
    assert _existe_check(bd)
    command.downgrade(_config_alembic(), "0002")
    assert _revision(bd) == "0002"
    assert not _existe_check(bd)
    command.upgrade(_config_alembic(), "head")
    assert (_revision(bd), _existe_check(bd)) == (HEAD, True)


def test_0003_no_se_aplica_si_hay_una_publicada_sin_paquete(v3_en_0002: Session) -> None:
    bd = v3_en_0002
    _sin_paquete(bd)
    with pytest.raises(RuntimeError, match=r"sin paquete: 3 \(publicada\)"):
        command.upgrade(_config_alembic(), "head")
    # No cambio nada: sigue en 0002, sin el CHECK y con la version intacta.
    assert _revision(bd) == "0002"
    assert not _existe_check(bd)
    fila = bd.execute(text("SELECT numero, estado, paquete FROM version_recorrido")).one()
    assert tuple(fila) == (3, "publicada", None)


def test_en_0002_recargar_el_mismo_archivo_guarda_el_paquete_y_permite_la_0003(
    v3_en_0002: Session, cliente: TestClient
) -> None:
    """Version cargada antes de la 0002: no se anuncia hasta recargarla; luego se migra."""
    bd = v3_en_0002
    _sin_paquete(bd)
    assert cliente.get(VIGENTE).status_code == 404
    assert cliente.get("/api/v1/versiones/3/paquete").status_code == 404

    resultado = cargar_archivo(bd, RUTA)
    assert resultado.resultado == "paquete_guardado"
    assert "se guardó su paquete para descarga" in resultado.mensaje()
    assert cliente.get(VIGENTE).json()["sha256"] == hashlib.sha256(RUTA.read_bytes()).hexdigest()
    assert cliente.get("/api/v1/versiones/3/paquete").content == RUTA.read_bytes()
    assert cargar_archivo(bd, RUTA).resultado == "ya_cargada"

    bd.rollback()
    command.upgrade(_config_alembic(), "head")
    assert (_revision(bd), _existe_check(bd)) == (HEAD, True)


def test_recargar_no_toca_un_borrador_con_el_mismo_numero(vacia: Session) -> None:
    """La recuperacion de la 0002 es solo para publicadas o retiradas, nunca para un borrador.

    Desde la parte 6b (R1) un borrador, tambien con el mismo numero, hace fallar la carga.
    """
    huella = hashlib.sha256(RUTA.read_bytes()).hexdigest()
    vacia.add(VersionRecorrido(numero=3, estado="borrador", origen="archivo", huella_sha256=huella))
    vacia.commit()
    with pytest.raises(ErrorContenido, match=r"Hay un borrador del panel \(versión 3\)"):
        cargar_archivo(vacia, RUTA)
    vacia.rollback()
    assert vacia.execute(text("SELECT paquete FROM version_recorrido")).scalar_one() is None
