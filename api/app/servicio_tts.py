"""Voz natural del modo voz (Gemini TTS; 10_voz.md, «Voz natural»). Decisión del 20-12-2026.

Es opcional: si ningún modelo entrega audio, `sintetizar_voz` devuelve None y la app lee la
respuesta con la voz del teléfono. Nunca lanza error hacia la ruta. No guarda ni registra el texto
ni el audio (RNF09): solo el modelo y un motivo fijo.

Variables: CHAT_VOZ_TTS (1 por defecto; 0 apaga), CHAT_VOZ_TTS_VOZ (Sulafat por defecto) y
CHAT_VOZ_TTS_MODELOS (lista separada por comas, opcional). La clave es GEMINI_API_KEY, la del chat.
Los modelos gemini-3.8-* van por la API Interactions con el estilo (ESTILO_VOZ) en una anotación
aparte del texto; los demás, por generateContent con solo el texto.
El visitante puede elegir otra voz de VOCES_TTS por consulta (ConsultaVoz.voz).
"""

import base64
import json
import os
import re
import struct
import threading
import time
import urllib.error
import urllib.request
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from datetime import time as hora_del_dia
from typing import Any, Literal, get_args
from zoneinfo import ZoneInfo

from app import reloj
from app.errores import registro

URL_TTS = "https://generativelanguage.googleapis.com/v1beta/models/{modelo}:generateContent"
# API Interactions: separa el estilo (anotación speech_metadata) del texto que se pronuncia.
URL_INTERACCIONES = "https://generativelanguage.googleapis.com/v1beta/interactions"
# Modelos que usan Interactions (comprobado el 20-12-2026). Los demás siguen con generateContent.
PREFIJO_MODELOS_INTERACCIONES = "gemini-3.8-"
# Modelos con cuota gratis (3 por minuto y 10 por día cada uno), en el orden en que se prueban.
MODELOS_TTS_PREDETERMINADOS = (
    "gemini-3.8-flash-lite-tts",
    "gemini-3.8-flash-tts",
    "gemini-3.1-flash-tts-preview",
)
VOZ_PREDETERMINADA = "Sulafat"
# Voces prebuilt de Gemini TTS. El visitante puede elegir una en ConsultaVoz.voz.
VozTts = Literal[
    "Zephyr",
    "Puck",
    "Charon",
    "Kore",
    "Fenrir",
    "Leda",
    "Orus",
    "Aoede",
    "Callirrhoe",
    "Autonoe",
    "Enceladus",
    "Iapetus",
    "Umbriel",
    "Algieba",
    "Despina",
    "Erinome",
    "Algenib",
    "Rasalgethi",
    "Laomedeia",
    "Achernar",
    "Alnilam",
    "Schedar",
    "Gacrux",
    "Pulcherrima",
    "Achird",
    "Zubenelgenubi",
    "Vindemiatrix",
    "Sadachbia",
    "Sadaltager",
    "Sulafat",
]
VOCES_TTS: tuple[str, ...] = get_args(VozTts)
# Elección del visitante que pide la voz del teléfono: el servidor no llama al TTS (ahorra cuota).
VOZ_TELEFONO = "telefono"
# Con generateContent la dirección iba dentro del texto y el modelo la leía en voz alta («Dilo con
# calidez…:», prueba en el teléfono del 20-12-2026). Con Interactions el estilo va en una anotación
# aparte y el modelo pronuncia solo la respuesta. En inglés, sin acento chileno.
ESTILO_VOZ: dict[str, str] = {
    "es": (
        "cálido, cercano y entusiasta, con acento chileno, "
        "como una guía de parque que conversa con un visitante"
    ),
    "en": "warm, friendly and enthusiastic, like a park guide chatting with a visitor",
}
MAXIMO_CARACTERES_TTS = 700
TIEMPO_LIMITE_TTS_SEGUNDOS = 12.0
# Tope de toda la voz natural de un turno: la app espera la respuesta hasta 45 s en total.
PRESUPUESTO_TTS_SEGUNDOS = 20.0
TIEMPO_MINIMO_INTENTO_SEGUNDOS = 2.0
FRECUENCIA_PCM_PREDETERMINADA = 24000
# Las cuotas gratis se reinician a medianoche del Pacífico.
ZONA_CUOTA = ZoneInfo("America/Los_Angeles")
_PATRON_MODELO = re.compile(r"^[a-z0-9][a-z0-9.\-]{0,79}$")

IdiomaTts = Literal["es", "en"]

_agotados: dict[str, datetime] = {}
_candado = threading.Lock()


class ErrorTts(Exception):
    """Fallo de un intento de voz natural. El texto es siempre un motivo fijo, nunca contenido."""


def reiniciar() -> None:
    """Olvida los modelos marcados como agotados (pruebas y reinicio del proceso)."""
    with _candado:
        _agotados.clear()


def tts_habilitado() -> bool:
    return os.environ.get("CHAT_VOZ_TTS", "").strip() != "0"


def voz_configurada() -> str:
    pedida = os.environ.get("CHAT_VOZ_TTS_VOZ", "").strip().lower()
    return next((v for v in VOCES_TTS if v.lower() == pedida), VOZ_PREDETERMINADA)


def modelos_configurados() -> tuple[str, ...]:
    crudo = os.environ.get("CHAT_VOZ_TTS_MODELOS", "")
    modelos: list[str] = []
    for parte in crudo.split(","):
        modelo = parte.strip()
        # El nombre va en la URL: solo minúsculas, cifras, punto y guion.
        if _PATRON_MODELO.fullmatch(modelo) and modelo not in modelos:
            modelos.append(modelo)
    return tuple(modelos) or MODELOS_TTS_PREDETERMINADOS


def proxima_medianoche_pacifico(momento: datetime) -> datetime:
    local = momento.astimezone(ZONA_CUOTA)
    siguiente = datetime.combine(local.date() + timedelta(days=1), hora_del_dia(0), ZONA_CUOTA)
    return siguiente.astimezone(UTC)


def agotado_hasta(modelo: str) -> datetime | None:
    with _candado:
        return _agotados.get(modelo)


def _esta_agotado(modelo: str) -> bool:
    with _candado:
        hasta = _agotados.get(modelo)
        if hasta is None:
            return False
        if reloj.ahora() >= hasta:
            del _agotados[modelo]
            return False
        return True


def _marcar_agotado(modelo: str) -> None:
    with _candado:
        _agotados[modelo] = proxima_medianoche_pacifico(reloj.ahora())


def enviar_tts(
    url: str, cuerpo: dict[str, Any], cabeceras: dict[str, str], tiempo_limite: float
) -> dict[str, Any]:
    """POST JSON con la biblioteca estándar. Ante cualquier fallo, ErrorTts con un motivo fijo."""
    datos = json.dumps(cuerpo).encode("utf-8")
    peticion = urllib.request.Request(
        url, data=datos, headers={"Content-Type": "application/json", **cabeceras}, method="POST"
    )
    try:
        with urllib.request.urlopen(peticion, timeout=tiempo_limite) as respuesta:
            return json.loads(respuesta.read().decode("utf-8"))
    except urllib.error.HTTPError as error:
        raise ErrorTts(f"HTTP {error.code}") from None
    except TimeoutError:
        raise ErrorTts("tiempo agotado") from None
    except urllib.error.URLError as error:
        motivo = "tiempo agotado" if isinstance(error.reason, TimeoutError) else "sin conexión"
        raise ErrorTts(motivo) from None
    except OSError:
        raise ErrorTts("sin conexión") from None
    except ValueError:
        raise ErrorTts("respuesta no válida") from None


def envolver_pcm_en_wav(
    pcm: bytes, frecuencia: int = FRECUENCIA_PCM_PREDETERMINADA, canales: int = 1, bits: int = 16
) -> bytes:
    """Cabecera RIFF/WAVE (PCM lineal) delante de muestras sin cabecera."""
    bloque = canales * bits // 8
    cabecera = struct.pack(
        "<4sI4s4sIHHIIHH4sI",
        b"RIFF",
        36 + len(pcm),
        b"WAVE",
        b"fmt ",
        16,
        1,
        canales,
        frecuencia,
        frecuencia * bloque,
        bloque,
        bits,
        b"data",
        len(pcm),
    )
    return cabecera + pcm


def es_wav(datos: bytes) -> bool:
    return len(datos) > 44 and datos[:4] == b"RIFF" and datos[8:12] == b"WAVE"


def _decodificar_audio(datos: object, mime: object) -> bytes:
    """WAV listo para la app: se entrega igual si ya es WAV; PCM sin cabecera se envuelve."""
    audio = base64.b64decode(str(datos or ""), validate=True)
    tipo = str(mime or "").lower()
    if es_wav(audio):
        return audio
    if tipo.startswith(("audio/l16", "audio/pcm")) and audio:
        frecuencia = re.search(r"rate=(\d{4,6})", tipo)
        return envolver_pcm_en_wav(
            audio, int(frecuencia.group(1)) if frecuencia else FRECUENCIA_PCM_PREDETERMINADA
        )
    raise ErrorTts("respuesta no válida")


def _extraer_audio(respuesta: dict[str, Any]) -> bytes:
    """Audio de generateContent: candidates[0].content.parts[].inlineData."""
    for parte in respuesta["candidates"][0]["content"]["parts"]:
        en_linea = parte.get("inlineData") or parte.get("inline_data")
        if not isinstance(en_linea, dict):
            continue
        return _decodificar_audio(
            en_linea.get("data"), en_linea.get("mimeType") or en_linea.get("mime_type")
        )
    raise ErrorTts("respuesta sin audio")


def _extraer_audio_interacciones(respuesta: dict[str, Any]) -> bytes:
    """Audio de Interactions: el último content[] de tipo audio de los steps model_output."""
    pasos = respuesta.get("steps")
    if not isinstance(pasos, list):
        raise ErrorTts("respuesta no válida")
    ultimo: dict[str, Any] | None = None
    for paso in pasos:
        if not isinstance(paso, dict) or paso.get("type") != "model_output":
            continue
        contenido = paso.get("content")
        if not isinstance(contenido, list):
            continue
        for bloque in contenido:
            if isinstance(bloque, dict) and bloque.get("type") == "audio" and bloque.get("data"):
                ultimo = bloque
    if ultimo is None:
        raise ErrorTts("respuesta sin audio")
    return _decodificar_audio(ultimo["data"], ultimo.get("mime_type") or ultimo.get("mimeType"))


def usa_interacciones(modelo: str) -> bool:
    return modelo.startswith(PREFIJO_MODELOS_INTERACCIONES)


def _cuerpo(texto: str, voz: str) -> dict[str, Any]:
    """generateContent: solo el texto, sin dirección de estilo (el modelo la leería en voz alta)."""
    return {
        "contents": [{"parts": [{"text": texto}]}],
        "generationConfig": {
            "responseModalities": ["AUDIO"],
            "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": voz}}},
        },
    }


def _cuerpo_interacciones(modelo: str, texto: str, idioma: IdiomaTts, voz: str) -> dict[str, Any]:
    """Interactions: el texto es solo la respuesta; el estilo va en la anotación speech_metadata."""
    estilo = ESTILO_VOZ.get(idioma, ESTILO_VOZ["es"])
    return {
        "model": modelo,
        "input": [
            {
                "type": "user_input",
                "content": [
                    {
                        "type": "text",
                        "text": texto,
                        "annotations": [{"type": "speech_metadata", "style": estilo}],
                    }
                ],
            }
        ],
        "response_format": {"type": "audio"},
        "generation_config": {"speech_config": [{"voice": voz}]},
    }


def _peticion(
    modelo: str, texto: str, idioma: IdiomaTts, voz: str
) -> tuple[str, dict[str, Any], Callable[[dict[str, Any]], bytes]]:
    """URL, cuerpo y extractor de audio según la generación del modelo."""
    if usa_interacciones(modelo):
        return (
            URL_INTERACCIONES,
            _cuerpo_interacciones(modelo, texto, idioma, voz),
            _extraer_audio_interacciones,
        )
    return URL_TTS.format(modelo=modelo), _cuerpo(texto, voz), _extraer_audio


def _sintetizar(texto: str, idioma: IdiomaTts, voz: str | None) -> bytes | None:
    if not tts_habilitado():
        return None
    texto = texto.strip()
    if not texto or len(texto) > MAXIMO_CARACTERES_TTS:
        return None
    clave = os.environ.get("GEMINI_API_KEY", "").strip()
    if not clave:
        return None
    # La voz elegida por el visitante manda; si no hay (o no es prebuilt), la del servidor.
    voz_final = voz if voz in VOCES_TTS else voz_configurada()
    inicio = time.monotonic()
    for modelo in modelos_configurados():
        if _esta_agotado(modelo):
            continue
        restante = PRESUPUESTO_TTS_SEGUNDOS - (time.monotonic() - inicio)
        if restante < TIEMPO_MINIMO_INTENTO_SEGUNDOS:
            registro.warning("Voz natural: sin tiempo para probar otro modelo")
            return None
        limite = min(TIEMPO_LIMITE_TTS_SEGUNDOS, restante)
        comienzo = time.monotonic()
        try:
            url, cuerpo, extraer = _peticion(modelo, texto, idioma, voz_final)
            respuesta = enviar_tts(url, cuerpo, {"x-goog-api-key": clave}, limite)
            if time.monotonic() - comienzo > limite:
                raise ErrorTts("tiempo agotado")
            return extraer(respuesta)
        except ErrorTts as error:
            motivo = str(error)
            if motivo == "HTTP 429":
                _marcar_agotado(modelo)
                motivo = "cuota agotada hasta la medianoche del Pacífico"
            elif not re.fullmatch(r"HTTP [1-5][0-9]{2}", motivo) and motivo not in (
                "tiempo agotado",
                "sin conexión",
                "respuesta no válida",
                "respuesta sin audio",
            ):
                motivo = "proveedor no disponible"
            registro.warning("Voz natural: falló %s (%s)", modelo, motivo)
        except (KeyError, IndexError, TypeError, AttributeError, ValueError):
            registro.warning("Voz natural: falló %s (respuesta no válida)", modelo)
    return None


def sintetizar_voz(texto: str, idioma: IdiomaTts, voz: str | None = None) -> bytes | None:
    """WAV con la respuesta leída por Gemini TTS, o None (la app usa la voz del teléfono).

    `voz`: una de VOCES_TTS; None usa CHAT_VOZ_TTS_VOZ. Nunca lanza error: la voz natural es
    opcional y ningún fallo llega a la ruta.
    """
    try:
        return _sintetizar(texto, idioma, voz)
    except Exception:
        registro.warning("Voz natural: error inesperado")
        return None
