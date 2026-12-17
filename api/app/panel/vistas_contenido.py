"""Vista «Contenido» del panel (HU16, CU-14, parte 6b): versiones y borrador.

Una ModelView sobre version_recorrido con identity «contenido»: lista y detalle de SQLAdmin (solo
lectura) y rutas propias para el borrador (formularios propios, no las vistas CRUD genericas):

  POST       /contenido/borrador/crear
  GET, POST  /contenido/borrador/descartar/{pk}
  GET, POST  /contenido/borrador/publicar/{pk}      (parte 6c: revisar y publicar)
  POST       /contenido/borrador/devolver/{pk}      (parte 6c: devolver con observaciones)
  GET, POST  /contenido/estacion/nueva/{pk}       /contenido/estacion/editar/{pk}/{codigo}
  GET, POST  /contenido/estacion/eliminar/{pk}/{codigo}
  (lo mismo con especie e insignia)
  GET        /contenido/qr                          (Fase 4b, P3: PDF con los QR de la vigente)

Las rutas create y edit de SQLAdmin responden 403 a todos (can_create y can_edit en False).

- Permisos (app/panel/autorizacion.py): editor LIST, DETAILS, CREATE, EDIT y DELETE; publicador
  LIST, DETAILS y PUBLICAR. Un POST con sesion llega siempre al handler (_RechazosAuditados): si el
  rol no puede, se audita «rechazado» y responde 403. Un GET negado responde 403 sin auditar.
- Publicar (parte 6c, app/servicio_publicacion.py): la pagina de revision muestra todo el
  contenido, su completitud, la antiguedad del borrador y el formulario con la huella de lo que se
  muestra. Las negativas del servicio (P11, historial, huella, completitud, R4, tope, bloqueos) se
  muestran en la misma pagina con el contenido actual y su codigo (403 o 409).
- Cada cambio va al servicio (app/servicio_contenido.py) en un hilo: valida y audita en la misma
  transaccion. Los errores de campo se muestran junto al campo (422); los rechazos (409) con el
  mensaje del servicio; lo que ya no existe da 404. Nunca se muestra str(error) ni texto de la base.
- Confirmaciones (eliminar, descartar) por una pagina GET y un POST, nunca confirm() de JavaScript.
  Las paginas no tienen scripts ni estilos en linea (CSP del panel).
- Huella de formulario: el formulario lleva oculta la huella del agregado que se abrio; si otro
  editor lo cambio, el guardado responde 409 y se muestran los datos actuales.
"""

import logging
import re
from collections.abc import Callable, Mapping
from typing import Any

from sqladmin import ModelView, expose
from sqladmin.authorization import Action
from sqlalchemy import ColumnElement, Select, or_, select, union
from starlette.datastructures import UploadFile
from starlette.exceptions import HTTPException
from starlette.requests import Request
from starlette.responses import RedirectResponse, Response

from app import contrasenas
from app.contenido import (
    ContenidoVersion,
    EspecieLeida,
    EstacionLeida,
    InsigniaLeida,
    huella_especie,
    huella_estacion,
    huella_insignia,
    huella_version,
    leer_version,
)
from app.contenido_campos import (
    ETIQUETAS_TIPO_REGLA,
    GRUPOS,
    MAXIMO_OPCIONES,
    TIPOS_REGLA,
    ErroresCampo,
    leer_codigo,
    leer_especie,
    leer_estacion,
    leer_insignia,
    leer_observacion,
)
from app.contenido_completitud import revisar
from app.imagenes import (
    PATRON_SHA256,
    TAMANO_MAXIMO_ENTRADA,
    ErrorImagen,
    ImagenSaneada,
    validar_y_sanear,
)
from app.modelos import Especie, Estacion, VersionRecorrido
from app.panel import autorizacion, hilos
from app.panel.vistas import (
    MENSAJE_INTERNO,
    _RechazosAuditados,
    _SoloIdNumerico,
    ejecutar,
    ejecutar_sin_sesion,
    id_valido,
    negar_post,
)
from app.servicio_contenido import (
    MENSAJE_NO_ES_BORRADOR as NO_ES_BORRADOR,
)
from app.servicio_contenido import (
    MENSAJE_SOLO_BORRADOR_SE_DESCARTA as SOLO_BORRADOR_SE_DESCARTA,
)
from app.servicio_contenido import (
    ErrorContenidoPanel,
    borrador_actual,
    crear_borrador,
    crear_especie,
    crear_estacion,
    crear_insignia,
    descartar_borrador,
    editar_especie,
    editar_estacion,
    editar_insignia,
    eliminar_especie,
    eliminar_estacion,
    eliminar_insignia,
    id_entidad,
)
from app.servicio_publicacion import (
    AVISO_DIAS,
    LIMITE_DIAS,
    MENSAJE_SOLO_BORRADOR_SE_PUBLICA,
    EstadoRevision,
    devolver_borrador,
    estado_revision,
    publicar_borrador,
)
from app.servicio_qr import (
    MENSAJE_SIN_VERSION,
    generar_pdf,
    leer_version_vigente,
    nombre_pdf,
)
from app.servicio_versiones import imagen_de_version

registro = logging.getLogger("pasaporte.panel")
# Codigos de la ruta; se comparan con fullmatch (todo el texto, sin salto de linea final).
_CODIGO = {
    "estacion": re.compile(r"EST-[0-9]{2}"),
    "especie": re.compile(r"ESP-[0-9]{2}"),
    "insignia": re.compile(r"INS-[0-9]{2}"),
}
PREFIJO = {"estacion": "EST", "especie": "ESP", "insignia": "INS"}
NOMBRE = {"estacion": "la estación", "especie": "la especie", "insignia": "la insignia"}
PLANTILLA = {
    "estacion": "panel/contenido/estacion.html",
    "especie": "panel/contenido/especie.html",
    "insignia": "panel/contenido/insignia.html",
}
CAMPOS_ESTACION = (
    "codigo",
    "nombre",
    "tema",
    "orden",
    "pos_x",
    "pos_y",
    "autoguiada",
    "texto",
    "fuente",
    "licencia_imagen",
    "origen_imagen",
    "texto_alternativo",
    "quitar_imagen",
    "tiene_desafio",
    "enunciado",
    "retroalimentacion",
    "correcta",
    *(f"opcion_texto_{i}" for i in range(1, MAXIMO_OPCIONES + 1)),
    *(f"opcion_orden_{i}" for i in range(1, MAXIMO_OPCIONES + 1)),
)
CAMPOS_ESPECIE = (
    "codigo",
    "nombre_comun",
    "nombre_cientifico",
    "grupo",
    "estado_conservacion",
    "descripcion",
    "lugar_observacion",
    "licencia_imagen",
    "origen_imagen",
    "texto_alternativo",
    "quitar_imagen",
)
CAMPOS_INSIGNIA = ("codigo", "nombre", "descripcion", "tipo_regla", "umbral")
CAMPOS = {"estacion": CAMPOS_ESTACION, "especie": CAMPOS_ESPECIE, "insignia": CAMPOS_INSIGNIA}


def _seguro(valor: object) -> str:
    """Valor para volver a mostrar en un campo: un texto no codificable (surrogates) se vacia."""
    if not isinstance(valor, str):
        return ""
    return valor if contrasenas.codificable(valor) else ""


async def _leer_formulario(request: Request, tipo: str) -> tuple[dict[str, Any], bytes | None]:
    """Los campos del formulario (los demas se ignoran) y los bytes de archivo_imagen, si subio."""
    formulario = await request.form()
    datos: dict[str, Any] = {campo: formulario.get(campo) for campo in CAMPOS[tipo]}
    datos["huella"] = formulario.get("huella")
    if tipo == "estacion":
        datos["especies"] = formulario.getlist("especies")
    archivo_bytes: bytes | None = None
    if tipo in ("estacion", "especie"):
        archivo = formulario.get("archivo_imagen")
        if isinstance(archivo, UploadFile):
            try:
                crudo = await archivo.read(TAMANO_MAXIMO_ENTRADA + 1)
                if crudo or (archivo.filename or "").strip():
                    archivo_bytes = crudo
            finally:
                await archivo.close()
    return datos, archivo_bytes


def _mostrables(datos: Mapping[str, Any]) -> dict[str, Any]:
    valores: dict[str, Any] = {}
    for campo, valor in datos.items():
        if isinstance(valor, list):
            valores[campo] = [_seguro(v) for v in valor]
        else:
            valores[campo] = _seguro(valor)
    return valores


def _decimal(valor: Any) -> str:
    texto = format(valor, "f")
    return texto.rstrip("0").rstrip(".") if "." in texto else texto


def valores_estacion(e: EstacionLeida) -> dict[str, Any]:
    valores: dict[str, Any] = {
        "codigo": e.codigo,
        "nombre": e.nombre,
        "tema": e.tema,
        "orden": str(e.orden),
        "pos_x": _decimal(e.pos_x),
        "pos_y": _decimal(e.pos_y),
        "autoguiada": "1" if e.autoguiada else "",
        "texto": e.texto,
        "fuente": e.fuente,
        "imagen_sha256": e.imagen_sha256 or "",
        "licencia_imagen": e.licencia_imagen or "",
        "origen_imagen": e.origen_imagen or "",
        "texto_alternativo": e.texto_alternativo or "",
        "quitar_imagen": "",
        "especies": list(e.especies),
        "tiene_desafio": "1" if e.desafio else "",
        "enunciado": e.desafio.enunciado if e.desafio else "",
        "retroalimentacion": e.desafio.retroalimentacion if e.desafio else "",
        "correcta": "",
    }
    opciones = {o.orden: o for o in e.desafio.opciones} if e.desafio else {}
    for fila in range(1, MAXIMO_OPCIONES + 1):
        opcion = opciones.get(fila)
        valores[f"opcion_texto_{fila}"] = opcion.texto if opcion else ""
        valores[f"opcion_orden_{fila}"] = str(fila)
        if opcion and opcion.es_correcta:
            valores["correcta"] = str(fila)
    return valores


def valores_especie(e: EspecieLeida) -> dict[str, Any]:
    return {
        "codigo": e.codigo,
        "nombre_comun": e.nombre_comun,
        "nombre_cientifico": e.nombre_cientifico,
        "grupo": e.grupo,
        "estado_conservacion": e.estado_conservacion or "",
        "descripcion": e.descripcion,
        "lugar_observacion": e.lugar_observacion or "",
        "imagen_sha256": e.imagen_sha256 or "",
        "licencia_imagen": e.licencia_imagen or "",
        "origen_imagen": e.origen_imagen or "",
        "texto_alternativo": e.texto_alternativo or "",
        "quitar_imagen": "",
    }


def valores_insignia(i: InsigniaLeida) -> dict[str, Any]:
    return {
        "codigo": i.codigo,
        "nombre": i.nombre,
        "descripcion": i.descripcion,
        "tipo_regla": i.tipo_regla,
        "umbral": str(i.umbral),
    }


def _parte(contenido: ContenidoVersion, tipo: str, codigo: str) -> Any:
    return {
        "estacion": contenido.estacion,
        "especie": contenido.especie,
        "insignia": contenido.insignia,
    }[tipo](codigo)


def _valores_y_huella(contenido: ContenidoVersion, tipo: str, codigo: str) -> tuple[dict, str]:
    parte = _parte(contenido, tipo, codigo)
    if parte is None:
        raise HTTPException(status_code=404)
    if tipo == "estacion":
        return valores_estacion(parte), huella_estacion(parte)
    if tipo == "especie":
        return valores_especie(parte), huella_especie(parte)
    return valores_insignia(parte), huella_insignia(parte)


def _leer_contenido(bd: Any, id_version: int) -> tuple[ContenidoVersion | None, int | None]:
    return leer_version(bd, id_version), borrador_actual(bd)


MARCA_DE_ENSAYO = "[PRUEBA"


def _version_visible() -> ColumnElement[bool]:
    """Oculta de la lista las versiones retiradas de ensayo (con la marca en sus estaciones o
    especies). No borra nada: la version, sus visitas y su detalle se conservan."""
    ensayo = union(
        select(Estacion.id_version).where(
            or_(
                Estacion.nombre.contains(MARCA_DE_ENSAYO, autoescape=True),
                Estacion.texto.contains(MARCA_DE_ENSAYO, autoescape=True),
            )
        ),
        select(Especie.id_version).where(
            or_(
                Especie.nombre_comun.contains(MARCA_DE_ENSAYO, autoescape=True),
                Especie.descripcion.contains(MARCA_DE_ENSAYO, autoescape=True),
            )
        ),
    )
    return or_(VersionRecorrido.estado != "retirada", VersionRecorrido.id_version.not_in(ensayo))


class VistaContenido(_RechazosAuditados, _SoloIdNumerico, ModelView, model=VersionRecorrido):
    name = "Contenido"
    name_plural = "Contenido"
    can_create = False
    can_edit = False
    can_view_details = True
    can_delete = False
    can_export = False
    can_import = False
    page_size = 50
    page_size_options = [50]
    column_list = [
        VersionRecorrido.numero,
        VersionRecorrido.estado,
        VersionRecorrido.origen,
        VersionRecorrido.publicada_en,
    ]
    column_details_list = column_list
    column_sortable_list = [VersionRecorrido.numero]
    column_default_sort = [(VersionRecorrido.numero, True)]
    list_template = "panel/contenido/lista.html"
    details_template = "panel/contenido/detalle.html"

    def list_query(self, request: Request) -> Select:
        return super().list_query(request).where(_version_visible())

    def count_query(self, request: Request) -> Select:
        return super().count_query(request).where(_version_visible())

    # ------------------------------------------------------------------ lectura
    async def list_context(self, request: Request) -> dict[str, Any]:
        return {
            "id_borrador": await ejecutar(borrador_actual),
            "puede_crear": self.has_permission(request, Action.CREATE),
        }

    async def details_context(self, request: Request) -> dict[str, Any]:
        pk = request.path_params.get("pk", "")
        if not id_valido(pk):
            raise HTTPException(status_code=404)
        contenido = await ejecutar(leer_version, int(pk))
        if contenido is None:
            raise HTTPException(status_code=404)
        return {
            **self._contexto_version(request, contenido),
            "estado_revision": await self._estado_revision(request, contenido),
        }

    def _contexto_version(self, request: Request, contenido: ContenidoVersion) -> dict[str, Any]:
        es_borrador = contenido.estado == "borrador"
        return {
            "contenido": contenido,
            "revision": revisar(contenido),
            "es_borrador": es_borrador,
            "editable": es_borrador and self.has_permission(request, Action.EDIT),
            "puede_crear": es_borrador and self.has_permission(request, Action.CREATE),
            "puede_eliminar": es_borrador and self.has_permission(request, Action.DELETE),
            "puede_revisar": es_borrador and self.has_permission(request, autorizacion.PUBLICAR),
            "etiquetas_regla": ETIQUETAS_TIPO_REGLA,
            "aviso_dias": AVISO_DIAS,
            "limite_dias": LIMITE_DIAS,
        }

    async def _estado_revision(
        self, request: Request, contenido: ContenidoVersion
    ) -> EstadoRevision | None:
        """Antiguedad, P11 y observaciones del borrador (None si no es borrador)."""
        if contenido.estado != "borrador":
            return None
        actor = request.state.usuario_panel.id_usuario
        return await ejecutar(estado_revision, contenido.id_version, actor)

    # ------------------------------------------------------------------ comun
    async def _exigir(
        self, request: Request, permiso: str, accion: str, entidad: str, clave: str
    ) -> None:
        """Permiso del rol; si no lo tiene: POST auditado como rechazado y 403; GET 403."""
        if self.has_permission(request, permiso):
            return
        if request.method == "POST":
            await negar_post(request, accion, entidad, clave)
        raise HTTPException(status_code=403)

    @staticmethod
    def _pk(request: Request) -> int | None:
        pk = request.path_params.get("pk", "")
        return int(pk) if id_valido(pk) else None

    @staticmethod
    def _codigo(request: Request, tipo: str) -> str | None:
        codigo = request.path_params.get("codigo", "")
        # fullmatch: con match y $, «EST-01%0A» (salto de linea final) pasaria como codigo valido.
        return codigo if isinstance(codigo, str) and _CODIGO[tipo].fullmatch(codigo) else None

    def _a_la_version(self, request: Request, pk: int) -> Response:
        destino = request.url_for("admin:details", identity=self.identity, pk=pk)
        return RedirectResponse(destino, status_code=303)

    async def _contenido(self, pk: int) -> ContenidoVersion:
        contenido = await ejecutar(leer_version, pk)
        if contenido is None:
            raise HTTPException(status_code=404)
        return contenido

    async def _cambiar(self, funcion: Callable[..., Any], *argumentos: Any) -> None:
        """Corre el servicio; ErrorContenidoPanel sale tal cual; lo demas, con un texto generico."""
        try:
            await ejecutar(funcion, *argumentos)
        except ErrorContenidoPanel:
            raise
        except Exception as error:
            registro.error("Error al guardar el contenido: %s", type(error).__name__)
            raise ErrorContenidoPanel(500, MENSAJE_INTERNO) from None

    async def _pagina(
        self,
        request: Request,
        plantilla: str,
        contexto: dict[str, Any],
        codigo: int = 200,
    ) -> Response:
        return await self.templates.TemplateResponse(
            request, plantilla, {"model_view": self, **contexto}, status_code=codigo
        )

    # ------------------------------------------------------------------ borrador
    @expose("/borrador/crear", methods=["POST"])
    async def borrador_crear(self, request: Request) -> Response:
        await self._exigir(request, Action.CREATE, "crear", "version_recorrido", "-")
        usuario = request.state.usuario_panel
        try:
            id_version = await ejecutar(crear_borrador, usuario.id_usuario)
        except ErrorContenidoPanel as error:
            if error.codigo == 403:
                raise HTTPException(status_code=403) from None
            return await self.templates.TemplateResponse(
                request,
                "panel/contenido/aviso.html",
                {"model_view": self, "error": error.mensaje},
                status_code=error.codigo,
            )
        return self._a_la_version(request, id_version)

    @expose("/borrador/descartar/{pk}", methods=["GET", "POST"])
    async def borrador_descartar(self, request: Request) -> Response:
        pk = self._pk(request)
        await self._exigir(
            request, Action.DELETE, "eliminar", "version_recorrido", str(pk) if pk else "-"
        )
        if pk is None:
            raise HTTPException(status_code=404)
        contenido = await self._contenido(pk)
        contexto: dict[str, Any] = {
            "contenido": contenido,
            "huella": huella_version(contenido),
            "que": "descartar",
        }
        if request.method == "GET":
            if contenido.estado != "borrador":
                contexto["error"] = SOLO_BORRADOR_SE_DESCARTA
                return await self._pagina(request, "panel/contenido/confirmar.html", contexto, 409)
            return await self._pagina(request, "panel/contenido/confirmar.html", contexto)
        formulario = await request.form()
        try:
            await self._cambiar(
                descartar_borrador,
                request.state.usuario_panel.id_usuario,
                pk,
                _seguro(formulario.get("huella")),
            )
        except ErrorContenidoPanel as error:
            return await self._rechazo(
                request, error, pk, "panel/contenido/confirmar.html", contexto
            )
        return RedirectResponse(
            request.url_for("admin:list", identity=self.identity), status_code=303
        )

    # ------------------------------------------------------------------ revisar y publicar
    async def _pagina_revision(
        self,
        request: Request,
        contenido: ContenidoVersion,
        *,
        error: str | None = None,
        codigo: int = 200,
        errores: dict[str, str] | None = None,
        valores: dict[str, Any] | None = None,
    ) -> Response:
        """Pagina de revision: todo el contenido, su completitud y el formulario de publicar.

        El formulario lleva oculta la huella de la version que se muestra (SP2.2): se publica
        exactamente lo revisado. Sin boton si el actor toco el borrador (P11), si el historial esta
        incompleto o si faltan cosas; el servicio lo niega igual.
        """
        estado = await self._estado_revision(request, contenido)
        contexto = self._contexto_version(request, contenido)
        revision = contexto["revision"]
        puede_publicar = (
            estado is not None
            and estado.historial_completo
            and not estado.tocado_por_mi
            and revision.completa
        )
        contexto.update(
            editable=False,
            puede_crear=False,
            puede_eliminar=False,
            estado_revision=estado,
            huella=huella_version(contenido),
            puede_publicar=puede_publicar,
            errores=errores or {},
            valores=valores or {},
        )
        if error:
            contexto["error"] = error
        return await self._pagina(request, "panel/contenido/revisar.html", contexto, codigo)

    @expose("/borrador/publicar/{pk}", methods=["GET", "POST"])
    async def borrador_publicar(self, request: Request) -> Response:
        pk = self._pk(request)
        await self._exigir(
            request, autorizacion.PUBLICAR, "publicar", "version_recorrido", str(pk) if pk else "-"
        )
        if pk is None:
            raise HTTPException(status_code=404)
        contenido = await self._contenido(pk)
        if request.method == "GET":
            if contenido.estado != "borrador":
                return await self._pagina_revision(
                    request, contenido, error=MENSAJE_SOLO_BORRADOR_SE_PUBLICA, codigo=409
                )
            return await self._pagina_revision(request, contenido)
        formulario = await request.form()
        try:
            await self._cambiar(
                publicar_borrador,
                request.state.usuario_panel.id_usuario,
                pk,
                _seguro(formulario.get("huella")),
            )
        except ErrorContenidoPanel as error:
            if error.codigo == 404:
                raise HTTPException(status_code=404) from None
            # Se vuelve a leer: la pagina muestra el contenido y la huella actuales.
            actual = await self._contenido(pk)
            return await self._pagina_revision(
                request, actual, error=error.mensaje, codigo=error.codigo
            )
        return self._a_la_version(request, pk)

    @expose("/borrador/devolver/{pk}", methods=["POST"])
    async def borrador_devolver(self, request: Request) -> Response:
        """El publicador devuelve el borrador con una observacion (SP2.2).

        Un texto invalido da 422 junto al campo (sin auditar ni guardar); los rechazos del
        servicio (rol, version que no es borrador, cambios en curso) y un error interno (500) se
        muestran en la pagina de revision, con el texto escrito de vuelta en el formulario.
        """
        pk = self._pk(request)
        await self._exigir(
            request, autorizacion.PUBLICAR, "devolver", "version_recorrido", str(pk) if pk else "-"
        )
        if pk is None:
            raise HTTPException(status_code=404)
        contenido = await self._contenido(pk)
        formulario = await request.form()
        datos = {"observacion": formulario.get("observacion")}
        try:
            texto = leer_observacion(datos)
        except ErroresCampo as error:
            return await self._pagina_revision(
                request,
                contenido,
                error="Revise la observación. No se guardó nada.",
                codigo=422,
                errores=error.errores,
                valores=_mostrables(datos),
            )
        try:
            await self._cambiar(
                devolver_borrador, request.state.usuario_panel.id_usuario, pk, texto
            )
        except ErrorContenidoPanel as error:
            if error.codigo == 404:
                raise HTTPException(status_code=404) from None
            # M4: si falla (409, 500), el formulario conserva lo escrito. Solo vuelve en esta
            # respuesta: _cambiar registra el tipo de error, nunca el texto; la auditoria tampoco.
            actual = await self._contenido(pk)
            return await self._pagina_revision(
                request,
                actual,
                error=error.mensaje,
                codigo=error.codigo,
                valores=_mostrables(datos),
            )
        destino = request.url_for("admin:view-contenido-borrador_publicar", pk=pk)
        return RedirectResponse(destino, status_code=303)

    async def _rechazo(
        self,
        request: Request,
        error: ErrorContenidoPanel,
        pk: int,
        plantilla: str,
        contexto: dict[str, Any],
    ) -> Response:
        if error.codigo in (403, 404):
            raise HTTPException(status_code=error.codigo)
        contexto = {**contexto, "error": error.mensaje}
        if "contenido" in contexto:
            # Se vuelve a leer: la confirmacion muestra el estado y la huella actuales.
            contenido = await ejecutar(leer_version, pk)
            if contenido is None:
                raise HTTPException(status_code=404)
            contexto["contenido"] = contenido
            contexto["huella"] = huella_version(contenido)
        return await self._pagina(request, plantilla, contexto, error.codigo)

    # ------------------------------------------------------------------ partes
    async def _formulario(
        self, request: Request, tipo: str, *, nueva: bool, eliminar: bool = False
    ) -> Response:
        pk = self._pk(request)
        codigo = None if nueva else self._codigo(request, tipo)
        clave = id_entidad(pk, codigo) if pk and codigo else (str(pk) if pk else "-")
        if nueva:
            await self._exigir(request, Action.CREATE, "crear", tipo, clave)
        elif eliminar:
            await self._exigir(request, Action.DELETE, "eliminar", tipo, clave)
        else:
            await self._exigir(request, Action.EDIT, "editar", tipo, clave)
        if pk is None or (not nueva and codigo is None):
            raise HTTPException(status_code=404)
        contenido = await self._contenido(pk)
        base: dict[str, Any] = {
            "contenido": contenido,
            "tipo": tipo,
            "nueva": nueva,
            "codigo": codigo,
            "grupos": GRUPOS,
            "opciones_regla": [(t, ETIQUETAS_TIPO_REGLA[t]) for t in TIPOS_REGLA],
            "etiquetas_regla": ETIQUETAS_TIPO_REGLA,
            "maximo_opciones": MAXIMO_OPCIONES,
            "errores": {},
        }
        if eliminar:
            return await self._eliminar(request, tipo, pk, codigo or "", contenido, base)
        if nueva:
            valores: dict[str, Any] = {"codigo": "", "especies": []}
            if tipo == "estacion":
                valores["orden"] = str(len(contenido.estaciones) + 1)
                valores.update({f"opcion_orden_{i}": str(i) for i in range(1, 5)})
            huella = ""
        else:
            valores, huella = _valores_y_huella(contenido, tipo, codigo or "")
        if request.method == "GET":
            if contenido.estado != "borrador":
                base["error"] = NO_ES_BORRADOR
                return await self._pagina(
                    request, PLANTILLA[tipo], {**base, "valores": valores, "huella": huella}, 409
                )
            return await self._pagina(
                request, PLANTILLA[tipo], {**base, "valores": valores, "huella": huella}
            )
        return await self._guardar(request, tipo, pk, codigo, base, huella, contenido)

    async def _guardar(
        self,
        request: Request,
        tipo: str,
        pk: int,
        codigo: str | None,
        base: dict[str, Any],
        huella_actual: str,
        contenido_actual: ContenidoVersion,
    ) -> Response:
        datos, archivo_bytes = await _leer_formulario(request, tipo)
        actor = request.state.usuario_panel.id_usuario
        parte_actual = None if codigo is None else _parte(contenido_actual, tipo, codigo)
        imagen_actual_sha = (
            getattr(parte_actual, "imagen_sha256", None) if parte_actual is not None else None
        )
        # Primero todos los errores de formato (codigo, imagen y resto juntos); despues el servicio.
        errores: dict[str, str] = {}
        nuevo = None
        if codigo is None:  # nueva: el codigo se fija aqui
            try:
                nuevo = leer_codigo(datos, PREFIJO[tipo], "Código")
            except ErroresCampo as error:
                errores.update(error.errores)

        imagen_nueva: ImagenSaneada | None = None
        if tipo in ("estacion", "especie") and archivo_bytes is not None:
            try:
                imagen_nueva = await hilos.en_hilo_imagenes(validar_y_sanear, archivo_bytes)
            except ErrorImagen as error:
                errores["archivo_imagen"] = str(error)

        parte: Any = None
        try:
            if tipo == "estacion":
                parte = leer_estacion(
                    datos,
                    tiene_imagen_actual=imagen_actual_sha is not None,
                    sube_imagen=archivo_bytes is not None,
                )
            elif tipo == "especie":
                parte = leer_especie(
                    datos,
                    tiene_imagen_actual=imagen_actual_sha is not None,
                    sube_imagen=archivo_bytes is not None,
                )
            else:
                parte = leer_insignia(datos)
        except ErroresCampo as error:
            errores.update(error.errores)
        if errores:
            valores = _mostrables(datos)
            if codigo is not None:
                valores["codigo"] = codigo
            if imagen_actual_sha:
                valores["imagen_sha256"] = imagen_actual_sha
            contexto = {
                **base,
                "valores": valores,
                "huella": _seguro(datos["huella"]),
                "errores": errores,
                "error": "Revise los campos marcados. No se guardó nada.",
            }
            return await self._pagina(request, PLANTILLA[tipo], contexto, 422)
        try:
            if nuevo is not None:
                if tipo == "estacion":
                    await self._cambiar(
                        lambda bd, *a: crear_estacion(bd, *a, imagen_nueva=imagen_nueva),
                        actor,
                        pk,
                        nuevo,
                        parte,
                    )
                elif tipo == "especie":
                    await self._cambiar(
                        lambda bd, *a: crear_especie(bd, *a, imagen_nueva=imagen_nueva),
                        actor,
                        pk,
                        nuevo,
                        parte,
                    )
                else:
                    await self._cambiar(crear_insignia, actor, pk, nuevo, parte)
            else:
                if tipo == "estacion":
                    await self._cambiar(
                        lambda bd, *a: editar_estacion(bd, *a, imagen_nueva=imagen_nueva),
                        actor,
                        pk,
                        codigo,
                        parte,
                        _seguro(datos["huella"]),
                    )
                elif tipo == "especie":
                    await self._cambiar(
                        lambda bd, *a: editar_especie(bd, *a, imagen_nueva=imagen_nueva),
                        actor,
                        pk,
                        codigo,
                        parte,
                        _seguro(datos["huella"]),
                    )
                else:
                    await self._cambiar(
                        editar_insignia, actor, pk, codigo, parte, _seguro(datos["huella"])
                    )
        except ErrorContenidoPanel as error:
            if error.codigo in (403, 404):
                raise HTTPException(status_code=error.codigo) from None
            contenido = await self._contenido(pk)
            if codigo is not None and error.conflicto:
                # Edicion simultanea: se muestran los datos actuales con su huella nueva.
                valores, huella = _valores_y_huella(contenido, tipo, codigo or "")
            else:
                valores = _mostrables(datos)
                if codigo is not None:
                    valores["codigo"] = codigo
                if imagen_actual_sha:
                    valores["imagen_sha256"] = imagen_actual_sha
                huella = _seguro(datos["huella"]) or huella_actual
            contexto = {
                **base,
                "contenido": contenido,
                "valores": valores,
                "huella": huella,
                "error": error.mensaje,
            }
            return await self._pagina(request, PLANTILLA[tipo], contexto, error.codigo)
        return self._a_la_version(request, pk)

    async def _eliminar(
        self,
        request: Request,
        tipo: str,
        pk: int,
        codigo: str,
        contenido: ContenidoVersion,
        base: dict[str, Any],
    ) -> Response:
        parte = _parte(contenido, tipo, codigo)
        if parte is None:
            raise HTTPException(status_code=404)
        _valores, huella = _valores_y_huella(contenido, tipo, codigo)
        contexto: dict[str, Any] = {
            **base,
            "que": tipo,
            "nombre_parte": NOMBRE[tipo],
            "huella": huella,
            "usada_en": contenido.estaciones_con_especie(codigo) if tipo == "especie" else (),
        }
        if request.method == "GET":
            if contenido.estado != "borrador":
                contexto["error"] = NO_ES_BORRADOR
                return await self._pagina(request, "panel/contenido/confirmar.html", contexto, 409)
            return await self._pagina(request, "panel/contenido/confirmar.html", contexto)
        formulario = await request.form()
        eliminar = {
            "estacion": eliminar_estacion,
            "especie": eliminar_especie,
            "insignia": eliminar_insignia,
        }[tipo]
        try:
            await self._cambiar(
                eliminar,
                request.state.usuario_panel.id_usuario,
                pk,
                codigo,
                _seguro(formulario.get("huella")),
            )
        except ErrorContenidoPanel as error:
            if error.codigo in (403, 404):
                raise HTTPException(status_code=error.codigo) from None
            actual = await self._contenido(pk)
            if _parte(actual, tipo, codigo) is None:
                raise HTTPException(status_code=404) from None
            _v, huella = _valores_y_huella(actual, tipo, codigo)
            contexto.update(
                contenido=actual,
                huella=huella,
                error=error.mensaje,
                usada_en=actual.estaciones_con_especie(codigo) if tipo == "especie" else (),
            )
            return await self._pagina(
                request, "panel/contenido/confirmar.html", contexto, error.codigo
            )
        return self._a_la_version(request, pk)

    @expose("/imagen/{pk}/{sha256}", methods=["GET"])
    async def imagen_ver(self, request: Request) -> Response:
        """Vista previa autenticada de una imagen de la version `pk` (editor y publicador)."""
        pk = self._pk(request)
        sha256 = request.path_params.get("sha256", "")
        if not self.has_permission(request, Action.DETAILS):
            raise HTTPException(status_code=403)
        if pk is None or not isinstance(sha256, str) or not PATRON_SHA256.fullmatch(sha256):
            raise HTTPException(status_code=404)
        encontrada = await ejecutar(imagen_de_version, pk, sha256)
        if encontrada is None:
            raise HTTPException(status_code=404)
        tipo_mime, datos = encontrada
        return Response(
            content=datos,
            media_type=tipo_mime,
            headers={"Content-Disposition": "inline"},
        )

    @expose("/qr", methods=["GET"])
    async def qr_pdf(self, request: Request) -> Response:
        """PDF A4 con el QR de cada estacion de la version vigente (Fase 4b, P3; editor y
        publicador). Solo lectura: no audita (no cambia nada ni muestra datos de visitas)."""
        if not self.has_permission(request, Action.LIST):
            raise HTTPException(status_code=403)
        if request.method == "HEAD":
            return Response(status_code=200, media_type="application/pdf")
        version = await ejecutar(leer_version_vigente)
        if version is None or not version.estaciones:
            return await self._pagina(
                request, "panel/contenido/aviso.html", {"error": MENSAJE_SIN_VERSION}, 409
            )
        datos = await ejecutar_sin_sesion(generar_pdf, version)
        return Response(
            content=datos,
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="{nombre_pdf(version.numero)}"'},
        )

    @expose("/estacion/nueva/{pk}", methods=["GET", "POST"])
    async def estacion_nueva(self, request: Request) -> Response:
        return await self._formulario(request, "estacion", nueva=True)

    @expose("/estacion/editar/{pk}/{codigo}", methods=["GET", "POST"])
    async def estacion_editar(self, request: Request) -> Response:
        return await self._formulario(request, "estacion", nueva=False)

    @expose("/estacion/eliminar/{pk}/{codigo}", methods=["GET", "POST"])
    async def estacion_eliminar(self, request: Request) -> Response:
        return await self._formulario(request, "estacion", nueva=False, eliminar=True)

    @expose("/especie/nueva/{pk}", methods=["GET", "POST"])
    async def especie_nueva(self, request: Request) -> Response:
        return await self._formulario(request, "especie", nueva=True)

    @expose("/especie/editar/{pk}/{codigo}", methods=["GET", "POST"])
    async def especie_editar(self, request: Request) -> Response:
        return await self._formulario(request, "especie", nueva=False)

    @expose("/especie/eliminar/{pk}/{codigo}", methods=["GET", "POST"])
    async def especie_eliminar(self, request: Request) -> Response:
        return await self._formulario(request, "especie", nueva=False, eliminar=True)

    @expose("/insignia/nueva/{pk}", methods=["GET", "POST"])
    async def insignia_nueva(self, request: Request) -> Response:
        return await self._formulario(request, "insignia", nueva=True)

    @expose("/insignia/editar/{pk}/{codigo}", methods=["GET", "POST"])
    async def insignia_editar(self, request: Request) -> Response:
        return await self._formulario(request, "insignia", nueva=False)

    @expose("/insignia/eliminar/{pk}/{codigo}", methods=["GET", "POST"])
    async def insignia_eliminar(self, request: Request) -> Response:
        return await self._formulario(request, "insignia", nueva=False, eliminar=True)


VistaContenido.identity = autorizacion.CONTENIDO
