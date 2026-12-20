"""Aplicacion FastAPI del servicio central.

`crear_app()` arma la API (/api/v1) y, si SECRETO_PANEL es valido, monta el panel /admin
(app/panel/aplicacion.py). El panel no figura en el contrato OpenAPI.
"""

import asyncio
import logging
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager, suppress
from typing import Any

from fastapi import FastAPI, Request, Response
from fastapi.openapi.utils import get_openapi
from pydantic import TypeAdapter

from app import auditoria
from app.config import obtener_configuracion
from app.errores import registrar_manejadores
from app.esquemas import LoteEventos
from app.panel.aplicacion import montar_panel
from app.rutas import router
from app.servicio_avatar import LimiteCuerpoRespaldo

logging.basicConfig(level=logging.INFO, format="%(levelname)s [%(name)s] %(message)s")

TITULO = "Pasaporte Digital Visitante Angostura · Servicio central"
VERSION_API = "1.0.0"
DESCRIPCION = (
    "API del servicio central (etapa 5). Datos de visita anónimos: sin IP, sin agente de "
    "usuario y sin el token en claro (RNF09). Contrato: docs/especificacion/05_api.md."
)


async def _json_utf8(
    request: Request, siguiente: Callable[[Request], Awaitable[Response]]
) -> Response:
    """Declara UTF-8 en las respuestas JSON (Windows PowerShell 5.1 asume otra codificacion)."""
    respuesta = await siguiente(request)
    if respuesta.headers.get("content-type") == "application/json":
        respuesta.headers["content-type"] = "application/json; charset=utf-8"
    return respuesta


def _instalar_openapi(app: FastAPI) -> None:
    def _openapi() -> dict[str, Any]:
        if app.openapi_schema:
            return app.openapi_schema
        esquema = get_openapi(
            title=app.title, version=app.version, description=app.description, routes=app.routes
        )
        componentes = esquema.setdefault("components", {})
        esquemas = componentes.setdefault("schemas", {})
        # El cuerpo de /eventos se valida evento por evento; se documenta aparte su forma esperada.
        lote = TypeAdapter(LoteEventos).json_schema(ref_template="#/components/schemas/{model}")
        esquemas.update(lote.pop("$defs", {}))
        esquemas["LoteEventos"] = lote
        cuerpo = esquema["paths"]["/api/v1/eventos"]["post"]["requestBody"]
        cuerpo["content"]["application/json"]["schema"] = {
            "$ref": "#/components/schemas/LoteEventos"
        }
        componentes["securitySchemes"] = {
            "tokenSesion": {
                "type": "http",
                "scheme": "bearer",
                "description": "Token de la sesión (43 caracteres base64url) generado por la app.",
            },
            "codigoRecuperacion": {
                "type": "http",
                "scheme": "bearer",
                "description": (
                    "Código de recuperación del avatar (XXXX-XXXX-XXXX-XXXX) que entregó "
                    "POST /avatares; se aceptan minúsculas, espacios y guiones."
                ),
            },
        }
        app.openapi_schema = esquema
        return esquema

    app.openapi = _openapi  # type: ignore[method-assign]


@asynccontextmanager
async def _ciclo_de_vida(_app: FastAPI) -> AsyncIterator[None]:
    """Al arrancar purga la auditoria de mas de 90 dias y deja la purga diaria en marcha."""
    await auditoria.purgar_sin_fallar()
    tarea = asyncio.create_task(auditoria.purga_diaria())
    try:
        yield
    finally:
        tarea.cancel()
        with suppress(asyncio.CancelledError):
            await tarea


def crear_app() -> FastAPI:
    app = FastAPI(
        lifespan=_ciclo_de_vida,
        title=TITULO,
        version=VERSION_API,
        description=DESCRIPCION,
        docs_url="/api/v1/docs",
        redoc_url=None,
        openapi_url="/api/v1/openapi.json",
    )
    app.include_router(router)
    app.middleware("http")(_json_utf8)
    registrar_manejadores(app)
    # Despues de los manejadores: queda por fuera de ErroresInesperados y responde 413 sin leer
    # mas del tope el cuerpo de PUT /avatares/respaldo.
    app.add_middleware(LimiteCuerpoRespaldo)
    _instalar_openapi(app)
    montar_panel(app, obtener_configuracion())
    return app


app = crear_app()
