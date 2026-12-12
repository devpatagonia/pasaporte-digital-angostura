"""Vistas del panel (parte 6a): Usuarios, Roles, Auditoria y «Cambiar mi contrasena».

Matriz por rol en app/panel/autorizacion.py. En todas: sin borrar, sin exportar, sin importar y
sin @action de SQLAdmin (sus acciones son GET); las acciones que cambian algo son POST (con la
verificacion de Origin) y se auditan en la MISMA transaccion que el cambio
(app/servicio_usuarios.py). Las plantillas son propias, en espanol (app/panel/plantillas).

Desde la parte 6b, un POST negado por rol se audita como «rechazado» (_RechazosAuditados y
negar_post); la vista del contenido esta en app/panel/vistas_contenido.py.
"""

import logging
from collections.abc import Callable
from dataclasses import replace
from typing import Any

import anyio.to_thread
from sqladmin import BaseView, ModelView, expose
from sqladmin.authorization import Action
from sqlalchemy import Select
from starlette.exceptions import HTTPException
from starlette.requests import Request
from starlette.responses import RedirectResponse, Response
from wtforms import Form, SelectMultipleField, StringField, ValidationError

from app import auditoria, contrasenas, intentos, reloj
from app.bd import fabrica_sesiones
from app.modelos import ROLES, RegistroAuditoria, UsuarioAdmin
from app.panel import autorizacion, hilos
from app.panel.autorizacion import ETIQUETAS_ROL
from app.panel.sesiones import borrar_cookie, poner_cookie
from app.servicio_usuarios import (
    MENSAJE_CORREO_INVALIDO,
    ErrorBloqueoPorFallos,
    ErrorUsuarios,
    cambiar_contrasena_propia,
    correo_valido,
    crear_usuario,
    desactivar_usuario,
    desbloquear_usuario,
    editar_usuario,
    normalizar_correo,
    reactivar_usuario,
    restablecer_usuario,
)

registro = logging.getLogger("pasaporte.panel")
MENSAJE_INTERNO = "No se pudo completar la acción por un error interno. Intente de nuevo."


class ErrorPanel(Exception):
    """Error que SQLAdmin muestra en el formulario: su texto es seguro (espanol, sin datos)."""


async def ejecutar[T](funcion: Callable[..., T], *argumentos: Any, argon2: bool = False) -> T:
    """Corre un servicio sincrono (base de datos) en un hilo, con su propia sesion.

    argon2=True para los servicios que verifican o generan un hash de contrasena: corren en el
    grupo de hilos propio del panel (app/panel/hilos.py, a lo mas cuatro a la vez) y no ocupan el
    grupo por omision de anyio, que atiende las rutas de /api/v1.
    """

    def tarea() -> T:
        with fabrica_sesiones()() as bd:
            return funcion(bd, *argumentos)

    if argon2:
        return await hilos.en_hilo_argon2(tarea)
    return await anyio.to_thread.run_sync(tarea)


async def ejecutar_para_formulario[T](
    funcion: Callable[..., T], *argumentos: Any, argon2: bool = False
) -> T:
    """Como `ejecutar`, pero todo error sale como ErrorPanel con un texto seguro.

    SQLAdmin muestra str(error) en la pagina: nunca debe llegarle el texto de un error de la base.
    """
    try:
        return await ejecutar(funcion, *argumentos, argon2=argon2)
    except ErrorUsuarios as error:
        raise ErrorPanel(error.mensaje) from None
    except Exception as error:
        registro.error("Error al guardar en el panel: %s", type(error).__name__)
        raise ErrorPanel(MENSAJE_INTERNO) from None


def _usuario(request: Request) -> Any:
    return request.state.usuario_panel


def _contexto(request: Request) -> Any:
    return request.app.state.panel


# ---------------------------------------------------------------------------
# Formulario de usuario: correo (normalizado antes de validar) y roles.
# ---------------------------------------------------------------------------
def _normalizar(valor: object) -> object:
    if not isinstance(valor, str):
        return valor
    # Un valor no codificable en UTF-8 (surrogates) no se guarda en el campo: el formulario lo
    # volveria a mostrar y la respuesta no se podria codificar (500). Vacio, el validador lo
    # rechaza con el mensaje de siempre.
    return normalizar_correo(valor) if contrasenas.codificable(valor) else ""


def _validar_correo(_form: Form, campo: StringField) -> None:
    if not correo_valido(campo.data or ""):
        raise ValidationError(MENSAJE_CORREO_INVALIDO)


def _validar_roles(_form: Form, campo: SelectMultipleField) -> None:
    if not set(campo.data or []) <= set(ROLES):
        raise ValidationError("Elija roles de la lista.")


class FormularioUsuario(Form):
    correo = StringField(
        "Correo institucional", filters=[_normalizar], validators=[_validar_correo]
    )
    # validate_choice=False: el mensaje de WTForms esta en ingles y repite el valor recibido.
    roles = SelectMultipleField(
        "Roles",
        choices=[(r, ETIQUETAS_ROL[r]) for r in ROLES],
        validate_choice=False,
        validators=[_validar_roles],
    )


def id_valido(identificador: object) -> bool:
    """Solo digitos ASCII y a lo mas 9 (cabe en el integer de la base).

    str.isdigit() solo no basta: acepta «²» (int() falla) y «١» (int() da 1); y un numero de 30
    digitos hace fallar la consulta (DataError). Los tres darian 500 en vez de 404.
    """
    texto = str(identificador)
    return 0 < len(texto) <= 9 and texto.isascii() and texto.isdigit()


def bloqueo_vigente(usuario: UsuarioAdmin) -> bool:
    """El bloqueo por intentos sigue en curso (la regla de app/intentos.py, con la hora actual).

    Un bloqueo vencido deja bloqueado_hasta en la fila hasta el proximo intento de la contrasena:
    lo limpian el ingreso (app/panel/acceso.py) y «Cambiar mi contrasena»
    (app/servicio_usuarios.py). Mientras tanto no se muestra como bloqueo.
    """
    return intentos.bloqueo_vigente(usuario, reloj.ahora())


def puede_desbloquearse(usuario: UsuarioAdmin) -> bool:
    """La ficha ofrece «Desbloquear» solo si hay algo que desbloquear.

    El POST directo sigue aceptandose sin bloqueo (deja el contador en 0 y lo audita).
    """
    return bloqueo_vigente(usuario) or (usuario.intentos_fallidos or 0) > 0


class _SoloIdNumerico:
    def _stmt_by_identifier(self, identifier: str) -> Select:
        if not id_valido(identifier):
            raise HTTPException(status_code=404)
        return super()._stmt_by_identifier(identifier)  # type: ignore[misc]


def _auditar_rechazo(id_usuario: int, accion: str, entidad: str, id_entidad: str) -> None:
    with fabrica_sesiones()() as bd:
        try:
            auditoria.registrar(
                bd,
                accion=accion,
                entidad=entidad,
                id_entidad=id_entidad,
                id_usuario=id_usuario,
                resultado="rechazado",
            )
            bd.commit()
        except BaseException:
            bd.rollback()
            raise


async def negar_post(request: Request, accion: str, entidad: str, id_entidad: str) -> None:
    """Audita como «rechazado» un POST negado por rol (P5/P6) y responde 403.

    Solo con sesion (sin sesion no hay usuario a quien atribuirlo: login_required ya redirigio al
    ingreso). Nunca guarda lo enviado en el formulario: solo accion, entidad e id.
    """
    usuario = _usuario(request)
    if usuario is not None:
        await ejecutar_sin_sesion(_auditar_rechazo, usuario.id_usuario, accion, entidad, id_entidad)
    raise HTTPException(status_code=403)


async def ejecutar_sin_sesion[T](funcion: Callable[..., T], *argumentos: Any) -> T:
    return await anyio.to_thread.run_sync(funcion, *argumentos)


class _RechazosAuditados:
    """Un POST con sesion llega siempre al handler, que decide y audita el rechazo.

    El envoltorio de @expose (y las rutas create/edit de SQLAdmin) responden 403 ANTES del handler
    a quien no tiene ninguna accion en la vista: asi un POST negado por rol no quedaria auditado.
    Por eso, en POST y con sesion, is_accessible devuelve True y cada handler pregunta el permiso
    real (has_permission) y llama a negar_post. El menu sigue usando el permiso real (is_visible),
    asi la pagina del 403 no muestra secciones que el rol no puede ver. GET no cambia: la
    navegacion negada da 403 sin auditar.
    """

    def is_accessible(self, request: Request) -> bool:
        if request.method == "POST" and getattr(request.state, "usuario_panel", None) is not None:
            return True
        return super().is_accessible(request)  # type: ignore[misc]

    def is_visible(self, request: Request) -> bool:
        return any(
            self.has_permission(request, accion)  # type: ignore[attr-defined]
            for accion in self._authorization_actions()  # type: ignore[attr-defined]
        )


# ---------------------------------------------------------------------------
# Usuarios (CU-17)
# ---------------------------------------------------------------------------
class VistaUsuarios(_RechazosAuditados, _SoloIdNumerico, ModelView, model=UsuarioAdmin):
    name = "Usuario"
    name_plural = "Usuarios"
    can_create = True
    can_edit = True
    can_view_details = True
    can_delete = False
    can_export = False
    can_import = False
    page_size = 50
    page_size_options = [50]
    column_list = [UsuarioAdmin.id_usuario, UsuarioAdmin.correo, UsuarioAdmin.activo, "roles"]
    column_details_list = [
        UsuarioAdmin.id_usuario,
        UsuarioAdmin.correo,
        UsuarioAdmin.activo,
        UsuarioAdmin.intentos_fallidos,
        UsuarioAdmin.bloqueado_hasta,
        UsuarioAdmin.debe_cambiar_contrasena,
        "roles",
    ]
    column_sortable_list = [UsuarioAdmin.id_usuario, UsuarioAdmin.correo]
    column_default_sort = [(UsuarioAdmin.id_usuario, False)]
    form = FormularioUsuario
    form_columns = [UsuarioAdmin.correo, "roles"]
    list_template = "panel/usuarios_lista.html"
    details_template = "panel/usuarios_detalle.html"
    create_template = "panel/usuarios_crear.html"
    edit_template = "panel/usuarios_editar.html"

    async def get_form_data_for_edit(self, obj: Any) -> dict[str, Any]:
        return {"correo": obj.correo, "roles": [r.rol for r in obj.roles]}

    async def check_can_create(self, request: Request) -> bool:
        permitido = await super().check_can_create(request)
        if not permitido and request.method == "POST":
            await negar_post(request, "crear", "usuario_admin", "-")
        return permitido

    async def check_can_edit(self, request: Request, model: Any) -> bool:
        permitido = await super().check_can_edit(request, model)
        if not permitido and request.method == "POST":
            pk = request.path_params.get("pk", "")
            await negar_post(request, "editar", "usuario_admin", pk if id_valido(pk) else "-")
        return permitido

    async def insert_model(self, request: Request, data: dict[str, Any]) -> Any:
        actor = _usuario(request).id_usuario
        creado = await ejecutar_para_formulario(
            crear_usuario, actor, data.get("correo") or "", data.get("roles") or [], argon2=True
        )
        # La contrasena temporal se muestra una sola vez, en esta respuesta (no-store).
        request.state._sqladmin_after_change_response = await self.templates.TemplateResponse(
            request,
            "panel/contrasena_temporal.html",
            {"temporal": creado.temporal, "id_usuario": creado.id_usuario, "nuevo": True},
        )
        return UsuarioAdmin(id_usuario=creado.id_usuario)

    async def update_model(self, request: Request, pk: str, data: dict[str, Any]) -> Any:
        actor = _usuario(request).id_usuario
        return await ejecutar_para_formulario(
            editar_usuario, actor, int(pk), data.get("correo") or "", data.get("roles") or []
        )

    async def _exigir_edicion(self, request: Request, accion: str) -> str:
        """pk valido de la ruta, si el rol puede editar; si no, 403 auditado como rechazado."""
        pk = request.path_params["pk"]
        if not self.has_permission(request, Action.EDIT):
            await negar_post(request, accion, "usuario_admin", pk if id_valido(pk) else "-")
        if not id_valido(pk):
            raise HTTPException(status_code=404)
        return pk

    async def _accion(
        self, request: Request, funcion: Callable[..., Any], accion: str, cerrar_sesiones: bool
    ) -> Response:
        pk = await self._exigir_edicion(request, accion)
        try:
            await ejecutar(funcion, _usuario(request).id_usuario, int(pk))
        except ErrorUsuarios as error:
            return await self._detalle(request, error.mensaje, error.codigo)
        if cerrar_sesiones:
            _contexto(request).registro.revocar_usuario(int(pk))
        return RedirectResponse(
            request.url_for("admin:details", identity=self.identity, pk=pk), status_code=303
        )

    async def _detalle(self, request: Request, error: str, codigo: int) -> Response:
        modelo = await self.get_object_for_details(request)
        if modelo is None:
            raise HTTPException(status_code=404)
        return await self.templates.TemplateResponse(
            request,
            self.details_template,
            {"model_view": self, "model": modelo, "error": error},
            status_code=codigo,
        )

    @expose("/desactivar/{pk}", methods=["POST"])
    async def desactivar(self, request: Request) -> Response:
        return await self._accion(request, desactivar_usuario, "desactivar", cerrar_sesiones=True)

    @expose("/reactivar/{pk}", methods=["POST"])
    async def reactivar(self, request: Request) -> Response:
        return await self._accion(request, reactivar_usuario, "reactivar", cerrar_sesiones=False)

    @expose("/desbloquear/{pk}", methods=["POST"])
    async def desbloquear(self, request: Request) -> Response:
        return await self._accion(
            request, desbloquear_usuario, "desbloquear", cerrar_sesiones=False
        )

    @expose("/restablecer/{pk}", methods=["POST"])
    async def restablecer(self, request: Request) -> Response:
        pk = await self._exigir_edicion(request, "restablecer_contrasena")
        try:
            temporal = await ejecutar(
                restablecer_usuario, _usuario(request).id_usuario, int(pk), argon2=True
            )
        except ErrorUsuarios as error:
            return await self._detalle(request, error.mensaje, error.codigo)
        # Todas las sesiones abiertas de ese usuario se cierran (decision P5).
        _contexto(request).registro.revocar_usuario(int(pk))
        return await self.templates.TemplateResponse(
            request,
            "panel/contrasena_temporal.html",
            {"temporal": temporal, "id_usuario": int(pk), "nuevo": False},
        )


# ---------------------------------------------------------------------------
# Auditoria (solo lectura)
# ---------------------------------------------------------------------------
class VistaAuditoria(_SoloIdNumerico, ModelView, model=RegistroAuditoria):
    name = "Auditoría"
    name_plural = "Auditoría"
    can_create = False
    can_edit = False
    can_view_details = True
    can_delete = False
    can_export = False
    can_import = False
    page_size = 50
    page_size_options = [50]
    column_list = [
        RegistroAuditoria.id_registro,
        RegistroAuditoria.ocurrido_en,
        "usuario",
        RegistroAuditoria.accion,
        RegistroAuditoria.entidad,
        RegistroAuditoria.id_entidad,
        RegistroAuditoria.resultado,
    ]
    column_details_list = column_list
    column_sortable_list = [RegistroAuditoria.ocurrido_en, RegistroAuditoria.id_registro]
    column_default_sort = [(RegistroAuditoria.id_registro, True)]
    list_template = "panel/auditoria_lista.html"
    details_template = "panel/auditoria_detalle.html"


# La metaclase de SQLAdmin fija identity desde el nombre del modelo («usuario-admin»): se
# reemplaza despues de crear la clase para que las rutas sean /admin/usuarios y /admin/auditoria.
VistaUsuarios.identity = autorizacion.USUARIOS
VistaAuditoria.identity = autorizacion.AUDITORIA


# ---------------------------------------------------------------------------
# Roles (solo lectura, generada de la matriz)
# ---------------------------------------------------------------------------
class VistaRoles(BaseView):
    name = "Roles"

    @expose("/roles", methods=["GET"], identity=autorizacion.ROLES)
    async def roles(self, request: Request) -> Response:
        return await self.templates.TemplateResponse(
            request, "panel/roles.html", {"filas": autorizacion.tabla_de_roles()}
        )


# ---------------------------------------------------------------------------
# Cambiar mi contrasena (todo usuario con sesion; obligatoria con contrasena temporal)
# ---------------------------------------------------------------------------
class VistaMiContrasena(BaseView):
    name = "Cambiar mi contraseña"

    async def _pagina(
        self, request: Request, error: str | None = None, codigo: int = 200, hecho: bool = False
    ) -> Response:
        # Sin usuario (sesion recien cerrada por el quinto fallo) la pagina sale sin menu ni aviso.
        usuario = _usuario(request)
        return await self.templates.TemplateResponse(
            request,
            "panel/mi_contrasena.html",
            {
                "error": error,
                "hecho": hecho,
                "obligatorio": usuario is not None and usuario.debe_cambiar_contrasena,
            },
            status_code=codigo,
        )

    @expose("/mi-contrasena", methods=["GET", "POST"], identity=autorizacion.MI_CONTRASENA)
    async def mi_contrasena(self, request: Request) -> Response:
        if request.method == "GET":
            return await self._pagina(request)
        formulario = await request.form()

        def campo(nombre: str) -> str:
            valor = formulario.get(nombre)
            return valor if isinstance(valor, str) else ""

        usuario = _usuario(request)
        try:
            huella = await ejecutar(
                cambiar_contrasena_propia,
                usuario.id_usuario,
                campo("actual"),
                campo("nueva"),
                campo("confirmacion"),
                argon2=True,
            )
        except ErrorBloqueoPorFallos as error:
            # Quinto fallo de la contrasena actual: cuenta bloqueada 15 minutos y se cierran TODAS
            # sus sesiones, tambien esta (mismo mensaje generico que cualquier fallo). La pagina se
            # dibuja ya sin usuario: sin el menu de sus roles ni «Cerrar sesion».
            _contexto(request).registro.revocar_usuario(usuario.id_usuario)
            request.state.usuario_panel = None
            respuesta = await self._pagina(request, error.mensaje, error.codigo)
            borrar_cookie(respuesta)
            return respuesta
        except ErrorUsuarios as error:
            return await self._pagina(request, error.mensaje, error.codigo)
        contexto = _contexto(request)
        # Se rota el sid de esta sesion y se cierran las demas del mismo usuario (P5).
        nuevo_sid = contexto.registro.rotar(usuario.sid, huella)
        contexto.registro.revocar_usuario(usuario.id_usuario, excepto=nuevo_sid)
        # La pagina de respuesta ya muestra el menu completo de sus roles.
        request.state.usuario_panel = replace(
            usuario,
            debe_cambiar_contrasena=False,
            permisos=autorizacion.permisos(usuario.roles, False),
            sid=nuevo_sid or "",
        )
        respuesta = await self._pagina(request, hecho=True)
        if nuevo_sid:
            poner_cookie(respuesta, contexto.firma.firmar(nuevo_sid))
        return respuesta
