"""Voz natural del modo voz (Gemini TTS; 10_voz.md, «Voz natural»).

Todo simulado: ninguna prueba llama a Gemini TTS ni al chat (cuota gratis: 10 al día por modelo).
"""

import base64
import io
import json
import logging
import struct
import wave
from datetime import UTC, datetime
from uuid import uuid4

import pytest

from app import limite_chat, servicio_chat, servicio_tts

RUTA = "/api/v1/chat/voz"
MARCA_AUDIO = b"marca-privada-del-audio-445566"
AUDIO_PREGUNTA = base64.b64encode(b"\x00\x00\x00\x18ftypM4A " + MARCA_AUDIO * 10).decode("ascii")
PREGUNTA = "¿Qué aves hay en la estación de fauna?"
RESPUESTA = "En la estación de fauna puedes ver al martín pescador y a la garza cuca."
MARCA_TTS = b"muestras-privadas-de-la-voz-778899"
MODELOS = servicio_tts.MODELOS_TTS_PREDETERMINADOS
# Los dos 3.8 van por Interactions; el 3.1 (generación anterior) sigue por generateContent.
MODELO_GENERATE = "gemini-3.1-flash-tts-preview"
URL_GENERATE = servicio_tts.URL_TTS.format(modelo=MODELO_GENERATE)
ESTILO_ES = (
    "cálido, cercano y entusiasta, con acento chileno, "
    "como una guía de parque que conversa con un visitante"
)
ESTILO_EN = "warm, friendly and enthusiastic, like a park guide chatting with a visitor"


def wav_falso(muestras: bytes = MARCA_TTS * 8) -> bytes:
    return servicio_tts.envolver_pcm_en_wav(muestras)


def respuesta_tts(datos: bytes, mime: str = "audio/wav") -> dict:
    """Forma de generateContent."""
    parte = {"inlineData": {"mimeType": mime, "data": base64.b64encode(datos).decode("ascii")}}
    return {"candidates": [{"content": {"parts": [parte]}}]}


def bloque_audio(datos: bytes, mime: str = "audio/wav") -> dict:
    return {"type": "audio", "mime_type": mime, "data": base64.b64encode(datos).decode("ascii")}


def respuesta_interacciones(datos: bytes, mime: str = "audio/wav") -> dict:
    """Forma de la API Interactions: el audio va en steps[model_output].content[audio]."""
    return {
        "id": "interaccion-simulada",
        "steps": [
            {"type": "user_input", "content": [{"type": "text", "text": "eco del texto"}]},
            {"type": "model_output", "content": [bloque_audio(datos, mime)]},
        ],
    }


def respuesta_de(modelo: str, datos: bytes, mime: str = "audio/wav") -> dict:
    if servicio_tts.usa_interacciones(modelo):
        return respuesta_interacciones(datos, mime)
    return respuesta_tts(datos, mime)


def cuerpo_interacciones(modelo: str, texto: str, estilo: str, voz: str) -> dict:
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


def es_transcripcion(cuerpo: dict) -> bool:
    return "responseSchema" in cuerpo.get("generationConfig", {})


class Chat:
    """Simula la transcripción y la respuesta del chat (servicio_chat.enviar_http)."""

    def __init__(self) -> None:
        self.idioma = "es"
        self.transcripcion = PREGUNTA
        self.respuesta = RESPUESTA

    def __call__(self, url, cuerpo, cabeceras):
        if es_transcripcion(cuerpo):
            texto = json.dumps(
                {"transcripcion": self.transcripcion, "idioma": self.idioma, "ambito": "DENTRO"}
            )
        else:
            texto = self.respuesta
        return {"candidates": [{"content": {"parts": [{"text": texto}]}}]}


class Tts:
    """Simula Gemini TTS por sus dos URL: Interactions (el modelo va en el cuerpo) y
    generateContent (el modelo va en la URL). `por_modelo[modelo]`: respuesta, excepción o
    función (cuerpo) -> dict. Cada llamada guarda (modelo, cuerpo, cabeceras, límite, url)."""

    def __init__(self) -> None:
        self.llamadas: list[tuple[str, dict, dict, float, str]] = []
        self.por_modelo: dict[str, object] = {m: respuesta_de(m, wav_falso()) for m in MODELOS}
        # Lo que dejó `sin_voz_natural_real` antes de este simulador (se completa en la fixture).
        self.bloqueo_conftest: object = None

    def __call__(self, url, cuerpo, cabeceras, tiempo_limite):
        if url == servicio_tts.URL_INTERACCIONES:
            modelo = cuerpo["model"]
        else:
            assert url.endswith(":generateContent")
            modelo = url.split("/models/")[1].split(":")[0]
        self.llamadas.append((modelo, cuerpo, cabeceras, tiempo_limite, url))
        valor = self.por_modelo.get(modelo, servicio_tts.ErrorTts("HTTP 404"))
        if isinstance(valor, Exception):
            raise valor
        if callable(valor):
            return valor(cuerpo)
        return valor

    def modelos(self) -> list[str]:
        return [m for m, *_ in self.llamadas]


@pytest.fixture
def chat(monkeypatch) -> Chat:
    simulado = Chat()
    monkeypatch.setattr(servicio_chat, "enviar_http", simulado)
    return simulado


@pytest.fixture(autouse=True)
def tts(sin_voz_natural_real, monkeypatch, caplog) -> Tts:
    limite_chat.reiniciar()
    caplog.set_level(logging.NOTSET)
    monkeypatch.setenv("GEMINI_API_KEY", "clave-gemini-simulada")
    monkeypatch.setenv("OPENROUTER_API_KEY", "clave-openrouter-simulada")
    for variable in (
        "CHAT_VOZ",
        "CHAT_VOZ_TTS",
        "CHAT_VOZ_TTS_VOZ",
        "CHAT_VOZ_TTS_MODELOS",
        "CHAT_TOPE_VOZ_DIARIO",
        "CHAT_TOPE_DIARIO",
    ):
        monkeypatch.delenv(variable, raising=False)
    monkeypatch.setattr(servicio_chat, "base_conocimiento", lambda: "Base del Centro")
    simulado = Tts()
    simulado.bloqueo_conftest = servicio_tts.enviar_tts
    monkeypatch.setattr(servicio_tts, "enviar_tts", simulado)
    yield simulado
    limite_chat.reiniciar()
    # Nada del texto ni del audio en los registros: solo el modelo y un motivo fijo.
    for registro in caplog.get_records("call"):
        formateado = logging.Formatter().format(registro) + repr(registro.args)
        for privado in (PREGUNTA, RESPUESTA, MARCA_AUDIO.decode(), MARCA_TTS.decode()):
            assert privado not in formateado
        assert base64.b64encode(MARCA_TTS).decode("ascii")[:16] not in formateado


def consulta(idioma: str = "es") -> dict:
    return {
        "cliente": str(uuid4()),
        "mensajes": [],
        "idioma": idioma,
        "audio": {"formato": "m4a", "datos": AUDIO_PREGUNTA},
    }


def audio_de(r) -> bytes:
    audio = r.json()["audio"]
    assert audio["formato"] == "wav"
    return base64.b64decode(audio["datos"], validate=True)


def abrir_wav(datos: bytes) -> wave.Wave_read:
    return wave.open(io.BytesIO(datos), "rb")


# ---------------------------------------------------------------------------
# Audio presente
# ---------------------------------------------------------------------------
def test_respuesta_trae_audio_wav_valido(cliente, chat, tts):
    r = cliente.post(RUTA, json=consulta())
    assert r.status_code == 200
    cuerpo = r.json()
    assert cuerpo["respuesta"] == RESPUESTA
    with abrir_wav(audio_de(r)) as wav:
        assert (wav.getnchannels(), wav.getsampwidth(), wav.getframerate()) == (1, 2, 24000)
        assert wav.readframes(wav.getnframes()) == MARCA_TTS * 8
    assert tts.modelos() == [MODELOS[0]]
    modelo, enviado, cabeceras, limite, url = tts.llamadas[0]
    assert url == "https://generativelanguage.googleapis.com/v1beta/interactions"
    assert cabeceras == {"x-goog-api-key": "clave-gemini-simulada"}
    assert limite == servicio_tts.TIEMPO_LIMITE_TTS_SEGUNDOS
    # Cuerpo exacto: el texto es solo la respuesta limpia; el estilo va en la anotación.
    assert enviado == cuerpo_interacciones(modelo, RESPUESTA, ESTILO_ES, "Sulafat")


def test_respuesta_en_ingles_lleva_el_estilo_en_ingles(cliente, chat, tts):
    chat.idioma = "en"
    chat.transcripcion = "Which birds can I see?"
    chat.respuesta = "You can see the kingfisher."
    r = cliente.post(RUTA, json=consulta(idioma="es"))
    assert r.status_code == 200 and r.json()["idioma"] == "en"
    modelo, enviado, *_ = tts.llamadas[0]
    assert enviado == cuerpo_interacciones(
        modelo, "You can see the kingfisher.", ESTILO_EN, "Sulafat"
    )
    assert "chilen" not in json.dumps(enviado, ensure_ascii=False).lower()


def test_el_texto_se_envia_limpio_para_voz(cliente, chat, tts):
    chat.respuesta = "**Martín pescador** 😀 en [la web](https://ejemplo.cl)"
    r = cliente.post(RUTA, json=consulta())
    assert r.json()["respuesta"] == "Martín pescador en la web."
    texto = tts.llamadas[0][1]["input"][0]["content"][0]["text"]
    assert texto == "Martín pescador en la web."


def test_el_31_sigue_por_generate_content_con_solo_el_texto(cliente, chat, tts):
    tts.por_modelo[MODELOS[0]] = servicio_tts.ErrorTts("HTTP 429")
    tts.por_modelo[MODELOS[1]] = servicio_tts.ErrorTts("HTTP 503")
    r = cliente.post(RUTA, json={**consulta(), "voz": "Kore"})
    assert r.status_code == 200 and r.json()["audio"] is not None
    assert tts.modelos() == list(MODELOS)
    assert [ll[4] for ll in tts.llamadas] == [
        servicio_tts.URL_INTERACCIONES,
        servicio_tts.URL_INTERACCIONES,
        URL_GENERATE,
    ]
    enviado = tts.llamadas[2][1]
    # Sin dirección de estilo: con generateContent el modelo la leía en voz alta.
    assert enviado == {
        "contents": [{"parts": [{"text": RESPUESTA}]}],
        "generationConfig": {
            "responseModalities": ["AUDIO"],
            "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": "Kore"}}},
        },
    }


def test_se_toma_el_ultimo_audio_de_los_steps(tts):
    primero, ultimo = b"\x01\x00" * 50, b"\x02\x00" * 60
    tts.por_modelo[MODELOS[0]] = {
        "steps": [
            {"type": "user_input", "content": [bloque_audio(b"\x09\x00" * 10)]},
            {"type": "model_output", "content": [bloque_audio(wav_falso(primero))]},
            {"type": "thought", "content": [{"type": "text", "text": "pensando"}]},
            {
                "type": "model_output",
                "content": [{"type": "text", "text": "x"}, bloque_audio(wav_falso(ultimo))],
            },
        ]
    }
    datos = servicio_tts.sintetizar_voz("Hola.", "es")
    assert datos is not None
    with abrir_wav(datos) as wav:
        assert wav.readframes(wav.getnframes()) == ultimo
    assert tts.modelos() == [MODELOS[0]]


def test_pcm_sin_cabecera_se_envuelve_en_wav(cliente, chat, tts):
    pcm = MARCA_TTS * 4
    tts.por_modelo[MODELOS[0]] = respuesta_interacciones(pcm, "audio/L16;codec=pcm;rate=24000")
    r = cliente.post(RUTA, json=consulta())
    datos = audio_de(r)
    assert datos[:4] == b"RIFF" and datos[8:12] == b"WAVE"
    assert struct.unpack("<I", datos[4:8])[0] == 36 + len(pcm)
    with abrir_wav(datos) as wav:
        assert (wav.getnchannels(), wav.getsampwidth(), wav.getframerate()) == (1, 2, 24000)
        assert wav.readframes(wav.getnframes()) == pcm


@pytest.mark.parametrize("modelo", [MODELOS[0], MODELO_GENERATE])
def test_pcm_respeta_la_frecuencia_del_mime(monkeypatch, tts, modelo):
    monkeypatch.setenv("CHAT_VOZ_TTS_MODELOS", modelo)
    tts.por_modelo[modelo] = respuesta_de(modelo, b"\x01\x00" * 100, "audio/pcm;rate=16000")
    datos = servicio_tts.sintetizar_voz("Hola.", "es")
    assert datos is not None
    with abrir_wav(datos) as wav:
        assert wav.getframerate() == 16000


def test_audio_que_no_es_wav_ni_pcm_pasa_al_siguiente(tts):
    tts.por_modelo[MODELOS[0]] = respuesta_interacciones(b"ID3" + MARCA_TTS, "audio/mpeg")
    assert servicio_tts.sintetizar_voz("Hola.", "es") is not None
    assert tts.modelos() == list(MODELOS[:2])
    assert servicio_tts.agotado_hasta(MODELOS[0]) is None


# ---------------------------------------------------------------------------
# Rotación de modelos
# ---------------------------------------------------------------------------
def test_429_marca_agotado_hasta_medianoche_del_pacifico(cliente, chat, tts, reloj_falso):
    # 20-12-2026 10:00 UTC = 02:00 en el Pacífico (PST, UTC-8): se reinicia el 21-12, 08:00 UTC.
    reloj_falso.actual = datetime(2026, 12, 20, 10, 0, tzinfo=UTC)
    tts.por_modelo[MODELOS[0]] = servicio_tts.ErrorTts("HTTP 429")
    r = cliente.post(RUTA, json=consulta())
    assert r.status_code == 200 and r.json()["audio"] is not None
    assert tts.modelos() == [MODELOS[0], MODELOS[1]]
    medianoche = datetime(2026, 12, 21, 8, 0, tzinfo=UTC)
    assert servicio_tts.agotado_hasta(MODELOS[0]) == medianoche

    # Mientras siga agotado, ni se intenta.
    tts.llamadas.clear()
    reloj_falso.actual = datetime(2026, 12, 21, 7, 59, tzinfo=UTC)
    assert cliente.post(RUTA, json=consulta()).json()["audio"] is not None
    assert tts.modelos() == [MODELOS[1]]

    # Pasada la medianoche del Pacífico vuelve a ser el primero.
    tts.llamadas.clear()
    tts.por_modelo[MODELOS[0]] = respuesta_interacciones(wav_falso())
    reloj_falso.actual = medianoche
    assert cliente.post(RUTA, json=consulta()).json()["audio"] is not None
    assert tts.modelos() == [MODELOS[0]]
    assert servicio_tts.agotado_hasta(MODELOS[0]) is None


@pytest.mark.parametrize(
    ("momento", "esperado"),
    [
        # Invierno (PST, UTC-8).
        (datetime(2026, 12, 20, 7, 59, tzinfo=UTC), datetime(2026, 12, 20, 8, 0, tzinfo=UTC)),
        (datetime(2026, 12, 20, 8, 0, tzinfo=UTC), datetime(2026, 12, 21, 8, 0, tzinfo=UTC)),
        # Verano (PDT, UTC-7).
        (datetime(2026, 7, 1, 12, 0, tzinfo=UTC), datetime(2026, 7, 2, 7, 0, tzinfo=UTC)),
    ],
)
def test_proxima_medianoche_del_pacifico(momento, esperado):
    assert servicio_tts.proxima_medianoche_pacifico(momento) == esperado


@pytest.mark.parametrize(
    "fallo",
    [
        servicio_tts.ErrorTts("HTTP 500"),
        servicio_tts.ErrorTts("tiempo agotado"),
        servicio_tts.ErrorTts("sin conexión"),
        # Interactions sin audio o con una forma desconocida: fallo de ese modelo.
        {"steps": []},
        {"steps": [{"type": "model_output", "content": [{"type": "text", "text": "sin audio"}]}]},
        {"steps": [{"type": "model_output", "content": [{"type": "audio", "data": ""}]}]},
        {"steps": [{"type": "user_input", "content": [bloque_audio(wav_falso())]}]},
        {"steps": [{"type": "model_output", "content": "audio"}]},
        {"steps": "no es lista"},
        {"outputs": [bloque_audio(wav_falso())]},
        respuesta_tts(wav_falso()),
        {},
    ],
)
def test_error_o_tiempo_pasa_al_siguiente_sin_marcar_agotado(cliente, chat, tts, fallo):
    tts.por_modelo[MODELOS[0]] = fallo
    r = cliente.post(RUTA, json=consulta())
    assert r.status_code == 200 and r.json()["audio"] is not None
    assert tts.modelos() == [MODELOS[0], MODELOS[1]]
    assert servicio_tts.agotado_hasta(MODELOS[0]) is None


@pytest.mark.parametrize(
    "fallo",
    [{"candidates": []}, {"candidates": [{"content": {"parts": [{"text": "sin audio"}]}}]}],
)
def test_generate_content_sin_audio_pasa_al_siguiente(monkeypatch, tts, fallo):
    monkeypatch.setenv("CHAT_VOZ_TTS_MODELOS", f"{MODELO_GENERATE},{MODELOS[1]}")
    tts.por_modelo[MODELO_GENERATE] = fallo
    assert servicio_tts.sintetizar_voz("Hola.", "es") is not None
    assert tts.modelos() == [MODELO_GENERATE, MODELOS[1]]
    assert servicio_tts.agotado_hasta(MODELO_GENERATE) is None


def test_respuesta_tardia_cuenta_como_tiempo_agotado(monkeypatch, tts):
    reloj = {"t": 1000.0}
    monkeypatch.setattr(servicio_tts.time, "monotonic", lambda: reloj["t"])

    def lenta(cuerpo):
        reloj["t"] += servicio_tts.TIEMPO_LIMITE_TTS_SEGUNDOS + 1
        return respuesta_interacciones(wav_falso())

    tts.por_modelo[MODELOS[0]] = lenta
    assert servicio_tts.sintetizar_voz("Hola.", "es") is not None
    assert tts.modelos() == [MODELOS[0], MODELOS[1]]
    # El segundo intento solo dispone de lo que queda del presupuesto total.
    restante = servicio_tts.PRESUPUESTO_TTS_SEGUNDOS - (servicio_tts.TIEMPO_LIMITE_TTS_SEGUNDOS + 1)
    assert tts.llamadas[1][3] == pytest.approx(restante)


def test_sin_presupuesto_no_se_prueba_otro_modelo(monkeypatch, tts):
    reloj = {"t": 0.0}
    monkeypatch.setattr(servicio_tts.time, "monotonic", lambda: reloj["t"])

    def muy_lenta(cuerpo):
        reloj["t"] += servicio_tts.PRESUPUESTO_TTS_SEGUNDOS
        raise servicio_tts.ErrorTts("tiempo agotado")

    tts.por_modelo[MODELOS[0]] = muy_lenta
    assert servicio_tts.sintetizar_voz("Hola.", "es") is None
    assert tts.modelos() == [MODELOS[0]]


def test_todos_fallan_audio_null_y_200(cliente, chat, tts):
    tts.por_modelo = {
        MODELOS[0]: servicio_tts.ErrorTts("HTTP 429"),
        MODELOS[1]: servicio_tts.ErrorTts("HTTP 503"),
        MODELOS[2]: servicio_tts.ErrorTts("tiempo agotado"),
    }
    r = cliente.post(RUTA, json=consulta())
    assert r.status_code == 200
    assert r.json()["respuesta"] == RESPUESTA
    assert r.json()["audio"] is None
    assert tts.modelos() == list(MODELOS)


def test_error_inesperado_no_llega_a_la_ruta(cliente, chat, tts):
    tts.por_modelo[MODELOS[0]] = RuntimeError("fallo interno")
    r = cliente.post(RUTA, json=consulta())
    assert r.status_code == 200 and r.json()["audio"] is None


def test_los_registros_solo_dicen_modelo_y_motivo(cliente, chat, tts, caplog):
    tts.por_modelo[MODELOS[0]] = servicio_tts.ErrorTts("HTTP 429")
    tts.por_modelo[MODELOS[1]] = servicio_tts.ErrorTts("detalle con texto externo")
    cliente.post(RUTA, json=consulta())
    mensajes = [r.getMessage() for r in caplog.records if "Voz natural" in r.getMessage()]
    assert mensajes == [
        f"Voz natural: falló {MODELOS[0]} (cuota agotada hasta la medianoche del Pacífico)",
        f"Voz natural: falló {MODELOS[1]} (proveedor no disponible)",
    ]


# ---------------------------------------------------------------------------
# Cuándo no se sintetiza
# ---------------------------------------------------------------------------
def test_interruptor_apagado_devuelve_audio_null_sin_llamar(cliente, chat, tts, monkeypatch):
    monkeypatch.setenv("CHAT_VOZ_TTS", "0")
    r = cliente.post(RUTA, json=consulta())
    assert r.status_code == 200 and r.json()["audio"] is None
    assert tts.llamadas == []


def test_escuchado_false_no_llama_al_tts(cliente, chat, tts):
    chat.transcripcion = "..."
    r = cliente.post(RUTA, json=consulta())
    assert r.status_code == 200
    assert r.json()["escuchado"] is False and r.json()["audio"] is None
    assert tts.llamadas == []


def test_texto_largo_no_se_sintetiza(cliente, chat, tts):
    chat.respuesta = "El recorrido es muy completo. " * 30  # ~900 caracteres
    r = cliente.post(RUTA, json=consulta())
    assert len(r.json()["respuesta"]) > servicio_tts.MAXIMO_CARACTERES_TTS
    assert r.json()["audio"] is None
    assert tts.llamadas == []


def test_sin_clave_de_gemini_no_hay_voz_natural(monkeypatch, tts):
    monkeypatch.delenv("GEMINI_API_KEY")
    assert servicio_tts.sintetizar_voz("Hola.", "es") is None
    assert tts.llamadas == []


# ---------------------------------------------------------------------------
# Variables
# ---------------------------------------------------------------------------
@pytest.mark.parametrize(
    ("valor", "esperada"),
    [("Kore", "Kore"), ("kore", "Kore"), ("NoExiste", "Sulafat"), ("", "Sulafat")],
)
def test_voz_configurada_valida_contra_la_lista(monkeypatch, tts, valor, esperada):
    monkeypatch.setenv("CHAT_VOZ_TTS_VOZ", valor)
    servicio_tts.sintetizar_voz("Hola.", "es")
    assert _voz_enviada(tts.llamadas[0]) == esperada
    assert len(servicio_tts.VOCES_TTS) == 30


# ---------------------------------------------------------------------------
# Voz elegida por el visitante (ConsultaVoz.voz)
# ---------------------------------------------------------------------------
def _voz_enviada(llamada) -> str:
    cuerpo = llamada[1]
    if "generation_config" in cuerpo:  # Interactions
        [voz] = cuerpo["generation_config"]["speech_config"]
        return voz["voice"]
    configuracion = cuerpo["generationConfig"]["speechConfig"]
    return configuracion["voiceConfig"]["prebuiltVoiceConfig"]["voiceName"]


@pytest.mark.parametrize("voz", ["Achird", "Puck", "Kore", "Zephyr"])
def test_voz_elegida_llega_al_tts(cliente, chat, tts, monkeypatch, voz):
    # La elección del visitante manda sobre la variable del servidor.
    monkeypatch.setenv("CHAT_VOZ_TTS_VOZ", "Charon")
    r = cliente.post(RUTA, json={**consulta(), "voz": voz})
    assert r.status_code == 200 and r.json()["audio"] is not None
    assert [_voz_enviada(llamada) for llamada in tts.llamadas] == [voz]


def test_voz_elegida_se_mantiene_al_rotar_modelos(cliente, chat, tts):
    tts.por_modelo[MODELOS[0]] = servicio_tts.ErrorTts("HTTP 429")
    tts.por_modelo[MODELOS[1]] = {"steps": []}
    r = cliente.post(RUTA, json={**consulta(), "voz": "Puck"})
    assert r.status_code == 200 and r.json()["audio"] is not None
    # La misma voz en las dos formas de llamada (Interactions y generateContent).
    assert [_voz_enviada(llamada) for llamada in tts.llamadas] == ["Puck", "Puck", "Puck"]


def test_voz_telefono_no_llama_al_tts(cliente, chat, tts):
    r = cliente.post(RUTA, json={**consulta(), "voz": "telefono"})
    assert r.status_code == 200
    cuerpo = r.json()
    assert cuerpo["respuesta"] == RESPUESTA and cuerpo["escuchado"] is True
    assert cuerpo["audio"] is None
    assert tts.llamadas == []


@pytest.mark.parametrize("cuerpo_extra", [{}, {"voz": None}])
def test_voz_ausente_o_null_usa_la_del_servidor(cliente, chat, tts, monkeypatch, cuerpo_extra):
    r = cliente.post(RUTA, json={**consulta(), **cuerpo_extra})
    assert r.status_code == 200 and r.json()["audio"] is not None
    assert _voz_enviada(tts.llamadas[0]) == "Sulafat"

    tts.llamadas.clear()
    monkeypatch.setenv("CHAT_VOZ_TTS_VOZ", "Kore")
    cliente.post(RUTA, json={**consulta(), **cuerpo_extra})
    assert _voz_enviada(tts.llamadas[0]) == "Kore"


@pytest.mark.parametrize(
    "voz",
    ["VozInventada-913", "sulafat", "Telefono", "", " Puck", 7, ["Puck"], {"nombre": "Puck"}],
)
def test_voz_invalida_422_sin_eco_ni_llamadas(cliente, tts, monkeypatch, voz):
    llamadas_chat: list[object] = []
    monkeypatch.setattr(servicio_chat, "enviar_http", lambda *a: llamadas_chat.append(a))
    r = cliente.post(RUTA, json={**consulta(), "voz": voz})
    assert r.status_code == 422
    assert r.json()["errores"] == [{"campo": "cuerpo.voz", "mensaje": "valor no permitido"}]
    assert "VozInventada-913" not in r.text
    assert AUDIO_PREGUNTA[:16] not in r.text
    assert llamadas_chat == [] and tts.llamadas == []


def test_sintetizar_voz_ignora_una_voz_que_no_es_prebuilt(tts):
    # Defensa en profundidad: el servicio nunca envía un nombre fuera de la lista.
    assert servicio_tts.sintetizar_voz("Hola.", "es", "telefono") is not None
    assert _voz_enviada(tts.llamadas[0]) == "Sulafat"


def test_la_fixture_del_conftest_bloquea_las_dos_urls(monkeypatch, tts):
    # Las dos formas pasan por enviar_tts, que `sin_voz_natural_real` reemplaza: nada sale a la red.
    def sin_red(*_args, **_kwargs):
        raise AssertionError("llamada real a la red")

    monkeypatch.setattr(servicio_tts.urllib.request, "urlopen", sin_red)
    urls: list[str] = []

    def bloqueo_espiado(url, cuerpo, cabeceras, tiempo_limite):
        urls.append(url)
        return tts.bloqueo_conftest(url, cuerpo, cabeceras, tiempo_limite)

    monkeypatch.setattr(servicio_tts, "enviar_tts", bloqueo_espiado)
    assert servicio_tts.sintetizar_voz("Hola.", "es") is None
    assert urls == [servicio_tts.URL_INTERACCIONES, servicio_tts.URL_INTERACCIONES, URL_GENERATE]


def test_lista_de_modelos_configurable(monkeypatch, tts):
    monkeypatch.setenv("CHAT_VOZ_TTS_MODELOS", " otro-tts , ../malo, otro-tts,segundo-tts ")
    tts.por_modelo = {
        "otro-tts": servicio_tts.ErrorTts("HTTP 500"),
        "segundo-tts": respuesta_tts(wav_falso()),
    }
    assert servicio_tts.sintetizar_voz("Hola.", "es") is not None
    assert tts.modelos() == ["otro-tts", "segundo-tts"]
