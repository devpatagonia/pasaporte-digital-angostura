"""Autenticacion de cada peticion del panel (SQLAdmin AuthenticationBackend).

En cada peticion protegida:
1. Lee la cookie __Host-panel, verifica su firma y busca la sesion en el registro en memoria
   (vencida o inexistente -> pantalla de ingreso).
2. Relee de la base el usuario y sus roles: si se desactivo, o su contrasena cambio (la huella no
   coincide: por ejemplo tras --restablecer en el comando), la sesion se cierra.
3. Si debe_cambiar_contrasena es true, toda ruta que no sea «Cambiar mi contrasena» redirige ahi.

No usa SessionMiddleware (SQLAdmin lo agrega si se le pasa secret_key): la sesion vive en el
registro del servidor, no en la cookie.
"""

from dataclasses import dataclass

import anyio.to_thread
from sqladmin.authentication import AuthenticationBackend
from sqladmin.authorization import Action
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from starlette.requests import Request
from starlette.responses import RedirectResponse, Response

from app.bd import fabrica_sesiones
from app.modelos import UsuarioAdmin
from app.panel.acceso import huella
from app.panel.autorizacion import INDICADORES, permisos
from app.panel.sesiones import FirmaCookie, RegistroSesiones


@dataclass(frozen=True)
class UsuarioPanel:
    id_usuario: int
    roles: frozenset[str]
    debe_cambiar_contrasena: bool
    permisos: dict[str, frozenset[str]]
    sid: str


@dataclass(frozen=True)
class _Fila:
    activo: bool
    huella: str
    roles: frozenset[str]
    debe_cambiar_contrasena: bool


def cargar_usuario(id_usuario: int) -> _Fila | None:
    with fabrica_sesiones()() as bd:
        usuario = bd.scalar(
            select(UsuarioAdmin)
            .options(selectinload(UsuarioAdmin.roles))
            .where(UsuarioAdmin.id_usuario == id_usuario)
        )
        if usuario is None:
            return None
        return _Fila(
            activo=usuario.activo,
            huella=huella(usuario.hash_contrasena),
            roles=frozenset(r.rol for r in usuario.roles),
            debe_cambiar_contrasena=usuario.debe_cambiar_contrasena,
        )


class AutenticacionPanel(AuthenticationBackend):
    def __init__(self, registro: RegistroSesiones, firma: FirmaCookie) -> None:
        # Sin super().__init__: no se agrega SessionMiddleware.
        self.middlewares = []
        self.registro = registro
        self.firma = firma

    async def authenticate(self, request: Request) -> Response | bool:
        sid = self.firma.sid_de(request)
        if sid is None:
            return False
        sesion = self.registro.consultar(sid)
        if sesion is None:
            return False
        fila = await anyio.to_thread.run_sync(cargar_usuario, sesion.id_usuario)
        if fila is None or not fila.activo or fila.huella != sesion.huella:
            self.registro.revocar(sid)
            return False
        usuario = UsuarioPanel(
            id_usuario=sesion.id_usuario,
            roles=fila.roles,
            debe_cambiar_contrasena=fila.debe_cambiar_contrasena,
            permisos=permisos(fila.roles, fila.debe_cambiar_contrasena),
            sid=sid,
        )
        request.state.usuario_panel = usuario
        if fila.debe_cambiar_contrasena:
            destino = request.url_for("admin:view-mi-contrasena")
            if request.url.path != destino.path:
                return RedirectResponse(destino, status_code=303)
        # Portada del encargado (09_panel.md, fase 1): el Inicio lo lleva a la Vista general.
        # Vale al ingresar (el ingreso redirige a admin:index) y al volver al inicio; los demas
        # roles siguen en Inicio.
        if (
            request.method in ("GET", "HEAD")
            and Action.LIST in usuario.permisos.get(INDICADORES, frozenset())
            and request.url.path == request.url_for("admin:index").path
        ):
            return RedirectResponse(request.url_for("admin:view-vista-general"), status_code=303)
        return True

    async def get_user_id(self, request: Request) -> int | None:
        usuario = getattr(request.state, "usuario_panel", None)
        return usuario.id_usuario if usuario else None

    async def login(self, request: Request) -> Response | bool:  # reemplazada por la ruta propia
        return False

    async def logout(self, request: Request) -> Response | bool:  # reemplazada por la ruta propia
        return False
