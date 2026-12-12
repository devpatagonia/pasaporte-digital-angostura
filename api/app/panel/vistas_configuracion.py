"""Vista «Configuracion» del panel (HU20, CU-12; parte 6g). Servicio: app/servicio_configuracion.py.

- GET /admin/configuracion: estado del PIN de reinicio (configurado o no, fecha/hora en hora de
  Chile y correo del administrador que lo actualizo) y formulario para crearlo o rotarlo. Solo el
  rol administrador (accion LIST). GET sin permiso: 403 sin auditar. HEAD responde 200 sin
  consultar la base.
- POST /admin/configuracion: valida PIN (6 a 8 digitos ASCII, no trivial, confirmacion igual) y
  contrasena actual del administrador (Argon2id en hilos.en_hilo_argon2, contador unico de
  app/intentos.py). Solo el rol administrador (accion EDIT): un POST sin permiso responde 403 y
  queda auditado como «rechazado».
- ErrorBloqueoPin (quinto fallo de la contrasena actual): cierra TODAS las sesiones del
  administrador, borra la cookie y responde 400 sin menu ni «Cerrar sesion», igual que
  VistaMiContrasena.
- Nunca muestra ni devuelve en el HTML el PIN, su confirmacion, su hash, su sal ni la contrasena.
"""

from typing import Any

from sqladmin import BaseView, expose
from sqladmin.authorization import Action
from starlette.exceptions import HTTPException
from starlette.requests import Request
from starlette.responses import Response

from app import auditoria
from app.panel import autorizacion
from app.panel.sesiones import borrar_cookie
from app.panel.vistas import _contexto, _RechazosAuditados, _usuario, ejecutar, negar_post
from app.servicio_configuracion import (
    ACCION_CAMBIAR_PIN,
    ENTIDAD_CONFIGURACION,
    ErrorBloqueoPin,
    ErrorConfiguracion,
    EstadoConfiguracion,
    cambiar_pin_reinicio,
    estado_configuracion,
)


class VistaConfiguracion(_RechazosAuditados, BaseView):
    name = "Configuración"
    identity = autorizacion.CONFIGURACION

    def has_permission(self, request: Request, action: str, obj: Any | None = None) -> bool:
        return self._authorization_backend().has_permission(
            request, autorizacion.CONFIGURACION, action, obj
        )

    async def _pagina(
        self,
        request: Request,
        *,
        estado: EstadoConfiguracion | None,
        error: str | None = None,
        errores_campo: dict[str, str] | None = None,
        codigo: int = 200,
        hecho: bool = False,
        creado: bool = False,
    ) -> Response:
        return await self.templates.TemplateResponse(
            request,
            "panel/configuracion.html",
            {
                "estado": estado,
                "error": error,
                "errores_campo": errores_campo or {},
                "hecho": hecho,
                "creado": creado,
            },
            status_code=codigo,
        )

    @expose("/configuracion", methods=["GET", "POST"], identity=autorizacion.CONFIGURACION)
    async def configuracion(self, request: Request) -> Response:
        if request.method in ("GET", "HEAD"):
            if not self.has_permission(request, Action.LIST):
                raise HTTPException(status_code=403)  # navegacion negada: no se audita
            if request.method == "HEAD":
                return Response(status_code=200)
            estado = await ejecutar(estado_configuracion)
            return await self._pagina(request, estado=estado)

        if not self.has_permission(request, Action.EDIT):
            await negar_post(
                request, ACCION_CAMBIAR_PIN, ENTIDAD_CONFIGURACION, auditoria.SIN_ENTIDAD
            )

        formulario = await request.form()

        def campo(nombre: str) -> str:
            valor = formulario.get(nombre)
            return valor if isinstance(valor, str) else ""

        usuario = _usuario(request)
        try:
            resultado = await ejecutar(
                cambiar_pin_reinicio,
                usuario.id_usuario,
                campo("contrasena_actual"),
                campo("pin_nuevo"),
                campo("pin_confirmacion"),
                argon2=True,
            )
        except ErrorBloqueoPin as error:
            # Quinto fallo de la contrasena actual: cierra TODAS las sesiones del administrador
            # y dibuja la pagina sin menu, sin «Cerrar sesion» y sin datos de configuracion.
            _contexto(request).registro.revocar_usuario(usuario.id_usuario)
            request.state.usuario_panel = None
            respuesta = await self._pagina(
                request,
                estado=None,
                error=error.mensaje,
                errores_campo={error.campo: error.mensaje} if error.campo else None,
                codigo=error.codigo,
            )
            borrar_cookie(respuesta)
            return respuesta
        except ErrorConfiguracion as error:
            if error.codigo == 403:
                # Rol revocado o cuenta desactivada antes de la transaccion (ya auditado).
                raise HTTPException(status_code=403) from None
            estado = await ejecutar(estado_configuracion)
            return await self._pagina(
                request,
                estado=estado,
                error=error.mensaje,
                errores_campo={error.campo: error.mensaje} if error.campo else None,
                codigo=error.codigo,
            )

        estado = await ejecutar(estado_configuracion)
        return await self._pagina(request, estado=estado, hecho=True, creado=resultado.creado)
