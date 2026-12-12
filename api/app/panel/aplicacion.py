"""Monta el panel SQLAdmin en /admin (etapa 6: partes 6a, HU15, CU-13, CU-17; 6b, HU16, CU-14;
6c, HU17, CU-15; 6d, HU18, CU-16; y 6g, HU20, CU-12).

- Sin SECRETO_PANEL valido (32 caracteres o mas) no se monta: /admin responde 404, el registro
  deja una advertencia SIN valores y la API sigue funcionando (decision P1).
- Rutas propias de ingreso y salida (reemplazan las de SQLAdmin): la salida es POST (con la
  verificacion de Origin). Se quitan las rutas de SQLAdmin que el panel no usa (borrar, exportar,
  importar, busqueda ajax y archivos): no responden (404). La exportacion de indicadores (6d) es
  una ruta propia, «view-indicadores_csv»: si se llamara «export», se quitaria aqui. El inventario
  completo esta probado en pruebas/test_panel_rutas.py.
- Los registros de SQLAdmin pasan por un filtro que quita la traza y el texto de la excepcion.
"""

import logging
from dataclasses import dataclass
from pathlib import Path

from fastapi import FastAPI
from sqladmin import Admin
from sqlalchemy.orm import sessionmaker
from starlette.middleware import Middleware
from starlette.requests import Request
from starlette.responses import RedirectResponse, Response
from starlette.routing import BaseRoute, Route

from app.bd import fabrica_sesiones, obtener_motor
from app.config import Configuracion
from app.panel import acceso, formato, hilos
from app.panel.autenticacion import AutenticacionPanel
from app.panel.autorizacion import ETIQUETAS_ROL, AutorizacionPanel
from app.panel.middlewares import (
    CabecerasPanel,
    ErroresPanel,
    OrigenPanel,
    ProtocoloDesdeProxy,
    SinErrorEnConsulta,
)
from app.panel.sesiones import FirmaCookie, RegistroSesiones, borrar_cookie, poner_cookie
from app.panel.vistas import (
    VistaAuditoria,
    VistaMiContrasena,
    VistaRoles,
    VistaUsuarios,
    bloqueo_vigente,
    puede_desbloquearse,
)
from app.panel.vistas_configuracion import VistaConfiguracion
from app.panel.vistas_contenido import VistaContenido
from app.panel.vistas_indicadores import VistaIndicadores

registro = logging.getLogger("pasaporte.panel")

RUTA_PLANTILLAS = Path(__file__).resolve().parent / "plantillas"
RUTA_ESTATICOS = Path(__file__).resolve().parent / "estaticos"
TITULO = "Panel del Pasaporte Digital · Centro de Visitantes Angostura"
# Rutas de SQLAdmin que el panel no ofrece (ademas de reemplazar login y logout).
RUTAS_QUITADAS = frozenset(
    {
        "delete",
        "export",
        "import",
        "ajax_lookup",
        "file_download",
        "file_preview",
        "login",
        "logout",
    }
)
AVISO_SIN_SECRETO = (
    "SECRETO_PANEL no esta definido o tiene menos de 32 caracteres: el panel /admin queda "
    "desactivado (responde 404). La API sigue funcionando."
)


@dataclass(frozen=True)
class ContextoPanel:
    registro: RegistroSesiones
    firma: FirmaCookie
    admin: Admin


class FiltroSinTrazas(logging.Filter):
    """SQLAdmin registra las excepciones de los formularios con su traza: se deja solo el tipo."""

    def filter(self, record: logging.LogRecord) -> bool:
        if record.exc_info:
            tipo = record.exc_info[0].__name__ if record.exc_info[0] else "Error"
            record.msg = "Error controlado en el panel: %s"
            record.args = (tipo,)
            record.exc_info = None
            record.exc_text = None
            record.stack_info = None
        return True


def _filtrar_registros_de_sqladmin() -> None:
    filtro = FiltroSinTrazas()
    for nombre in ("sqladmin", "sqladmin.application", "sqladmin.audit", "sqladmin.models"):
        destino = logging.getLogger(nombre)
        if not any(isinstance(f, FiltroSinTrazas) for f in destino.filters):
            destino.addFilter(filtro)


def _acceder(correo: object, contrasena: object) -> acceso.Acceso | None:
    with fabrica_sesiones()() as bd:
        return acceso.acceder(bd, correo, contrasena)


async def ingresar(request: Request) -> Response:
    contexto: ContextoPanel = request.app.state.panel
    plantillas = contexto.admin.templates
    if request.method == "GET":
        return await plantillas.TemplateResponse(request, "sqladmin/login.html", {})
    formulario = await request.form()
    # Argon2id en el grupo de hilos propio del panel (app/panel/hilos.py), no en el de /api/v1.
    resultado = await hilos.en_hilo_argon2(
        _acceder, formulario.get("correo"), formulario.get("contrasena")
    )
    if resultado is None:
        # Mismo mensaje en todos los casos; lo tecleado no se devuelve en la pagina.
        return await plantillas.TemplateResponse(
            request, "sqladmin/login.html", {"error": acceso.MENSAJE_GENERICO}, status_code=400
        )
    # Sid nuevo en cada ingreso: un sid anterior (propio o plantado) deja de valer.
    anterior = contexto.firma.sid_de(request)
    if anterior:
        contexto.registro.revocar(anterior)
    sid = contexto.registro.crear(resultado.id_usuario, resultado.huella)
    respuesta = RedirectResponse(request.url_for("admin:index"), status_code=303)
    poner_cookie(respuesta, contexto.firma.firmar(sid))
    return respuesta


async def salir(request: Request) -> Response:
    contexto: ContextoPanel = request.app.state.panel
    sid = contexto.firma.sid_de(request)
    if sid:
        contexto.registro.revocar(sid)
    respuesta = RedirectResponse(request.url_for("admin:login"), status_code=303)
    borrar_cookie(respuesta)
    return respuesta


def _rutas(admin: Admin) -> list[BaseRoute]:
    conservadas = [
        r for r in admin.admin.router.routes if getattr(r, "name", None) not in RUTAS_QUITADAS
    ]
    return [
        *conservadas,
        Route("/login", endpoint=ingresar, methods=["GET", "POST"], name="login"),
        Route("/logout", endpoint=salir, methods=["POST"], name="logout"),
    ]


def montar_panel(app: FastAPI, configuracion: Configuracion) -> ContextoPanel | None:
    if configuracion.secreto_panel is None:
        registro.warning(AVISO_SIN_SECRETO)
        return None
    _filtrar_registros_de_sqladmin()
    registro_sesiones = RegistroSesiones()
    firma = FirmaCookie(configuracion.secreto_panel)
    admin = Admin(
        app,
        # Fabrica propia: SQLAdmin le cambia autoflush, y la API no debe verse afectada.
        session_maker=sessionmaker(bind=obtener_motor(), expire_on_commit=False),
        base_url="/admin",
        title=TITULO,
        templates_dir=str(RUTA_PLANTILLAS),
        middlewares=[
            Middleware(CabecerasPanel),
            Middleware(ErroresPanel),
            Middleware(ProtocoloDesdeProxy, nombre_proxy=configuracion.proxy_confiable),
            Middleware(OrigenPanel, origen=configuracion.origen_panel),
            Middleware(SinErrorEnConsulta),
        ],
        authentication_backend=AutenticacionPanel(registro_sesiones, firma),
        authorization_backend=AutorizacionPanel(),
        static_files_kwargs={"directory": str(RUTA_ESTATICOS)},
    )
    admin.templates.env.globals.update(
        bloqueo_vigente=bloqueo_vigente,
        puede_desbloquearse=puede_desbloquearse,
        etiquetas_rol=ETIQUETAS_ROL,
    )
    formato.registrar_filtros(admin.templates.env.filters)
    for vista in (
        VistaContenido,
        VistaIndicadores,
        VistaUsuarios,
        VistaRoles,
        VistaAuditoria,
        VistaConfiguracion,
        VistaMiContrasena,
    ):
        # SQLAdmin guarda la referencia al Admin en la CLASE de la vista: una subclase por
        # montaje evita que un segundo crear_app() (en las pruebas) le cambie el panel al primero.
        admin.add_view(type(vista.__name__, (vista,), {}))
    admin.admin.router.routes = _rutas(admin)
    contexto = ContextoPanel(registro_sesiones, firma, admin)
    admin.admin.state.panel = contexto
    return contexto
