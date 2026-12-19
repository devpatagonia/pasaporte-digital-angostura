"""Imágenes de una sola pregunta. El transporte se reemplaza antes de cada consulta."""

import base64
import gc
import hashlib
import logging
import re
import weakref
from uuid import uuid4

import pytest
from pydantic import ValidationError

from app import limite_chat, servicio_chat
from app.errores import MENSAJES_HTTP
from app.esquemas import ConsultaChat
from app.rutas import preguntar_al_asistente

RUTA = "/api/v1/chat"
FIRMA = b"\xff\xd8\xff"
# Solo bytes sintéticos en memoria, con una marca reconocible incluso si se trunca el registro.
MARCA = b"marca-privada-para-el-chat-123456789"
DATOS = base64.b64encode(FIRMA + MARCA * 10).decode("ascii")
PREGUNTA = "¿Qué especie parece?"


def consulta(identificador=None, *, imagen=True, web=False):
    cuerpo = {
        "cliente": str(identificador or uuid4()),
        "mensajes": [
            {"rol": "usuario", "texto": "Hola"},
            {"rol": "asistente", "texto": "Hola, ¿en qué te ayudo?"},
            {"rol": "usuario", "texto": PREGUNTA},
        ],
        "busqueda_web": web,
    }
    if imagen:
        cuerpo["imagen"] = {"tipo": "image/jpeg", "datos": DATOS}
    return cuerpo


def gemini(texto):
    return {"candidates": [{"content": {"parts": [{"text": texto}]}}]}


def sin_rastros(texto):
    # Ventanas solapadas para detectar también fragmentos del comienzo, medio o final.
    assert all(DATOS[i : i + 12] not in texto for i in range(len(DATOS) - 11))
    assert "A" * 20 not in texto
    assert MARCA.decode() not in texto
    assert "data:image/jpeg;base64," not in texto
    for datos in (DATOS.encode(), base64.b64decode(DATOS)):
        assert hashlib.sha256(datos).hexdigest() not in texto


@pytest.fixture(autouse=True)
def entorno(monkeypatch, caplog):
    limite_chat.reiniciar()
    caplog.set_level(logging.NOTSET)
    monkeypatch.setenv("GEMINI_API_KEY", "simulada")
    monkeypatch.setenv("OPENROUTER_API_KEY", "simulada")
    monkeypatch.delenv("CHAT_IMAGENES", raising=False)
    monkeypatch.delenv("CHAT_TOPE_IMAGEN_DIARIO", raising=False)
    monkeypatch.setenv("CHAT_BUSQUEDA_WEB", "1")
    monkeypatch.setattr(servicio_chat, "base_conocimiento", lambda: "Base del Centro")
    llamadas = []

    def simulado(url, cuerpo, cabeceras):
        llamadas.append(cuerpo)
        return gemini("DENTRO" if cuerpo["generationConfig"]["temperature"] == 0 else "Respuesta.")

    monkeypatch.setattr(servicio_chat, "enviar_http", simulado)
    yield llamadas
    limite_chat.reiniciar()
    for registro in caplog.get_records("call"):
        sin_rastros(logging.Formatter().format(registro))
        sin_rastros(repr(registro.args))
        if registro.name == "pasaporte.api":
            for largo in (len(DATOS), len(base64.b64decode(DATOS)), 450_000, 600_000):
                assert not re.search(rf"\b{largo}\b", registro.getMessage())


def test_modelo_oculta_datos_en_representaciones_y_errores():
    cuerpo = consulta()
    modelo = ConsultaChat.model_validate(cuerpo)
    sin_rastros(repr(modelo))
    sin_rastros(repr(modelo.imagen))
    sin_rastros(modelo.model_dump_json())
    cuerpo["imagen"]["datos"] += "!"
    with pytest.raises(ValidationError) as error:
        ConsultaChat.model_validate(cuerpo)
    sin_rastros(str(error.value))


def test_ruta_sin_archivos_ni_bd_y_sin_retener_imagen(monkeypatch):
    def prohibido(*args, **kwargs):
        pytest.fail("La ruta intentó abrir un archivo o una conexión a la base")

    def procesar():
        modelo = ConsultaChat.model_validate(consulta())
        referencia = weakref.ref(modelo.imagen)
        resultado = preguntar_al_asistente(modelo)
        return referencia, resultado

    # La base de conocimiento está simulada. El transporte tampoco conserva los cuerpos.
    with monkeypatch.context() as cambios:
        cambios.setattr(servicio_chat, "enviar_http", lambda *args: gemini("DENTRO"))
        for destino in ("builtins.open", "io.open", "os.open", "sqlalchemy.engine.Engine.connect"):
            cambios.setattr(destino, prohibido)
        referencia, resultado = procesar()
    gc.collect()
    assert referencia() is None
    sin_rastros(resultado.model_dump_json())


def test_excepcion_inesperada_no_registra_el_adjunto(cliente, monkeypatch):
    def fallo(*args):
        raise RuntimeError(DATOS)

    monkeypatch.setattr(servicio_chat, "enviar_http", fallo)
    r = cliente.post(RUTA, json=consulta())
    assert r.status_code == 500
    sin_rastros(r.text)


@pytest.mark.parametrize(
    "cambio",
    [
        {"tipo": "image/png"},
        {"datos": DATOS + "!"},
        {"datos": DATOS + "\n"},
        {"datos": DATOS + "ñ"},
        {"datos": "A" * 600_001},
        {"datos": base64.b64encode(b"abc" + MARCA * 10).decode()},
        {"datos": base64.b64encode(b"\xff\xd8\x00" + MARCA * 10).decode()},
        {"datos": ""},
        {"datos": 123},
        {"extra": DATOS},
        {DATOS: "extra"},
    ],
    ids=[
        "tipo",
        "base64",
        "salto",
        "unicode",
        "largo",
        "firma",
        "tercer-byte",
        "vacio",
        "numero",
        "extra",
        "clave-extra",
    ],
)
def test_imagen_invalida_sin_eco(cliente, entorno, cambio):
    cuerpo = consulta()
    cuerpo["imagen"].update(cambio)
    r = cliente.post(RUTA, json=cuerpo)
    assert r.status_code == 422
    assert r.json()["detalle"] == MENSAJES_HTTP[422]
    sin_rastros(r.text)
    assert not entorno


@pytest.mark.parametrize("caso", ["falta", "vacio", "asistente", "historial", "lista"])
def test_imagen_solo_con_ultima_pregunta_de_texto(cliente, entorno, caso):
    cuerpo = consulta()
    ultima = cuerpo["mensajes"][-1]
    if caso == "falta":
        del ultima["texto"]
    elif caso == "vacio":
        ultima["texto"] = ""
    elif caso == "asistente":
        ultima["rol"] = "asistente"
    elif caso == "historial":
        cuerpo["mensajes"][0]["imagen"] = cuerpo.pop("imagen")
    else:
        cuerpo["imagen"] = [cuerpo["imagen"]]
    r = cliente.post(RUTA, json=cuerpo)
    assert r.status_code == 422
    sin_rastros(r.text)
    assert not entorno


def test_admite_exactamente_el_maximo(cliente, entorno):
    cuerpo = consulta()
    cuerpo["imagen"]["datos"] = base64.b64encode(FIRMA + bytes(450_000 - len(FIRMA))).decode()
    assert len(cuerpo["imagen"]["datos"]) == 600_000
    assert cliente.post(RUTA, json=cuerpo).status_code == 200
    assert len(entorno) == 2


def test_rechaza_un_byte_sobre_el_maximo(cliente, entorno):
    cuerpo = consulta()
    cuerpo["imagen"]["datos"] = base64.b64encode(FIRMA + bytes(450_001 - len(FIRMA))).decode()
    r = cliente.post(RUTA, json=cuerpo)
    assert r.status_code == 422
    sin_rastros(r.text)
    assert not entorno


def test_imagen_nula_equivale_a_omitirla(cliente, entorno):
    cuerpo = consulta()
    cuerpo["imagen"] = None
    assert cliente.post(RUTA, json=cuerpo).status_code == 200
    filtro, respuesta = entorno
    assert len(filtro["contents"][0]["parts"]) == 1
    assert respuesta["contents"][-1]["parts"] == [{"text": PREGUNTA}]


@pytest.mark.parametrize("web", [False, True])
def test_gemini_filtro_y_ultima_pregunta_sin_reenvio(cliente, entorno, web):
    cuerpo = consulta(web=web)
    r = cliente.post(RUTA, json=cuerpo)
    assert r.status_code == 200
    assert r.json() == {"respuesta": "Respuesta.", "fuentes": [], "sugerencias": []}
    filtro, respuesta = entorno
    adjunto = {"inline_data": {"mime_type": "image/jpeg", "data": DATOS}}
    assert filtro["contents"][0]["parts"][1] == adjunto
    assert "tools" not in filtro
    assert "rostro" in filtro["systemInstruction"]["parts"][0]["text"]
    assert respuesta["contents"][:-1] == [
        {"role": "user", "parts": [{"text": "Hola"}]},
        {"role": "model", "parts": [{"text": "Hola, ¿en qué te ayudo?"}]},
    ]
    # Con imagen se busca en la web siempre: a pedido o, si no, automáticamente para comparar.
    texto = PREGUNTA + servicio_chat.CONTEXTO_WEB
    assert respuesta["contents"][-1]["parts"] == [{"text": texto}, adjunto]
    assert respuesta.get("tools") == [{"google_search": {}}]
    sistema = respuesta["systemInstruction"]["parts"][0]["text"]
    motivo = servicio_chat.MOTIVO_WEB_VISITANTE if web else servicio_chat.MOTIVO_WEB_IMAGEN
    assert motivo in sistema
    assert servicio_chat.MODO_CON_IMAGEN in sistema
    assert "parece" in sistema and "Base del Centro" in sistema
    assert cliente.post(RUTA, json=consulta(cuerpo["cliente"], imagen=False)).status_code == 200
    assert len(entorno) == 4
    sin_rastros(str(entorno[2:]))
    assert servicio_chat.MODO_CON_IMAGEN not in entorno[-1]["systemInstruction"]["parts"][0]["text"]
    assert entorno[-1]["contents"][-1]["parts"] == [{"text": PREGUNTA}]


@pytest.mark.parametrize("imagen", [False, True])
@pytest.mark.parametrize(
    ("veredicto", "aceptar"),
    [
        ("¡dentro!", True),
        ("Dentro.", True),
        ("dentro de lo posible", False),
        ("FUERA", False),
        ("", False),
    ],
)
def test_veredicto_unica_palabra(cliente, monkeypatch, imagen, veredicto, aceptar):
    llamadas = []

    def falso(url, cuerpo, cabeceras):
        llamadas.append(cuerpo)
        return gemini(veredicto if len(llamadas) == 1 else "Respuesta.")

    monkeypatch.setattr(servicio_chat, "enviar_http", falso)
    r = cliente.post(RUTA, json=consulta(imagen=imagen, web=True))
    assert r.status_code == 200
    assert "tools" not in llamadas[0]
    assert len(llamadas) == (2 if aceptar else 1)
    texto = "Respuesta." if aceptar else servicio_chat.RESPUESTA_FUERA_DE_ALCANCE
    assert r.json() == {"respuesta": texto, "fuentes": [], "sugerencias": []}


@pytest.mark.parametrize("web", [False, True])
def test_respaldo_de_filtro_y_respuesta_con_imagen(cliente, monkeypatch, web):
    llamadas = []

    def falso(url, cuerpo, cabeceras):
        llamadas.append(cuerpo)
        if "googleapis" in url:
            raise servicio_chat.ErrorProveedor(DATOS)
        texto = "DENTRO" if cuerpo["temperature"] == 0 else "Respuesta."
        return {"choices": [{"message": {"content": texto}}]}

    monkeypatch.setattr(servicio_chat, "enviar_http", falso)
    r = cliente.post(RUTA, json=consulta(web=web))
    assert r.json() == {"respuesta": "Respuesta.", "fuentes": [], "sugerencias": []}
    _, filtro, _, respuesta = llamadas
    adjunto = {"type": "image_url", "image_url": {"url": "data:image/jpeg;base64," + DATOS}}
    assert "plugins" not in filtro
    assert filtro["messages"][-1]["content"][1] == adjunto
    assert servicio_chat.CONTEXTO_WEB not in filtro["messages"][-1]["content"][0]["text"]
    assert respuesta["messages"][1:-1] == [
        {"role": "user", "content": "Hola"},
        {"role": "assistant", "content": "Hola, ¿en qué te ayudo?"},
    ]
    texto = PREGUNTA + servicio_chat.CONTEXTO_WEB
    assert respuesta["messages"][-1]["content"] == [{"type": "text", "text": texto}, adjunto]
    assert respuesta.get("plugins") == [{"id": "web", "max_results": 5}]
    assert servicio_chat.MODO_CON_IMAGEN in respuesta["messages"][0]["content"]


@pytest.mark.parametrize("falla_filtro", [True, False])
def test_errores_de_proveedores_sin_eco(cliente, monkeypatch, falla_filtro):
    llamadas = []

    def fallo(url, cuerpo, cabeceras):
        llamadas.append(url)
        if not falla_filtro and len(llamadas) == 1:
            return gemini("DENTRO")
        raise servicio_chat.ErrorProveedor(DATOS)

    monkeypatch.setattr(servicio_chat, "enviar_http", fallo)
    r = cliente.post(RUTA, json=consulta())
    assert r.status_code == 503
    assert len(llamadas) == (2 if falla_filtro else 3)
    sin_rastros(r.text)


def test_apagado_despues_de_cuotas_sin_proveedor(cliente, entorno, monkeypatch):
    monkeypatch.setenv("CHAT_IMAGENES", "0")
    identificador = uuid4()
    for _ in range(3):
        r = cliente.post(RUTA, json=consulta(identificador, web=True))
        assert r.status_code == 503
        assert r.json()["detalle"] == (
            "El análisis de imágenes no está disponible ahora. Intenta sin imagen."
        )
        sin_rastros(r.text)
    assert cliente.post(RUTA, json=consulta(identificador)).status_code == 429
    assert (
        cliente.post(RUTA, json=consulta(identificador, imagen=False, web=True)).status_code == 429
    )
    assert not entorno
    assert cliente.post(RUTA, json=consulta(identificador, imagen=False)).status_code == 200


def test_cuotas_del_dispositivo_y_vencimiento(cliente, monkeypatch, entorno):
    ahora = 0
    monkeypatch.setattr(limite_chat, "monotonic", lambda: ahora)
    identificador = uuid4()
    for minuto in range(5):
        ahora = minuto * 60
        for _ in range(3):
            assert cliente.post(RUTA, json=consulta(identificador)).status_code == 200
        r = cliente.post(RUTA, json=consulta(identificador))
        assert r.status_code == 429
        assert int(r.headers["Retry-After"]) == (60 if minuto < 4 else 86400 - ahora)
        sin_rastros(r.text)
    assert len(entorno) == 30
    assert cliente.post(RUTA, json=consulta(identificador, imagen=False)).status_code == 200
    assert cliente.post(RUTA, json=consulta()).status_code == 200
    ahora = 86400
    assert cliente.post(RUTA, json=consulta(identificador)).status_code == 200


def test_tope_global_de_imagenes(cliente, monkeypatch, entorno):
    monkeypatch.setenv("CHAT_TOPE_IMAGEN_DIARIO", "2")
    assert cliente.post(RUTA, json=consulta()).status_code == 200
    assert cliente.post(RUTA, json=consulta()).status_code == 200
    r = cliente.post(RUTA, json=consulta())
    assert r.status_code == 429 and int(r.headers["Retry-After"]) > 0
    assert len(entorno) == 4
    assert cliente.post(RUTA, json=consulta(imagen=False)).status_code == 200


def test_cuotas_en_orden_general_web_imagen(cliente, entorno):
    identificador = uuid4()
    for _ in range(3):
        solo_web = consulta(identificador, imagen=False, web=True)
        assert cliente.post(RUTA, json=solo_web).status_code == 200
    # El rechazo de la web debe consumir cuota general, pero ninguna imagen.
    assert cliente.post(RUTA, json=consulta(identificador, web=True)).status_code == 429
    for _ in range(3):
        assert cliente.post(RUTA, json=consulta(identificador)).status_code == 200
    assert cliente.post(RUTA, json=consulta(identificador, imagen=False)).status_code == 200
    assert cliente.post(RUTA, json=consulta(identificador, imagen=False)).status_code == 429
    assert len(entorno) == 14


def test_imagen_sin_web_pedida_consume_cuota_web_y_la_agota_sin_fallar(cliente, entorno):
    identificador = uuid4()
    for _ in range(limite_chat.MAXIMO_WEB_CLIENTE_MINUTO):
        assert cliente.post(RUTA, json=consulta(identificador)).status_code == 200
        assert entorno[-1].get("tools") == [{"google_search": {}}]
    # La cuota web por minuto se agotó con las imágenes: la de imágenes también (3 por minuto).
    r = cliente.post(RUTA, json=consulta(identificador))
    assert r.status_code == 429
    # Una pregunta con la web pedida ya no tiene cuota web.
    assert (
        cliente.post(RUTA, json=consulta(identificador, imagen=False, web=True)).status_code == 429
    )


def test_imagen_sin_cuota_web_responde_solo_con_la_base(cliente, entorno, monkeypatch):
    def sin_cuota(cliente_):
        raise servicio_chat.ErrorApi(429, MENSAJES_HTTP[429])

    monkeypatch.setattr("app.rutas.limitar_busqueda_web", sin_cuota)
    r = cliente.post(RUTA, json=consulta())
    assert r.status_code == 200
    assert r.json() == {"respuesta": "Respuesta.", "fuentes": [], "sugerencias": []}
    respuesta = entorno[-1]
    assert "tools" not in respuesta
    sistema = respuesta["systemInstruction"]["parts"][0]["text"]
    assert servicio_chat.MODO_SIN_WEB in sistema and "no puedo confirmar" in sistema
    assert respuesta["contents"][-1]["parts"][0] == {"text": PREGUNTA}


def test_imagen_con_web_apagada_en_el_servidor_responde_sin_web(cliente, entorno, monkeypatch):
    monkeypatch.setenv("CHAT_BUSQUEDA_WEB", "0")
    r = cliente.post(RUTA, json=consulta())
    assert r.status_code == 200
    assert "tools" not in entorno[-1]
    assert cliente.post(RUTA, json=consulta(web=True)).status_code == 503


def test_instrucciones_no_suponen_que_un_lugar_es_angostura():
    sistema = servicio_chat.instrucciones_sistema(True, True, True)
    assert "nunca supongas que es uno de la base" in sistema
    assert "no es Angostura" in sistema
    # La web no ve la imagen: hallar páginas de un lugar no confirma qué muestra la foto.
    assert "NO confirma que la imagen lo muestre" in sistema
    assert "NUNCA bastan para identificar el lugar" in sistema
    # Rasgos de la Central Angostura para compararla (fuentes en docs/fuentes/README.md).
    assert "seis compuertas radiales" in sistema and "parece ser la Central Angostura" in sistema
    # «No puedo confirmar» no es «fuera del destino».
    assert "Si solo no puedes confirmar qué es" in sistema
    assert servicio_chat.MOTIVO_WEB_IMAGEN in sistema
    assert servicio_chat.MOTIVO_WEB_VISITANTE in servicio_chat.instrucciones_sistema(True, True)
    assert "{motivo_web}" not in servicio_chat.instrucciones_sistema(True)


def test_texto_sin_imagen_no_activa_la_web(cliente, entorno):
    assert cliente.post(RUTA, json=consulta(imagen=False)).status_code == 200
    assert "tools" not in entorno[-1]


@pytest.mark.parametrize(
    ("modelo", "esperado"),
    [
        (
            "FUERA_DEL_DESTINO: La Central Ralco, en Alto Biobío",
            "Parece ser la Central Ralco, en Alto Biobío. " + servicio_chat.FUERA_DEL_DESTINO_FINAL,
        ),
        (
            "FUERA_DEL_DESTINO: Itaipú.",
            "Parece ser Itaipú. " + servicio_chat.FUERA_DEL_DESTINO_FINAL,
        ),
        (
            "Es una central muy grande con datos inventados.\nFUERA_DEL_DESTINO: un perro",
            "Parece ser un perro. " + servicio_chat.FUERA_DEL_DESTINO_FINAL,
        ),
        ("FUERA_DEL_DESTINO", servicio_chat.RESPUESTA_FUERA_DE_ALCANCE),
        ("FUERA_DEL_DESTINO: visita https://ejemplo.cl", servicio_chat.RESPUESTA_FUERA_DE_ALCANCE),
        ("FUERA_DEL_DESTINO: " + "x" * 81, servicio_chat.RESPUESTA_FUERA_DE_ALCANCE),
    ],
)
def test_lo_ajeno_al_destino_recibe_la_respuesta_fija_sin_fuentes(
    cliente, monkeypatch, modelo, esperado
):
    def falso(url, cuerpo, cabeceras):
        if cuerpo["generationConfig"]["temperature"] == 0:
            return gemini("DENTRO")
        crudo = gemini(modelo)
        crudo["candidates"][0]["groundingMetadata"] = {
            "groundingChunks": [{"web": {"uri": "https://ejemplo.cl/ralco", "title": "Ralco"}}]
        }
        return crudo

    monkeypatch.setattr(servicio_chat, "enviar_http", falso)
    r = cliente.post(RUTA, json=consulta())
    assert r.status_code == 200
    assert r.json() == {"respuesta": esperado, "fuentes": [], "sugerencias": []}
    assert "inventados" not in r.text and "ejemplo.cl" not in r.text


def test_una_frase_normal_no_activa_la_marca():
    assert (
        servicio_chat.respuesta_fuera_del_destino("El mirador queda fuera del destino urbano.")
        is None
    )


@pytest.mark.parametrize(
    ("web", "imagen"), [(False, False), (True, False), (False, True), (True, True)]
)
def test_la_regla_de_foco_va_en_todas_las_instrucciones(web, imagen):
    sistema = servicio_chat.instrucciones_sistema(web, imagen)
    assert servicio_chat.REGLA_FUERA_DEL_DESTINO in sistema
    assert "sus 8 estaciones" in sistema


# --- Sin datos en la base: el servidor busca en la web por su cuenta (preguntas de texto) ---


def simulador_sin_datos(
    monkeypatch, segunda="Según la web: el camino está habilitado.", falla=False
):
    llamadas = []

    def falso(url, cuerpo, cabeceras):
        llamadas.append(cuerpo)
        if "generationConfig" not in cuerpo:  # OpenRouter, respaldo: también falla
            raise servicio_chat.ErrorProveedor("HTTP 500")
        if cuerpo["generationConfig"]["temperature"] == 0:
            return gemini("DENTRO")
        if "tools" not in cuerpo:
            return gemini(servicio_chat.MARCA_SIN_DATOS)
        if falla:
            raise servicio_chat.ErrorProveedor("HTTP 500")
        crudo = gemini(segunda)
        crudo["candidates"][0]["groundingMetadata"] = {
            "groundingChunks": [{"web": {"uri": "https://ejemplo.cl/camino", "title": "Camino"}}]
        }
        return crudo

    monkeypatch.setattr(servicio_chat, "enviar_http", falso)
    return llamadas


def test_sin_datos_en_la_base_reintenta_con_la_web_sola(cliente, monkeypatch):
    llamadas = simulador_sin_datos(monkeypatch)
    r = cliente.post(RUTA, json=consulta(imagen=False))
    assert r.status_code == 200
    cuerpo = r.json()
    assert cuerpo["respuesta"] == "Según la web: el camino está habilitado."
    assert cuerpo["fuentes"] == [{"titulo": "Camino", "url": "https://ejemplo.cl/camino"}]
    assert servicio_chat.MARCA_SIN_DATOS not in r.text
    _, sin_web, con_web = llamadas
    assert "tools" not in sin_web
    assert con_web["tools"] == [{"google_search": {}}]
    sistema = con_web["systemInstruction"]["parts"][0]["text"]
    assert servicio_chat.MOTIVO_WEB_SIN_DATOS in sistema
    assert con_web["contents"][-1]["parts"][0]["text"].endswith(servicio_chat.CONTEXTO_WEB)


def test_sin_datos_agota_la_cuota_web_y_responde_que_no_cuenta_con_eso(cliente, monkeypatch):
    llamadas = simulador_sin_datos(monkeypatch)
    identificador = uuid4()
    for _ in range(limite_chat.MAXIMO_WEB_CLIENTE_MINUTO):
        assert cliente.post(RUTA, json=consulta(identificador, imagen=False)).json()["fuentes"]
    antes = len(llamadas)
    r = cliente.post(RUTA, json=consulta(identificador, imagen=False))
    assert r.status_code == 200
    assert r.json() == {
        "respuesta": servicio_chat.MENSAJE_SIN_DATOS,
        "fuentes": [],
        "sugerencias": [],
    }
    assert len(llamadas) - antes == 2  # filtro y respuesta sin web: no hubo reintento


@pytest.mark.parametrize("caso", ["web_apagada", "segunda_sin_datos", "segunda_falla"])
def test_sin_datos_sin_reintento_util_responde_el_mensaje_fijo(cliente, monkeypatch, caso):
    if caso == "web_apagada":
        monkeypatch.setenv("CHAT_BUSQUEDA_WEB", "0")
    simulador_sin_datos(
        monkeypatch,
        segunda=servicio_chat.MARCA_SIN_DATOS,
        falla=caso == "segunda_falla",
    )
    r = cliente.post(RUTA, json=consulta(imagen=False))
    assert r.status_code == 200
    assert r.json() == {
        "respuesta": servicio_chat.MENSAJE_SIN_DATOS,
        "fuentes": [],
        "sugerencias": [],
    }


def test_con_web_pedida_la_marca_no_reintenta(cliente, monkeypatch):
    llamadas = []

    def falso(url, cuerpo, cabeceras):
        llamadas.append(cuerpo)
        texto = (
            "DENTRO"
            if cuerpo["generationConfig"]["temperature"] == 0
            else servicio_chat.MARCA_SIN_DATOS
        )
        return gemini(texto)

    monkeypatch.setattr(servicio_chat, "enviar_http", falso)
    r = cliente.post(RUTA, json=consulta(imagen=False, web=True))
    assert r.json() == {
        "respuesta": servicio_chat.MENSAJE_SIN_DATOS,
        "fuentes": [],
        "sugerencias": [],
    }
    assert len(llamadas) == 2


def test_modo_sin_web_pide_la_marca_y_no_sugiere_el_interruptor():
    sistema = servicio_chat.instrucciones_sistema(False)
    assert servicio_chat.MARCA_SIN_DATOS in sistema
    assert "encender «Buscar en la web»" not in sistema
    assert "No confundas «no está en la base» con «fuera de ámbito»" in sistema


def test_el_filtro_acepta_datos_generales_de_las_dos_comunas():
    reglas = servicio_chat.INSTRUCCIONES_CLASIFICADOR
    for tema in ("población y censos", "historia", "autoridades comunales", "servicios públicos"):
        assert tema in reglas
    # Lo personal o polémico sigue fuera.
    assert "opiniones o debates políticos" in reglas and "consejos de salud" in reglas
    assert "«¿Quién es el alcalde de Santa Bárbara?»" in reglas
    assert "«¿Qué opinas del alcalde de Quilaco?»" in reglas


def test_el_modelo_que_responde_tambien_acepta_datos_de_las_comunas():
    sistema = servicio_chat.instrucciones_sistema(False)
    assert "población y censos" in sistema and "autoridades" in sistema
    assert "opiniones o" in sistema and "debates políticos" in sistema


def test_la_marca_en_negrita_tambien_da_la_respuesta_fija():
    texto = servicio_chat.respuesta_fuera_del_destino("**FUERA_DEL_DESTINO:** **la Central Ralco**")
    assert texto == f"Parece ser la Central Ralco. {servicio_chat.FUERA_DEL_DESTINO_FINAL}"


# --- Sugerencias para seguir conversando ---


def test_separa_la_linea_de_sugerencias_y_las_limpia():
    texto, sugerencias = servicio_chat.separar_sugerencias(
        "El recorrido tiene **8 estaciones**.\n\nSUGERENCIAS: ¿Cuánto dura? | **¿Hay guía?** | "
        "1. ¿Cuánto dura? | https://x.cl | ¿Qué especies veo? | ¿Una cuarta?"
    )
    assert texto == "El recorrido tiene **8 estaciones**."
    assert sugerencias == ("¿Cuánto dura?", "¿Hay guía?", "¿Qué especies veo?")


def test_sin_linea_de_sugerencias_no_cambia_el_texto():
    assert servicio_chat.separar_sugerencias("Hola.") == ("Hola.", ())


def test_la_ruta_entrega_las_sugerencias(cliente, monkeypatch):
    def falso(url, cuerpo, cabeceras):
        if cuerpo["generationConfig"]["temperature"] == 0:
            return gemini("DENTRO")
        return gemini("Tiene 8 estaciones.\nSUGERENCIAS: ¿Cuánto dura? | ¿Hay guía?")

    monkeypatch.setattr(servicio_chat, "enviar_http", falso)
    r = cliente.post(RUTA, json=consulta(imagen=False))
    assert r.json() == {
        "respuesta": "Tiene 8 estaciones.",
        "fuentes": [],
        "sugerencias": ["¿Cuánto dura?", "¿Hay guía?"],
    }


def test_las_respuestas_fijas_no_llevan_sugerencias(cliente, monkeypatch):
    def falso(url, cuerpo, cabeceras):
        if cuerpo["generationConfig"]["temperature"] == 0:
            return gemini("DENTRO")
        return gemini(
            "FUERA_DEL_DESTINO: la Central Ralco\nSUGERENCIAS: ¿Qué es Ralco? | ¿Dónde queda?"
        )

    monkeypatch.setattr(servicio_chat, "enviar_http", falso)
    assert cliente.post(RUTA, json=consulta(imagen=False)).json()["sugerencias"] == []


def test_las_instrucciones_piden_las_sugerencias():
    assert "SUGERENCIAS: <pregunta 1> | <pregunta 2> | <pregunta 3>" in (
        servicio_chat.instrucciones_sistema(False)
    )
