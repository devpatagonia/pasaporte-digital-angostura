"""Paquete canonico unico (decision C1 de la parte 6c): generar_paquete = canonico(serializar(...)).

La carga por archivo guarda generar_paquete(leer_version(...)) y no los bytes del archivo; la
publicacion del panel guarda el mismo paquete para el mismo contenido (la prueba de bytes
identicos entre ambos caminos esta en test_publicacion.py). Las pruebas con base parten y terminan
con el contenido vacio.
"""

import copy
import hashlib
import json
from collections.abc import Iterator
from dataclasses import replace
from decimal import Decimal
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session

from app import contenido as modulo_contenido
from app.cargar_contenido import (
    ErrorContenido,
    ErrorPaqueteGrande,
    cargar_paquete,
    contenido_de_paquete,
    leer_json,
    paquete_publicable,
    validar_paquete,
)
from app.config import obtener_configuracion
from app.contenido import (
    MENSAJE_NO_CODIFICABLE,
    canonico,
    generar_paquete,
    huella_version,
    leer_version,
    serializar,
)
from pruebas.guardia_base import exigir_base_de_pruebas

RUTA_V3 = Path(obtener_configuracion().ruta_contenido)
VACIAR = (
    "TRUNCATE version_recorrido, estacion, especie, estacion_especie, desafio, opcion, "
    "insignia, sesion_visita, registro_auditoria CASCADE"
)


def _vaciar(bd: Session) -> None:
    bd.rollback()
    exigir_base_de_pruebas(bd)
    bd.execute(text(VACIAR))
    bd.commit()


@pytest.fixture
def vacia(bd: Session) -> Iterator[Session]:
    _vaciar(bd)
    yield bd
    _vaciar(bd)


def _v3() -> dict[str, Any]:
    return copy.deepcopy(json.loads(RUTA_V3.read_bytes()))


def _bytes(datos: dict[str, Any], **opciones: Any) -> bytes:
    return json.dumps(datos, ensure_ascii=False, **opciones).encode("utf-8")


def _guardado(bd: Session, numero: int) -> tuple[bytes, str, int]:
    bd.rollback()
    fila = bd.execute(
        text(
            "SELECT paquete, huella_sha256, tamano_bytes FROM version_recorrido WHERE numero = :n"
        ),
        {"n": numero},
    ).one()
    return bytes(fila.paquete), fila.huella_sha256, fila.tamano_bytes


def _id(bd: Session, numero: int) -> int:
    bd.rollback()
    return bd.execute(
        text("SELECT id_version FROM version_recorrido WHERE numero = :n"), {"n": numero}
    ).scalar_one()


def _al_reves(datos: dict[str, Any]) -> dict[str, Any]:
    """El mismo contenido con todas las listas en orden inverso (otro orden de insercion e id)."""
    otro = copy.deepcopy(datos)
    otro["estaciones"].reverse()
    otro["especies"].reverse()
    otro["insignias"].reverse()
    for estacion in otro["estaciones"]:
        estacion["especies"].reverse()
        if estacion["desafio"]:
            estacion["desafio"]["opciones"].reverse()
    return otro


# ---------------------------------------------------------------------------
# La carga guarda generar_paquete y la API lo sirve tal cual
# ---------------------------------------------------------------------------
def test_la_carga_guarda_el_paquete_canonico_y_la_api_lo_sirve(
    vacia: Session, cliente: TestClient
) -> None:
    assert cargar_paquete(vacia, RUTA_V3.read_bytes()).resultado == "cargada"
    paquete, huella, tamano = _guardado(vacia, 3)
    contenido = leer_version(vacia, _id(vacia, 3))
    assert contenido is not None
    assert paquete == generar_paquete(contenido) == canonico(serializar(contenido))
    assert paquete != RUTA_V3.read_bytes()  # ya no son los bytes del archivo
    assert (huella, tamano) == (hashlib.sha256(paquete).hexdigest(), len(paquete))
    # La huella del contenido (la que revisa el publicador) es la del paquete.
    assert huella_version(contenido) == huella

    vigente = cliente.get("/api/v1/version-vigente").json()
    assert vigente == {"numero": 3, "tamano_bytes": tamano, "sha256": huella}
    respuesta = cliente.get("/api/v1/versiones/3/paquete")
    assert respuesta.status_code == 200
    assert respuesta.headers["content-type"] == "application/json; charset=utf-8"
    assert respuesta.content == paquete
    assert respuesta.headers["etag"] == f'"{huella}"'


def test_formato_del_paquete(vacia: Session) -> None:
    datos = _v3()
    datos["estaciones"][0]["pos_x"] = 46  # entero en el archivo
    datos["estaciones"][0]["pos_y"] = 12.5
    datos["estaciones"][1]["texto"] = "[PRUEBA] línea uno\nlínea dos con ñandú"
    cargar_paquete(vacia, _bytes(datos, indent=2))
    paquete, _huella, _tamano = _guardado(vacia, 3)
    assert not paquete.startswith(b"\xef\xbb\xbf")  # sin BOM
    assert b"\r" not in paquete and b"\n" not in paquete  # saltos escapados, sin final
    assert paquete.startswith(b'{"especies":[') and paquete.endswith(b"}")
    assert "ñandú".encode() in paquete and b"\\u00" not in paquete  # tildes en UTF-8
    assert b'"pos_x":46.0' in paquete and b'"pos_y":12.5' in paquete  # 46 -> 46.0
    assert b"\\nl\xc3\xadnea dos" in paquete
    # Sin «aviso» ni el «estado» de prueba: no son del servidor.
    leido = json.loads(paquete)
    assert "aviso" not in leido and leido["version"] == {"numero": 3}
    # Mismas claves y separadores que json.dumps canonico (sort_keys, sin espacios).
    assert paquete == json.dumps(
        leido, sort_keys=True, ensure_ascii=False, separators=(",", ":")
    ).encode("utf-8")
    validar_paquete(leido)


# ---------------------------------------------------------------------------
# Determinismo: ni el orden de las listas ni el de los id cambian los bytes
# ---------------------------------------------------------------------------
def test_el_orden_del_archivo_y_de_los_id_no_cambia_los_bytes(vacia: Session) -> None:
    cargar_paquete(vacia, RUTA_V3.read_bytes())
    normal = _guardado(vacia, 3)
    _vaciar(vacia)
    cargar_paquete(vacia, _bytes(_al_reves(_v3())))  # otro orden de insercion: otros id
    assert _guardado(vacia, 3) == normal


def test_serializar_ordena_aunque_el_contenido_llegue_desordenado(vacia: Session) -> None:
    cargar_paquete(vacia, RUTA_V3.read_bytes())
    contenido = leer_version(vacia, _id(vacia, 3))
    assert contenido is not None
    desordenado = replace(
        contenido,
        estaciones=tuple(
            replace(
                e,
                especies=tuple(reversed(e.especies)),
                desafio=None
                if e.desafio is None
                else replace(e.desafio, opciones=tuple(reversed(e.desafio.opciones))),
            )
            for e in reversed(contenido.estaciones)
        ),
        especies=tuple(reversed(contenido.especies)),
        insignias=tuple(reversed(contenido.insignias)),
    )
    assert generar_paquete(desordenado) == generar_paquete(contenido)
    assert huella_version(desordenado) == huella_version(contenido)


def test_punto_fijo(vacia: Session) -> None:
    """Cargar el paquete canonico como archivo da exactamente el mismo paquete."""
    cargar_paquete(vacia, _bytes(_v3(), indent=4))
    primero = _guardado(vacia, 3)
    _vaciar(vacia)
    cargar_paquete(vacia, primero[0])
    assert _guardado(vacia, 3) == primero
    # Y sin pasar por la base: el contenido del paquete vuelve a dar sus mismos bytes.
    assert (
        generar_paquete(contenido_de_paquete(validar_paquete(leer_json(primero[0]))))
        == (primero[0])
    )


def test_el_contenido_del_archivo_da_el_mismo_paquete_que_la_base(vacia: Session) -> None:
    datos = _v3()
    cargar_paquete(vacia, _bytes(datos))
    contenido = leer_version(vacia, _id(vacia, 3))
    assert contenido is not None
    assert generar_paquete(contenido_de_paquete(validar_paquete(datos))) == generar_paquete(
        contenido
    )


# ---------------------------------------------------------------------------
# Reglas nuevas de la carga
# ---------------------------------------------------------------------------
@pytest.mark.parametrize("valor", [12.345, 0.001, 99.999, 1e-05])
@pytest.mark.parametrize("campo", ["pos_x", "pos_y"])
def test_mas_de_2_decimales_en_la_posicion_se_rechaza(
    vacia: Session, campo: str, valor: float
) -> None:
    datos = _v3()
    datos["estaciones"][2][campo] = valor
    with pytest.raises(ErrorContenido, match=r"2 decimales \(no se redondea\)"):
        cargar_paquete(vacia, _bytes(datos))
    vacia.rollback()
    assert vacia.execute(text("SELECT count(*) FROM version_recorrido")).scalar_one() == 0


@pytest.mark.parametrize("valor", [0, 100, 46, 12.5, 12.25, 0.01, 99.99])
def test_hasta_2_decimales_se_acepta(valor: float) -> None:
    datos = _v3()
    datos["estaciones"][0]["pos_x"] = valor
    validar_paquete(datos)


def test_un_texto_no_codificable_es_un_error_de_contenido(vacia: Session) -> None:
    cargar_paquete(vacia, RUTA_V3.read_bytes())
    contenido = leer_version(vacia, _id(vacia, 3))
    assert contenido is not None
    roto = replace(
        contenido,
        estaciones=(
            replace(contenido.estaciones[0], nombre="sin\ud800par"),
            *contenido.estaciones[1:],
        ),
    )
    with pytest.raises(ErrorContenido) as error:
        generar_paquete(roto)
    assert str(error.value) == MENSAJE_NO_CODIFICABLE  # sin el texto del contenido
    assert error.value.__cause__ is None and error.value.__suppress_context__


def test_el_tope_de_80_mb(vacia: Session, monkeypatch: pytest.MonkeyPatch) -> None:
    assert modulo_contenido.TAMANO_MAXIMO_PAQUETE == 80 * 1024 * 1024  # igual que la app
    monkeypatch.setattr(modulo_contenido, "TAMANO_MAXIMO_PAQUETE", 1000)
    with pytest.raises(ErrorPaqueteGrande, match=r"supera el máximo de 0 MB \(RNF12\)"):
        cargar_paquete(vacia, RUTA_V3.read_bytes())
    vacia.rollback()
    assert vacia.execute(text("SELECT count(*) FROM version_recorrido")).scalar_one() == 0
    assert vacia.execute(text("SELECT count(*) FROM registro_auditoria")).scalar_one() == 0


def test_paquete_publicable_valida_el_paquete(vacia: Session) -> None:
    cargar_paquete(vacia, RUTA_V3.read_bytes())
    contenido = leer_version(vacia, _id(vacia, 3))
    assert contenido is not None
    assert paquete_publicable(contenido) == generar_paquete(contenido)
    sin_estaciones = replace(contenido, estaciones=())
    with pytest.raises(ErrorContenido, match="Contenido inválido"):
        paquete_publicable(sin_estaciones)


# ---------------------------------------------------------------------------
# «ya estaba cargada»: se compara el contenido, no los bytes
# ---------------------------------------------------------------------------
def test_mismo_contenido_con_otros_bytes_no_avisa_huella_distinta(vacia: Session) -> None:
    cargar_paquete(vacia, RUTA_V3.read_bytes())
    for otros in (_bytes(_v3()), _bytes(_al_reves(_v3()), indent=1), _guardado(vacia, 3)[0]):
        resultado = cargar_paquete(vacia, otros)
        assert (resultado.resultado, resultado.huella_distinta) == ("ya_cargada", False)
        assert resultado.mensaje() == "La versión 3 ya estaba cargada; no se hizo nada."


def test_mismo_numero_con_otro_contenido_si_avisa(vacia: Session) -> None:
    cargar_paquete(vacia, RUTA_V3.read_bytes())
    datos = _v3()
    datos["estaciones"][0]["pos_x"] = float(Decimal(str(datos["estaciones"][0]["pos_x"])) + 1)
    resultado = cargar_paquete(vacia, _bytes(datos))
    assert (resultado.resultado, resultado.huella_distinta) == ("ya_cargada", True)
    assert "huella distinta" in resultado.mensaje()
