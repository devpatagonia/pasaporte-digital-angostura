"""Reglas de insignia nuevas: rondas_superadas y plumas_obtenidas (migracion 0012) y
vuelo_perfecto, racha_maxima y gran_travesia (migracion 0013), 19-12-2026.

El servidor no calcula el otorgamiento: la app manda insignia_obtenida con el codigo INS-NN. Aqui
se prueba que una version con esos tipos se carga y se sirve, que el evento de una insignia de
tipo nuevo se acepta y se guarda una vez (RNF04), y que el contenido real v105 es valido.

Cada prueba parte y termina sin contenido (vaciar_todo, solo en la base de pruebas); la fixture
`contenido` de las demas pruebas vuelve a cargar la v3 cuando la necesita.
"""

import copy
import json
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.cargar_contenido import cargar_archivo
from app.config import obtener_configuracion
from app.contenido import leer_version
from app.contenido_completitud import revisar
from pruebas.conftest import SesionPrueba, conteos
from pruebas.contenido_ayuda import RUTA_V3, cargar, vaciar_todo

RUTA_REAL = Path(obtener_configuracion().ruta_contenido).parent / "contenido_real.json"
INSIGNIAS_NUEVAS = [
    {
        "codigo": "INS-05",
        "nombre": "[PRUEBA] Travesía completa",
        "descripcion": "[PRUEBA] Supera las rondas de las 7 estaciones con desafío",
        "tipo_regla": "rondas_superadas",
        "umbral": 7,
    },
    {
        "codigo": "INS-06",
        "nombre": "[PRUEBA] Plumaje dorado",
        "descripcion": "[PRUEBA] Reúne las 21 plumas",
        "tipo_regla": "plumas_obtenidas",
        "umbral": 21,
    },
]


def _v3_con_reglas_nuevas() -> dict[str, Any]:
    datos = copy.deepcopy(json.loads(RUTA_V3.read_bytes()))
    datos["insignias"].extend(copy.deepcopy(INSIGNIAS_NUEVAS))
    return datos


@pytest.fixture
def con_reglas_nuevas(bd: Session) -> Iterator[int]:
    """La v3 con INS-05 (rondas_superadas) e INS-06 (plumas_obtenidas); devuelve su numero."""
    vaciar_todo(bd)
    datos = _v3_con_reglas_nuevas()
    cargar(bd, datos)
    try:
        yield int(datos["version"]["numero"])
    finally:
        vaciar_todo(bd)


def test_la_version_con_reglas_nuevas_se_carga_y_se_sirve(
    con_reglas_nuevas: int, cliente: TestClient, bd: Session
) -> None:
    bd.rollback()
    filas = dict(
        bd.execute(
            text("SELECT codigo, tipo_regla FROM insignia WHERE codigo IN ('INS-05', 'INS-06')")
        ).all()
    )
    assert filas == {"INS-05": "rondas_superadas", "INS-06": "plumas_obtenidas"}
    paquete = cliente.get(f"/api/v1/versiones/{con_reglas_nuevas}/paquete")
    assert paquete.status_code == 200
    servidas = {i["codigo"]: (i["tipo_regla"], i["umbral"]) for i in paquete.json()["insignias"]}
    assert servidas["INS-05"] == ("rondas_superadas", 7)
    assert servidas["INS-06"] == ("plumas_obtenidas", 21)


def test_evento_de_insignia_de_tipo_nuevo_se_acepta_una_vez(
    con_reglas_nuevas: int, cliente: TestClient, bd: Session
) -> None:
    sesion = SesionPrueba(cliente, con_reglas_nuevas)
    eventos = [sesion.insignia("INS-05"), sesion.insignia("INS-06")]
    respuesta = sesion.enviar(eventos)
    assert respuesta.status_code == 200
    esperado = {"aceptados": [e["uuid_evento"] for e in eventos], "rechazados": []}
    assert respuesta.json() == esperado
    # Reintento del mismo lote: los mismos aceptados, sin filas nuevas (RNF04).
    assert sesion.enviar(eventos).json() == esperado
    assert conteos(bd, sesion.uuid)["insignia_obtenida"] == 2
    assert conteos(bd, sesion.uuid)["evento_sincronizacion"] == 2
    guardadas = bd.execute(
        text(
            "SELECT i.codigo, i.tipo_regla FROM insignia_obtenida io "
            "JOIN insignia i ON i.id_insignia = io.id_insignia WHERE io.uuid_sesion = :u"
        ),
        {"u": sesion.uuid},
    ).all()
    assert dict(guardadas) == {"INS-05": "rondas_superadas", "INS-06": "plumas_obtenidas"}

    # La misma insignia con otro UUID: rechazada con su motivo, como cualquier tipo.
    otra = sesion.insignia("INS-06")
    rechazo = sesion.enviar([otra]).json()
    assert rechazo["aceptados"] == []
    assert rechazo["rechazados"][0]["uuid"] == otra["uuid_evento"]
    assert "ya fue obtenida" in rechazo["rechazados"][0]["motivo"]
    assert conteos(bd, sesion.uuid)["insignia_obtenida"] == 2


def test_el_contenido_real_v105_es_valido_y_sin_advertencias(bd: Session) -> None:
    vaciar_todo(bd)
    try:
        resultado = cargar_archivo(bd, RUTA_REAL)
        assert resultado.numero == 105
        bd.rollback()
        id_version = bd.execute(
            text("SELECT id_version FROM version_recorrido WHERE numero = 105")
        ).scalar_one()
        contenido = leer_version(bd, id_version)
        assert contenido is not None
        revision = revisar(contenido)
        assert revision.errores == () and revision.advertencias == ()
        tipos = [i.tipo_regla for i in contenido.insignias]
        assert len(tipos) == 18
        assert tipos.count("rondas_superadas") == 3 and tipos.count("plumas_obtenidas") == 2
        reglas = {i.codigo: (i.tipo_regla, i.umbral) for i in contenido.insignias}
        assert reglas["INS-16"] == ("vuelo_perfecto", 1)
        assert reglas["INS-17"] == ("racha_maxima", 10)
        assert reglas["INS-18"] == ("gran_travesia", 1)
    finally:
        vaciar_todo(bd)


# Migracion 0013 (19-12-2026): vuelo_perfecto, racha_maxima y gran_travesia.
INSIGNIAS_0013 = [
    {
        "codigo": "INS-07",
        "nombre": "[PRUEBA] Vuelo perfecto",
        "descripcion": "[PRUEBA] Supera una ronda con 3 plumas en modo Experto",
        "tipo_regla": "vuelo_perfecto",
        "umbral": 1,
    },
    {
        "codigo": "INS-08",
        "nombre": "[PRUEBA] Racha de diez",
        "descripcion": "[PRUEBA] Acierta 10 preguntas seguidas",
        "tipo_regla": "racha_maxima",
        "umbral": 10,
    },
    {
        "codigo": "INS-09",
        "nombre": "[PRUEBA] Gran Travesía",
        "descripcion": "[PRUEBA] Supera la Gran Travesía",
        "tipo_regla": "gran_travesia",
        "umbral": 1,
    },
]


@pytest.fixture
def con_reglas_0013(bd: Session) -> Iterator[int]:
    """La v3 con INS-07 (vuelo_perfecto), INS-08 (racha_maxima) e INS-09 (gran_travesia)."""
    vaciar_todo(bd)
    datos = copy.deepcopy(json.loads(RUTA_V3.read_bytes()))
    datos["insignias"].extend(copy.deepcopy(INSIGNIAS_0013))
    cargar(bd, datos)
    try:
        yield int(datos["version"]["numero"])
    finally:
        vaciar_todo(bd)


def test_eventos_de_insignias_de_la_0013_se_aceptan_una_vez(
    con_reglas_0013: int, cliente: TestClient, bd: Session
) -> None:
    paquete = cliente.get(f"/api/v1/versiones/{con_reglas_0013}/paquete")
    assert paquete.status_code == 200
    servidas = {i["codigo"]: (i["tipo_regla"], i["umbral"]) for i in paquete.json()["insignias"]}
    assert servidas["INS-07"] == ("vuelo_perfecto", 1)
    assert servidas["INS-08"] == ("racha_maxima", 10)
    assert servidas["INS-09"] == ("gran_travesia", 1)

    sesion = SesionPrueba(cliente, con_reglas_0013)
    eventos = [sesion.insignia(c) for c in ("INS-07", "INS-08", "INS-09")]
    esperado = {"aceptados": [e["uuid_evento"] for e in eventos], "rechazados": []}
    assert sesion.enviar(eventos).json() == esperado
    # Reintento del mismo lote: los mismos aceptados, sin filas nuevas (RNF04).
    assert sesion.enviar(eventos).json() == esperado
    assert conteos(bd, sesion.uuid)["insignia_obtenida"] == 3
    guardadas = bd.execute(
        text(
            "SELECT i.codigo, i.tipo_regla FROM insignia_obtenida io "
            "JOIN insignia i ON i.id_insignia = io.id_insignia WHERE io.uuid_sesion = :u"
        ),
        {"u": sesion.uuid},
    ).all()
    assert dict(guardadas) == {
        "INS-07": "vuelo_perfecto",
        "INS-08": "racha_maxima",
        "INS-09": "gran_travesia",
    }
    otra = sesion.insignia("INS-09")
    rechazo = sesion.enviar([otra]).json()
    assert rechazo["aceptados"] == []
    assert "ya fue obtenida" in rechazo["rechazados"][0]["motivo"]
