"""Fixtures comunes. Las pruebas corren contra PostgreSQL real (en Docker), en una base aparte.

Al iniciar se recrea la base <POSTGRES_DB>_pruebas y se migra con Alembic: los datos de
desarrollo no se tocan. Cada prueba crea sus propias sesiones (UUID nuevos) y asegura el contenido
que necesita, asi que no dependen del orden de ejecucion.

Guardia (incidente del 23-11-2026): antes de la primera escritura `base_pruebas` comprueba que la
app se conecta a una base *_pruebas (SELECT current_database()) y, si no, detiene toda la
ejecucion. Cada funcion de limpieza repite la comprobacion (pruebas/guardia_base.py).
"""

import base64
import os
import secrets
import uuid
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import pytest

BASE_DESARROLLO = os.environ["POSTGRES_DB"]
BASE_PRUEBAS = f"{BASE_DESARROLLO}_pruebas"
# Antes de importar la app: toda conexion del codigo bajo prueba va a la base de pruebas.
os.environ["POSTGRES_DB"] = BASE_PRUEBAS
# Marca explicita de ejecucion de pruebas: con ella app.bd y alembic/env.py se niegan a usar una
# base que no termine en _pruebas (ademas de PYTEST_CURRENT_TEST, que pytest pone en cada prueba).
os.environ["PASAPORTE_PRUEBAS"] = "1"
# Base de mantenimiento de PostgreSQL: la conexion administrativa (DROP/CREATE de la de pruebas)
# va a ella y no a la de desarrollo, que las pruebas nunca abren.
BASE_MANTENIMIENTO = "postgres"
# Panel /admin: secreto aleatorio de esta ejecucion (nunca el de infra/.env) y direccion propia.
os.environ["SECRETO_PANEL"] = secrets.token_urlsafe(48)
os.environ["DIRECCION_SITIO"] = "pasaporte.prueba"
ORIGEN_PANEL = "https://pasaporte.prueba"

from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine, text  # noqa: E402
from sqlalchemy.orm import Session  # noqa: E402
from sqlalchemy.pool import NullPool  # noqa: E402

from alembic import command  # noqa: E402
from app.bd import fabrica_sesiones, obtener_motor  # noqa: E402
from app.cargar_contenido import cargar_archivo  # noqa: E402
from app.config import obtener_configuracion  # noqa: E402
from app.principal import app  # noqa: E402
from pruebas.guardia_base import (  # noqa: E402
    base_actual,
    config_alembic_de_pruebas,
    detener,
    es_base_de_pruebas,
    exigir_base_de_pruebas,
)

OCURRIDO_EN = "2026-11-17T12:00:00.000Z"


def _comprobar_nombres() -> None:
    """Antes de conectar: la base que usara la app es la de pruebas y no la de desarrollo.

    Se mira la configuracion ya leida por la app (obtener_configuracion), no solo la variable:
    si algo la leyo antes que este archivo, seguiria apuntando a la base original.
    """
    configurada = obtener_configuracion().nombre_bd
    if not es_base_de_pruebas(BASE_PRUEBAS) or BASE_PRUEBAS == BASE_DESARROLLO:
        detener(BASE_PRUEBAS, "nombre de la base de pruebas")
    if configurada != BASE_PRUEBAS or not es_base_de_pruebas(configurada):
        detener(configurada, "configuración de la app")


def _recrear_base_pruebas() -> None:
    """DROP/CREATE de la base de pruebas desde la base de mantenimiento (nunca la de desarrollo)."""
    url = obtener_configuracion().url_bd(BASE_MANTENIMIENTO)
    administracion = create_engine(url, isolation_level="AUTOCOMMIT", poolclass=NullPool)
    try:
        with administracion.connect() as conexion:
            # Esta conexion solo ejecuta DROP/CREATE DATABASE de la base de pruebas: no escribe
            # en la base a la que esta conectada, y esa base nunca es la de desarrollo.
            if base_actual(conexion) != BASE_MANTENIMIENTO:
                detener(base_actual(conexion), "conexión administrativa")
            conexion.execute(text(f'DROP DATABASE IF EXISTS "{BASE_PRUEBAS}" WITH (FORCE)'))
            conexion.execute(text(f'CREATE DATABASE "{BASE_PRUEBAS}"'))
    finally:
        administracion.dispose()


@pytest.fixture(scope="session", autouse=True)
def base_pruebas() -> Iterator[None]:
    """Guardia y preparacion de la base de pruebas, antes de cualquier escritura.

    1. Nombres (sin conectar). 2. DROP/CREATE de <POSTGRES_DB>_pruebas. 3. SELECT
    current_database() sobre el motor de la app (la conexion real que usan las pruebas).
    4. Recien entonces la primera escritura: alembic upgrade head.
    """
    _comprobar_nombres()
    _recrear_base_pruebas()
    exigir_base_de_pruebas(obtener_motor())
    command.upgrade(config_alembic_de_pruebas(obtener_configuracion().url_bd()), "head")
    yield
    obtener_motor().dispose()


@pytest.fixture(autouse=True)
def sin_voz_natural_real(monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    """Ninguna prueba llama de verdad a Gemini TTS (cuota de 10 al dia); cada una lo simula."""
    from app import servicio_tts

    def prohibido(*_args: Any, **_kwargs: Any) -> dict[str, Any]:
        raise servicio_tts.ErrorTts("sin red en pruebas")

    servicio_tts.reiniciar()
    monkeypatch.setattr(servicio_tts, "enviar_tts", prohibido)
    yield
    servicio_tts.reiniciar()


@pytest.fixture
def bd() -> Iterator[Session]:
    with fabrica_sesiones()() as sesion:
        yield sesion


@pytest.fixture
def cliente() -> TestClient:
    return TestClient(app)


@pytest.fixture
def contenido(bd: Session) -> int:
    """Asegura que el contenido de prueba real (v3) este cargado; devuelve su numero."""
    resultado = cargar_archivo(bd, Path(obtener_configuracion().ruta_contenido))
    return resultado.numero


# ---------------------------------------------------------------------------
# Ayudantes
# ---------------------------------------------------------------------------
def nuevo_token() -> str:
    return base64.urlsafe_b64encode(secrets.token_bytes(32)).rstrip(b"=").decode()


def cuerpo_sesion(numero: int, **cambios: Any) -> dict[str, Any]:
    cuerpo = {
        "uuid_sesion": str(uuid.uuid4()),
        "numero_version": numero,
        "plataforma": "android",
        "version_app": "0.5.0",
        "version_aviso": "v1",
        "token": nuevo_token(),
    }
    cuerpo.update(cambios)
    return cuerpo


class SesionPrueba:
    def __init__(self, cliente: TestClient, numero: int):
        self.cliente = cliente
        self.cuerpo = cuerpo_sesion(numero)
        respuesta = cliente.post("/api/v1/sesiones", json=self.cuerpo)
        assert respuesta.status_code == 201, respuesta.text
        self.uuid = self.cuerpo["uuid_sesion"]
        self.token = self.cuerpo["token"]

    def enviar(self, eventos: list[Any], token: str | None = None):
        return self.cliente.post(
            "/api/v1/eventos",
            json={"eventos": eventos},
            headers={"Authorization": f"Bearer {token or self.token}"},
        )

    def evento(self, tipo: str, carga: dict[str, Any], uuid_evento: str | None = None):
        return {
            "uuid_evento": uuid_evento or str(uuid.uuid4()),
            "uuid_sesion": self.uuid,
            "tipo": tipo,
            "carga": {"tipo": tipo, **carga},
            "ocurrido_en": OCURRIDO_EN,
        }

    def visita(self, codigo: str = "EST-01", metodo: str = "qr", **kw: Any):
        return self.evento("visita_estacion", {"codigo_estacion": codigo, "metodo": metodo}, **kw)

    def respuesta(self, codigo: str, orden: int, primer: bool, **kw: Any):
        carga = {"codigo_estacion": codigo, "orden_opcion": orden, "es_primer_intento": primer}
        return self.evento("respuesta_desafio", carga, **kw)

    def insignia(self, codigo: str = "INS-01", **kw: Any):
        return self.evento("insignia_obtenida", {"codigo_insignia": codigo}, **kw)

    def cierre(self, **kw: Any):
        return self.evento("cierre_sesion", {}, **kw)


@pytest.fixture
def sesion(cliente: TestClient, contenido: int) -> SesionPrueba:
    return SesionPrueba(cliente, contenido)


@pytest.fixture
def otra_sesion(cliente: TestClient, contenido: int) -> SesionPrueba:
    return SesionPrueba(cliente, contenido)


BORRAR_BORRADORES = (
    # Orden explicito (los hijos antes que su version); solo filas de un borrador, que los
    # triggers de la migracion 0005 dejan borrar.
    "DELETE FROM opcion WHERE id_desafio IN (SELECT d.id_desafio FROM desafio d "
    "JOIN estacion e ON e.id_estacion = d.id_estacion JOIN version_recorrido v "
    "ON v.id_version = e.id_version WHERE v.estado = 'borrador')",
    "DELETE FROM desafio WHERE id_estacion IN (SELECT e.id_estacion FROM estacion e "
    "JOIN version_recorrido v ON v.id_version = e.id_version WHERE v.estado = 'borrador')",
    "DELETE FROM estacion_especie WHERE id_estacion IN (SELECT e.id_estacion FROM estacion e "
    "JOIN version_recorrido v ON v.id_version = e.id_version WHERE v.estado = 'borrador')",
    *(
        f"DELETE FROM {tabla} WHERE id_version IN "
        "(SELECT id_version FROM version_recorrido WHERE estado = 'borrador')"
        for tabla in ("estacion", "especie", "insignia")
    ),
    "DELETE FROM version_recorrido WHERE estado = 'borrador'",
)


def descartar_borradores(bd: Session) -> None:
    """Borra todo borrador con su contenido (solo en la base de pruebas).

    Las pruebas que dejan un borrador lo descartan al terminar: si quedara, la fixture
    `contenido` de las demas (carga por archivo) se negaria a cargar.
    """
    bd.rollback()
    exigir_base_de_pruebas(bd)
    for sentencia in BORRAR_BORRADORES:
        bd.execute(text(sentencia))
    bd.commit()


def vaciar_administracion(bd: Session) -> None:
    """Deja sin usuarios del panel, configuracion del centro, roles ni auditoria (solo pruebas).

    Antes descarta los borradores: un borrador del panel apunta a su creador (id_creador).
    """
    bd.rollback()
    exigir_base_de_pruebas(bd)
    descartar_borradores(bd)
    bd.execute(text("DELETE FROM configuracion_centro"))
    bd.execute(text("DELETE FROM usuario_rol"))
    bd.execute(text("DELETE FROM registro_auditoria"))
    bd.execute(text("DELETE FROM usuario_admin"))
    bd.commit()


@pytest.fixture
def administracion_vacia(bd: Session) -> Iterator[Session]:
    vaciar_administracion(bd)
    yield bd
    vaciar_administracion(bd)


@pytest.fixture
def panel(administracion_vacia: Session) -> Iterator[TestClient]:
    """Cliente HTTPS del panel (la cookie es Secure), sin seguir redirecciones y con Origin."""
    contexto_panel = _contexto_panel()
    contexto_panel.registro.vaciar()
    cliente_panel = TestClient(
        app, base_url=ORIGEN_PANEL, follow_redirects=False, headers={"Origin": ORIGEN_PANEL}
    )
    yield cliente_panel
    cliente_panel.close()
    contexto_panel.registro.vaciar()


def _contexto_panel():  # -> ContextoPanel
    for ruta in app.routes:
        if getattr(ruta, "name", None) == "admin":
            return ruta.app.state.panel  # type: ignore[attr-defined]
    raise AssertionError("el panel no esta montado")


@pytest.fixture
def contexto_panel():  # -> ContextoPanel
    return _contexto_panel()


@pytest.fixture
def reloj_falso(monkeypatch: pytest.MonkeyPatch):  # -> RelojFalso
    from app import reloj
    from pruebas.panel_ayuda import RelojFalso

    falso = RelojFalso()
    monkeypatch.setattr(reloj, "ahora", falso)
    return falso


@pytest.fixture
def entorno(bd: Session):  # -> Iterator[Entorno]
    """Contenido (parte 6b): v3 publicada con imagenes en EST-01 y ESP-01 y un usuario por rol.

    Parte y termina sin contenido, borradores ni administracion.
    """
    from pruebas.contenido_ayuda import Entorno, cargar, v3_con_imagenes, vaciar_todo

    vaciar_todo(bd)
    cargar(bd, v3_con_imagenes())
    yield Entorno(bd)
    vaciar_todo(bd)


TABLAS_VISITA = (
    "evento_sincronizacion",
    "visita_estacion",
    "respuesta_desafio",
    "insignia_obtenida",
)


def conteos(bd: Session, uuid_sesion: str) -> dict[str, int]:
    """Filas por tabla de visita para una sesion."""
    bd.rollback()  # lectura fresca
    return {
        tabla: bd.execute(
            text(f"SELECT count(*) FROM {tabla} WHERE uuid_sesion = :u"), {"u": uuid_sesion}
        ).scalar_one()
        for tabla in TABLAS_VISITA
    }
