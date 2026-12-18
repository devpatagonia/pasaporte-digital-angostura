"""Asistente (POST /api/v1/chat): proveedor simulado, sin llamadas reales ni costo."""

import logging
from pathlib import Path
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app import limite_chat, servicio_chat
from app.principal import app

# En el contenedor el contenido esta montado en /contenido; en el repositorio, junto a api/.
_EN_REPO = Path(__file__).resolve().parents[2] / "contenido" / "asistente" / "base_conocimiento.md"
BASE = _EN_REPO if _EN_REPO.exists() else Path(servicio_chat.RUTA_BASE_PREDETERMINADA)


@pytest.fixture(autouse=True)
def entorno(monkeypatch):
    limite_chat.reiniciar()
    monkeypatch.setenv("GEMINI_API_KEY", "clave-gemini-simulada")
    monkeypatch.setenv("OPENROUTER_API_KEY", "clave-openrouter-simulada")
    monkeypatch.setenv("CHAT_RUTA_BASE", str(BASE))
    yield
    limite_chat.reiniciar()


@pytest.fixture
def cliente():
    return TestClient(app)


def _consulta(texto="¿Cuántas estaciones tiene el recorrido?", cliente_id=None, previos=()):
    return {
        "cliente": str(cliente_id or uuid4()),
        "mensajes": [*previos, {"rol": "usuario", "texto": texto}],
    }


def test_responde_con_gemini_y_le_pasa_la_base_de_conocimiento(cliente, monkeypatch):
    recibido = {}

    def falso(url, cuerpo, cabeceras):
        recibido.update(url=url, cuerpo=cuerpo, cabeceras=cabeceras)
        return {"candidates": [{"content": {"parts": [{"text": "Tiene 8 estaciones."}]}}]}

    monkeypatch.setattr(servicio_chat, "enviar_http", falso)
    r = cliente.post("/api/v1/chat", json=_consulta())
    assert r.status_code == 200
    assert r.json() == {"respuesta": "Tiene 8 estaciones."}
    assert "gemini-3.5-flash-lite:generateContent" in recibido["url"]
    assert recibido["cabeceras"] == {"x-goog-api-key": "clave-gemini-simulada"}
    sistema = recibido["cuerpo"]["systemInstruction"]["parts"][0]["text"]
    assert "BASE DE CONOCIMIENTO" in sistema and "Tour de la Energía" in sistema
    assert recibido["cuerpo"]["contents"][-1] == {
        "role": "user",
        "parts": [{"text": "¿Cuántas estaciones tiene el recorrido?"}],
    }


def test_conserva_el_historial_con_los_roles_del_proveedor(cliente, monkeypatch):
    visto = {}

    def falso(url, cuerpo, cabeceras):
        visto["roles"] = [c["role"] for c in cuerpo["contents"]]
        return {"candidates": [{"content": {"parts": [{"text": "ok"}]}}]}

    monkeypatch.setattr(servicio_chat, "enviar_http", falso)
    previos = [
        {"rol": "usuario", "texto": "Hola"},
        {"rol": "asistente", "texto": "Hola, ¿en qué te ayudo?"},
    ]
    assert cliente.post("/api/v1/chat", json=_consulta(previos=previos)).status_code == 200
    assert visto["roles"] == ["user", "model", "user"]


def test_si_gemini_falla_responde_con_openrouter(cliente, monkeypatch):
    llamadas = []

    def falso(url, cuerpo, cabeceras):
        llamadas.append(url)
        if "googleapis" in url:
            raise servicio_chat.ErrorProveedor("HTTP 429")
        assert cabeceras == {"Authorization": "Bearer clave-openrouter-simulada"}
        assert cuerpo["model"] == "google/gemini-3.5-flash-lite"
        assert cuerpo["messages"][0]["role"] == "system"
        return {"choices": [{"message": {"content": "Respuesta de respaldo."}}]}

    monkeypatch.setattr(servicio_chat, "enviar_http", falso)
    r = cliente.post("/api/v1/chat", json=_consulta())
    assert r.json() == {"respuesta": "Respuesta de respaldo."}
    assert len(llamadas) == 2


def test_si_ningun_proveedor_responde_devuelve_503_sin_filtrar_detalles(cliente, monkeypatch):
    def falso(url, cuerpo, cabeceras):
        raise servicio_chat.ErrorProveedor("HTTP 500")

    monkeypatch.setattr(servicio_chat, "enviar_http", falso)
    r = cliente.post("/api/v1/chat", json=_consulta())
    assert r.status_code == 503
    assert r.json()["detalle"] == servicio_chat.MENSAJE_NO_DISPONIBLE


def test_sin_claves_configuradas_devuelve_503(cliente, monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY")
    monkeypatch.delenv("OPENROUTER_API_KEY")
    assert cliente.post("/api/v1/chat", json=_consulta()).status_code == 503


def test_respuesta_vacia_del_proveedor_da_un_mensaje_amable(cliente, monkeypatch):
    monkeypatch.setattr(servicio_chat, "enviar_http", lambda *a: {"candidates": []})
    r = cliente.post("/api/v1/chat", json=_consulta())
    assert r.status_code == 200
    assert r.json()["respuesta"] == servicio_chat.RESPUESTA_VACIA


@pytest.mark.parametrize(
    "cuerpo",
    [
        {},
        {"cliente": "no-es-uuid", "mensajes": [{"rol": "usuario", "texto": "hola"}]},
        {"cliente": str(uuid4()), "mensajes": []},
        {"cliente": str(uuid4()), "mensajes": [{"rol": "asistente", "texto": "hola"}]},
        {"cliente": str(uuid4()), "mensajes": [{"rol": "usuario", "texto": "x" * 501}]},
        {"cliente": str(uuid4()), "mensajes": [{"rol": "usuario", "texto": ""}]},
        {"cliente": str(uuid4()), "mensajes": [{"rol": "sistema", "texto": "hola"}]},
        {
            "cliente": str(uuid4()),
            "mensajes": [{"rol": "usuario", "texto": "hola"}],
            "nombre": "Ana",
        },
        {"cliente": str(uuid4()), "mensajes": [{"rol": "usuario", "texto": "a"}] * 13},
    ],
)
def test_rechaza_consultas_invalidas_sin_llamar_al_proveedor(cliente, monkeypatch, cuerpo):
    def no_debe_llamarse(*a):
        raise AssertionError("no debe llamar al proveedor")

    monkeypatch.setattr(servicio_chat, "enviar_http", no_debe_llamarse)
    assert cliente.post("/api/v1/chat", json=cuerpo).status_code == 422


def test_limite_por_dispositivo_devuelve_429_con_retry_after(cliente, monkeypatch):
    monkeypatch.setattr(
        servicio_chat,
        "enviar_http",
        lambda *a: {"candidates": [{"content": {"parts": [{"text": "ok"}]}}]},
    )
    uno = uuid4()
    for _ in range(limite_chat.MAXIMO_CLIENTE_MINUTO):
        assert cliente.post("/api/v1/chat", json=_consulta(cliente_id=uno)).status_code == 200
    r = cliente.post("/api/v1/chat", json=_consulta(cliente_id=uno))
    assert r.status_code == 429
    assert int(r.headers["Retry-After"]) >= 1
    # Otro dispositivo no se ve afectado.
    assert cliente.post("/api/v1/chat", json=_consulta()).status_code == 200


def test_tope_diario_global(cliente, monkeypatch):
    monkeypatch.setenv("CHAT_TOPE_DIARIO", "2")
    monkeypatch.setattr(
        servicio_chat,
        "enviar_http",
        lambda *a: {"candidates": [{"content": {"parts": [{"text": "ok"}]}}]},
    )
    assert cliente.post("/api/v1/chat", json=_consulta()).status_code == 200
    assert cliente.post("/api/v1/chat", json=_consulta()).status_code == 200
    assert cliente.post("/api/v1/chat", json=_consulta()).status_code == 429


def test_no_registra_el_texto_de_la_pregunta_ni_la_clave(cliente, monkeypatch, caplog):
    def falso(url, cuerpo, cabeceras):
        raise servicio_chat.ErrorProveedor("HTTP 500")

    monkeypatch.setattr(servicio_chat, "enviar_http", falso)
    with caplog.at_level(logging.DEBUG):
        cliente.post("/api/v1/chat", json=_consulta("PREGUNTA-SECRETA-123"))
    registrado = caplog.text
    assert "PREGUNTA-SECRETA-123" not in registrado
    assert "clave-gemini-simulada" not in registrado


def test_la_base_de_conocimiento_existe_y_no_se_sale_del_alcance():
    texto = BASE.read_text(encoding="utf-8")
    assert "EST-08" in texto and "43 2524767" in texto
    assert "prueba" not in texto.lower()
    # Es la fuente de todas las respuestas: debe caber de sobra en el contexto del modelo.
    assert len(texto) < 120_000


def test_el_contrato_documenta_el_chat():
    ruta = app.openapi()["paths"]["/api/v1/chat"]["post"]
    assert {"200", "422", "429", "503"} <= set(ruta["responses"])
