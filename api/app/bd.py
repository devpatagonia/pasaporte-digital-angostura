"""Motor y sesiones de SQLAlchemy (psycopg 3)."""

from collections.abc import Iterator
from functools import lru_cache

from sqlalchemy import Engine, create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.config import obtener_configuracion


@lru_cache
def obtener_motor() -> Engine:
    configuracion = obtener_configuracion()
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
