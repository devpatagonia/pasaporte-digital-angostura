"""Configuracion leida de variables de entorno (en Docker, desde infra/.env).

Ningun secreto vive en el codigo: si falta una variable obligatoria, el servicio no arranca.
"""

import os
from dataclasses import dataclass, field
from functools import lru_cache

from sqlalchemy import URL


class ErrorConfiguracion(RuntimeError):
    pass


# SECRETO_PANEL firma la cookie de sesion del panel. Con menos de 32 caracteres (o sin definir) el
# panel /admin no se monta (404) y la API sigue funcionando (decision P1).
LARGO_MINIMO_SECRETO_PANEL = 32


def _obligatoria(nombre: str) -> str:
    valor = os.environ.get(nombre, "").strip()
    if not valor:
        raise ErrorConfiguracion(f"Falta la variable de entorno {nombre}")
    return valor


def _secreto_panel() -> str | None:
    valor = os.environ.get("SECRETO_PANEL", "").strip()
    return valor if len(valor) >= LARGO_MINIMO_SECRETO_PANEL else None


@dataclass(frozen=True)
class Configuracion:
    usuario_bd: str
    contrasena_bd: str
    nombre_bd: str
    host_bd: str
    puerto_bd: int
    ruta_contenido: str
    # Panel /admin (etapa 6). Nunca se registra el valor del secreto.
    secreto_panel: str | None = field(default=None, repr=False)
    # Direccion con que el navegador llega a Caddy (la misma DIRECCION_SITIO de Caddy).
    direccion_sitio: str = "localhost"
    # Nombre del servicio de Caddy en la red de Compose: solo de su IP se acepta X-Forwarded-Proto.
    proxy_confiable: str = "caddy"

    @property
    def origen_panel(self) -> str:
        """Origin que envia el navegador desde el panel: https://<DIRECCION_SITIO> (sin puerto)."""
        return f"https://{self.direccion_sitio}"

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
        secreto_panel=_secreto_panel(),
        direccion_sitio=os.environ.get("DIRECCION_SITIO", "").strip() or "localhost",
        proxy_confiable=os.environ.get("PROXY_CONFIABLE", "").strip() or "caddy",
    )
