"""GET /api/v1/salud: 200 con PostgreSQL disponible, 503 si no responde."""

from collections.abc import Iterator

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.bd import obtener_sesion_bd
from app.principal import app


def test_salud_200_con_postgresql(cliente: TestClient) -> None:
    respuesta = cliente.get("/api/v1/salud")
    assert respuesta.status_code == 200
    assert respuesta.json() == {"estado": "ok", "base_datos": "ok"}
    assert respuesta.headers["content-type"] == "application/json; charset=utf-8"


def test_salud_503_sin_postgresql(cliente: TestClient) -> None:
    # Motor apuntando a un puerto sin servidor: la conexion falla de inmediato.
    motor_caido = create_engine(
        "postgresql+psycopg://nadie:nada@127.0.0.1:1/ninguna", connect_args={"connect_timeout": 1}
    )

    def sesion_caida() -> Iterator[Session]:
        with Session(motor_caido) as sesion:
            yield sesion

    app.dependency_overrides[obtener_sesion_bd] = sesion_caida
    try:
        respuesta = cliente.get("/api/v1/salud")
    finally:
        app.dependency_overrides.clear()
        motor_caido.dispose()
    assert respuesta.status_code == 503
    assert respuesta.json() == {"estado": "error", "base_datos": "sin_conexion"}


def test_ruta_inexistente_404_en_espanol(cliente: TestClient) -> None:
    respuesta = cliente.get("/api/v1/no-existe")
    assert respuesta.status_code == 404
    assert respuesta.json()["detalle"] == "Recurso no encontrado."
