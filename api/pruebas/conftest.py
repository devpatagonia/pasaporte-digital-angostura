"""Fixtures comunes. Las pruebas corren contra PostgreSQL real (en Docker), en una base aparte.

Al iniciar se recrea la base <POSTGRES_DB>_pruebas y se migra con Alembic: los datos de
desarrollo no se tocan. Cada prueba crea sus propias sesiones (UUID nuevos) y asegura el contenido
que necesita, asi que no dependen del orden de ejecucion.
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
# Panel /admin: secreto aleatorio de esta ejecucion (nunca el de infra/.env) y direccion propia.
os.environ["SECRETO_PANEL"] = secrets.token_urlsafe(48)
os.environ["DIRECCION_SITIO"] = "pasaporte.prueba"
ORIGEN_PANEL = "https://pasaporte.prueba"

from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine, text  # noqa: E402
from sqlalchemy.orm import Session  # noqa: E402

from alembic import command  # noqa: E402
from app.bd import fabrica_sesiones, obtener_motor  # noqa: E402
from app.cargar_contenido import cargar_archivo  # noqa: E402
from app.config import obtener_configuracion  # noqa: E402
from app.principal import app  # noqa: E402

RAIZ_API = Path(__file__).resolve().parent.parent
OCURRIDO_EN = "2026-11-17T12:00:00.000Z"


@pytest.fixture(scope="session", autouse=True)
def base_pruebas() -> Iterator[None]:
    configuracion = obtener_configuracion()
    administracion = create_engine(
        configuracion.url_bd(BASE_DESARROLLO), isolation_level="AUTOCOMMIT"
    )
    with administracion.connect() as conexion:
        conexion.execute(text(f'DROP DATABASE IF EXISTS "{BASE_PRUEBAS}" WITH (FORCE)'))
        conexion.execute(text(f'CREATE DATABASE "{BASE_PRUEBAS}"'))
    administracion.dispose()

    alembic_cfg = Config(str(RAIZ_API / "alembic.ini"))
    alembic_cfg.attributes["url"] = configuracion.url_bd()
    command.upgrade(alembic_cfg, "head")
    yield
    obtener_motor().dispose()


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
    for sentencia in BORRAR_BORRADORES:
        bd.execute(text(sentencia))
    bd.commit()


def vaciar_administracion(bd: Session) -> None:
    """Deja sin usuarios del panel, roles ni auditoria (solo en la base de pruebas).

    Antes descarta los borradores: un borrador del panel apunta a su creador (id_creador).
    """
    descartar_borradores(bd)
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
