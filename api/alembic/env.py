"""Entorno de Alembic: toma la URL de las variables de entorno y el esquema de app.modelos."""

from logging.config import fileConfig

from sqlalchemy import create_engine, text

from alembic import context
from app.bd import ejecucion_de_pruebas, exigir_base_de_pruebas_bajo_pytest
from app.config import obtener_configuracion
from app.modelos import Base

config = context.config
if config.config_file_name is not None:
    fileConfig(config.config_file_name, disable_existing_loggers=False)

target_metadata = Base.metadata


def _url():
    # Las pruebas pasan su propia URL (base de pruebas) por config.attributes.
    url = config.attributes.get("url") or obtener_configuracion().url_bd()
    # Bajo pytest solo se migra una base *_pruebas (incidente del 23-11-2026). Fuera de pytest no
    # cambia nada: el contenedor migra la base de POSTGRES_DB al arrancar.
    exigir_base_de_pruebas_bajo_pytest(url.database)
    return url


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
    if ejecucion_de_pruebas():
        # Ademas del nombre de la URL, la base de la conexion real; en una conexion aparte para
        # no dejar abierta una transaccion antes de la de Alembic.
        with motor.connect() as conexion:
            consulta = text("SELECT current_database()")
            exigir_base_de_pruebas_bajo_pytest(conexion.execute(consulta).scalar_one())
    with motor.connect() as conexion:
        context.configure(connection=conexion, target_metadata=target_metadata)
        with context.begin_transaction():
            context.run_migrations()
    motor.dispose()


if context.is_offline_mode():
    ejecutar_sin_conexion()
else:
    ejecutar_con_conexion()
