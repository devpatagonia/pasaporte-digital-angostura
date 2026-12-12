"""Ayudantes de las pruebas del panel: usuarios de prueba, reloj controlable y auditoria."""

from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app import contrasenas, reloj
from app.modelos import RegistroAuditoria, UsuarioAdmin, UsuarioRol
from app.panel.sesiones import NOMBRE_COOKIE

CLAVE = "clave-correcta-de-prueba"
INICIO = datetime(2026, 11, 22, 12, 0, tzinfo=UTC)


class RelojFalso:
    """Reemplaza app.reloj.ahora: el tiempo solo avanza cuando la prueba lo pide."""

    def __init__(self, inicio: datetime = INICIO) -> None:
        self.actual = inicio

    def __call__(self) -> datetime:
        return self.actual

    def avanzar(self, **delta: float) -> None:
        self.actual += timedelta(**delta)


@dataclass(frozen=True)
class UsuarioPrueba:
    id_usuario: int
    correo: str
    clave: str


def crear_usuario(
    bd: Session,
    correo: str,
    roles: tuple[str, ...] = (),
    clave: str = CLAVE,
    activo: bool = True,
    debe_cambiar: bool = False,
    hash_contrasena: str | None = None,
) -> UsuarioPrueba:
    usuario = UsuarioAdmin(
        correo=correo,
        hash_contrasena=hash_contrasena or contrasenas.hashear(clave),
        activo=activo,
        intentos_fallidos=0,
        debe_cambiar_contrasena=debe_cambiar,
    )
    bd.add(usuario)
    bd.flush()
    for rol in roles:
        bd.add(
            UsuarioRol(
                id_usuario=usuario.id_usuario,
                rol=rol,
                asignado_por=usuario.id_usuario,
                asignado_en=reloj.ahora(),
            )
        )
    bd.commit()
    return UsuarioPrueba(usuario.id_usuario, correo, clave)


def ingresar(cliente: TestClient, correo: str, clave: str = CLAVE) -> str:
    """Ingresa al panel; devuelve el valor de la cookie de sesion."""
    respuesta = cliente.post("/admin/login", data={"correo": correo, "contrasena": clave})
    assert respuesta.status_code == 303, respuesta.text
    valor = cliente.cookies.get(NOMBRE_COOKIE)
    assert valor
    return valor


def usuario(bd: Session, id_usuario: int) -> UsuarioAdmin:
    bd.rollback()
    bd.expire_all()
    fila = bd.get(UsuarioAdmin, id_usuario)
    assert fila is not None
    return fila


def roles(bd: Session, id_usuario: int) -> set[str]:
    bd.rollback()
    return set(bd.scalars(select(UsuarioRol.rol).where(UsuarioRol.id_usuario == id_usuario)))


def auditoria(bd: Session, accion: str | None = None) -> list[tuple[int | None, str, str, str]]:
    """(id_usuario, accion, id_entidad, resultado) en orden de registro."""
    bd.rollback()
    consulta = select(RegistroAuditoria).order_by(RegistroAuditoria.id_registro)
    if accion:
        consulta = consulta.where(RegistroAuditoria.accion == accion)
    return [(f.id_usuario, f.accion, f.id_entidad, f.resultado) for f in bd.scalars(consulta)]


def auditoria_como_texto(bd: Session) -> str:
    bd.rollback()
    filas = bd.execute(text("SELECT * FROM registro_auditoria")).all()
    return "\n".join(repr(tuple(f)) for f in filas)
