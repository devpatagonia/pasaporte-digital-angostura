"""Usuarios del panel: reglas comunes al panel /admin y al comando crear_administrador.

- El correo se normaliza (strip + minusculas) ANTES de validarlo; la base lo exige asi
  (ck_usuario_admin_correo_normalizado).
- Todo cambio que afecte a los administradores toma pg_advisory_xact_lock(CLAVE_ADMINISTRADORES):
  los cambios concurrentes se serializan y la regla «siempre queda al menos un administrador
  activo» se comprueba con los datos ya confirmados por el anterior.
- Cada cambio se audita en su misma transaccion (app/auditoria.py).
- Un error de integridad se traduce por el nombre de la restriccion a un mensaje en espanol, sin
  SQL ni valores (el texto de psycopg trae el DETAIL con el correo).
- Nunca se borra un usuario: se desactiva.
"""

import re
from dataclasses import dataclass

from sqlalchemy import exists, func, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import auditoria, reloj
from app.modelos import UsuarioAdmin, UsuarioRol

# Clave arbitraria para pg_advisory_xact_lock (la carga de contenido usa 50 001).
CLAVE_ADMINISTRADORES = 50_002
ROL_ADMINISTRADOR = "administrador"
LARGO_MAXIMO_CORREO = 120
_PATRON_CORREO = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

MENSAJE_CORREO_INVALIDO = "Ingrese un correo válido (hasta 120 caracteres)."
MENSAJE_CORREO_REPETIDO = "Ya existe un usuario con ese correo."
MENSAJE_ULTIMO_ADMINISTRADOR = "Debe quedar al menos un administrador activo."


class ErrorUsuarios(Exception):
    """Regla de negocio incumplida. `mensaje` va en espanol y no repite datos tecleados."""

    def __init__(self, codigo: int, mensaje: str) -> None:
        super().__init__(mensaje)
        self.codigo = codigo
        self.mensaje = mensaje


@dataclass(frozen=True)
class Resultado:
    id_usuario: int


def normalizar_correo(correo: str | None) -> str:
    return (correo or "").strip().lower()


def correo_valido(correo: str) -> bool:
    return 0 < len(correo) <= LARGO_MAXIMO_CORREO and bool(_PATRON_CORREO.match(correo))


def bloquear(bd: Session) -> None:
    bd.execute(text("SELECT pg_advisory_xact_lock(:clave)"), {"clave": CLAVE_ADMINISTRADORES})


def contar_administradores_activos(bd: Session) -> int:
    consulta = (
        select(func.count())
        .select_from(UsuarioAdmin)
        .join(UsuarioRol, UsuarioRol.id_usuario == UsuarioAdmin.id_usuario)
        .where(UsuarioRol.rol == ROL_ADMINISTRADOR, UsuarioAdmin.activo.is_(True))
    )
    return bd.scalar(consulta) or 0


def existe_correo(bd: Session, correo: str) -> bool:
    return bool(bd.scalar(select(exists().where(UsuarioAdmin.correo == correo))))


def es_administrador(bd: Session, id_usuario: int) -> bool:
    consulta = select(
        exists().where(UsuarioRol.id_usuario == id_usuario, UsuarioRol.rol == ROL_ADMINISTRADOR)
    )
    return bool(bd.scalar(consulta))


def traducir_integridad(error: IntegrityError) -> ErrorUsuarios:
    """Mensaje en espanol segun la restriccion violada; nunca el texto del error (trae valores)."""
    restriccion = getattr(getattr(error.orig, "diag", None), "constraint_name", None)
    if restriccion == "uq_usuario_admin_correo":
        return ErrorUsuarios(409, MENSAJE_CORREO_REPETIDO)
    if restriccion == "ck_usuario_admin_correo_normalizado":
        return ErrorUsuarios(422, MENSAJE_CORREO_INVALIDO)
    return ErrorUsuarios(409, "No se pudo guardar: los datos no cumplen las reglas de la base.")


# ---------------------------------------------------------------------------
# Herramienta del servidor: python -m app.crear_administrador (id_usuario nulo en la auditoria)
# ---------------------------------------------------------------------------
def crear_primer_administrador(bd: Session, correo: str, hash_contrasena: str) -> Resultado:
    """Crea el primer administrador si no hay ninguno activo; se asigna el rol a si mismo."""
    correo = normalizar_correo(correo)
    if not correo_valido(correo):
        raise ErrorUsuarios(422, MENSAJE_CORREO_INVALIDO)
    try:
        bloquear(bd)
        if contar_administradores_activos(bd) > 0:
            raise ErrorUsuarios(
                409,
                "Ya existe un administrador activo: cree las cuentas desde el panel o use "
                "--restablecer si olvidó la contraseña.",
            )
        if existe_correo(bd, correo):
            raise ErrorUsuarios(409, MENSAJE_CORREO_REPETIDO)
        usuario = UsuarioAdmin(
            correo=correo,
            hash_contrasena=hash_contrasena,
            activo=True,
            intentos_fallidos=0,
            debe_cambiar_contrasena=False,
        )
        bd.add(usuario)
        bd.flush()
        bd.add(
            UsuarioRol(
                id_usuario=usuario.id_usuario,
                rol=ROL_ADMINISTRADOR,
                asignado_por=usuario.id_usuario,
                asignado_en=reloj.ahora(),
            )
        )
        bd.flush()
        auditoria.registrar(
            bd, accion="crear", entidad="usuario_admin", id_entidad=usuario.id_usuario
        )
        auditoria.registrar(
            bd,
            accion="asignar_rol",
            entidad="usuario_rol",
            id_entidad=f"{usuario.id_usuario}:{ROL_ADMINISTRADOR}",
        )
        bd.commit()
        return Resultado(usuario.id_usuario)
    except IntegrityError as error:
        bd.rollback()
        raise traducir_integridad(error) from None
    except BaseException:
        bd.rollback()
        raise


def buscar_administrador_por_correo(bd: Session, correo: str) -> int | None:
    consulta = (
        select(UsuarioAdmin.id_usuario)
        .join(UsuarioRol, UsuarioRol.id_usuario == UsuarioAdmin.id_usuario)
        .where(UsuarioAdmin.correo == normalizar_correo(correo))
        .where(UsuarioRol.rol == ROL_ADMINISTRADOR)
    )
    return bd.scalar(consulta)


def restablecer_administrador(bd: Session, id_usuario: int, hash_contrasena: str) -> Resultado:
    """--restablecer: nueva contrasena definitiva; reactiva y desbloquea la cuenta (auditado).

    Las sesiones abiertas de esa cuenta en la API dejan de valer en su siguiente peticion: la
    sesion guarda una huella del hash y deja de coincidir (app/panel/autenticacion.py).
    """
    try:
        bloquear(bd)
        usuario = bd.get(UsuarioAdmin, id_usuario, with_for_update=True)
        if usuario is None or not es_administrador(bd, id_usuario):
            raise ErrorUsuarios(404, "No existe un administrador con ese correo.")
        estaba_bloqueado = usuario.bloqueado_hasta is not None
        estaba_inactivo = not usuario.activo
        usuario.hash_contrasena = hash_contrasena
        usuario.debe_cambiar_contrasena = False
        usuario.intentos_fallidos = 0
        usuario.bloqueado_hasta = None
        usuario.activo = True
        bd.flush()
        auditoria.registrar(
            bd, accion="restablecer_contrasena", entidad="usuario_admin", id_entidad=id_usuario
        )
        if estaba_bloqueado:
            auditoria.registrar(
                bd, accion="desbloquear", entidad="usuario_admin", id_entidad=id_usuario
            )
        if estaba_inactivo:
            auditoria.registrar(
                bd, accion="reactivar", entidad="usuario_admin", id_entidad=id_usuario
            )
        bd.commit()
        return Resultado(id_usuario)
    except BaseException:
        bd.rollback()
        raise
