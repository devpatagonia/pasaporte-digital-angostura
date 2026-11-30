"""GET /api/v1/configuracion-centro: hash y sal del PIN de reinicio (HU20, CU-12, parte 6g)."""

import hashlib
import logging

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.servicio_configuracion import (
    MENSAJE_SIN_PIN,
    cambiar_pin_reinicio,
    verificar_pin,
)
from pruebas.conftest import TABLAS_VISITA
from pruebas.panel_ayuda import CLAVE, crear_usuario

RUTA = "/api/v1/configuracion-centro"
VIGENTE = "/api/v1/version-vigente"
PIN_1 = "482915"
PIN_2 = "90482716"


def _etag_esperado(pin_hash: str, pin_sal: str) -> str:
    return f'"{hashlib.sha256(f"{pin_hash}:{pin_sal}".encode()).hexdigest()}"'


def _configurar_pin(bd: Session, pin: str = PIN_1, correo: str = "admin.api@ejemplo.cl") -> int:
    admin = crear_usuario(bd, correo, ("administrador",))
    cambiar_pin_reinicio(bd, admin.id_usuario, CLAVE, pin, pin)
    return admin.id_usuario


def test_sin_pin_responde_404_en_espanol(
    cliente: TestClient, administracion_vacia: Session
) -> None:
    respuesta = cliente.get(RUTA)
    assert respuesta.status_code == 404
    assert respuesta.headers["content-type"] == "application/json; charset=utf-8"
    assert respuesta.json() == {"detalle": MENSAJE_SIN_PIN, "errores": None}
    # Con If-None-Match tampoco devuelve 304 cuando no hay PIN configurado.
    con_etag = cliente.get(RUTA, headers={"If-None-Match": "*"})
    assert con_etag.status_code == 404
    assert con_etag.json() == {"detalle": MENSAJE_SIN_PIN, "errores": None}


def test_con_pin_responde_200_hash_sal_etag_y_no_cache(
    cliente: TestClient, administracion_vacia: Session
) -> None:
    _configurar_pin(administracion_vacia, PIN_1)
    respuesta = cliente.get(RUTA)
    assert respuesta.status_code == 200
    assert respuesta.headers["content-type"] == "application/json; charset=utf-8"
    assert respuesta.headers["cache-control"] == "no-cache"
    assert len(respuesta.content) < 1024

    cuerpo = respuesta.json()
    assert set(cuerpo.keys()) == {"pin_reinicio_hash", "pin_sal"}
    pin_hash = cuerpo["pin_reinicio_hash"]
    pin_sal = cuerpo["pin_sal"]
    assert PIN_1 not in respuesta.text
    assert verificar_pin(PIN_1, pin_sal, pin_hash) is True
    assert respuesta.headers["etag"] == _etag_esperado(pin_hash, pin_sal)


@pytest.mark.parametrize(
    "cabecera",
    ['"{huella}"', 'W/"{huella}"', '"otro", "{huella}"', "*"],
)
def test_if_none_match_igual_responde_304_sin_cuerpo(
    cliente: TestClient, administracion_vacia: Session, cabecera: str
) -> None:
    _configurar_pin(administracion_vacia, PIN_1)
    inicial = cliente.get(RUTA)
    etag = inicial.headers["etag"]
    huella = etag.strip('"')

    respuesta = cliente.get(RUTA, headers={"If-None-Match": cabecera.format(huella=huella)})
    assert respuesta.status_code == 304
    assert respuesta.content == b""
    assert respuesta.headers["etag"] == etag
    assert respuesta.headers["cache-control"] == "no-cache"
    assert "content-type" not in respuesta.headers


def test_if_none_match_distinto_responde_200(
    cliente: TestClient, administracion_vacia: Session
) -> None:
    _configurar_pin(administracion_vacia, PIN_1)
    respuesta = cliente.get(RUTA, headers={"If-None-Match": f'"{"0" * 64}"'})
    assert respuesta.status_code == 200
    assert set(respuesta.json().keys()) == {"pin_reinicio_hash", "pin_sal"}


def test_rotar_el_pin_cambia_etag_e_invalida_if_none_match(
    cliente: TestClient, administracion_vacia: Session
) -> None:
    id_admin = _configurar_pin(administracion_vacia, PIN_1)
    primera = cliente.get(RUTA)
    assert primera.status_code == 200
    etag1 = primera.headers["etag"]
    cuerpo1 = primera.json()

    # Rotar a otro PIN cambia sal, hash y ETag.
    cambiar_pin_reinicio(administracion_vacia, id_admin, CLAVE, PIN_2, PIN_2)
    con_etag_viejo = cliente.get(RUTA, headers={"If-None-Match": etag1})
    assert con_etag_viejo.status_code == 200
    etag2 = con_etag_viejo.headers["etag"]
    cuerpo2 = con_etag_viejo.json()
    assert etag2 != etag1
    assert cuerpo2["pin_sal"] != cuerpo1["pin_sal"]
    assert cuerpo2["pin_reinicio_hash"] != cuerpo1["pin_reinicio_hash"]
    assert etag2 == _etag_esperado(cuerpo2["pin_reinicio_hash"], cuerpo2["pin_sal"])
    assert verificar_pin(PIN_2, cuerpo2["pin_sal"], cuerpo2["pin_reinicio_hash"]) is True
    assert cliente.get(RUTA, headers={"If-None-Match": etag2}).status_code == 304

    # Incluso al guardar el mismo PIN otra vez, la sal nueva cambia hash y ETag.
    cambiar_pin_reinicio(administracion_vacia, id_admin, CLAVE, PIN_2, PIN_2)
    tercera = cliente.get(RUTA, headers={"If-None-Match": etag2})
    assert tercera.status_code == 200
    assert tercera.headers["etag"] != etag2


def test_no_exige_token_ni_consentimiento_y_openapi_no_declara_security(
    cliente: TestClient, administracion_vacia: Session
) -> None:
    _configurar_pin(administracion_vacia, PIN_1)
    assert cliente.get(RUTA).status_code == 200
    assert cliente.get(RUTA, headers={"Authorization": "Bearer token-invalido"}).status_code == 200
    operacion = cliente.get("/api/v1/openapi.json").json()["paths"][RUTA]["get"]
    assert "security" not in operacion


def test_version_vigente_y_paquete_no_cambian_al_configurar_o_rotar_pin(
    cliente: TestClient, administracion_vacia: Session, contenido: int
) -> None:
    antes_vigente = cliente.get(VIGENTE)
    antes_paquete = cliente.get(f"/api/v1/versiones/{contenido}/paquete")
    assert antes_vigente.status_code == 200
    assert antes_paquete.status_code == 200

    id_admin = _configurar_pin(administracion_vacia, PIN_1)
    cambiar_pin_reinicio(administracion_vacia, id_admin, CLAVE, PIN_2, PIN_2)

    despues_vigente = cliente.get(VIGENTE)
    despues_paquete = cliente.get(f"/api/v1/versiones/{contenido}/paquete")
    assert despues_vigente.json() == antes_vigente.json()
    assert despues_vigente.headers["etag"] == antes_vigente.headers["etag"]
    assert despues_paquete.headers["etag"] == antes_paquete.headers["etag"]
    assert despues_paquete.content == antes_paquete.content


def test_no_escribe_en_bd_ni_deja_registros_de_aplicacion(
    cliente: TestClient, administracion_vacia: Session, caplog: pytest.LogCaptureFixture
) -> None:
    bd = administracion_vacia

    def conteos_tablas() -> dict[str, int]:
        bd.rollback()
        tablas = ("sesion_visita", *TABLAS_VISITA, "registro_auditoria", "configuracion_centro")
        return {t: bd.execute(text(f"SELECT count(*) FROM {t}")).scalar_one() for t in tablas}

    cabeceras = {"User-Agent": "equipo-centro-prueba", "X-Forwarded-For": "203.0.113.10"}

    # Sin PIN (404): sin escrituras ni registros.
    antes_vacio = conteos_tablas()
    with caplog.at_level(logging.DEBUG):
        assert cliente.get(RUTA, headers=cabeceras).status_code == 404
        assert cliente.get(RUTA, headers={**cabeceras, "If-None-Match": "*"}).status_code == 404
    assert conteos_tablas() == antes_vacio

    # Con PIN (200 y 304): sin escrituras ni registros.
    _configurar_pin(bd, PIN_1)
    caplog.clear()
    antes = conteos_tablas()
    with caplog.at_level(logging.DEBUG):
        resp_200 = cliente.get(RUTA, headers=cabeceras)
        assert resp_200.status_code == 200
        resp_304 = cliente.get(
            RUTA, headers={**cabeceras, "If-None-Match": resp_200.headers["etag"]}
        )
        assert resp_304.status_code == 304
    assert conteos_tablas() == antes
    propios = [
        r
        for r in caplog.records
        if r.name.split(".")[0] in {"pasaporte", "app", "uvicorn", "fastapi", "starlette"}
    ]
    assert propios == []
