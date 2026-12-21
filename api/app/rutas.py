"""Rutas /api/v1."""

import base64
from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Body, Depends, Header, Request, Response
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app import servicio_tts
from app.bd import obtener_sesion_bd
from app.cargar_contenido import Paquete
from app.errores import MENSAJES_HTTP, ErrorApi, registro
from app.esquemas import (
    MAXIMO_LOTE,
    AudioRespuestaVoz,
    AvatarCreado,
    AvatarEntrada,
    AvatarRecuperado,
    ConfiguracionCentroPublica,
    ConsultaChat,
    ConsultaVoz,
    FuenteChat,
    RecuperarEntrada,
    RespaldoDesactualizado,
    RespaldoEntrada,
    RespaldoGuardado,
    RespuestaChat,
    RespuestaError,
    RespuestaSalud,
    RespuestaVoz,
    ResultadoLote,
    SesionEntrada,
    SesionRegistrada,
    VersionVigente,
)
from app.limite_avatar import limitar_creacion, limitar_recuperacion
from app.limite_borrado import limitar_borrado
from app.limite_chat import limitar_busqueda_web, limitar_chat, limitar_imagen, limitar_voz
from app.modelos import SesionVisita
from app.seguridad import CabeceraSesion, huella_bearer, no_autorizado, sesion_autenticada
from app.servicio_avatar import (
    borrar_avatar,
    crear_avatar,
    guardar_respaldo,
    huella_codigo,
    huella_desde_bearer,
    ip_cliente,
    recuperar_avatar,
)
from app.servicio_avatar import no_autorizado as codigo_no_autorizado
from app.servicio_chat import (
    busqueda_web_habilitada,
    responder,
    responder_voz,
    verificar_voz_disponible,
)
from app.servicio_configuracion import configuracion_publica
from app.servicio_eventos import procesar_lote
from app.servicio_sesiones import borrar_sesion, registrar_sesion
from app.servicio_versiones import (
    bytes_imagen_publica,
    bytes_paquete,
    coincide_etag,
    datos_imagen_publica,
    datos_paquete,
    version_vigente,
)

router = APIRouter(prefix="/api/v1")

TIPO_PAQUETE = "application/json; charset=utf-8"

BaseDatos = Annotated[Session, Depends(obtener_sesion_bd)]


def _errores(*codigos: int) -> dict[int | str, dict[str, Any]]:
    return {c: {"model": RespuestaError, "description": MENSAJES_HTTP[c]} for c in codigos}


@router.get(
    "/salud",
    response_model=RespuestaSalud,
    summary="Estado del servicio (KPI-10)",
    responses={503: {"model": RespuestaSalud, "description": "PostgreSQL no responde"}},
    tags=["salud"],
)
def salud(bd: BaseDatos) -> JSONResponse:
    try:
        bd.execute(text("SELECT 1"))
    except SQLAlchemyError:
        return JSONResponse(
            status_code=503, content={"estado": "error", "base_datos": "sin_conexion"}
        )
    return JSONResponse(status_code=200, content={"estado": "ok", "base_datos": "ok"})


# ---------------------------------------------------------------------------
# Contenido versionado. Sin token ni consentimiento: no envian datos del visitante, y no se
# registra nada de quien pide (ni IP, ni cabeceras, ni en la base ni en los logs).
# ---------------------------------------------------------------------------
CACHE_REVALIDAR = "no-cache"
CACHE_INMUTABLE = "public, max-age=31536000, immutable"
SinCambios = Annotated[
    str | None,
    Header(
        description=(
            'ETag recibido antes (`"<sha256>"`). Si coincide, la respuesta es 304 sin cuerpo.'
        ),
    ),
]
RESPUESTA_304: dict[int | str, dict[str, Any]] = {
    304: {"description": "Sin cambios: If-None-Match coincide con el ETag"}
}


def _sin_cambios(etag: str) -> Response:
    return Response(status_code=304, headers={"ETag": etag, "Cache-Control": CACHE_REVALIDAR})


@router.get(
    "/version-vigente",
    response_model=VersionVigente,
    summary="Número, tamaño y SHA-256 del paquete de la versión publicada",
    description=(
        "No requiere token ni consentimiento: no recibe datos del visitante y no registra nada. "
        'ETag = `"<sha256>"` del paquete; con `If-None-Match` igual responde 304 sin cuerpo. '
        "404 si no hay ninguna versión publicada."
    ),
    responses={**RESPUESTA_304, **_errores(404)},
    tags=["contenido"],
)
def obtener_version_vigente(bd: BaseDatos, if_none_match: SinCambios = None) -> Response:
    vigente = version_vigente(bd)
    if coincide_etag(if_none_match, vigente.etag):
        return _sin_cambios(vigente.etag)
    return JSONResponse(
        content=VersionVigente(
            numero=vigente.numero, tamano_bytes=vigente.tamano_bytes, sha256=vigente.sha256
        ).model_dump(),
        headers={"ETag": vigente.etag, "Cache-Control": CACHE_REVALIDAR},
    )


@router.get(
    "/versiones/{numero}/paquete",
    response_model=None,
    summary="Paquete de contenido de una versión publicada o retirada",
    description=(
        "Mismo formato que `contenido/contenido_prueba.json` (03_contenido.md), sin `aviso` ni "
        "`version.estado`. El cuerpo son los bytes exactos guardados al publicar la versión, "
        "servidos tal cual: el paquete canónico (JSON UTF-8 sin BOM, claves ordenadas, sin "
        "espacios ni saltos de línea), el mismo para la carga por archivo y el panel. Las "
        "versiones publicadas antes de la parte 6c conservan los bytes de su archivo. Su SHA-256 "
        "y su tamaño coinciden con `/version-vigente`. El JSON y sus imágenes únicas suman como "
        "máximo 80 MiB. No requiere token ni consentimiento y no "
        'registra nada. ETag = `"<sha256>"`; con `If-None-Match` igual responde 304 sin cuerpo. '
        "404 si el número no existe o es un borrador."
    ),
    responses={
        200: {"model": Paquete, "description": "Paquete (application/json; charset=utf-8)"},
        **RESPUESTA_304,
        **_errores(404, 422),
    },
    tags=["contenido"],
)
def obtener_paquete(numero: int, bd: BaseDatos, if_none_match: SinCambios = None) -> Response:
    datos = datos_paquete(bd, numero)
    if coincide_etag(if_none_match, datos.etag):
        return _sin_cambios(datos.etag)
    return Response(
        content=bytes_paquete(bd, numero),
        media_type=TIPO_PAQUETE,
        headers={"ETag": datos.etag, "Cache-Control": CACHE_REVALIDAR},
    )


@router.get(
    "/imagenes/{sha256}",
    response_model=None,
    response_class=Response,
    summary="Imagen de contenido inmutable identificada por SHA-256 (parte 6f, RNF12)",
    description=(
        "Entrega los bytes saneados (<= 300 KiB, lado mayor <= 1600 px, sin EXIF, XMP, ICC, "
        "IPTC ni comentarios) de una imagen referenciada "
        "por al menos una versión publicada o retirada (RN01). No requiere token ni "
        "consentimiento y no escribe en la base ni en los registros. "
        'ETag = `"<sha256>"` con `Cache-Control: public, max-age=31536000, immutable` y '
        "`X-Content-Type-Options: nosniff`; con `If-None-Match` igual responde 304 sin cuerpo. "
        "404 si la imagen no existe o solo pertenece a un borrador."
    ),
    responses={
        200: {
            "description": "Bytes de la imagen (image/jpeg, image/webp o image/png)",
            "content": {"image/jpeg": {}, "image/webp": {}, "image/png": {}},
        },
        **RESPUESTA_304,
        **_errores(404),
    },
    tags=["contenido"],
)
def obtener_imagen(sha256: str, bd: BaseDatos, if_none_match: SinCambios = None) -> Response:
    datos = datos_imagen_publica(bd, sha256)
    cabeceras = {
        "ETag": datos.etag,
        "Cache-Control": CACHE_INMUTABLE,
        "X-Content-Type-Options": "nosniff",
    }
    if coincide_etag(if_none_match, datos.etag):
        return Response(status_code=304, headers=cabeceras)
    return Response(
        content=bytes_imagen_publica(bd, sha256),
        media_type=datos.tipo_mime,
        headers=cabeceras,
    )


@router.get(
    "/configuracion-centro",
    response_model=ConfiguracionCentroPublica,
    summary="Hash con sal del PIN de reinicio para equipos del centro (HU20, CU-12)",
    description=(
        "No requiere token ni consentimiento: no recibe datos del visitante y no escribe en la "
        "base ni en los registros. "
        "`ETag` = `\"<sha256(pin_reinicio_hash + ':' + pin_sal)>\"`; con `If-None-Match` igual "
        "responde 304 sin cuerpo. 404 si aún no hay un PIN de reinicio configurado."
    ),
    responses={**RESPUESTA_304, **_errores(404)},
    tags=["configuracion"],
)
def obtener_configuracion_centro(bd: BaseDatos, if_none_match: SinCambios = None) -> Response:
    config = configuracion_publica(bd)
    if coincide_etag(if_none_match, config.etag):
        return _sin_cambios(config.etag)
    return JSONResponse(
        content=ConfiguracionCentroPublica(
            pin_reinicio_hash=config.pin_reinicio_hash,
            pin_sal=config.pin_sal,
        ).model_dump(),
        headers={"ETag": config.etag, "Cache-Control": CACHE_REVALIDAR},
    )


@router.post(
    "/sesiones",
    response_model=SesionRegistrada,
    status_code=201,
    summary="Registra una sesión anónima con la credencial generada por la app",
    description=(
        "Guarda solo el SHA-256 del token; la respuesta nunca lo incluye. "
        "201 si la sesión se crea; 200 si ya existía con el mismo token (sin cambios); "
        "409 si ya existía con otro token o si el token ya lo usa otra sesión; "
        "422 si la versión no existe o el formato es inválido."
    ),
    responses={
        200: {"model": SesionRegistrada, "description": "Ya registrada con el mismo token"},
        **_errores(409, 422),
    },
    tags=["sesiones"],
)
def crear_sesion(entrada: SesionEntrada, bd: BaseDatos) -> JSONResponse:
    registrada = registrar_sesion(bd, entrada)
    return JSONResponse(
        status_code=201 if registrada.nueva else 200,
        content=registrada.model_dump(mode="json"),
    )


@router.delete(
    "/sesiones/{uuid}",
    status_code=204,
    summary="Borra los datos de una sesión anónima (HU14)",
    description=(
        "Requiere una credencial Bearer con formato válido. Elimina la sesión y sus registros "
        "en cascada. Si el UUID ya está ausente, responde también 204. Una sesión existente "
        "solo se borra con su propia credencial. No deja una fila de auditoría."
    ),
    responses={
        **_errores(401, 422, 429, 500),
        204: {"description": "Sesión borrada o ya ausente, sin cuerpo"},
    },
    openapi_extra={
        "security": [{"tokenSesion": []}],
        "responses": {
            "401": {"headers": {"WWW-Authenticate": {"schema": {"type": "string"}}}},
            "429": {"headers": {"Retry-After": {"schema": {"type": "integer", "minimum": 1}}}},
        },
    },
    tags=["sesiones"],
)
def eliminar_sesion(uuid: UUID, bd: BaseDatos, authorization: CabeceraSesion = None) -> Response:
    huella = huella_bearer(authorization)
    if huella is None:
        raise no_autorizado()
    limitar_borrado(huella)
    try:
        borrar_sesion(bd, uuid, huella)
    except ErrorApi:
        raise
    except Exception as error:
        # Uvicorn registraria la traza de una excepcion sin manejar, con datos de la consulta.
        registro.error("Error de borrado de sesión: %s", type(error).__name__)
        raise ErrorApi(500, MENSAJES_HTTP[500]) from None
    return Response(status_code=204)


@router.post(
    "/eventos",
    response_model=ResultadoLote,
    summary=f"Recibe un lote de 1 a {MAXIMO_LOTE} eventos (idempotente)",
    description=(
        "Requiere `Authorization: Bearer <token>`. Todo el lote va en una transacción; cada "
        "evento se acepta o se rechaza por separado. Un uuid_evento ya aceptado cuenta como "
        "aceptado; un reenvío de uno rechazado devuelve el mismo motivo."
    ),
    responses=_errores(401, 413, 422),
    openapi_extra={
        "requestBody": {
            "required": True,
            "content": {
                "application/json": {"schema": {"$ref": "#/components/schemas/LoteEventos"}}
            },
        },
        "security": [{"tokenSesion": []}],
    },
    tags=["eventos"],
)
def recibir_eventos(
    bd: BaseDatos,
    sesion: Annotated[SesionVisita, Depends(sesion_autenticada)],
    cuerpo: Annotated[Any, Body()],
) -> ResultadoLote:
    # El cuerpo llega sin validar a proposito: un evento invalido no debe tumbar el lote.
    return procesar_lote(bd, sesion, cuerpo)


@router.post(
    "/chat",
    response_model=RespuestaChat,
    summary="Asistente del Centro de Visitantes (requiere internet en el servidor)",
    description=(
        "Responde preguntas sobre el Centro, el recorrido, los atractivos y los servicios del "
        "destino. El filtro de alcance evalúa el texto y la imagen opcional de la última pregunta. "
        "No guarda ni registra imágenes, preguntas ni respuestas. Límite de uso global y por "
        "dispositivo (429 con Retry-After). 503 si el servicio de IA no está configurado o no "
        "responde. Con "
        "`busqueda_web: true` (el visitante la enciende para una sola pregunta) el asistente puede "
        "consultar la web y devuelve `fuentes`. Tiene cuotas propias más estrictas y 503 si "
        "está apagada en el servidor (CHAT_BUSQUEDA_WEB=0). La imagen se puede combinar con la "
        "web; si el visitante no la enciende, con imagen se usa la web automáticamente para "
        "comparar qué muestra (consume la cuota web; agotada, responde solo con la base). "
        "Admite 3 por minuto y 15 por día por dispositivo y 300 por día en total por defecto. "
        "Si la base no tiene la respuesta, el servidor busca en la web por su cuenta (cuota "
        "web); sin cuota o sin resultado responde que no cuenta con esa información. "
        "Con CHAT_IMAGENES=0, las consultas con imagen reciben 503. La ruta no requiere "
        "autenticación ni usa datos de la sesión."
    ),
    responses={**_errores(422, 429, 503)},
    openapi_extra={
        "responses": {
            "429": {"headers": {"Retry-After": {"schema": {"type": "integer", "minimum": 1}}}}
        }
    },
    tags=["asistente"],
)
def preguntar_al_asistente(consulta: ConsultaChat) -> RespuestaChat:
    cliente = str(consulta.cliente)
    limitar_chat(cliente)
    if consulta.busqueda_web:
        limitar_busqueda_web(cliente)
    verificar_en_web = False
    if consulta.imagen is not None:
        limitar_imagen(cliente)
        if not consulta.busqueda_web and busqueda_web_habilitada():
            # Con imagen se compara en la web aunque el visitante no la encienda, para no adivinar
            # qué lugar o instalación muestra. Consume la cuota web; agotada, responde solo con la
            # base y sus reglas de prudencia.
            try:
                limitar_busqueda_web(cliente)
                verificar_en_web = True
            except ErrorApi:
                pass
    mensajes = [{"rol": m.rol, "texto": m.texto} for m in consulta.mensajes]

    def pedir_web() -> bool:
        # Si la base no tiene la respuesta, el servidor busca en la web por su cuenta (cuota web).
        try:
            limitar_busqueda_web(cliente)
        except ErrorApi:
            return False
        return True

    respuesta = responder(
        mensajes,
        consulta.busqueda_web,
        consulta.imagen,
        verificar_en_web,
        pedir_web,
        idioma=consulta.idioma,
    )
    return RespuestaChat(
        respuesta=respuesta.texto,
        fuentes=[FuenteChat(titulo=t, url=u) for t, u in respuesta.fuentes],
        sugerencias=list(respuesta.sugerencias),
    )


@router.post(
    "/chat/voz",
    response_model=RespuestaVoz,
    summary="Modo voz del asistente: un turno hablado (requiere internet en el servidor)",
    description=(
        "Recibe la pregunta hablada (M4A, AAC o WAV en base64) y el historial previo en texto. "
        "Una llamada transcribe el audio y aplica el filtro de alcance (Gemini y luego "
        "OpenRouter); si es del ámbito, responde como `/chat` (base de conocimiento, búsqueda "
        "automática en la web si la base no tiene el dato) en modo voz: 2 a 4 oraciones, sin "
        "Markdown, enlaces ni sugerencias. Sin voz entendible responde `escuchado: false` sin "
        "generar respuesta. Con respuesta (hasta 700 caracteres) agrega `audio`: la respuesta "
        "leída con voz natural (Gemini TTS, WAV en base64), o null si CHAT_VOZ_TTS=0 o ningún "
        "modelo entrega audio; con null la app usa la voz del teléfono. No guarda ni registra "
        "audio, transcripciones ni respuestas. Cuotas: "
        "las del chat y además 6 por minuto y 60 por día por dispositivo y "
        "CHAT_TOPE_VOZ_DIARIO (600) en total (429 con Retry-After). 503 si CHAT_VOZ=0, sin "
        "claves o si ningún proveedor transcribe. La ruta no requiere autenticación ni usa "
        "datos de la sesión."
    ),
    responses={**_errores(422, 429, 503)},
    openapi_extra={
        "responses": {
            "429": {"headers": {"Retry-After": {"schema": {"type": "integer", "minimum": 1}}}}
        }
    },
    tags=["asistente"],
)
def conversar_por_voz(consulta: ConsultaVoz) -> RespuestaVoz:
    # El interruptor y las claves se revisan antes de las cuotas: un modo apagado no las gasta.
    verificar_voz_disponible()
    cliente = str(consulta.cliente)
    limitar_chat(cliente)
    limitar_voz(cliente)
    mensajes = [{"rol": m.rol, "texto": m.texto} for m in consulta.mensajes]

    def pedir_web() -> bool:
        # Si la base no tiene la respuesta, el servidor busca en la web por su cuenta (cuota web).
        try:
            limitar_busqueda_web(cliente)
        except ErrorApi:
            return False
        return True

    resultado = responder_voz(
        mensajes, consulta.audio.datos, consulta.audio.formato, consulta.idioma, pedir_web
    )
    audio = None
    # Voz natural solo si hay algo que decir y el visitante no eligió la voz del teléfono;
    # `resultado.texto` ya viene de limpiar_para_voz.
    if resultado.escuchado and resultado.texto and consulta.voz != servicio_tts.VOZ_TELEFONO:
        wav = servicio_tts.sintetizar_voz(resultado.texto, resultado.idioma, consulta.voz)
        if wav:
            audio = AudioRespuestaVoz(formato="wav", datos=base64.b64encode(wav).decode("ascii"))
    return RespuestaVoz(
        escuchado=resultado.escuchado,
        transcripcion=resultado.transcripcion,
        idioma=resultado.idioma,
        respuesta=resultado.texto,
        fuentes=[FuenteChat(titulo=t, url=u) for t, u in resultado.fuentes],
        audio=audio,
    )


# ---------------------------------------------------------------------------
# Avatar del pasaporte (opcional, 20-12-2026; docs/especificacion/08_avatar.md). Sin relacion con
# la sesion ni con los eventos. El codigo de recuperacion nunca se registra; la IP solo se usa,
# reducida a una huella en memoria, para las cuotas (app/limite_avatar.py).
# ---------------------------------------------------------------------------
CabeceraCodigo = Annotated[
    str | None,
    Header(description="Bearer <código de recuperación>", include_in_schema=False),
]
SEGURIDAD_CODIGO: dict[str, Any] = {
    "security": [{"codigoRecuperacion": []}],
    "responses": {"401": {"headers": {"WWW-Authenticate": {"schema": {"type": "string"}}}}},
}
CABECERA_RETRY_AFTER = {"Retry-After": {"schema": {"type": "integer", "minimum": 1}}}


@router.post(
    "/avatares",
    response_model=AvatarCreado,
    status_code=201,
    summary="Crea un avatar y entrega su código de recuperación (una sola vez)",
    description=(
        "El servidor genera el código (16 símbolos sin 0/O/1/I/L, en 4 grupos) y guarda solo su "
        "SHA-256; esta es la única respuesta que lo incluye. Sin datos personales: el apodo lo "
        "genera la app. Límite: 10 creaciones por IP por hora (429 con Retry-After); la IP no "
        "se guarda ni se registra."
    ),
    responses=_errores(422, 429),
    openapi_extra={"responses": {"429": {"headers": CABECERA_RETRY_AFTER}}},
    tags=["avatar"],
)
def crear_avatar_ruta(entrada: AvatarEntrada, request: Request, bd: BaseDatos) -> AvatarCreado:
    limitar_creacion(ip_cliente(request))
    nuevo = crear_avatar(bd, entrada.icono, entrada.apodo)
    return AvatarCreado(
        id_avatar=nuevo.id_avatar,
        apodo=nuevo.apodo,
        icono=nuevo.icono,
        codigo=nuevo.codigo,
        version_respaldo=nuevo.version_respaldo,
    )


@router.put(
    "/avatares/respaldo",
    response_model=RespaldoGuardado,
    summary="Reemplaza el respaldo del avance del avatar (control de versión optimista)",
    description=(
        "Requiere `Authorization: Bearer <código>` (se aceptan minúsculas y guiones). Reemplaza "
        "el respaldo anterior, fija `actualizado_en` e incrementa `version_respaldo`, en una sola "
        "sentencia. Con `version_base` solo escribe si coincide con la versión del servidor: "
        "gana el primero en guardar y el teléfono con una versión vieja recibe 409 "
        "`respaldo_desactualizado` (con `version_actual`) sin que se escriba nada. Sin "
        "`version_base` (clientes antiguos) se acepta sin comparar. Cuerpo completo ≤ 256 KiB "
        "(413); `respaldo` debe ser un objeto JSON. 401 con mensaje genérico si el código es "
        "inválido o falta."
    ),
    responses={
        **_errores(401, 413, 422),
        409: {
            "model": RespaldoDesactualizado,
            "description": "Otro teléfono guardó antes; no se escribió nada",
        },
    },
    openapi_extra=SEGURIDAD_CODIGO,
    tags=["avatar"],
)
def guardar_respaldo_ruta(
    entrada: RespaldoEntrada, bd: BaseDatos, authorization: CabeceraCodigo = None
) -> RespaldoGuardado:
    huella = huella_desde_bearer(authorization)
    if huella is None:
        raise codigo_no_autorizado()
    hecho = guardar_respaldo(
        bd, huella, entrada.version_contenido, entrada.respaldo, entrada.version_base
    )
    return RespaldoGuardado(
        version_respaldo=hecho.version_respaldo, actualizado_en=hecho.actualizado_en
    )


@router.post(
    "/avatares/recuperar",
    response_model=AvatarRecuperado,
    summary="Recupera apodo, ícono y respaldo con el código",
    description=(
        "Normaliza el código (mayúsculas, sin espacios ni guiones). Si no existe o no son 16 "
        "símbolos válidos responde 404 con el mensaje genérico, sin revelar nada. Límite: 10 "
        "intentos por IP en 15 minutos, correctos o no (429 con Retry-After)."
    ),
    responses=_errores(404, 422, 429),
    openapi_extra={"responses": {"429": {"headers": CABECERA_RETRY_AFTER}}},
    tags=["avatar"],
)
def recuperar_avatar_ruta(
    entrada: RecuperarEntrada, request: Request, bd: BaseDatos
) -> AvatarRecuperado:
    limitar_recuperacion(ip_cliente(request))
    huella = huella_codigo(entrada.codigo)
    guardado = recuperar_avatar(bd, huella) if huella is not None else None
    if guardado is None:
        raise ErrorApi(404, MENSAJES_HTTP[404])
    return AvatarRecuperado(
        id_avatar=guardado.id_avatar,
        apodo=guardado.apodo,
        icono=guardado.icono,
        version_contenido=guardado.version_contenido,
        respaldo=guardado.respaldo,
        actualizado_en=guardado.actualizado_en,
        version_respaldo=guardado.version_respaldo,
    )


@router.delete(
    "/avatares",
    status_code=204,
    summary="Borra el avatar y su respaldo (HU14)",
    description=(
        "Requiere `Authorization: Bearer <código>`. Elimina la fila del avatar con su respaldo. "
        "401 con mensaje genérico si el código es inválido, falta o ya fue borrado."
    ),
    responses={204: {"description": "Avatar borrado, sin cuerpo"}, **_errores(401)},
    openapi_extra=SEGURIDAD_CODIGO,
    tags=["avatar"],
)
def borrar_avatar_ruta(bd: BaseDatos, authorization: CabeceraCodigo = None) -> Response:
    huella = huella_desde_bearer(authorization)
    if huella is None or not borrar_avatar(bd, huella):
        raise codigo_no_autorizado()
    return Response(status_code=204)
