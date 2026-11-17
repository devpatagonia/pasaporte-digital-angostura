"""Rutas /api/v1."""

from typing import Annotated, Any

from fastapi import APIRouter, Body, Depends
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.bd import obtener_sesion_bd
from app.errores import MENSAJES_HTTP
from app.esquemas import (
    MAXIMO_LOTE,
    RespuestaError,
    RespuestaSalud,
    ResultadoLote,
    SesionEntrada,
    SesionRegistrada,
)
from app.modelos import SesionVisita
from app.seguridad import sesion_autenticada
from app.servicio_eventos import procesar_lote
from app.servicio_sesiones import registrar_sesion

router = APIRouter(prefix="/api/v1")

BaseDatos = Annotated[Session, Depends(obtener_sesion_bd)]


def _errores(*codigos: int) -> dict[int | str, dict[str, Any]]:
    return {c: {"model": RespuestaError, "description": MENSAJES_HTTP[c]} for c in codigos}


@router.get(
    "/salud",
    response_model=RespuestaSalud,
    summary="Estado del servicio (KPI-10)",
    responses={503: {"model": RespuestaSalud, "description": "PostgreSQL no responde"}},
    tags=["salud"],
)
def salud(bd: BaseDatos) -> JSONResponse:
    try:
        bd.execute(text("SELECT 1"))
    except SQLAlchemyError:
        return JSONResponse(
            status_code=503, content={"estado": "error", "base_datos": "sin_conexion"}
        )
    return JSONResponse(status_code=200, content={"estado": "ok", "base_datos": "ok"})


@router.post(
    "/sesiones",
    response_model=SesionRegistrada,
    status_code=201,
    summary="Registra una sesión anónima con la credencial generada por la app",
    description=(
        "Guarda solo el SHA-256 del token; la respuesta nunca lo incluye. "
        "201 si la sesión se crea; 200 si ya existía con el mismo token (sin cambios); "
        "409 si ya existía con otro token o si el token ya lo usa otra sesión; "
        "422 si la versión no existe o el formato es inválido."
    ),
    responses={
        200: {"model": SesionRegistrada, "description": "Ya registrada con el mismo token"},
        **_errores(409, 422),
    },
    tags=["sesiones"],
)
def crear_sesion(entrada: SesionEntrada, bd: BaseDatos) -> JSONResponse:
    registrada = registrar_sesion(bd, entrada)
    return JSONResponse(
        status_code=201 if registrada.nueva else 200,
        content=registrada.model_dump(mode="json"),
    )


@router.post(
    "/eventos",
    response_model=ResultadoLote,
    summary=f"Recibe un lote de 1 a {MAXIMO_LOTE} eventos (idempotente)",
    description=(
        "Requiere `Authorization: Bearer <token>`. Todo el lote va en una transacción; cada "
        "evento se acepta o se rechaza por separado. Un uuid_evento ya aceptado cuenta como "
        "aceptado; un reenvío de uno rechazado devuelve el mismo motivo."
    ),
    responses=_errores(401, 413, 422),
    openapi_extra={
        "requestBody": {
            "required": True,
            "content": {
                "application/json": {"schema": {"$ref": "#/components/schemas/LoteEventos"}}
            },
        },
        "security": [{"tokenSesion": []}],
    },
    tags=["eventos"],
)
def recibir_eventos(
    bd: BaseDatos,
    sesion: Annotated[SesionVisita, Depends(sesion_autenticada)],
    cuerpo: Annotated[Any, Body()],
) -> ResultadoLote:
    # El cuerpo llega sin validar a proposito: un evento invalido no debe tumbar el lote.
    return procesar_lote(bd, sesion, cuerpo)
