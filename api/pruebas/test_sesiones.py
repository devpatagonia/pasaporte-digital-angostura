"""POST /api/v1/sesiones (decision C6): token generado por la app; solo se guarda su SHA-256."""

import hashlib
import logging
import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modelos import SesionVisita, VersionRecorrido
from pruebas.conftest import cuerpo_sesion, nuevo_token


def _fila(bd: Session, uuid_sesion: str) -> SesionVisita | None:
    bd.rollback()
    return bd.get(SesionVisita, uuid.UUID(uuid_sesion))


def test_crea_sesion_guarda_solo_el_hash_y_no_devuelve_el_token(
    cliente: TestClient, bd: Session, contenido: int, caplog: pytest.LogCaptureFixture
) -> None:
    cuerpo = cuerpo_sesion(contenido, plataforma="ios", version_app="0.5.0-rc1")
    with caplog.at_level(logging.DEBUG):
        respuesta = cliente.post("/api/v1/sesiones", json=cuerpo)

    assert respuesta.status_code == 201
    datos = respuesta.json()
    assert datos == {
        "uuid_sesion": cuerpo["uuid_sesion"],
        "numero_version": contenido,
        "plataforma": "ios",
        "version_app": "0.5.0-rc1",
        "version_aviso": "v1",
        "nueva": True,
    }
    assert cuerpo["token"] not in respuesta.text
    assert cuerpo["token"] not in caplog.text

    fila = _fila(bd, cuerpo["uuid_sesion"])
    assert fila is not None
    assert fila.token_hash == hashlib.sha256(cuerpo["token"].encode()).hexdigest()
    assert cuerpo["token"] not in {str(v) for v in vars(fila).values()}
    # RN01: ligada a la version pedida.
    version = bd.get_one(VersionRecorrido, fila.id_version)
    assert version.numero == contenido


def test_sesion_repetida_con_el_mismo_token_responde_200_sin_cambios(
    cliente: TestClient, bd: Session, contenido: int
) -> None:
    cuerpo = cuerpo_sesion(contenido)
    assert cliente.post("/api/v1/sesiones", json=cuerpo).status_code == 201
    antes = _fila(bd, cuerpo["uuid_sesion"])
    assert antes is not None
    creada_en = antes.creada_en

    # Reintento tras una respuesta perdida (aunque cambie algun dato, no se modifica nada).
    repetida = cliente.post("/api/v1/sesiones", json={**cuerpo, "version_app": "9.9.9"})
    assert repetida.status_code == 200
    assert repetida.json()["nueva"] is False
    assert repetida.json()["version_app"] == "0.5.0"
    assert cuerpo["token"] not in repetida.text

    despues = _fila(bd, cuerpo["uuid_sesion"])
    assert despues is not None
    assert despues.creada_en == creada_en
    assert despues.version_app == "0.5.0"
    total = bd.scalars(
        select(SesionVisita).where(SesionVisita.uuid_sesion == uuid.UUID(cuerpo["uuid_sesion"]))
    ).all()
    assert len(total) == 1


def test_sesion_repetida_con_otro_token_responde_409(
    cliente: TestClient, bd: Session, contenido: int
) -> None:
    cuerpo = cuerpo_sesion(contenido)
    assert cliente.post("/api/v1/sesiones", json=cuerpo).status_code == 201
    otro = {**cuerpo, "token": nuevo_token()}
    respuesta = cliente.post("/api/v1/sesiones", json=otro)
    assert respuesta.status_code == 409
    assert respuesta.json()["detalle"] == "La sesión ya está registrada con otra credencial."
    assert otro["token"] not in respuesta.text
    fila = _fila(bd, cuerpo["uuid_sesion"])
    assert fila is not None
    assert fila.token_hash == hashlib.sha256(cuerpo["token"].encode()).hexdigest()


def test_token_ya_usado_por_otra_sesion_responde_409(cliente: TestClient, contenido: int) -> None:
    primera = cuerpo_sesion(contenido)
    assert cliente.post("/api/v1/sesiones", json=primera).status_code == 201
    segunda = cuerpo_sesion(contenido, token=primera["token"])
    respuesta = cliente.post("/api/v1/sesiones", json=segunda)
    assert respuesta.status_code == 409
    assert respuesta.json()["detalle"] == "La credencial ya está en uso por otra sesión."


def test_version_inexistente_responde_422(cliente: TestClient, bd: Session, contenido: int) -> None:
    cuerpo = cuerpo_sesion(9999)
    respuesta = cliente.post("/api/v1/sesiones", json=cuerpo)
    assert respuesta.status_code == 422
    assert respuesta.json()["detalle"] == "La versión de contenido 9999 no existe en el servidor."
    assert _fila(bd, cuerpo["uuid_sesion"]) is None


@pytest.mark.parametrize(
    "token",
    [
        "corto",
        "A" * 42,
        "A" * 44,
        "A" * 42 + "B",  # 43 caracteres pero no canonico (bits sobrantes distintos de cero)
        nuevo_token()[:-1] + "=",
        "+" * 43,
    ],
)
def test_token_con_formato_invalido_responde_422(
    cliente: TestClient, bd: Session, contenido: int, token: str
) -> None:
    cuerpo = cuerpo_sesion(contenido, token=token)
    respuesta = cliente.post("/api/v1/sesiones", json=cuerpo)
    assert respuesta.status_code == 422
    assert [e["campo"] for e in respuesta.json()["errores"]] == ["cuerpo.token"]
    assert token not in respuesta.text
    assert _fila(bd, cuerpo["uuid_sesion"]) is None


@pytest.mark.parametrize(
    ("cambio", "campo"),
    [
        ({"uuid_sesion": "123"}, "cuerpo.uuid_sesion"),
        ({"uuid_sesion": "6ba7b810-9dad-11d1-80b4-00c04fd430c8"}, "cuerpo.uuid_sesion"),  # v1
        ({"plataforma": "windows"}, "cuerpo.plataforma"),
        ({"version_app": "x" * 21}, "cuerpo.version_app"),
        ({"ip": "10.0.0.1"}, "cuerpo.ip"),  # RNF09: ningun campo extra entra
    ],
)
def test_datos_invalidos_responden_422_en_espanol(
    cliente: TestClient, contenido: int, cambio: dict[str, str], campo: str
) -> None:
    respuesta = cliente.post("/api/v1/sesiones", json=cuerpo_sesion(contenido, **cambio))
    assert respuesta.status_code == 422
    cuerpo = respuesta.json()
    assert cuerpo["detalle"] == "Datos de entrada inválidos."
    assert campo in [e["campo"] for e in cuerpo["errores"]]
