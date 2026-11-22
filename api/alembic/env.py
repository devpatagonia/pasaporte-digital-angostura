"""Entorno de Alembic: toma la URL de las variables de entorno y el esquema de app.modelos."""

from logging.config import fileConfig

from sqlalchemy import create_engine

from alembic import context
from app.config import obtener_configuracion
from app.modelos import Base

config = context.config
if config.config_file_name is not None:
    fileConfig(config.config_file_name, disable_existing_loggers=False)

target_metadata = Base.metadata


def _url():
    # Las pruebas pasan su propia URL (base de pruebas) por config.attributes.
    return config.attributes.get("url") or obtener_configuracion().url_bd()


def ejecutar_sin_conexion() -> None:
    context.configure(
        url=_url().render_as_string(hide_password=False),
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )
    with context.begin_transaction():
        context.run_migrations()


def ejecutar_con_conexion() -> None:
    motor = create_engine(_url(), hide_parameters=True)
    with motor.connect() as conexion:
        context.configure(connection=conexion, target_metadata=target_metadata)
        with context.begin_transaction():
            context.run_migrations()
    motor.dispose()


if context.is_offline_mode():
    ejecutar_sin_conexion()
else:
    ejecutar_con_conexion()
