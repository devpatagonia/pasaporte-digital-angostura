"""Modo voz del asistente (POST /api/v1/chat/voz; 10_voz.md).

Proveedores simulados: sin llamadas reales ni costo.
"""

import base64
import json
import logging
from uuid import uuid1, uuid4

import pytest
from pydantic import ValidationError

from app import limite_chat, servicio_chat
from app.errores import MENSAJES_HTTP
from app.esquemas import ConsultaVoz

RUTA = "/api/v1/chat/voz"
# Solo bytes sintéticos en memoria, con una marca reconocible incluso si se trunca un registro.
MARCA = b"marca-privada-del-audio-987654321"
FIRMAS = {
    "m4a": b"\x00\x00\x00\x18ftypM4A ",
    "aac": b"\xff\xf1\x50\x80",
    "wav": b"RIFF\x24\x00\x00\x00WAVEfmt ",
}
DATOS = {f: base64.b64encode(firma + MARCA * 10).decode("ascii") for f, firma in FIRMAS.items()}
PREGUNTA = "¿Cuántas estaciones tiene el recorrido?"
RESPUESTA = "El recorrido tiene ocho estaciones."
# Lo que dijo y lo que se respondió tampoco debe quedar en los registros.
PRIVADOS = (MARCA.decode(), PREGUNTA, RESPUESTA)


def consulta(formato="m4a", identificador=None, mensajes=None, idioma="es"):
    return {
        "cliente": str(identificador or uuid4()),
        "mensajes": mensajes if mensajes is not None else [],
        "idioma": idioma,
        "audio": {"formato": formato, "datos": DATOS[formato]},
    }


def gemini(texto):
    return {"candidates": [{"content": {"parts": [{"text": texto}]}}]}


def openrouter(texto):
    return {"choices": [{"message": {"content": texto}}]}


def oido(transcripcion=PREGUNTA, idioma="es", ambito="DENTRO"):
    return json.dumps({"transcripcion": transcripcion, "idioma": idioma, "ambito": ambito})


def es_transcripcion(cuerpo):
    return "responseSchema" in cuerpo.get("generationConfig", {}) or "response_format" in cuerpo


def sin_rastros(texto):
    for datos in DATOS.values():
        # Ventanas solapadas para detectar también fragmentos del comienzo, medio o final.
        assert all(datos[i : i + 12] not in texto for i in range(0, len(datos) - 11, 4))
    assert MARCA.decode() not in texto


class Proveedor:
    """Simula Gemini y OpenRouter. Cada respuesta: un texto o una función (url, cuerpo) -> dict."""

    def __init__(self):
        self.llamadas = []
        self.transcripcion = oido()
        self.respuesta = RESPUESTA

    def __call__(self, url, cuerpo, cabeceras):
        self.llamadas.append((url, cuerpo))
        valor = self.transcripcion if es_transcripcion(cuerpo) else self.respuesta
        if callable(valor):
            return valor(url, cuerpo)
        return gemini(valor) if "googleapis" in url else openrouter(valor)

    def generaciones(self):
        return [c for _, c in self.llamadas if not es_transcripcion(c)]

    def transcripciones(self):
        return [(u, c) for u, c in self.llamadas if es_transcripcion(c)]


@pytest.fixture(autouse=True)
def proveedor(monkeypatch, caplog):
    limite_chat.reiniciar()
    caplog.set_level(logging.NOTSET)
    monkeypatch.setenv("GEMINI_API_KEY", "clave-gemini-simulada")
    monkeypatch.setenv("OPENROUTER_API_KEY", "clave-openrouter-simulada")
    monkeypatch.setenv("CHAT_BUSQUEDA_WEB", "1")
    for variable in (
        "CHAT_VOZ",
        "CHAT_VOZ_TTS",
        "CHAT_VOZ_TTS_VOZ",
        "CHAT_VOZ_TTS_MODELOS",
        "CHAT_TOPE_VOZ_DIARIO",
        "CHAT_TOPE_WEB_DIARIO",
        "CHAT_TOPE_DIARIO",
    ):
        monkeypatch.delenv(variable, raising=False)
    monkeypatch.setattr(servicio_chat, "base_conocimiento", lambda: "Base del Centro")

    def filtro_prohibido(*args, **kwargs):
        pytest.fail("El modo voz no debe volver a llamar al filtro del chat escrito")

    monkeypatch.setattr(servicio_chat, "esta_en_el_ambito", filtro_prohibido)
    simulado = Proveedor()
    monkeypatch.setattr(servicio_chat, "enviar_http", simulado)
    yield simulado
    limite_chat.reiniciar()
    for registro in caplog.get_records("call"):
        formateado = logging.Formatter().format(registro) + repr(registro.args)
        sin_rastros(formateado)
        for privado in PRIVADOS:
            assert privado not in formateado


# ---------------------------------------------------------------------------
# Turno completo
# ---------------------------------------------------------------------------
@pytest.mark.parametrize(
    ("formato", "mime"), [("m4a", "audio/mp4"), ("aac", "audio/aac"), ("wav", "audio/wav")]
)
def test_turno_con_gemini_transcribe_filtra_y_responde_en_modo_voz(
    cliente, proveedor, formato, mime
):
    previos = [
        {"rol": "usuario", "texto": "Hola"},
        {"rol": "asistente", "texto": "Hola, ¿en qué te ayudo?"},
    ]
    r = cliente.post(RUTA, json=consulta(formato, mensajes=previos))
    assert r.status_code == 200
    assert r.json() == {
        "escuchado": True,
        "transcripcion": PREGUNTA,
        "idioma": "es",
        "respuesta": RESPUESTA,
        "fuentes": [],
        "audio": None,
    }
    assert len(proveedor.llamadas) == 2
    (url, transcripcion), (_, generacion) = proveedor.llamadas
    assert "googleapis" in url
    partes = transcripcion["contents"][0]["parts"]
    assert partes[1] == {"inline_data": {"mime_type": mime, "data": DATOS[formato]}}
    assert "Visitante: Hola" in partes[0]["text"]
    configuracion = transcripcion["generationConfig"]
    assert configuracion["temperature"] == 0
    assert configuracion["responseMimeType"] == "application/json"
    assert configuracion["responseSchema"] == servicio_chat.ESQUEMA_TRANSCRIPCION_GEMINI
    assert "tools" not in transcripcion
    assert servicio_chat.CRITERIOS_ALCANCE in transcripcion["systemInstruction"]["parts"][0]["text"]
    # La respuesta lleva el historial y la transcripción como última pregunta, sin audio.
    assert generacion["contents"] == [
        {"role": "user", "parts": [{"text": "Hola"}]},
        {"role": "model", "parts": [{"text": "Hola, ¿en qué te ayudo?"}]},
        {"role": "user", "parts": [{"text": PREGUNTA}]},
    ]
    sistema = generacion["systemInstruction"]["parts"][0]["text"]
    assert servicio_chat.REGLAS_FORMATO_VOZ in sistema
    assert "SUGERENCIAS: <pregunta 1>" not in sistema
    assert "FORMATO: la aplicación" not in sistema
    assert "Base del Centro" in sistema
    sin_rastros(json.dumps(generacion))


def test_contexto_del_filtro_son_las_ultimas_cuatro_intervenciones(cliente, proveedor):
    previos = []
    for i in range(5):
        previos += [
            {"rol": "usuario", "texto": f"pregunta {i}"},
            {"rol": "asistente", "texto": f"respuesta {i}"},
        ]
    assert cliente.post(RUTA, json=consulta(mensajes=previos)).status_code == 200
    _, transcripcion = proveedor.transcripciones()[0]
    contexto = transcripcion["contents"][0]["parts"][0]["text"]
    assert "pregunta 3" in contexto and "respuesta 4" in contexto
    assert "respuesta 2" not in contexto


def test_el_chat_escrito_conserva_sus_instrucciones():
    # El modo voz reemplaza formato y sugerencias solo en su turno; el chat escrito no cambia.
    assert "SUGERENCIAS: <pregunta 1>" in servicio_chat.INSTRUCCIONES_BASE
    assert "FORMATO: la aplicación" in servicio_chat.INSTRUCCIONES_BASE
    assert servicio_chat.REGLAS_FORMATO_VOZ not in servicio_chat.INSTRUCCIONES_BASE
    assert servicio_chat.INSTRUCCIONES_CLASIFICADOR.startswith("Eres un filtro de alcance")
    assert servicio_chat.CRITERIOS_ALCANCE in servicio_chat.INSTRUCCIONES_CLASIFICADOR
    assert servicio_chat.INSTRUCCIONES_CLASIFICADOR.rstrip().endswith("Si dudas, responde FUERA.")


def test_modo_voz_sin_sugerencias_ni_markdown_ni_enlaces(cliente, proveedor):
    proveedor.respuesta = (
        "### Estaciones\n**El recorrido** tiene _ocho_ estaciones 😀:\n- Ciclo de la vida\n"
        "1. Flora local\nMás en [el sitio](https://ejemplo.cl/x) o www.ejemplo.cl `codigo`\n"
        "SUGERENCIAS: ¿Qué aves hay? | ¿Dónde como? | ¿Cómo llego?"
    )
    r = cliente.post(RUTA, json=consulta())
    assert r.status_code == 200
    respuesta = r.json()["respuesta"]
    assert respuesta == (
        "Estaciones. El recorrido tiene ocho estaciones: Ciclo de la vida. Flora local. "
        "Más en el sitio o codigo."
    )
    for prohibido in ("*", "#", "_", "`", "http", "www", "SUGERENCIAS", "¿Qué aves", "😀", "["):
        assert prohibido not in respuesta
    assert "sugerencias" not in r.json()


def test_limpiar_para_voz_conserva_texto_y_grados():
    assert (
        servicio_chat.limpiar_para_voz("Hoy hay 20 °C ☀️ en **Quilaco**")
        == "Hoy hay 20 °C en Quilaco."
    )
    assert servicio_chat.limpiar_para_voz("Según la web: abre a las nueve.") == (
        "Según la web: abre a las nueve."
    )
    assert servicio_chat.limpiar_para_voz("| a | b |\n|---|---|\n| c | d |") == "a b. c d."
    assert servicio_chat.limpiar_para_voz("🎉 ✅") == ""


# ---------------------------------------------------------------------------
# Casos sin respuesta generada
# ---------------------------------------------------------------------------
@pytest.mark.parametrize("transcripcion", ["", "   ", "...", "¿?"])
def test_sin_voz_responde_escuchado_false_sin_generar(cliente, proveedor, transcripcion):
    proveedor.transcripcion = oido(transcripcion, "en", "FUERA")
    r = cliente.post(RUTA, json=consulta(idioma="es"))
    assert r.status_code == 200
    assert r.json() == {
        "escuchado": False,
        "transcripcion": "",
        "idioma": "es",
        "respuesta": "",
        "fuentes": [],
        "audio": None,
    }
    assert len(proveedor.llamadas) == 1


@pytest.mark.parametrize(
    ("idioma", "esperado"),
    [
        ("es", servicio_chat.RESPUESTA_FUERA_DE_ALCANCE),
        ("en", servicio_chat.MENSAJES_INGLESES[servicio_chat.RESPUESTA_FUERA_DE_ALCANCE]),
    ],
)
def test_fuera_de_alcance_mensaje_fijo_en_el_idioma_oido(cliente, proveedor, idioma, esperado):
    proveedor.transcripcion = oido("Dame una receta de panqueques", idioma, "FUERA")
    r = cliente.post(RUTA, json=consulta(idioma="es"))
    assert r.status_code == 200
    assert r.json()["respuesta"] == esperado
    assert r.json()["idioma"] == idioma
    assert r.json()["escuchado"] is True
    assert proveedor.generaciones() == []


def test_transcripcion_larga_recibe_mensaje_fijo_y_se_recorta(cliente, proveedor):
    proveedor.transcripcion = oido("palabra " * 80)
    r = cliente.post(RUTA, json=consulta())
    assert r.status_code == 200
    cuerpo = r.json()
    assert cuerpo["respuesta"] == servicio_chat.RESPUESTA_TRANSCRIPCION_LARGA
    assert len(cuerpo["transcripcion"]) <= 500
    assert cuerpo["transcripcion"].endswith("…")
    assert proveedor.generaciones() == []


def test_idioma_efectivo_es_el_de_la_transcripcion(cliente, proveedor):
    proveedor.transcripcion = oido("How many stations does the route have?", "en")
    r = cliente.post(RUTA, json=consulta(idioma="es"))
    assert r.json()["idioma"] == "en"
    sistema = proveedor.generaciones()[0]["systemInstruction"]["parts"][0]["text"]
    assert "en inglés" in sistema


def test_marca_fuera_del_destino_se_respeta(cliente, proveedor):
    proveedor.respuesta = "FUERA_DEL_DESTINO: la Central Ralco, en Alto Biobío"
    r = cliente.post(RUTA, json=consulta())
    assert r.json()["respuesta"].startswith("Parece ser la Central Ralco")
    assert "FUERA_DEL_DESTINO" not in r.json()["respuesta"]


# ---------------------------------------------------------------------------
# Sin datos en la base: reintento con la web y sus cuotas
# ---------------------------------------------------------------------------
def _respuesta_web(url, cuerpo):
    if "tools" not in cuerpo:
        return gemini("SIN_DATOS_EN_LA_BASE")
    candidato = gemini("Según la web: el alcalde es **Fulano**. No está validado por el Centro.")
    candidato["candidates"][0]["groundingMetadata"] = {
        "groundingChunks": [{"web": {"title": "Municipalidad", "uri": "https://quilaco.cl/"}}]
    }
    return candidato


def test_sin_datos_reintenta_con_la_web_y_usa_la_cuota_web(cliente, proveedor):
    proveedor.respuesta = _respuesta_web
    identificador = uuid4()
    r = cliente.post(RUTA, json=consulta(identificador=identificador))
    assert r.status_code == 200
    assert (
        r.json()["respuesta"]
        == "Según la web: el alcalde es Fulano. No está validado por el Centro."
    )
    assert r.json()["fuentes"] == [{"titulo": "Municipalidad", "url": "https://quilaco.cl/"}]
    con_web = proveedor.generaciones()[-1]
    assert con_web["tools"] == [{"google_search": {}}]
    assert servicio_chat.MOTIVO_WEB_SIN_DATOS in con_web["systemInstruction"]["parts"][0]["text"]
    assert servicio_chat.REGLAS_FORMATO_VOZ in con_web["systemInstruction"]["parts"][0]["text"]
    assert len(limite_chat._web_por_cliente[str(identificador)]) == 1


def test_sin_datos_y_sin_cuota_web_responde_mensaje_fijo(cliente, proveedor):
    proveedor.respuesta = _respuesta_web
    identificador = uuid4()
    for _ in range(limite_chat.MAXIMO_WEB_CLIENTE_MINUTO):
        limite_chat.limitar_busqueda_web(str(identificador))
    r = cliente.post(RUTA, json=consulta(identificador=identificador))
    assert r.status_code == 200
    assert r.json()["respuesta"] == servicio_chat.MENSAJE_SIN_DATOS
    assert len(proveedor.generaciones()) == 1


def test_sin_datos_con_la_web_apagada_responde_mensaje_fijo(cliente, proveedor, monkeypatch):
    monkeypatch.setenv("CHAT_BUSQUEDA_WEB", "0")
    proveedor.respuesta = _respuesta_web
    r = cliente.post(RUTA, json=consulta())
    assert r.json()["respuesta"] == servicio_chat.MENSAJE_SIN_DATOS


# ---------------------------------------------------------------------------
# Respaldo y 503
# ---------------------------------------------------------------------------
def _falla_gemini(modo):
    def responder(url, cuerpo):
        if "googleapis" in url:
            if modo == "http":
                raise servicio_chat.ErrorProveedor("HTTP 500")
            if modo == "vacio":
                return {"candidates": []}
            return gemini({"no_json": "esto no es JSON", "idioma": oido(idioma="fr")}[modo])
        return openrouter(oido())

    return responder


@pytest.mark.parametrize(("formato", "esperado"), [("m4a", "m4a"), ("aac", "aac"), ("wav", "wav")])
@pytest.mark.parametrize("modo", ["http", "vacio", "no_json", "idioma"])
def test_respaldo_a_openrouter_si_gemini_falla_o_responde_mal(
    cliente, proveedor, modo, formato, esperado
):
    proveedor.transcripcion = _falla_gemini(modo)
    r = cliente.post(RUTA, json=consulta(formato))
    assert r.status_code == 200
    assert r.json()["transcripcion"] == PREGUNTA
    (url_gemini, _), (url, cuerpo) = proveedor.transcripciones()
    assert "googleapis" in url_gemini
    assert url == servicio_chat.URL_OPENROUTER
    assert cuerpo["temperature"] == 0
    assert cuerpo["response_format"] == {"type": "json_object"}
    assert cuerpo["model"] == "google/gemini-3.5-flash-lite"
    audio = cuerpo["messages"][1]["content"][1]
    assert audio == {
        "type": "input_audio",
        "input_audio": {"data": DATOS[formato], "format": esperado},
    }


def test_json_de_openrouter_entre_cercas_se_acepta(cliente, proveedor):
    def responder(url, cuerpo):
        if "googleapis" in url:
            raise servicio_chat.ErrorProveedor("HTTP 429")
        return openrouter("```json\n" + oido() + "\n```")

    proveedor.transcripcion = responder
    assert cliente.post(RUTA, json=consulta()).json()["transcripcion"] == PREGUNTA


@pytest.mark.parametrize("modo", ["http", "no_json"])
def test_si_ningun_proveedor_transcribe_503_de_voz(cliente, proveedor, modo):
    def responder(url, cuerpo):
        if modo == "http":
            raise servicio_chat.ErrorProveedor("sin conexión con el proveedor")
        return gemini("nada") if "googleapis" in url else openrouter("{}")

    proveedor.transcripcion = responder
    r = cliente.post(RUTA, json=consulta())
    assert r.status_code == 503
    assert r.json()["detalle"] == servicio_chat.MENSAJE_VOZ_NO_DISPONIBLE
    assert proveedor.generaciones() == []
    sin_rastros(r.text)


def test_si_falla_la_generacion_503_general(cliente, proveedor):
    def responder(url, cuerpo):
        raise servicio_chat.ErrorProveedor("HTTP 503")

    proveedor.respuesta = responder
    r = cliente.post(RUTA, json=consulta())
    assert r.status_code == 503
    assert r.json()["detalle"] == servicio_chat.MENSAJE_NO_DISPONIBLE


def test_interruptor_apagado_503_sin_llamar_ni_gastar_cuota(cliente, proveedor, monkeypatch):
    monkeypatch.setenv("CHAT_VOZ", "0")
    identificador = uuid4()
    r = cliente.post(RUTA, json=consulta(identificador=identificador))
    assert r.status_code == 503
    assert r.json()["detalle"] == "El modo de voz no está disponible ahora. Escribe tu pregunta."
    assert proveedor.llamadas == []
    assert str(identificador) not in limite_chat._por_cliente
    assert str(identificador) not in limite_chat._voz_por_cliente


def test_sin_claves_503_de_voz(cliente, proveedor, monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY")
    monkeypatch.delenv("OPENROUTER_API_KEY")
    r = cliente.post(RUTA, json=consulta())
    assert r.status_code == 503
    assert r.json()["detalle"] == servicio_chat.MENSAJE_VOZ_NO_DISPONIBLE
    assert proveedor.llamadas == []


def test_excepcion_inesperada_no_devuelve_el_audio(cliente, monkeypatch):
    def fallo(*args):
        raise RuntimeError(DATOS["m4a"] + PREGUNTA)

    monkeypatch.setattr(servicio_chat, "enviar_http", fallo)
    r = cliente.post(RUTA, json=consulta())
    assert r.status_code == 500
    sin_rastros(r.text)
    assert PREGUNTA not in r.text


# ---------------------------------------------------------------------------
# Cuotas (429)
# ---------------------------------------------------------------------------
def test_cuota_de_voz_por_minuto_del_cliente(cliente, proveedor):
    identificador = uuid4()
    for _ in range(limite_chat.MAXIMO_VOZ_CLIENTE_MINUTO):
        assert cliente.post(RUTA, json=consulta(identificador=identificador)).status_code == 200
    r = cliente.post(RUTA, json=consulta(identificador=identificador))
    assert r.status_code == 429
    assert r.json()["detalle"] == MENSAJES_HTTP[429]
    assert int(r.headers["Retry-After"]) >= 1
    # Otro dispositivo sigue pudiendo hablar.
    assert cliente.post(RUTA, json=consulta()).status_code == 200


def test_cuota_de_voz_por_dia_del_cliente(cliente, proveedor, monkeypatch):
    identificador = str(uuid4())
    reloj = iter(range(0, 10_000_000, 61))
    monkeypatch.setattr(limite_chat, "monotonic", lambda: float(next(reloj)))
    for _ in range(limite_chat.MAXIMO_VOZ_CLIENTE_DIA):
        limite_chat.limitar_voz(identificador)
    r = cliente.post(RUTA, json=consulta(identificador=identificador))
    assert r.status_code == 429
    assert "Retry-After" in r.headers


def test_tope_diario_global_de_voz(cliente, proveedor, monkeypatch):
    monkeypatch.setenv("CHAT_TOPE_VOZ_DIARIO", "2")
    assert cliente.post(RUTA, json=consulta()).status_code == 200
    assert cliente.post(RUTA, json=consulta()).status_code == 200
    r = cliente.post(RUTA, json=consulta())
    assert r.status_code == 429
    assert len(proveedor.llamadas) == 4


def test_la_cuota_del_chat_tambien_aplica(cliente, proveedor):
    identificador = str(uuid4())
    for _ in range(limite_chat.MAXIMO_CLIENTE_MINUTO):
        limite_chat.limitar_chat(identificador)
    r = cliente.post(RUTA, json=consulta(identificador=identificador))
    assert r.status_code == 429
    assert proveedor.llamadas == []
    assert identificador not in limite_chat._voz_por_cliente


# ---------------------------------------------------------------------------
# Validación (422 sin eco del audio)
# ---------------------------------------------------------------------------
def _aplicar(cuerpo, caso):
    audio = cuerpo["audio"]
    if caso == "formato":
        audio["formato"] = "mp3"
    elif caso == "firma-cruzada":
        audio["datos"] = DATOS["wav"]
    elif caso == "firma":
        audio["datos"] = base64.b64encode(b"abcdefgh" + MARCA * 10).decode()
    elif caso == "aac-casi":
        audio.update(formato="aac", datos=base64.b64encode(b"\xff\xf0" + MARCA * 10).decode())
    elif caso == "wav-sin-wave":
        audio.update(
            formato="wav", datos=base64.b64encode(b"RIFF\x00\x00\x00\x00AVI " + MARCA).decode()
        )
    elif caso == "base64":
        audio["datos"] += "!"
    elif caso == "salto":
        audio["datos"] = audio["datos"][:40] + "\n" + audio["datos"][40:]
    elif caso == "prefijo":
        audio["datos"] = "data:audio/mp4;base64," + audio["datos"]
    elif caso == "largo":
        audio["datos"] = "A" * 400_001
    elif caso == "vacio":
        audio["datos"] = ""
    elif caso == "numero":
        audio["datos"] = 123
    elif caso == "extra-audio":
        audio["extra"] = DATOS["m4a"]
    elif caso == "clave-extra":
        audio[DATOS["m4a"]] = "extra"
    elif caso == "extra-raiz":
        cuerpo["busqueda_web"] = True
    elif caso == "imagen":
        cuerpo["imagen"] = {"tipo": "image/jpeg", "datos": DATOS["m4a"]}
    elif caso == "sin-audio":
        del cuerpo["audio"]
    elif caso == "audio-lista":
        cuerpo["audio"] = [audio]
    elif caso == "cliente":
        cuerpo["cliente"] = str(uuid1())
    elif caso == "idioma":
        cuerpo["idioma"] = "fr"
    elif caso == "historial-empieza-asistente":
        cuerpo["mensajes"] = [
            {"rol": "asistente", "texto": "Hola"},
            {"rol": "usuario", "texto": "Hola"},
            {"rol": "asistente", "texto": "¿Sí?"},
        ]
    elif caso == "historial-termina-usuario":
        cuerpo["mensajes"] = [{"rol": "usuario", "texto": "Hola"}]
    elif caso == "historial-largo":
        cuerpo["mensajes"] = [
            {"rol": "usuario" if i % 2 == 0 else "asistente", "texto": "Hola"} for i in range(12)
        ]
    elif caso == "historial-pregunta-larga":
        cuerpo["mensajes"] = [
            {"rol": "usuario", "texto": "a" * 501},
            {"rol": "asistente", "texto": "ok"},
        ]
    elif caso == "historial-texto-largo":
        cuerpo["mensajes"] = [
            {"rol": "usuario", "texto": "Hola"},
            {"rol": "asistente", "texto": "a" * 2001},
        ]
    elif caso == "historial-vacio-texto":
        cuerpo["mensajes"] = [{"rol": "usuario", "texto": ""}, {"rol": "asistente", "texto": "ok"}]
    elif caso == "historial-extra":
        cuerpo["mensajes"] = [
            {"rol": "usuario", "texto": "Hola", "fuentes": []},
            {"rol": "asistente", "texto": "ok"},
        ]
    elif caso == "historial-rol":
        cuerpo["mensajes"] = [
            {"rol": "sistema", "texto": "Hola"},
            {"rol": "asistente", "texto": "ok"},
        ]
    else:
        raise AssertionError(caso)


CASOS_422 = [
    "formato",
    "firma-cruzada",
    "firma",
    "aac-casi",
    "wav-sin-wave",
    "base64",
    "salto",
    "prefijo",
    "largo",
    "vacio",
    "numero",
    "extra-audio",
    "clave-extra",
    "extra-raiz",
    "imagen",
    "sin-audio",
    "audio-lista",
    "cliente",
    "idioma",
    "historial-empieza-asistente",
    "historial-termina-usuario",
    "historial-largo",
    "historial-pregunta-larga",
    "historial-texto-largo",
    "historial-vacio-texto",
    "historial-extra",
    "historial-rol",
]


@pytest.mark.parametrize("caso", CASOS_422)
def test_entrada_invalida_422_sin_eco_ni_llamadas(cliente, proveedor, caso):
    cuerpo = consulta()
    _aplicar(cuerpo, caso)
    r = cliente.post(RUTA, json=cuerpo)
    assert r.status_code == 422
    assert r.json()["detalle"] == MENSAJES_HTTP[422]
    sin_rastros(r.text)
    assert proveedor.llamadas == []


def test_admite_exactamente_el_maximo_de_bytes(cliente, proveedor):
    cuerpo = consulta("wav")
    cuerpo["audio"]["datos"] = base64.b64encode(
        FIRMAS["wav"] + bytes(300_000 - len(FIRMAS["wav"]))
    ).decode()
    assert len(cuerpo["audio"]["datos"]) == 400_000
    assert cliente.post(RUTA, json=cuerpo).status_code == 200


def test_rechaza_un_byte_sobre_el_maximo(cliente, proveedor):
    cuerpo = consulta("wav")
    cuerpo["audio"]["datos"] = base64.b64encode(
        FIRMAS["wav"] + bytes(300_001 - len(FIRMAS["wav"]))
    ).decode()
    assert cliente.post(RUTA, json=cuerpo).status_code == 422
    assert proveedor.llamadas == []


def test_historial_valido_de_once_mensajes(cliente, proveedor):
    previos = [
        {"rol": "usuario" if i % 2 == 0 else "asistente", "texto": "Hola"} for i in range(10)
    ]
    previos.append({"rol": "asistente", "texto": "¿Algo más?"})
    assert cliente.post(RUTA, json=consulta(mensajes=previos)).status_code == 200


def test_modelo_oculta_el_audio_en_representaciones_y_errores():
    modelo = ConsultaVoz.model_validate(consulta())
    sin_rastros(repr(modelo))
    sin_rastros(repr(modelo.audio))
    sin_rastros(modelo.model_dump_json())
    cuerpo = consulta()
    cuerpo["audio"]["datos"] = DATOS["wav"]
    with pytest.raises(ValidationError) as error:
        ConsultaVoz.model_validate(cuerpo)
    sin_rastros(str(error.value))
