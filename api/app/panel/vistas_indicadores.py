"""Vista «Indicadores» del panel (HU18, CU-16; parte 6d). Servicio: app/servicio_indicadores.py.

- GET /admin/vista-general: actividad del mes y del anterior, participación y avisos de operación.
- POST /admin/vista-general/csv: exporta la misma información con una auditoría de exportación.
- GET /admin/indicadores: formulario (mes y estacion) y resultados de UN mes. Solo el rol
  encargado (accion LIST de la matriz). Cada consulta se audita como «consultar» en la misma
  transaccion que la lectura. GET sin permiso: 403 sin auditar (decision de la 6b). HEAD no
  consulta (no audita ni calcula).
- POST /admin/indicadores/csv: el mismo resultado ya suprimido como CSV. Solo el encargado (accion
  propia EXPORTAR); se audita «exportar». Un POST sin permiso responde 403 y queda auditado como
  «rechazado» (negar_post). La ruta se llama «view-indicadores_csv» y no «export»: RUTAS_QUITADAS
  (app/panel/aplicacion.py) borra las rutas de SQLAdmin con ese nombre.
- Un mes o una estacion invalidos dan 422 sin auditar, y tambien los campos «desde» o «hasta» de la
  antigua consulta por rango (no se ignoran en silencio); Origin invalido o sin sesion, como en
  todo el panel (403 antes de la vista o al ingreso).
- Si la auditoria falla, no se muestra la pagina ni se entrega el CSV (la excepcion llega a
  ErroresPanel: pagina 500 sin traza).
- El formulario de consulta conserva el mes y la estación tras un error del servicio (422, 403
  por cambio de rol o 503). El formulario de exportación los conserva tras un 422 o un 503.
  Jinja escapa el mes, acotado a LARGO_CONSERVADO caracteres imprimibles, y la estación se
  conserva si tiene la forma EST-NN. Los rechazos auditados usan los datos ya validados.
- Tablero (Fase 4b, P1): la pagina pide consultar(con_tablero=True), que agrega el embudo y las
  insignias en la misma transaccion (y la misma unica auditoria «consultar»). Las tarjetas y los
  graficos SVG salen del resultado ya suprimido (app/panel/tablero.py). El CSV no los usa.
"""

import csv
import io
from functools import partial
from typing import Any

from sqladmin import BaseView, expose
from sqladmin.authorization import Action
from starlette.datastructures import FormData, QueryParams
from starlette.exceptions import HTTPException
from starlette.requests import Request
from starlette.responses import Response

from app import reloj
from app.panel import autorizacion, tablero
from app.panel.formato import ZONA_CHILE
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
    celda_segura,
    consultar,
    formato_porcentaje,
    generar_csv,
    id_entidad,
    leer_estacion,
    leer_periodo,
    nombre_csv,
    rechazar_rango,
)
from app.servicio_vista_general import ENTIDAD as ENTIDAD_GENERAL
from app.servicio_vista_general import Tasa, VistaGeneral, consultar_vista_general

IDENTIDAD_CSV = "indicadores_csv"
LARGO_CONSERVADO = 20


def _periodo(datos: QueryParams | FormData) -> Periodo:
    rechazar_rango(datos)
    return leer_periodo(datos.get("mes"), reloj.ahora())


def _leer(datos: QueryParams | FormData) -> tuple[Periodo, str | None]:
    return _periodo(datos), leer_estacion(datos.get("estacion"))


def _escrito(datos: QueryParams | FormData) -> dict[str, str]:
    """Lo escrito en el formulario, para volver a mostrarlo tras un error (M8)."""
    mes = datos.get("mes")
    texto = mes if isinstance(mes, str) else ""
    texto = "".join(c for c in texto[:LARGO_CONSERVADO] if c.isprintable())
    try:
        estacion = leer_estacion(datos.get("estacion"))
    except ErrorIndicadores:
        estacion = None
    return {"mes": texto, "estacion": estacion or ""}


def _id_rechazo(datos: QueryParams | FormData) -> str:
    """id_entidad de un rechazo: el periodo y la estacion si son validos; si no, «-».

    Nunca se guarda lo tecleado: solo valores que ya pasaron la validacion.
    """
    try:
        periodo, estacion = _leer(datos)
    except ErrorIndicadores:
        return "-"
    return id_entidad(periodo, estacion)


def _valor_tasa(tasa: Tasa) -> str:
    # La unidad va en su propia columna para que Excel lea el porcentaje como número.
    if tasa.porcentaje is None:
        return tasa.texto
    return formato_porcentaje(tasa.porcentaje)


def _csv_general(vista: VistaGeneral) -> bytes:
    """Solo valores publicables del servicio, con el formato regional de Indicadores."""
    salida = io.StringIO(newline="")
    escritor = csv.writer(salida, delimiter=";", lineterminator="\r\n")

    def fila(seccion: str, indicador: str, mes: str, valor: str, unidad: str) -> None:
        escritor.writerow(celda_segura(c) for c in (seccion, indicador, mes, valor, unidad))

    fila("Sección", "Indicador", "Mes", "Valor", "Unidad")
    mes = vista.periodo.texto()
    if vista.periodo.provisional:
        fila("Aviso", AVISO_PROVISIONAL, mes, "", "")
    for actividad in (vista.actividad, vista.anterior):
        periodo = actividad.periodo.texto()
        fila("Actividad", "Sesiones", periodo, actividad.sesiones.texto, "Sesiones")
        fila(
            "Actividad",
            "Pasaportes completados",
            periodo,
            actividad.pasaportes_completados.texto,
            "Pasaportes",
        )
        fila(
            "Actividad",
            "Tasa de finalización",
            periodo,
            _valor_tasa(actividad.tasa_completados),
            "%",
        )
        fila("Actividad", "Sellos", periodo, actividad.sellos.texto, "Sellos")
        fila(
            "Actividad",
            "Desafíos respondidos",
            periodo,
            actividad.desafios_respondidos.texto,
            "Desafíos",
        )
        fila(
            "Actividad",
            "Acierto en el primer intento",
            periodo,
            _valor_tasa(actividad.acierto_primer_intento),
            "%",
        )

    for nombre, cifra, unidad in (
        ("Especies descubiertas", vista.especies_descubiertas, "Descubrimientos"),
        ("Especies distintas", vista.especies_distintas, "Especies"),
        ("Insignias otorgadas", vista.insignias_otorgadas, "Insignias"),
        ("Sesiones con insignia", vista.sesiones_con_insignia, "Sesiones"),
        ("Avatares creados", vista.avatares_creados, "Avatares"),
        ("Avatares con respaldo", vista.avatares_con_respaldo, "Avatares"),
    ):
        fila("Participación", nombre, mes, cifra.texto, unidad)

    fila("Operación", "Eventos rechazados", mes, vista.rechazos_total.texto, "Eventos")
    for motivo in vista.rechazos:
        if motivo.eventos.valor != 0:
            fila("Operación", motivo.etiqueta, mes, motivo.eventos.texto, "Eventos")

    # El estado del contenido es actual, incluso al consultar un mes histórico.
    publicada = vista.numero_publicada
    fila(
        "Contenido actual",
        "Versión publicada",
        "",
        str(publicada) if publicada is not None else "Sin publicar",
        "",
    )
    if vista.hay_borrador:
        fila("Contenido actual", "Versión en borrador", "", str(vista.numero_borrador), "")
    return salida.getvalue().encode("utf-8-sig")


class VistaIndicadores(_RechazosAuditados, BaseView):
    name = "Indicadores"
    identity = autorizacion.INDICADORES

    def has_permission(self, request: Request, action: str, obj: Any | None = None) -> bool:
        # SQLAdmin cambia `identity` por cada ruta de un BaseView: todas preguntan por la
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
        escrito: dict[str, str] | None = None,
    ) -> Response:
        return await self.templates.TemplateResponse(
            request,
            "panel/indicadores.html",
            {
                "resultado": resultado,
                "error": error,
                "escrito": escrito or {"mes": "", "estacion": ""},
                "kpi01": KPI_01,
                "kpi04": KPI_04,
                "kpi05": KPI_05,
                "umbral": UMBRAL_GRUPO,
                "aviso_provisional": AVISO_PROVISIONAL,
                "porcentaje": formato_porcentaje,
                # Tablero (Fase 4b, P1): solo presentacion del resultado ya suprimido.
                "tarjetas": tablero.tarjetas(resultado) if resultado else (),
                "graficos": tablero.graficos(resultado) if resultado else (),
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
                partial(consultar, con_tablero=True),
                request.state.usuario_panel.id_usuario,
                periodo,
                estacion,
            )
        except ErrorIndicadores as error:
            return await self._pagina(
                request,
                error=error.mensaje,
                codigo=error.codigo,
                escrito=_escrito(request.query_params),
            )
        return await self._pagina(request, resultado)

    @expose("/vista-general", methods=["GET"], identity="vista-general")
    async def vista_general(self, request: Request) -> Response:
        if not self.has_permission(request, Action.LIST):
            raise HTTPException(status_code=403)
        if request.method == "HEAD":
            return Response(status_code=200)

        try:
            periodo = _periodo(request.query_params)
            vista = await ejecutar(
                consultar_vista_general, request.state.usuario_panel.id_usuario, periodo
            )
        except ErrorIndicadores as error:
            return await self._error_general(request, error, request.query_params)
        return await self.templates.TemplateResponse(
            request,
            "panel/vista_general.html",
            {
                "vista": vista,
                "mes": periodo.texto(),
                "aviso_provisional": AVISO_PROVISIONAL,
                "puede_exportar": self.has_permission(request, autorizacion.EXPORTAR),
            },
        )

    async def _error_general(
        self, request: Request, error: ErrorIndicadores, datos: QueryParams | FormData
    ) -> Response:
        return await self.templates.TemplateResponse(
            request,
            "panel/vista_general.html",
            {"vista": None, "error": error.mensaje, "mes": _escrito(datos)["mes"]},
            status_code=error.codigo,
        )

    @expose("/vista-general/csv", methods=["POST"], identity="vista-general_csv")
    async def vista_general_csv(self, request: Request) -> Response:
        formulario = await request.form()
        permitido = self.has_permission(request, autorizacion.EXPORTAR)
        try:
            periodo = _periodo(formulario)
        except ErrorIndicadores as error:
            if not permitido:
                await negar_post(request, ACCION_EXPORTAR, ENTIDAD_GENERAL, "-")
            return await self._error_general(request, error, formulario)

        if not permitido:
            await negar_post(request, ACCION_EXPORTAR, ENTIDAD_GENERAL, periodo.texto())
        try:
            vista = await ejecutar(
                consultar_vista_general,
                request.state.usuario_panel.id_usuario,
                periodo,
                ACCION_EXPORTAR,
            )
        except ErrorIndicadores as error:
            if error.codigo == 403:
                await negar_post(request, ACCION_EXPORTAR, ENTIDAD_GENERAL, periodo.texto())
            return await self._error_general(request, error, formulario)

        marca = reloj.ahora().astimezone(ZONA_CHILE).strftime("%Y%m%d-%H%M")
        nombre = f"vista_general_{periodo.texto()}_{marca}.csv"
        return Response(
            _csv_general(vista),
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="{nombre}"'},
        )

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
            return await self._pagina(
                request, error=error.mensaje, codigo=error.codigo, escrito=_escrito(formulario)
            )
        return Response(
            generar_csv(resultado),
            media_type="text/csv; charset=utf-8",
            headers={
                "Content-Disposition": (
                    f'attachment; filename="{nombre_csv(periodo, reloj.ahora())}"'
                )
            },
        )
