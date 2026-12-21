"""Esquemas Pydantic v2 del contrato /api/v1 (entrada estricta, sin campos extra: RNF09)."""

import base64
import re
import unicodedata
import uuid
from datetime import datetime
from typing import Annotated, Any, Literal

from pydantic import (
    UUID4,
    AwareDatetime,
    BaseModel,
    ConfigDict,
    Field,
    StrictBool,
    StrictInt,
    field_validator,
    model_validator,
)

from app.servicio_tts import VozTts

MAXIMO_LOTE = 200

PATRON_TOKEN = re.compile(r"^[A-Za-z0-9_-]{43}$")
CodigoContenido = Annotated[str, Field(min_length=1, max_length=12)]


class Estricto(BaseModel):
    """Rechaza campos no declarados: ningun dato extra (ni personal) entra a la base."""

    model_config = ConfigDict(extra="forbid")


# ---------------------------------------------------------------------------
# Errores y salud
# ---------------------------------------------------------------------------
class ErrorCampo(BaseModel):
    campo: str = Field(description="Ruta del campo con problema, p. ej. «cuerpo.token»")
    mensaje: str


class RespuestaError(BaseModel):
    detalle: str = Field(description="Mensaje en español para mostrar en el panel o registrar")
    errores: list[ErrorCampo] | None = None


class RespuestaSalud(BaseModel):
    estado: Literal["ok", "error"]
    base_datos: Literal["ok", "sin_conexion"]


# ---------------------------------------------------------------------------
# Versiones de contenido (no envian ni reciben datos del visitante)
# ---------------------------------------------------------------------------
class VersionVigente(BaseModel):
    numero: int = Field(description="Número de la versión publicada")
    tamano_bytes: int = Field(description="Bytes exactos del cuerpo de su paquete")
    sha256: str = Field(
        description="SHA-256 (hex, minúsculas) del cuerpo exacto de su paquete; es también su ETag",
        pattern=r"^[0-9a-f]{64}$",
    )


# ---------------------------------------------------------------------------
# Configuracion del centro (PIN de reinicio para equipos compartidos; HU20, CU-12)
# ---------------------------------------------------------------------------
class ConfiguracionCentroPublica(BaseModel):
    """Hash con sal del PIN de reinicio para verificación local sin conexión."""

    pin_reinicio_hash: str = Field(
        description='SHA-256(UTF-8("<pin_sal>:<pin>")) en hexadecimal minúsculas (64 caracteres)',
        pattern=r"^[0-9a-f]{64}$",
    )
    pin_sal: str = Field(
        description="Sal aleatoria de 16 bytes en hexadecimal minúsculas (32 caracteres)",
        pattern=r"^[0-9a-f]{32}$",
    )


# ---------------------------------------------------------------------------
# Sesiones
# ---------------------------------------------------------------------------
def token_valido(valor: str) -> bool:
    """32 bytes en base64url sin relleno: 43 caracteres y forma canonica."""
    if not PATRON_TOKEN.fullmatch(valor):
        return False
    crudo = base64.urlsafe_b64decode(valor + "=")
    return len(crudo) == 32 and base64.urlsafe_b64encode(crudo).rstrip(b"=").decode() == valor


class SesionEntrada(Estricto):
    uuid_sesion: UUID4 = Field(description="UUID v4 de la sesión, generado en el dispositivo")
    numero_version: StrictInt = Field(gt=0, description="Número de la versión de contenido (RN01)")
    plataforma: Literal["android", "ios"]
    version_app: str = Field(min_length=1, max_length=20)
    version_aviso: str = Field(min_length=1, max_length=10, description="Aviso aceptado (RN09)")
    token: str = Field(
        description=(
            "Credencial generada por la app: 32 bytes aleatorios en base64url sin relleno "
            "(43 caracteres). El servidor guarda solo su SHA-256 y nunca la devuelve."
        ),
        json_schema_extra={"pattern": PATRON_TOKEN.pattern, "minLength": 43, "maxLength": 43},
    )

    @field_validator("token")
    @classmethod
    def _validar_token(cls, valor: str) -> str:
        if not token_valido(valor):
            raise ValueError("debe ser de 32 bytes en base64url sin relleno (43 caracteres)")
        return valor


class SesionRegistrada(BaseModel):
    """Lo que el servidor confirma. Nunca incluye el token."""

    uuid_sesion: uuid.UUID
    numero_version: int
    plataforma: str
    version_app: str
    version_aviso: str
    nueva: bool = Field(description="true si se creó ahora; false si ya estaba registrada")


# ---------------------------------------------------------------------------
# Eventos (02_datos_locales.md, «Carga del evento»; claves estables, decision C1)
# ---------------------------------------------------------------------------
class CargaVisita(Estricto):
    tipo: Literal["visita_estacion"]
    codigo_estacion: CodigoContenido
    metodo: Literal["qr", "manual"]


class CargaRespuesta(Estricto):
    tipo: Literal["respuesta_desafio"]
    codigo_estacion: CodigoContenido
    orden_opcion: StrictInt = Field(ge=1, le=32767)
    es_primer_intento: StrictBool


class CargaInsignia(Estricto):
    tipo: Literal["insignia_obtenida"]
    codigo_insignia: CodigoContenido


class CargaCierre(Estricto):
    tipo: Literal["cierre_sesion"]


class _EventoBase(Estricto):
    uuid_evento: UUID4 = Field(description="UUID v4 del dispositivo; clave de idempotencia")
    uuid_sesion: UUID4
    ocurrido_en: AwareDatetime = Field(description="Hora del dispositivo, ISO 8601 con zona")


class EventoVisita(_EventoBase):
    tipo: Literal["visita_estacion"]
    carga: CargaVisita


class EventoRespuesta(_EventoBase):
    tipo: Literal["respuesta_desafio"]
    carga: CargaRespuesta


class EventoInsignia(_EventoBase):
    tipo: Literal["insignia_obtenida"]
    carga: CargaInsignia


class EventoCierre(_EventoBase):
    tipo: Literal["cierre_sesion"]
    carga: CargaCierre


Evento = Annotated[
    EventoVisita | EventoRespuesta | EventoInsignia | EventoCierre,
    Field(discriminator="tipo"),
]


class LoteEventos(Estricto):
    """Esquema documentado del cuerpo de POST /eventos.

    El servidor valida cada evento por separado: uno invalido se rechaza solo, sin tumbar el lote.
    """

    eventos: list[Evento] = Field(min_length=1, max_length=MAXIMO_LOTE)


class Rechazo(BaseModel):
    uuid: str | None = Field(description="uuid_evento tal como llegó (null si no venía)")
    motivo: str


class ResultadoLote(BaseModel):
    aceptados: list[uuid.UUID]
    rechazados: list[Rechazo]


# ---------------------------------------------------------------------------
# Asistente (chat con conexion)
# ---------------------------------------------------------------------------
MAXIMO_MENSAJES_CHAT = 12
MAXIMO_TEXTO_PREGUNTA = 500
MAXIMO_TEXTO_CHAT = 2000
MAXIMO_BASE64_CHAT = 600_000
MAXIMO_BYTES_IMAGEN_CHAT = 450_000


class ImagenChat(Estricto):
    model_config = ConfigDict(hide_input_in_errors=True)

    tipo: Literal["image/jpeg"]
    datos: str = Field(
        repr=False,
        exclude=True,
        max_length=MAXIMO_BASE64_CHAT,
        description="JPEG de hasta 450.000 bytes en base64 estándar, sin prefijo de URL.",
        json_schema_extra={"contentEncoding": "base64", "contentMediaType": "image/jpeg"},
    )

    @model_validator(mode="before")
    @classmethod
    def _campos_imagen(cls, valor: object) -> object:
        # Un campo extra se reflejaría en la ubicación del error, incluso si su nombre es la foto.
        if isinstance(valor, dict) and valor.keys() - cls.model_fields.keys():
            raise ValueError("campo no permitido")
        return valor

    @field_validator("datos")
    @classmethod
    def _validar_jpeg(cls, valor: str) -> str:
        try:
            imagen = base64.b64decode(valor, validate=True)
        except ValueError:
            raise ValueError("imagen en base64 no válida") from None
        if len(imagen) > MAXIMO_BYTES_IMAGEN_CHAT or not imagen.startswith(b"\xff\xd8\xff"):
            raise ValueError("imagen JPEG no válida")
        return valor


class MensajeChat(Estricto):
    rol: Literal["usuario", "asistente"]
    texto: str = Field(min_length=1, max_length=MAXIMO_TEXTO_CHAT)


class ConsultaChat(Estricto):
    model_config = ConfigDict(hide_input_in_errors=True)

    cliente: UUID4 = Field(
        description=(
            "UUID v4 aleatorio que la app genera solo para el chat (límite de uso). "
            "No se relaciona con la sesión del pasaporte ni con datos personales."
        )
    )
    mensajes: list[MensajeChat] = Field(
        min_length=1,
        max_length=MAXIMO_MENSAJES_CHAT,
        description="Conversación reciente; el último mensaje es la pregunta del visitante.",
    )
    idioma: Literal["es", "en"] = Field(
        default="es",
        description=(
            "Idioma de la aplicación; se usa como respaldo si el idioma del visitante es ambiguo."
        ),
    )
    busqueda_web: StrictBool = Field(
        default=False,
        description=(
            "true solo si el visitante encendió «Buscar en la web» para ESTA pregunta (un uso). "
            "Con false el asistente responde únicamente con la base de conocimiento del Centro."
        ),
    )
    imagen: ImagenChat | None = Field(
        default=None,
        repr=False,
        description="Un JPEG opcional para la última pregunta. El texto sigue siendo obligatorio.",
    )

    @model_validator(mode="after")
    def _validar_conversacion(self) -> "ConsultaChat":
        if self.mensajes[-1].rol != "usuario":
            raise ValueError("el último mensaje debe ser del usuario")
        if any(m.rol == "usuario" and len(m.texto) > MAXIMO_TEXTO_PREGUNTA for m in self.mensajes):
            raise ValueError("pregunta demasiado larga")
        return self


class FuenteChat(BaseModel):
    titulo: str = Field(description="Nombre de la página o del sitio")
    url: str = Field(description="Enlace https de la fuente")


class RespuestaChat(BaseModel):
    respuesta: str = Field(
        description="Respuesta del asistente en el idioma del visitante (o de la app si es ambiguo)"
    )
    fuentes: list[FuenteChat] = Field(
        default_factory=list,
        description="Páginas web consultadas; vacío si no se buscó en la web",
    )
    sugerencias: list[str] = Field(
        default_factory=list,
        max_length=3,
        description="Hasta 3 preguntas cortas para seguir conversando; vacío en respuestas fijas",
    )


# ---------------------------------------------------------------------------
# Modo voz del asistente (20-12-2026; docs/especificacion/10_voz.md, «Contrato»)
# ---------------------------------------------------------------------------
MAXIMO_MENSAJES_VOZ = 11
MAXIMO_BASE64_VOZ = 400_000
MAXIMO_BYTES_AUDIO_VOZ = 300_000


def firma_audio_valida(formato: str, audio: bytes) -> bool:
    """Firma inicial de cada formato; no comprueba la integridad completa del archivo."""
    if formato == "m4a":
        return audio[4:8] == b"ftyp"
    if formato == "aac":
        return audio[:2] in (b"\xff\xf1", b"\xff\xf9")
    if formato == "wav":
        return audio[:4] == b"RIFF" and audio[8:12] == b"WAVE"
    return False


class AudioVoz(Estricto):
    model_config = ConfigDict(hide_input_in_errors=True)

    formato: Literal["m4a", "aac", "wav"] = Field(
        description="M4A AAC (el que graba la app), AAC ADTS o WAV"
    )
    datos: str = Field(
        repr=False,
        exclude=True,
        max_length=MAXIMO_BASE64_VOZ,
        description=(
            "Audio de hasta 300.000 bytes en base64 estándar, sin prefijo ni saltos de línea. "
            "Firma: M4A con `ftyp` en los bytes 4 a 8, AAC ADTS con `FF F1`/`FF F9`, WAV con "
            "`RIFF…WAVE`."
        ),
        json_schema_extra={"contentEncoding": "base64"},
    )

    @model_validator(mode="before")
    @classmethod
    def _campos_audio(cls, valor: object) -> object:
        # Un campo extra se reflejaría en la ubicación del error, incluso si su nombre es el audio.
        if isinstance(valor, dict) and valor.keys() - cls.model_fields.keys():
            raise ValueError("campo no permitido")
        return valor

    @model_validator(mode="after")
    def _validar_audio(self) -> "AudioVoz":
        try:
            audio = base64.b64decode(self.datos, validate=True)
        except ValueError:
            raise ValueError("audio en base64 no válido") from None
        if len(audio) > MAXIMO_BYTES_AUDIO_VOZ or not firma_audio_valida(self.formato, audio):
            raise ValueError("audio no válido para el formato indicado")
        return self


class ConsultaVoz(Estricto):
    model_config = ConfigDict(hide_input_in_errors=True)

    cliente: UUID4 = Field(
        description=(
            "UUID v4 aleatorio que la app genera solo para el chat (límite de uso). "
            "No se relaciona con la sesión del pasaporte ni con datos personales."
        )
    )
    mensajes: list[MensajeChat] = Field(
        default_factory=list,
        max_length=MAXIMO_MENSAJES_VOZ,
        description=(
            "Historial previo en texto (0 a 11). Si no está vacío, empieza con `usuario` y "
            "termina con `asistente`. La pregunta actual es el audio."
        ),
    )
    idioma: Literal["es", "en"] = Field(
        default="es",
        description="Idioma de la aplicación; respaldo si la transcripción no trae idioma.",
    )
    audio: AudioVoz = Field(repr=False, description="La pregunta hablada del visitante")
    voz: Literal[VozTts, "telefono"] | None = Field(
        default=None,
        description=(
            "Voz que eligió el visitante (opcional). Una de las 30 voces prebuilt de Gemini TTS "
            "(distingue mayúsculas): el servidor la usa para `audio`. `telefono`: el servidor no "
            "sintetiza (`audio` null) y la app lee con la voz del teléfono. Ausente o null: la "
            "voz por defecto del servidor (CHAT_VOZ_TTS_VOZ, Sulafat)."
        ),
    )

    @model_validator(mode="after")
    def _validar_historial(self) -> "ConsultaVoz":
        if self.mensajes:
            if self.mensajes[0].rol != "usuario":
                raise ValueError("el historial debe empezar con un mensaje del usuario")
            if self.mensajes[-1].rol != "asistente":
                raise ValueError("el historial debe terminar con un mensaje del asistente")
        if any(m.rol == "usuario" and len(m.texto) > MAXIMO_TEXTO_PREGUNTA for m in self.mensajes):
            raise ValueError("pregunta demasiado larga")
        return self


class AudioRespuestaVoz(BaseModel):
    formato: Literal["wav"] = Field(description="WAV RIFF PCM 16 bits mono (24 kHz)")
    datos: str = Field(
        description="Audio WAV en base64 estándar", json_schema_extra={"contentEncoding": "base64"}
    )


class RespuestaVoz(BaseModel):
    escuchado: bool = Field(
        description="false si el audio no traía voz entendible (transcripción y respuesta vacías)"
    )
    transcripcion: str = Field(
        description="Lo que dijo el visitante (hasta 500 caracteres); vacío si no se escuchó"
    )
    idioma: Literal["es", "en"] = Field(description="Idioma efectivo de la respuesta")
    respuesta: str = Field(description="Texto para leer en voz alta, sin Markdown ni enlaces")
    fuentes: list[FuenteChat] = Field(
        default_factory=list, description="Páginas web consultadas; vacío si no se usó la web"
    )
    audio: AudioRespuestaVoz | None = Field(
        default=None,
        description=(
            "Voz natural (Gemini TTS) con la respuesta leída. null si no se escuchó nada, si la "
            "consulta pidió `voz: telefono`, si la respuesta supera 700 caracteres, si "
            "CHAT_VOZ_TTS=0 o si ningún modelo entregó audio: "
            "entonces la app lee `respuesta` con la voz del teléfono."
        ),
    )


# ---------------------------------------------------------------------------
# Avatar del pasaporte (opcional, 20-12-2026; docs/especificacion/08_avatar.md)
# ---------------------------------------------------------------------------
ICONOS_AVATAR_LITERAL = Literal["huala", "garza", "martin_pescador", "perdiz", "turca", "yeco"]
# Letras (con tildes, dieresis y ñ), digitos y espacios; 3 a 40 caracteres en forma NFC.
PATRON_APODO = re.compile(r"^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9 ]{3,40}$")
ALFABETO_CODIGO = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
PATRON_CODIGO = rf"^[{ALFABETO_CODIGO}]{{4}}(-[{ALFABETO_CODIGO}]{{4}}){{3}}$"
MAXIMO_CODIGO_ENTRADA = 200


class AvatarEntrada(Estricto):
    icono: ICONOS_AVATAR_LITERAL = Field(description="Especie del ícono del avatar")
    apodo: str = Field(
        description=(
            "Apodo que genera la app (nunca texto libre del visitante): 3 a 40 caracteres, solo "
            "letras (con tildes y ñ), dígitos y espacios, p. ej. «Huala del Biobío 4821»."
        ),
        json_schema_extra={"pattern": PATRON_APODO.pattern, "minLength": 3, "maxLength": 40},
    )

    @field_validator("apodo", mode="before")
    @classmethod
    def _validar_apodo(cls, valor: object) -> object:
        if not isinstance(valor, str):
            return valor  # Pydantic responde «debe ser texto»
        normalizado = unicodedata.normalize("NFC", valor)
        if not PATRON_APODO.fullmatch(normalizado) or not normalizado.strip():
            raise ValueError("debe tener de 3 a 40 letras, dígitos o espacios")
        return normalizado


class AvatarCreado(BaseModel):
    """Única respuesta que incluye el código de recuperación (se muestra una sola vez)."""

    id_avatar: uuid.UUID
    apodo: str
    icono: str
    codigo: str = Field(
        description=(
            "Código de recuperación XXXX-XXXX-XXXX-XXXX (alfabeto sin 0/O/1/I/L). El servidor "
            "guarda solo su SHA-256: si se pierde, no se puede recuperar."
        ),
        pattern=PATRON_CODIGO,
    )
    version_respaldo: int = Field(
        description="Versión del respaldo: 0 al crear (aún no hay respaldo)", ge=0
    )


MAXIMO_VERSION_RESPALDO = 2_147_483_647  # tope de integer en PostgreSQL


class RespaldoEntrada(Estricto):
    version_contenido: StrictInt = Field(ge=1, description="Versión del contenido del respaldo")
    respaldo: dict[str, Any] = Field(
        description="Foto del avance (objeto JSON) que reemplaza a la anterior; cuerpo ≤ 256 KiB"
    )
    version_base: StrictInt | None = Field(
        default=None,
        ge=0,
        le=MAXIMO_VERSION_RESPALDO,
        description=(
            "Versión del respaldo sobre la que trabaja el teléfono (la última que recibió al "
            "crear, respaldar o recuperar). Si no coincide con la del servidor, 409 "
            "`respaldo_desactualizado` y no se escribe nada. Opcional para clientes antiguos: "
            "si falta, el respaldo se acepta sin comparar."
        ),
    )


class RespaldoGuardado(BaseModel):
    version_respaldo: int = Field(
        ge=1, description="Nueva versión del respaldo; enviarla como version_base la próxima vez"
    )
    actualizado_en: datetime = Field(description="Hora UTC (ISO 8601) del respaldo guardado")


class RespaldoDesactualizado(BaseModel):
    """409 de PUT /avatares/respaldo: otro teléfono guardó antes con el mismo código."""

    detalle: str = Field(description="Mensaje en español")
    errores: None = None
    codigo: Literal["respaldo_desactualizado"] = Field(
        description="Código fijo para que la app reconozca el caso y deje de respaldar"
    )
    version_actual: int = Field(ge=0, description="Versión del respaldo que tiene el servidor")


class RecuperarEntrada(Estricto):
    model_config = ConfigDict(hide_input_in_errors=True)

    codigo: str = Field(
        max_length=MAXIMO_CODIGO_ENTRADA,
        description=(
            "Código de recuperación; se aceptan minúsculas, espacios y guiones. Si no son 16 "
            "símbolos válidos, se responde 404 como si no existiera."
        ),
    )


class AvatarRecuperado(BaseModel):
    id_avatar: uuid.UUID
    apodo: str
    icono: str
    version_contenido: int | None = Field(description="null si aún no hay respaldo")
    respaldo: dict[str, Any] | None = Field(description="null si aún no hay respaldo")
    actualizado_en: datetime | None = Field(
        description="Hora UTC (ISO 8601) del último respaldo; null si aún no hay respaldo"
    )
    version_respaldo: int = Field(
        ge=0,
        description=(
            "Versión del respaldo (0 si aún no hay); enviarla como version_base al respaldar"
        ),
    )
