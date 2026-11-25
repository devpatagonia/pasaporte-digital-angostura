"""Vista «Indicadores» del panel (HU18, CU-16; parte 6d). Servicio: app/servicio_indicadores.py.

- GET /admin/indicadores: formulario (desde, hasta y estacion) y resultados. Solo el rol
  encargado (accion LIST de la matriz). Cada consulta se audita como «consultar» en la misma
  transaccion que la lectura. GET sin permiso: 403 sin auditar (decision de la 6b). HEAD no
  consulta (no audita ni calcula).
- POST /admin/indicadores/csv: el mismo resultado ya suprimido como CSV. Solo el encargado (accion
  propia EXPORTAR); se audita «exportar». Un POST sin permiso responde 403 y queda auditado como
  «rechazado» (negar_post). La ruta se llama «view-indicadores_csv» y no «export»: RUTAS_QUITADAS
  (app/panel/aplicacion.py) borra las rutas de SQLAdmin con ese nombre.
- Un periodo o una estacion invalidos dan 422 sin auditar; Origin invalido o sin sesion, como en
  todo el panel (403 antes de la vista o al ingreso).
- Si la auditoria falla, no se muestra la pagina ni se entrega el CSV (la excepcion llega a
  ErroresPanel: pagina 500 sin traza).
"""

from typing import Any

from sqladmin import BaseView, expose
from sqladmin.authorization import Action
from starlette.datastructures import FormData, QueryParams
from starlette.exceptions import HTTPException
from starlette.requests import Request
from starlette.responses import Response

from app import reloj
from app.panel import autorizacion
from app.panel.vistas import _RechazosAuditados, ejecutar, negar_post
from app.servicio_indicadores import (
    ACCION_EXPORTAR,
    AVISO_PROVISIONAL,
    ENTIDAD,
    KPI_01,
    KPI_04,
    KPI_05,
    UMBRAL_GRUPO,
    ErrorIndicadores,
    Periodo,
    Publicable,
    consultar,
    formato_porcentaje,
    generar_csv,
    id_entidad,
    leer_estacion,
    leer_periodo,
    nombre_csv,
)

IDENTIDAD_CSV = "indicadores_csv"


def _campos(datos: QueryParams | FormData) -> tuple[object, object, object]:
    return datos.get("desde"), datos.get("hasta"), datos.get("estacion")


def _leer(datos: QueryParams | FormData) -> tuple[Periodo, str | None]:
    desde, hasta, estacion = _campos(datos)
    return leer_periodo(desde, hasta, reloj.ahora()), leer_estacion(estacion)


def _id_rechazo(datos: QueryParams | FormData) -> str:
    """id_entidad de un rechazo: el periodo y la estacion si son validos; si no, «-».

    Nunca se guarda lo tecleado: solo valores que ya pasaron la validacion.
    """
    try:
        periodo, estacion = _leer(datos)
    except ErrorIndicadores:
        return "-"
    return id_entidad(periodo, estacion)


class VistaIndicadores(_RechazosAuditados, BaseView):
    name = "Indicadores"
    identity = autorizacion.INDICADORES

    def has_permission(self, request: Request, action: str, obj: Any | None = None) -> bool:
        # SQLAdmin cambia `identity` por cada ruta de un BaseView: las dos rutas preguntan por la
        # misma vista de la matriz.
        return self._authorization_backend().has_permission(
            request, autorizacion.INDICADORES, action, obj
        )

    async def _pagina(
        self,
        request: Request,
        resultado: Publicable | None = None,
        error: str | None = None,
        codigo: int = 200,
    ) -> Response:
        return await self.templates.TemplateResponse(
            request,
            "panel/indicadores.html",
            {
                "resultado": resultado,
                "error": error,
                "kpi01": KPI_01,
                "kpi04": KPI_04,
                "kpi05": KPI_05,
                "umbral": UMBRAL_GRUPO,
                "aviso_provisional": AVISO_PROVISIONAL,
                "porcentaje": formato_porcentaje,
            },
            status_code=codigo,
        )

    @expose("/indicadores", methods=["GET"], identity=autorizacion.INDICADORES)
    async def indicadores(self, request: Request) -> Response:
        if not self.has_permission(request, Action.LIST):
            raise HTTPException(status_code=403)  # navegacion negada: no se audita
        if request.method == "HEAD":
            return Response(status_code=200)
        try:
            periodo, estacion = _leer(request.query_params)
            resultado = await ejecutar(
                consultar, request.state.usuario_panel.id_usuario, periodo, estacion
            )
        except ErrorIndicadores as error:
            return await self._pagina(request, error=error.mensaje, codigo=error.codigo)
        return await self._pagina(request, resultado)

    @expose("/indicadores/csv", methods=["POST"], identity=IDENTIDAD_CSV)
    async def indicadores_csv(self, request: Request) -> Response:
        formulario = await request.form()
        if not self.has_permission(request, autorizacion.EXPORTAR):
            await negar_post(request, ACCION_EXPORTAR, ENTIDAD, _id_rechazo(formulario))
        try:
            periodo, estacion = _leer(formulario)
            resultado = await ejecutar(
                consultar,
                request.state.usuario_panel.id_usuario,
                periodo,
                estacion,
                ACCION_EXPORTAR,
            )
        except ErrorIndicadores as error:
            if error.codigo == 403:  # el rol se quito entre la peticion y la transaccion
                await negar_post(request, ACCION_EXPORTAR, ENTIDAD, _id_rechazo(formulario))
            return await self._pagina(request, error=error.mensaje, codigo=error.codigo)
        return Response(
            generar_csv(resultado),
            media_type="text/csv; charset=utf-8",
            headers={
                "Content-Disposition": (
                    f'attachment; filename="{nombre_csv(periodo, reloj.ahora())}"'
                )
            },
        )
