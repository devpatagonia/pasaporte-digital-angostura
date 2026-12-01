"""Contrato estable: todo bajo /api/v1 y api/openapi.json al dia con el codigo."""

from app.generar_openapi import RUTA_OPENAPI, contenido_openapi
from app.principal import app


def test_todas_las_rutas_van_bajo_api_v1() -> None:
    rutas = app.openapi()["paths"]
    assert rutas
    assert all(ruta.startswith("/api/v1/") for ruta in rutas)


def test_openapi_json_esta_actualizado() -> None:
    assert RUTA_OPENAPI.read_text(encoding="utf-8") == contenido_openapi(), (
        "api/openapi.json esta desactualizado: ejecute python -m app.generar_openapi"
    )


def test_respuesta_de_imagen_solo_documenta_formatos_binarios() -> None:
    operacion = app.openapi()["paths"]["/api/v1/imagenes/{sha256}"]["get"]
    assert set(operacion["responses"]["200"]["content"]) == {
        "image/jpeg",
        "image/webp",
        "image/png",
    }


def test_el_cuerpo_de_eventos_documenta_el_formato_del_lote() -> None:
    esquema = app.openapi()
    cuerpo = esquema["paths"]["/api/v1/eventos"]["post"]["requestBody"]
    assert cuerpo["content"]["application/json"]["schema"] == {
        "$ref": "#/components/schemas/LoteEventos"
    }
    componentes = esquema["components"]["schemas"]
    for nombre in ("LoteEventos", "EventoVisita", "CargaRespuesta", "CargaInsignia"):
        assert nombre in componentes
    assert "token" not in componentes["SesionRegistrada"]["properties"]
