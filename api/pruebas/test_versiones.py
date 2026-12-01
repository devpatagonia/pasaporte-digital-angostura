"""GET /api/v1/version-vigente y GET /api/v1/versiones/{numero}/paquete (etapa 5c).

Cada prueba parte con las tablas de contenido vacias y las deja vacias al terminar: las demas
pruebas vuelven a cargar la v3 con la fixture `contenido`, asi que el orden no importa.
"""

import hashlib
import json
import logging
from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.cargar_contenido import cargar_archivo, main, validar_paquete
from app.config import obtener_configuracion
from app.modelos import VersionRecorrido
from herramientas_dev.generar_contenido_v4 import MARCADOR, RUTA_V4, contenido_v4
from pruebas.conftest import TABLAS_VISITA, cuerpo_sesion
from pruebas.guardia_base import exigir_base_de_pruebas

RUTA_V3 = Path(obtener_configuracion().ruta_contenido)
VIGENTE = "/api/v1/version-vigente"
SIN_PUBLICADA = "No hay ninguna versión de contenido publicada."
NO_DISPONIBLE = "La versión solicitada no existe o no está publicada."


def _paquete(numero: int | str) -> str:
    return f"/api/v1/versiones/{numero}/paquete"


def _sha(crudo: bytes) -> str:
    return hashlib.sha256(crudo).hexdigest()


def _vaciar(bd: Session) -> None:
    bd.rollback()
    exigir_base_de_pruebas(bd)
    bd.execute(
        text(
            "TRUNCATE version_recorrido, estacion, especie, estacion_especie, desafio, opcion, "
            "insignia, sesion_visita CASCADE"
        )
    )
    bd.commit()


@pytest.fixture
def vacia(bd: Session) -> Iterator[Session]:
    _vaciar(bd)
    yield bd
    _vaciar(bd)


def _guardado(bd: Session, numero: int) -> bytes:
    """El paquete que guardo la carga: el canonico de lo cargado (C1, parte 6c)."""
    bd.rollback()
    return bytes(
        bd.execute(
            text("SELECT paquete FROM version_recorrido WHERE numero = :n"), {"n": numero}
        ).scalar_one()
    )


@pytest.fixture
def v3(vacia: Session) -> bytes:
    assert cargar_archivo(vacia, RUTA_V3).resultado == "cargada"
    return _guardado(vacia, 3)


# ---------------------------------------------------------------------------
# Version vigente
# ---------------------------------------------------------------------------
def test_version_vigente_devuelve_numero_tamano_y_huella(cliente: TestClient, v3: bytes) -> None:
    respuesta = cliente.get(VIGENTE)
    assert respuesta.status_code == 200
    assert respuesta.json() == {"numero": 3, "tamano_bytes": len(v3), "sha256": _sha(v3)}
    assert respuesta.headers["content-type"] == "application/json; charset=utf-8"
    assert respuesta.headers["etag"] == f'"{_sha(v3)}"'
    assert respuesta.headers["cache-control"] == "no-cache"
    assert len(respuesta.content) < 1024


def test_sin_version_publicada_es_404_en_espanol(cliente: TestClient, vacia: Session) -> None:
    respuesta = cliente.get(VIGENTE)
    assert respuesta.status_code == 404
    assert respuesta.json() == {"detalle": SIN_PUBLICADA, "errores": None}

    # Un borrador no cuenta como publicada.
    vacia.add(VersionRecorrido(numero=7, estado="borrador", origen="archivo"))
    vacia.commit()
    assert cliente.get(VIGENTE).status_code == 404


# Una publicada sin paquete (cargada antes de la 0002) ya no la admite la base desde la 0003; que
# no se anuncia hasta recargarla se prueba con la base en 0002 en pruebas/test_migraciones.py.


# ---------------------------------------------------------------------------
# Paquete
# ---------------------------------------------------------------------------
def test_el_paquete_coincide_byte_a_byte_con_su_huella_y_tamano(
    cliente: TestClient, v3: bytes
) -> None:
    vigente = cliente.get(VIGENTE).json()
    respuesta = cliente.get(_paquete(vigente["numero"]))
    assert respuesta.status_code == 200
    assert respuesta.headers["content-type"] == "application/json; charset=utf-8"
    assert respuesta.content == v3
    assert len(respuesta.content) == vigente["tamano_bytes"]
    assert int(respuesta.headers["content-length"]) == vigente["tamano_bytes"]
    assert _sha(respuesta.content) == vigente["sha256"]
    assert respuesta.headers["etag"] == f'"{vigente["sha256"]}"'
    # Mismo esquema que contenido_prueba.json (el archivo sin «aviso» ni el «estado» de prueba)
    # y valido para el servidor.
    assert respuesta.json() == json.loads(v3)
    archivo = json.loads(RUTA_V3.read_bytes())
    archivo.pop("aviso")
    archivo["version"] = {"numero": 3}
    archivo.setdefault("imagenes", [])
    for lista in ("estaciones", "especies"):
        for item in archivo[lista]:
            item.setdefault("origen_imagen", None)
            item.setdefault("texto_alternativo", None)
    assert respuesta.json() == archivo
    validar_paquete(respuesta.json())


@pytest.mark.parametrize(
    "cabecera",
    ['"{sha}"', 'W/"{sha}"', '"otro", "{sha}"', "*"],
)
def test_if_none_match_igual_responde_304_sin_cuerpo(
    cliente: TestClient, v3: bytes, cabecera: str
) -> None:
    valor = cabecera.format(sha=_sha(v3))
    for ruta in (VIGENTE, _paquete(3)):
        respuesta = cliente.get(ruta, headers={"If-None-Match": valor})
        assert respuesta.status_code == 304, ruta
        assert respuesta.content == b""
        assert respuesta.headers["etag"] == f'"{_sha(v3)}"'
        assert "content-type" not in respuesta.headers


def test_if_none_match_distinto_entrega_el_cuerpo(cliente: TestClient, v3: bytes) -> None:
    viejo = {"If-None-Match": f'"{"0" * 64}"'}
    assert cliente.get(VIGENTE, headers=viejo).status_code == 200
    respuesta = cliente.get(_paquete(3), headers=viejo)
    assert respuesta.status_code == 200
    assert respuesta.content == v3


def test_borrador_no_se_entrega(cliente: TestClient, v3: bytes, bd: Session) -> None:
    # Aunque tenga paquete, un borrador nunca se entrega.
    crudo = b'{"borrador": true}'
    bd.add(
        VersionRecorrido(
            numero=9,
            estado="borrador",
            origen="archivo",
            paquete=crudo,
            tamano_bytes=len(crudo),
            huella_sha256=_sha(crudo),
        )
    )
    bd.commit()
    respuesta = cliente.get(_paquete(9))
    assert respuesta.status_code == 404
    assert respuesta.json() == {"detalle": NO_DISPONIBLE, "errores": None}
    # Con su ETag tampoco: no hay 304 para lo que no se entrega.
    assert cliente.get(_paquete(9), headers={"If-None-Match": "*"}).status_code == 404
    assert cliente.get(VIGENTE).json()["numero"] == 3


@pytest.mark.parametrize("numero", [99, 0, -1, 2**31, 10**30])
def test_numero_inexistente_es_404(cliente: TestClient, v3: bytes, numero: int) -> None:
    respuesta = cliente.get(_paquete(numero))
    assert respuesta.status_code == 404
    assert respuesta.json() == {"detalle": NO_DISPONIBLE, "errores": None}


def test_numero_no_entero_es_422(cliente: TestClient, v3: bytes) -> None:
    respuesta = cliente.get(_paquete("tres"))
    assert respuesta.status_code == 422
    assert respuesta.json()["errores"][0]["campo"] == "ruta.numero"


# ---------------------------------------------------------------------------
# Version 4 de prueba
# ---------------------------------------------------------------------------
def test_el_archivo_v4_esta_al_dia_con_la_v3() -> None:
    assert RUTA_V4.read_bytes() == contenido_v4(RUTA_V3), (
        "herramientas_dev/contenido_prueba_v4.json esta desactualizado: ejecute "
        "python -m herramientas_dev.generar_contenido_v4"
    )
    v3 = json.loads(RUTA_V3.read_bytes())
    v4 = json.loads(RUTA_V4.read_bytes())
    assert (v3["version"]["numero"], v4["version"]["numero"]) == (3, 4)
    distintas = [
        (a["codigo"], b["texto"])
        for a, b in zip(v3["estaciones"], v4["estaciones"], strict=True)
        if a != b
    ]
    assert len(distintas) == 1
    assert distintas[0][1].startswith(MARCADOR)
    validar_paquete(v4)


def test_cargar_la_v4_retira_la_v3_que_sigue_disponible(
    cliente: TestClient, v3: bytes, bd: Session, capsys: pytest.CaptureFixture[str]
) -> None:
    assert main(["--ruta", str(RUTA_V4)]) == 0
    assert capsys.readouterr().out.strip() == (
        "Versión 4 cargada y publicada. La versión 3 quedó retirada."
    )
    v4 = _guardado(bd, 4)

    assert cliente.get(VIGENTE).json() == {"numero": 4, "tamano_bytes": len(v4), "sha256": _sha(v4)}
    # La app con la v3 ve el cambio: su ETag ya no coincide.
    cambio = cliente.get(VIGENTE, headers={"If-None-Match": f'"{_sha(v3)}"'})
    assert cambio.status_code == 200

    nuevo = cliente.get(_paquete(4))
    assert nuevo.content == v4
    estacion = next(e for e in nuevo.json()["estaciones"] if e["codigo"] == "EST-01")
    assert estacion["texto"].startswith(MARCADOR)

    # La v3 retirada sigue disponible por su numero (RN01: una sesion en curso sigue en ella).
    anterior = cliente.get(_paquete(3))
    assert anterior.status_code == 200
    assert anterior.content == v3
    assert anterior.headers["etag"] == f'"{_sha(v3)}"'
    assert cliente.post("/api/v1/sesiones", json=cuerpo_sesion(3)).status_code == 201

    # Repetir la carga de la v4 no hace nada; la v3 ya no se puede volver a publicar.
    assert main(["--ruta", str(RUTA_V4)]) == 0
    assert "ya estaba cargada" in capsys.readouterr().out
    assert main(["--ruta", str(RUTA_V3)]) == 0
    assert "ya estaba cargada" in capsys.readouterr().out
    assert cliente.get(VIGENTE).json()["numero"] == 4


# ---------------------------------------------------------------------------
# Sin token, sin registro y con la regla en la base
# ---------------------------------------------------------------------------
def test_las_rutas_no_exigen_token(cliente: TestClient, v3: bytes) -> None:
    for ruta in (VIGENTE, _paquete(3)):
        assert cliente.get(ruta).status_code == 200
        # Un token cualquiera se ignora: ni se valida ni se usa.
        assert cliente.get(ruta, headers={"Authorization": "Bearer x"}).status_code == 200
    operaciones = cliente.get("/api/v1/openapi.json").json()["paths"]
    for ruta in ("/api/v1/version-vigente", "/api/v1/versiones/{numero}/paquete"):
        assert "security" not in operaciones[ruta]["get"]


def test_las_rutas_no_registran_nada_del_visitante(
    cliente: TestClient, v3: bytes, bd: Session, caplog: pytest.LogCaptureFixture
) -> None:
    def filas() -> dict[str, int]:
        bd.rollback()
        tablas = ("sesion_visita", *TABLAS_VISITA, "registro_auditoria")
        return {t: bd.execute(text(f"SELECT count(*) FROM {t}")).scalar_one() for t in tablas}

    # TestClient llama a la aplicacion ASGI directamente, sin pasar por Uvicorn: esta prueba cubre
    # los registros de la app (y que no escriba en la base), no el registro de accesos de Uvicorn.
    # La garantia real de que Uvicorn no anota IP ni ruta es --no-access-log en el CMD del
    # Dockerfile (test_el_dockerfile_arranca_uvicorn_sin_registro_de_accesos).
    antes = filas()
    cabeceras = {"User-Agent": "agente-prueba", "X-Forwarded-For": "203.0.113.9"}
    with caplog.at_level(logging.DEBUG):
        for ruta in (VIGENTE, _paquete(3), _paquete(99)):
            cliente.get(ruta, headers=cabeceras)
            cliente.get(ruta, headers={**cabeceras, "If-None-Match": "*"})
    assert filas() == antes
    propios = [
        r
        for r in caplog.records
        if r.name.split(".")[0] in {"pasaporte", "app", "uvicorn", "fastapi", "starlette"}
    ]
    assert propios == []


def test_el_dockerfile_arranca_uvicorn_sin_registro_de_accesos() -> None:
    """RNF09: todo CMD del Dockerfile usa --no-access-log (desarrollo hereda el de base)."""
    dockerfile = Path(__file__).resolve().parent.parent / "Dockerfile"
    comandos = [
        linea
        for linea in dockerfile.read_text(encoding="utf-8").splitlines()
        if linea.lstrip().upper().startswith("CMD")
    ]
    assert comandos, "el Dockerfile no tiene CMD"
    for linea in comandos:
        assert "uvicorn" in linea and "--no-access-log" in linea, linea


@pytest.mark.parametrize(
    ("asignacion", "parametros"),
    [
        # Cambios que el trigger de inmutabilidad (0005) no mira (no compara el paquete): los
        # rechaza el CHECK.
        ("paquete = :p", {"p": b"{}"}),  # otros bytes con la misma huella y tamano
        ("paquete = NULL", {}),
    ],
)
def test_la_base_rechaza_un_paquete_que_no_coincide_con_su_huella(
    v3: bytes, bd: Session, asignacion: str, parametros: dict[str, object]
) -> None:
    with pytest.raises(IntegrityError, match="ck_version_recorrido_paquete"):
        bd.execute(text(f"UPDATE version_recorrido SET {asignacion}"), parametros)
    bd.rollback()


@pytest.mark.parametrize(
    ("cambios", "restriccion"),
    [
        ({"tamano_bytes": 1}, "ck_version_recorrido_paquete"),
        ({"huella_sha256": "0" * 64}, "ck_version_recorrido_paquete"),
        ({"tamano_bytes": None}, "ck_version_recorrido_paquete"),
        # Publicada sin paquete alguno: la rechaza ck_version_recorrido_paquete_publicada (0003).
        (
            {"paquete": None, "tamano_bytes": None},
            "ck_version_recorrido_paquete_publicada",
        ),
    ],
)
def test_al_insertar_la_base_rechaza_un_paquete_que_no_coincide(
    vacia: Session, cambios: dict[str, object], restriccion: str
) -> None:
    """Desde la 0005 un UPDATE de huella o tamano de una publicada lo detiene antes el trigger
    (prueba siguiente); el CHECK del paquete se prueba con INSERT."""
    crudo = RUTA_V3.read_bytes()
    datos: dict[str, object] = {
        "numero": 11,
        "estado": "publicada",
        "origen": "archivo",
        "paquete": crudo,
        "tamano_bytes": len(crudo),
        "huella_sha256": _sha(crudo),
    }
    datos.update(cambios)
    vacia.add(VersionRecorrido(**datos))
    with pytest.raises(IntegrityError, match=f"{restriccion}\\b"):
        vacia.commit()
    vacia.rollback()


@pytest.mark.parametrize(
    "asignacion",
    [
        "tamano_bytes = tamano_bytes + 1",
        "huella_sha256 = '" + "0" * 64 + "'",
        "tamano_bytes = NULL",
        "paquete = NULL, tamano_bytes = NULL",
    ],
)
def test_el_trigger_detiene_el_cambio_de_huella_o_tamano_de_una_publicada(
    v3: bytes, bd: Session, asignacion: str
) -> None:
    with pytest.raises(IntegrityError, match="tg_version_recorrido_inmutable"):
        bd.execute(text(f"UPDATE version_recorrido SET {asignacion}"))
    bd.rollback()
