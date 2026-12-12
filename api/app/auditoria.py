"""Registro de auditoria (RN10) del panel y de las herramientas del servidor.

- `registrar` agrega la fila en la sesion recibida: va en la MISMA transaccion que el cambio que
  audita (si una falla, no queda ninguna).
- Nunca recibe ni guarda el correo tecleado, la contrasena, la IP ni el agente de usuario: solo el
  id del usuario que actua (o nulo), la accion, la entidad, su id y el resultado.
"""

import logging
from datetime import datetime, timedelta

import anyio
import anyio.to_thread
from sqlalchemy import CursorResult, delete
from sqlalchemy.orm import Session

from app import reloj
from app.bd import fabrica_sesiones
from app.modelos import RegistroAuditoria

registro_app = logging.getLogger("pasaporte.auditoria")

# id_entidad de un ingreso con un correo que no existe (no se guarda lo tecleado).
SIN_ENTIDAD = "-"
# Conservacion de 90 dias (Informe 2, Anexo A, Tabla A1). La purga corre al arrancar la API y una
# vez al dia; si falla, se registra el tipo de error y la API sigue funcionando.
RETENCION = timedelta(days=90)
INTERVALO_PURGA_SEGUNDOS = 24 * 60 * 60


def registrar(
    bd: Session,
    *,
    accion: str,
    entidad: str,
    id_entidad: str | int,
    id_usuario: int | None = None,
    resultado: str = "exito",
    ocurrido_en: datetime | None = None,
) -> None:
    """`ocurrido_en` por omision es reloj.ahora(); quien audita con una hora ya leida la pasa."""
    bd.add(
        RegistroAuditoria(
            id_usuario=id_usuario,
            accion=accion,
            entidad=entidad,
            id_entidad=str(id_entidad),
            resultado=resultado,
            ocurrido_en=reloj.ahora() if ocurrido_en is None else ocurrido_en,
        )
    )
    # Un CHECK que falle aparece aqui, dentro de la transaccion del cambio.
    bd.flush()


def purgar(bd: Session) -> int:
    """Borra los registros con mas de 90 dias; devuelve cuantos."""
    limite = reloj.ahora() - RETENCION
    try:
        resultado = bd.execute(
            delete(RegistroAuditoria).where(RegistroAuditoria.ocurrido_en < limite)
        )
        bd.commit()
    except BaseException:
        bd.rollback()
        raise
    assert isinstance(resultado, CursorResult)
    return int(resultado.rowcount or 0)


def purgar_con_sesion() -> int:
    with fabrica_sesiones()() as bd:
        return purgar(bd)


async def purgar_sin_fallar() -> None:
    try:
        cantidad = await anyio.to_thread.run_sync(purgar_con_sesion)
    except Exception as error:  # la purga nunca debe tumbar la API
        registro_app.error("No se pudo purgar la auditoria: %s", type(error).__name__)
        return
    registro_app.info("Auditoria: %d registro(s) de mas de 90 dias purgados.", cantidad)


async def purga_diaria() -> None:
    while True:
        await anyio.sleep(INTERVALO_PURGA_SEGUNDOS)
        await purgar_sin_fallar()
