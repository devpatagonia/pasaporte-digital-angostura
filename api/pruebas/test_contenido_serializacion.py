"""Serializacion canonica y huellas del contenido de una version (app/contenido.py, parte 6b).

La serializacion de la v3 cargada es su paquete (contenido_prueba.json) sin «aviso» ni el «estado»
de prueba de la version; validar_paquete la acepta. Parten y terminan con el contenido vacio.
"""

import json
from collections.abc import Iterator
from decimal import Decimal
from pathlib import Path
from typing import Any

import pytest
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.cargar_contenido import cargar_archivo, validar_paquete
from app.config import obtener_configuracion
from app.contenido import (
    canonico,
    huella_de,
    huella_especie,
    huella_estacion,
    huella_insignia,
    huella_version,
    leer_version,
    serializar,
)
from herramientas_dev.generar_contenido_v4 import RUTA_V4
from pruebas.guardia_base import exigir_base_de_pruebas

RUTA_V3 = Path(obtener_configuracion().ruta_contenido)
VACIAR = (
    "TRUNCATE version_recorrido, estacion, especie, estacion_especie, desafio, opcion, "
    "insignia, sesion_visita CASCADE"
)


def _vaciar(bd: Session) -> None:
    bd.rollback()
    exigir_base_de_pruebas(bd)
    bd.execute(text(VACIAR))
    bd.commit()


def _id(bd: Session, numero: int) -> int:
    bd.rollback()
    return bd.execute(
        text("SELECT id_version FROM version_recorrido WHERE numero = :n"), {"n": numero}
    ).scalar_one()


@pytest.fixture
def v3_y_v4(bd: Session) -> Iterator[Session]:
    _vaciar(bd)
    cargar_archivo(bd, RUTA_V3)
    cargar_archivo(bd, RUTA_V4)
    yield bd
    _vaciar(bd)


def _sin_lo_de_prueba(paquete: dict[str, Any]) -> dict[str, Any]:
    """El paquete sin lo que el servidor no guarda: el «aviso» y el «estado» de prueba.

    Tambien completa los campos opcionales de imagen introducidos en la parte 6f cuando el archivo
    de entrada aun no los trae.
    """
    esperado = dict(paquete)
    esperado.pop("aviso")
    esperado["version"] = {"numero": paquete["version"]["numero"]}
    esperado.setdefault("imagenes", [])
    esperado["estaciones"] = [
        {
            **e,
            "origen_imagen": e.get("origen_imagen"),
            "texto_alternativo": e.get("texto_alternativo"),
        }
        for e in paquete["estaciones"]
    ]
    esperado["especies"] = [
        {
            **s,
            "origen_imagen": s.get("origen_imagen"),
            "texto_alternativo": s.get("texto_alternativo"),
        }
        for s in paquete["especies"]
    ]
    return esperado


@pytest.mark.parametrize("ruta", [RUTA_V3, RUTA_V4], ids=["v3", "v4"])
def test_la_serializacion_equivale_al_paquete_cargado(v3_y_v4: Session, ruta: Path) -> None:
    paquete = json.loads(ruta.read_bytes())
    contenido = leer_version(v3_y_v4, _id(v3_y_v4, paquete["version"]["numero"]))
    assert contenido is not None
    serializado = serializar(contenido)
    assert serializado == _sin_lo_de_prueba(paquete)
    # Mismo orden que el archivo (estaciones por orden; especies e insignias por codigo).
    for lista, clave in (("estaciones", "codigo"), ("especies", "clave"), ("insignias", "codigo")):
        assert [x[clave] for x in serializado[lista]] == [x[clave] for x in paquete[lista]]
    validar_paquete(serializado)  # la carga por archivo la aceptaria tal cual


def test_las_huellas_cambian_solo_donde_cambio_el_contenido(v3_y_v4: Session) -> None:
    """La v4 es la v3 con otro texto en EST-01 (y otro numero)."""
    v3 = leer_version(v3_y_v4, _id(v3_y_v4, 3))
    v4 = leer_version(v3_y_v4, _id(v3_y_v4, 4))
    assert v3 is not None and v4 is not None
    assert huella_version(v3) != huella_version(v4)
    distintas = [
        a.codigo
        for a, b in zip(v3.estaciones, v4.estaciones, strict=True)
        if huella_estacion(a) != huella_estacion(b)
    ]
    assert distintas == ["EST-01"]
    assert [huella_especie(e) for e in v3.especies] == [huella_especie(e) for e in v4.especies]
    assert [huella_insignia(i) for i in v3.insignias] == [huella_insignia(i) for i in v4.insignias]
    # Deterministas: releer da lo mismo.
    otra = leer_version(v3_y_v4, _id(v3_y_v4, 3))
    assert otra is not None and huella_version(otra) == huella_version(v3)


def test_la_huella_de_cada_parte_es_distinta_aunque_los_datos_coincidan() -> None:
    """Cada huella lleva su tipo: una estacion y una especie nunca comparten huella."""
    assert huella_de({"estacion": {"a": 1}}) != huella_de({"especie": {"a": 1}})


def test_json_canonico() -> None:
    assert (
        canonico({"b": 1, "a": "ñ", "c": [1.5, None]}) == '{"a":"ñ","b":1,"c":[1.5,null]}'.encode()
    )
    with pytest.raises(ValueError):
        canonico({"x": float("nan")})
    with pytest.raises(TypeError):
        canonico({"x": Decimal("1.5")})  # los decimales se pasan a numero antes


def test_leer_una_version_inexistente_da_none_y_no_escribe(v3_y_v4: Session) -> None:
    bd = v3_y_v4
    bd.rollback()
    antes = bd.execute(text("SELECT count(*) FROM registro_auditoria")).scalar_one()
    assert leer_version(bd, 999_999) is None
    contenido = leer_version(bd, _id(bd, 3))
    assert contenido is not None
    assert (len(contenido.estaciones), len(contenido.especies), len(contenido.insignias)) == (
        8,
        14,
        4,
    )
    assert contenido.estacion("EST-03") is not None and contenido.estacion("EST-99") is None
    assert contenido.estaciones_con_especie("ESP-05") == ("EST-03",)
    bd.rollback()
    assert bd.execute(text("SELECT count(*) FROM registro_auditoria")).scalar_one() == antes
