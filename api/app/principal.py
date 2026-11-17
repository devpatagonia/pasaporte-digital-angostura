"""Aplicacion FastAPI del servicio central."""

import logging
from collections.abc import Awaitable, Callable
from typing import Any

from fastapi import FastAPI, Request, Response
from fastapi.openapi.utils import get_openapi
from pydantic import TypeAdapter

from app.errores import registrar_manejadores
from app.esquemas import LoteEventos
from app.rutas import router

logging.basicConfig(level=logging.INFO, format="%(levelname)s [%(name)s] %(message)s")

TITULO = "Pasaporte Digital Visitante Angostura · Servicio central"
VERSION_API = "1.0.0"

app = FastAPI(
    title=TITULO,
    version=VERSION_API,
    description=(
        "API del servicio central (etapa 5). Datos de visita anónimos: sin IP, sin agente de "
        "usuario y sin el token en claro (RNF09). Contrato: docs/especificacion/05_api.md."
    ),
    docs_url="/api/v1/docs",
    redoc_url=None,
    openapi_url="/api/v1/openapi.json",
)
app.include_router(router)
registrar_manejadores(app)


@app.middleware("http")
async def _json_utf8(
    request: Request, siguiente: Callable[[Request], Awaitable[Response]]
) -> Response:
    """Declara UTF-8 en las respuestas JSON (Windows PowerShell 5.1 asume otra codificacion)."""
    respuesta = await siguiente(request)
    if respuesta.headers.get("content-type") == "application/json":
        respuesta.headers["content-type"] = "application/json; charset=utf-8"
    return respuesta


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
    cuerpo["content"]["application/json"]["schema"] = {"$ref": "#/components/schemas/LoteEventos"}
    componentes["securitySchemes"] = {
        "tokenSesion": {
            "type": "http",
            "scheme": "bearer",
            "description": "Token de la sesión (43 caracteres base64url) generado por la app.",
        }
    }
    app.openapi_schema = esquema
    return esquema


app.openapi = _openapi  # type: ignore[method-assign]
