"""Guardia de la base de pruebas: ninguna prueba escribe fuera de una base <nombre>_pruebas.

Incidente del 23-11-2026 (docs/especificacion/06_flujo_trabajo.md): una ejecucion borro usuarios
y auditoria de la base de desarrollo con las sentencias de `vaciar_administracion`. Desde entonces
toda funcion que borre, vacie o migre en las pruebas llama antes a `exigir_base_de_pruebas`, que
pregunta a PostgreSQL por la base de la conexion real (`SELECT current_database()`), no por la
variable de entorno. Si no es una base de pruebas, detiene TODA la ejecucion de pytest.

Este modulo no importa nada de la app: se puede usar antes de que exista la base de pruebas.
"""

from pathlib import Path

import pytest
from alembic.config import Config
from sqlalchemy import URL, Connection, Engine, create_engine, text
from sqlalchemy.orm import Session
from sqlalchemy.pool import NullPool

SUFIJO_PRUEBAS = "_pruebas"
# Codigo de salida de pytest al detenerse por la guardia (pytest usa 0 a 5 para lo suyo).
SALIDA_GUARDIA = 13
RAIZ_API = Path(__file__).resolve().parent.parent


def es_base_de_pruebas(nombre: str | None) -> bool:
    return bool(nombre) and str(nombre).endswith(SUFIJO_PRUEBAS)


def detener(nombre: str | None, donde: str) -> None:
    """Detiene toda la ejecucion de pytest. El mensaje lleva solo el nombre de la base."""
    pytest.exit(
        f"GUARDIA DE LA BASE ({donde}): la base «{nombre}» no termina en «{SUFIJO_PRUEBAS}». "
        "Se detiene toda la ejecución de pruebas antes de escribir: las pruebas solo usan "
        f"<POSTGRES_DB>{SUFIJO_PRUEBAS}, nunca la base de desarrollo.",
        returncode=SALIDA_GUARDIA,
    )


def base_actual(bd: Session | Connection | Engine) -> str:
    """Nombre de la base de la conexion real (no de la configuracion)."""
    consulta = text("SELECT current_database()")
    if isinstance(bd, Engine):
        with bd.connect() as conexion:
            return conexion.execute(consulta).scalar_one()
    return bd.execute(consulta).scalar_one()


def exigir_base_de_pruebas(bd: Session | Connection | Engine) -> None:
    """Llamar ANTES de cualquier DELETE, TRUNCATE, DROP o migracion de una prueba.

    Con una Session, llamarla despues del rollback que haga la funcion (si lo hace): una sesion
    con la transaccion fallida no puede consultar.
    """
    nombre = base_actual(bd)
    if not es_base_de_pruebas(nombre):
        detener(nombre, "conexión real")


def exigir_url_de_pruebas(url: URL) -> None:
    """Como `exigir_base_de_pruebas`, para una URL: nombre y luego la conexion real."""
    if not es_base_de_pruebas(url.database):
        detener(url.database, "configuración")
    motor = create_engine(url, poolclass=NullPool, hide_parameters=True)
    try:
        exigir_base_de_pruebas(motor)
    finally:
        motor.dispose()


def config_alembic() -> Config:
    """Config de Alembic SIN URL: solo para leer las revisiones (no conecta ni migra)."""
    return Config(str(RAIZ_API / "alembic.ini"))


def config_alembic_de_pruebas(url: URL) -> Config:
    """Config de Alembic hacia `url`, solo si esa base es de pruebas (se comprueba conectando).

    Toda llamada a command.upgrade/downgrade/stamp de las pruebas usa esta Config.
    """
    exigir_url_de_pruebas(url)
    configuracion = config_alembic()
    configuracion.attributes["url"] = url
    return configuracion
