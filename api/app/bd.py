"""Motor y sesiones de SQLAlchemy (psycopg 3)."""

import os
from collections.abc import Iterator
from functools import lru_cache

from sqlalchemy import Engine, create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.config import obtener_configuracion

# Bajo pytest la app solo se conecta a una base <POSTGRES_DB>_pruebas (incidente del 23-11-2026:
# una ejecucion borro filas de la base de desarrollo). La conftest de las pruebas pone
# PASAPORTE_PRUEBAS=1 y pytest pone PYTEST_CURRENT_TEST en cada prueba.
SUFIJO_BASE_PRUEBAS = "_pruebas"


class ErrorBaseDePruebas(RuntimeError):
    """Ejecucion de pruebas apuntando a una base que no es de pruebas."""


def ejecucion_de_pruebas() -> bool:
    return bool(os.environ.get("PYTEST_CURRENT_TEST")) or (
        os.environ.get("PASAPORTE_PRUEBAS", "").strip() == "1"
    )


def exigir_base_de_pruebas_bajo_pytest(nombre_bd: str | None) -> None:
    """Fuera de pytest no hace nada. Bajo pytest, rechaza toda base que no termine en _pruebas.

    El mensaje lleva solo el nombre de la base: nunca la URL, el usuario ni la contrasena.
    """
    if not ejecucion_de_pruebas():
        return
    if nombre_bd and nombre_bd.endswith(SUFIJO_BASE_PRUEBAS):
        return
    raise ErrorBaseDePruebas(
        f"Ejecución de pruebas detenida: la base «{nombre_bd}» no termina en "
        f"«{SUFIJO_BASE_PRUEBAS}». Bajo pytest (PYTEST_CURRENT_TEST o PASAPORTE_PRUEBAS=1) la app "
        "solo se conecta a la base de pruebas, nunca a la de desarrollo."
    )


@lru_cache
def obtener_motor() -> Engine:
    configuracion = obtener_configuracion()
    # Antes de crear el motor (y de cualquier conexion): bajo pytest, solo la base de pruebas.
    exigir_base_de_pruebas_bajo_pytest(configuracion.nombre_bd)
    return create_engine(
        configuracion.url_bd(),
        pool_pre_ping=True,
        # Un error de SQLAlchemy nunca muestra los parametros de la sentencia (correo, hash,
        # token_hash...), ni en los registros ni en las excepciones (H4).
        hide_parameters=True,
        # Si PostgreSQL no responde, /salud debe contestar 503 pronto, no colgarse.
        connect_args={"connect_timeout": 3},
    )


@lru_cache
def fabrica_sesiones() -> sessionmaker[Session]:
    return sessionmaker(bind=obtener_motor(), expire_on_commit=False)


def obtener_sesion_bd() -> Iterator[Session]:
    """Dependencia de FastAPI: una sesion por peticion, cerrada al terminar."""
    with fabrica_sesiones()() as sesion:
        yield sesion
