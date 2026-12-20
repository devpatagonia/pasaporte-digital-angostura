"""Errores en espanol, sin trazas internas (regla 6).

Toda respuesta de error tiene la forma {"detalle": str, "errores": [{campo, mensaje}] | null}.
Algunos errores agregan campos propios (p. ej. el 409 del respaldo del avatar: codigo y
version_actual) sin quitar los dos comunes.
Los mensajes nunca repiten el valor recibido: asi un token mal formado no aparece en la respuesta.
"""

import logging
from collections.abc import Iterable, Mapping, Sequence
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.routing import Match
from starlette.types import ASGIApp, Message, Receive, Scope, Send

registro = logging.getLogger("pasaporte.api")

MENSAJES_HTTP = {
    400: "Solicitud mal formada.",
    401: "Credencial de sesión inválida o ausente.",
    404: "Recurso no encontrado.",
    405: "Método no permitido para esta ruta.",
    409: "Conflicto con el estado actual del recurso.",
    413: "La solicitud es demasiado grande.",
    415: "Tipo de contenido no admitido; use application/json.",
    422: "Datos de entrada inválidos.",
    429: "Demasiadas solicitudes. Intenta más tarde.",
    500: "Error interno del servidor.",
    503: "Servicio no disponible.",
}

_MENSAJES_PYDANTIC = {
    "missing": "falta el campo",
    "extra_forbidden": "campo no permitido",
    "literal_error": "valor no permitido",
    "uuid_parsing": "no es un UUID válido",
    "uuid_type": "no es un UUID válido",
    "uuid_version": "debe ser un UUID versión 4",
    "string_type": "debe ser texto",
    "string_too_short": "texto demasiado corto",
    "string_too_long": "texto demasiado largo",
    "string_pattern_mismatch": "formato no válido",
    "int_type": "debe ser un número entero",
    "int_parsing": "debe ser un número entero",
    "bool_type": "debe ser true o false",
    "greater_than": "debe ser mayor",
    "greater_than_equal": "valor demasiado bajo",
    "less_than_equal": "valor demasiado alto",
    "datetime_type": "debe ser una fecha y hora ISO 8601",
    "datetime_parsing": "debe ser una fecha y hora ISO 8601",
    "datetime_from_date_parsing": "debe ser una fecha y hora ISO 8601",
    "timezone_aware": "debe incluir la zona horaria",
    "model_type": "debe ser un objeto JSON",
    "model_attributes_type": "debe ser un objeto JSON",
    "dict_type": "debe ser un objeto JSON",
    "list_type": "debe ser una lista",
    "too_short": "lista demasiado corta",
    "too_long": "lista demasiado larga",
    "union_tag_invalid": "valor no permitido",
    "union_tag_not_found": "falta el campo",
    "json_invalid": "el cuerpo no es JSON válido",
}

_PREFIJOS_UBICACION = {"body": "cuerpo", "header": "cabecera", "query": "consulta", "path": "ruta"}


def _ubicacion(loc: Sequence[Any]) -> str:
    partes = [_PREFIJOS_UBICACION.get(str(p), str(p)) for p in loc]
    return ".".join(partes) if partes else "cuerpo"


def traducir_errores(errores: Iterable[Mapping[str, Any]]) -> list[dict[str, str]]:
    """Convierte errores de Pydantic en [{campo, mensaje}] en espanol, sin el valor recibido."""
    salida: list[dict[str, str]] = []
    for error in errores:
        tipo = str(error.get("type", ""))
        if tipo == "value_error":
            causa = error.get("ctx", {}).get("error")
            mensaje = str(causa) if causa else "valor no válido"
        else:
            mensaje = _MENSAJES_PYDANTIC.get(tipo, "valor no válido")
        salida.append({"campo": _ubicacion(error.get("loc", ())), "mensaje": mensaje})
    return salida


def respuesta_error(
    codigo: int,
    detalle: str,
    errores: list[dict[str, str]] | None = None,
    *,
    cabeceras: Mapping[str, str] | None = None,
    extra: Mapping[str, Any] | None = None,
) -> JSONResponse:
    return JSONResponse(
        status_code=codigo,
        content={"detalle": detalle, "errores": errores, **(extra or {})},
        headers=cabeceras or None,
    )


class ErrorApi(Exception):
    """Error de negocio con codigo HTTP y mensaje en espanol."""

    def __init__(
        self,
        codigo: int,
        detalle: str,
        cabeceras: dict[str, str] | None = None,
        extra: dict[str, Any] | None = None,
    ):
        super().__init__(detalle)
        self.codigo = codigo
        self.detalle = detalle
        self.cabeceras = cabeceras or {}
        # Campos agregados al cuerpo del error, despues de detalle y errores.
        self.extra = extra or {}


def solicitud_para_registro(scope: Scope) -> str:
    ruta = scope.get("route")
    if ruta is None:
        # Starlette no deja la ruta en el scope de las vistas montadas del panel.
        for candidata in getattr(scope.get("app"), "routes", ()):
            coincidencia, _ = candidata.matches(scope)
            if coincidencia == Match.FULL:
                ruta = candidata
                break
    plantilla = getattr(ruta, "path_format", None) or "[ruta sin plantilla]"
    return f"{scope['method']} {plantilla}"


class ErroresInesperados:
    """Responde sin propagar a Uvicorn excepciones que pueden contener datos de la visita."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        iniciada = False

        async def vigilar(mensaje: Message) -> None:
            nonlocal iniciada
            if mensaje["type"] == "http.response.start":
                iniciada = True
            await send(mensaje)

        try:
            await self.app(scope, receive, vigilar)
        except Exception as exc:
            registro.error(
                "Error no controlado en %s: %s",
                solicitud_para_registro(scope),
                type(exc).__name__,
            )
            if not iniciada:
                respuesta = respuesta_error(
                    500,
                    MENSAJES_HTTP[500],
                    cabeceras={"Content-Type": "application/json; charset=utf-8"},
                )
                await respuesta(scope, receive, send)


def registrar_manejadores(app: FastAPI) -> None:
    @app.exception_handler(ErrorApi)
    async def _error_api(_: Request, exc: ErrorApi) -> JSONResponse:
        return respuesta_error(exc.codigo, exc.detalle, cabeceras=exc.cabeceras, extra=exc.extra)

    @app.exception_handler(RequestValidationError)
    async def _validacion(_: Request, exc: RequestValidationError) -> JSONResponse:
        return respuesta_error(422, MENSAJES_HTTP[422], traducir_errores(exc.errors()))

    @app.exception_handler(StarletteHTTPException)
    async def _http(_: Request, exc: StarletteHTTPException) -> JSONResponse:
        detalle = MENSAJES_HTTP.get(exc.status_code, "Error en la solicitud.")
        return respuesta_error(exc.status_code, detalle, cabeceras=exc.headers)

    app.add_middleware(ErroresInesperados)
