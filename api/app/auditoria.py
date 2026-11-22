"""Registro de auditoria (RN10) del panel y de las herramientas del servidor.

- `registrar` agrega la fila en la sesion recibida: va en la MISMA transaccion que el cambio que
  audita (si una falla, no queda ninguna).
- Nunca recibe ni guarda el correo tecleado, la contrasena, la IP ni el agente de usuario: solo el
  id del usuario que actua (o nulo), la accion, la entidad, su id y el resultado.
"""

from sqlalchemy.orm import Session

from app import reloj
from app.modelos import RegistroAuditoria

# id_entidad de un ingreso con un correo que no existe (no se guarda lo tecleado).
SIN_ENTIDAD = "-"


def registrar(
    bd: Session,
    *,
    accion: str,
    entidad: str,
    id_entidad: str | int,
    id_usuario: int | None = None,
    resultado: str = "exito",
) -> None:
    bd.add(
        RegistroAuditoria(
            id_usuario=id_usuario,
            accion=accion,
            entidad=entidad,
            id_entidad=str(id_entidad),
            resultado=resultado,
            ocurrido_en=reloj.ahora(),
        )
    )
    # Un CHECK que falle aparece aqui, dentro de la transaccion del cambio.
    bd.flush()
