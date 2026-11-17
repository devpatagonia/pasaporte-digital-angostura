"""Configuracion leida de variables de entorno (en Docker, desde infra/.env).

Ningun secreto vive en el codigo: si falta una variable obligatoria, el servicio no arranca.
"""

import os
from dataclasses import dataclass
from functools import lru_cache

from sqlalchemy import URL


class ErrorConfiguracion(RuntimeError):
    pass


def _obligatoria(nombre: str) -> str:
    valor = os.environ.get(nombre, "").strip()
    if not valor:
        raise ErrorConfiguracion(f"Falta la variable de entorno {nombre}")
    return valor


@dataclass(frozen=True)
class Configuracion:
    usuario_bd: str
    contrasena_bd: str
    nombre_bd: str
    host_bd: str
    puerto_bd: int
    ruta_contenido: str

    def url_bd(self, nombre_bd: str | None = None) -> URL:
        # URL.create escapa usuario y contrasena: admite cualquier caracter.
        return URL.create(
            "postgresql+psycopg",
            username=self.usuario_bd,
            password=self.contrasena_bd,
            host=self.host_bd,
            port=self.puerto_bd,
            database=nombre_bd or self.nombre_bd,
        )


@lru_cache
def obtener_configuracion() -> Configuracion:
    return Configuracion(
        usuario_bd=_obligatoria("POSTGRES_USER"),
        contrasena_bd=_obligatoria("POSTGRES_PASSWORD"),
        nombre_bd=_obligatoria("POSTGRES_DB"),
        host_bd=os.environ.get("POSTGRES_HOST", "bd"),
        puerto_bd=int(os.environ.get("POSTGRES_PORT", "5432")),
        ruta_contenido=os.environ.get("RUTA_CONTENIDO", "/contenido/contenido_prueba.json"),
    )
