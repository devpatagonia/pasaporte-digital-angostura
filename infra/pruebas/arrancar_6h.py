"""Prepara solamente la base aislada de la parte 6h."""

import os
from pathlib import Path

from alembic.config import Config
from sqlalchemy import select, text

from alembic import command
from app.bd import fabrica_sesiones, obtener_motor
from app.cargar_contenido import cargar_archivo
from app.config import obtener_configuracion
from app.modelos import VersionRecorrido

BASE_PRUEBAS = "pasaporte_pruebas"


def preparar() -> None:
    configuracion = obtener_configuracion()
    if (configuracion.host_bd, configuracion.nombre_bd) != ("bd", BASE_PRUEBAS):
        raise SystemExit("6h: destino de base inesperado. Preparación cancelada.")

    with obtener_motor().connect() as conexion:
        if conexion.execute(text("SELECT current_database()")).scalar_one() != BASE_PRUEBAS:
            raise SystemExit("6h: la conexión efectiva no usa pasaporte_pruebas.")
    print(f"6h: conexión de la API verificada en {BASE_PRUEBAS}.")

    alembic = Config("alembic.ini")
    alembic.attributes["url"] = configuracion.url_bd()
    command.upgrade(alembic, "head")
    with fabrica_sesiones()() as bd:
        resultado = cargar_archivo(bd, Path(configuracion.ruta_contenido))
        publicada = bd.scalar(
            select(VersionRecorrido.numero).where(VersionRecorrido.estado == "publicada")
        )
        if resultado.huella_distinta or publicada != resultado.numero:
            raise SystemExit("6h: la versión vigente no coincide con el contenido de prueba.")
        print(resultado.mensaje())


if __name__ == "__main__":
    os.chdir("/srv/api")
    preparar()
    os.execvp(
        "uvicorn",
        [
            "uvicorn",
            "app.principal:app",
            "--host",
            "0.0.0.0",
            "--port",
            "8000",
            "--no-access-log",
            "--no-server-header",
        ],
    )
