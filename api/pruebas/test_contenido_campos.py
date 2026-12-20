"""Validacion de campo del contenido del panel (app/contenido_campos.py). Sin base de datos."""

from decimal import Decimal
from typing import Any

import pytest

from app.contenido_campos import (
    ETIQUETAS_TIPO_REGLA,
    TIPOS_REGLA,
    ErroresCampo,
    leer_codigo,
    leer_especie,
    leer_estacion,
    leer_insignia,
    normalizar,
)

ESTACION: dict[str, Any] = {
    "nombre": "  Ciclo de la vida  ",
    "tema": "Agua",
    "orden": "3",
    "pos_x": "12,5",
    "pos_y": "100",
    "autoguiada": "1",
    "texto": "Línea 1\r\nLínea 2\r",
    "fuente": "Fuente",
    "especies": ["esp-02", "ESP-01", "ESP-02"],
    "tiene_desafio": "1",
    "enunciado": "¿Pregunta?",
    "retroalimentacion": "Porque sí.",
    "opcion_texto_1": "A",
    "opcion_orden_1": "2",
    "opcion_texto_2": "B",
    "opcion_orden_2": "1",
    "opcion_texto_3": "C",
    "opcion_orden_3": "3",
    "opcion_texto_4": "   ",
    "opcion_orden_4": "4",
    "correcta": "2",
}


def _con(**cambios: Any) -> dict[str, Any]:
    datos = dict(ESTACION)
    datos.update(cambios)
    return datos


def _errores(funcion: Any, datos: dict[str, Any]) -> dict[str, str]:
    with pytest.raises(ErroresCampo) as error:
        funcion(datos)
    return error.value.errores


def test_normalizar() -> None:
    assert normalizar("  a\r\nb\rc  ") == "a\nb\nc"
    assert normalizar(None) == "" and normalizar(["x"]) == ""


def test_estacion_valida_normalizada() -> None:
    datos = leer_estacion(ESTACION)
    assert datos.nombre == "Ciclo de la vida"
    assert datos.texto == "Línea 1\nLínea 2"
    assert (datos.orden, datos.pos_x, datos.pos_y) == (3, Decimal("12.5"), Decimal("100"))
    assert datos.autoguiada is True
    assert datos.especies == ("ESP-01", "ESP-02")
    assert datos.desafio is not None
    assert [(o.orden, o.texto, o.es_correcta) for o in datos.desafio.opciones] == [
        (1, "B", True),
        (2, "A", False),
        (3, "C", False),
    ]


def test_sin_desafio_y_sin_casilla_de_autoguiada() -> None:
    datos = leer_estacion(_con(tiene_desafio="", autoguiada=None, enunciado=""))
    assert datos.desafio is None and datos.autoguiada is False


@pytest.mark.parametrize(
    ("cambios", "campo", "mensaje"),
    [
        ({"nombre": "   "}, "nombre", "Complete «Nombre»."),
        ({"nombre": "x" * 81}, "nombre", "hasta 80"),
        ({"nombre": "a\x00b"}, "nombre", "caracteres no válidos"),
        ({"nombre": "a\nb"}, "nombre", "no admite saltos de línea"),
        ({"nombre": "a\tb"}, "nombre", "caracteres no válidos"),
        ({"nombre": "a\ud800b"}, "nombre", "caracteres no válidos"),
        ({"texto": "a\x07b"}, "texto", "caracteres no válidos"),
        ({"nombre": "a\u2028b"}, "nombre", "caracteres no válidos"),
        ({"nombre": "a\u2029b"}, "nombre", "caracteres no válidos"),
        ({"nombre": "a\u202eb"}, "nombre", "caracteres no válidos"),
        ({"nombre": "a\u2066b"}, "nombre", "caracteres no válidos"),
        ({"fuente": "a\u202ab"}, "fuente", "caracteres no válidos"),
        ({"texto": "a\u2028b"}, "texto", "caracteres no válidos"),
        ({"texto": "a\u2029b"}, "texto", "caracteres no válidos"),
        ({"texto": "a\u202eb"}, "texto", "caracteres no válidos"),
        ({"texto": "a\u2069b"}, "texto", "caracteres no válidos"),
        ({"retroalimentacion": "a\u2067b"}, "retroalimentacion", "caracteres no válidos"),
        ({"texto": "x" * 5001}, "texto", "hasta 5000"),
        ({"pos_x": "12.345"}, "pos_x", "a lo más 2 decimales"),
        ({"pos_x": "100.01"}, "pos_x", "entre 0 y 100"),
        ({"pos_x": "-1"}, "pos_x", "entre 0 y 100"),
        ({"pos_x": "NaN"}, "pos_x", "entre 0 y 100"),
        ({"pos_x": "Infinity"}, "pos_x", "entre 0 y 100"),
        ({"pos_x": "1e2"}, "pos_x", "entre 0 y 100"),
        ({"pos_x": "١٢"}, "pos_x", "entre 0 y 100"),
        ({"orden": "0"}, "orden", "entre 1 y 99"),
        ({"orden": "100"}, "orden", "entre 1 y 99"),
        ({"orden": "²"}, "orden", "entre 1 y 99"),
        ({"especies": ["ESP-1"]}, "especies", "de la lista"),
        ({"enunciado": ""}, "enunciado", "Complete «Enunciado»."),
        ({"opcion_orden_1": "3"}, "opciones", "1 a 3, sin repetir"),
        ({"opcion_orden_1": "9"}, "opcion_orden_1", "entre 1 y 4"),
        ({"correcta": "4"}, "correcta", "está vacía"),
    ],
)
def test_estacion_rechaza_cada_campo_invalido(cambios: dict[str, Any], campo: str, mensaje: str):
    errores = _errores(leer_estacion, _con(**cambios))
    assert mensaje in errores[campo]
    # Nunca repite el valor recibido.
    for valor in cambios.values():
        if isinstance(valor, str) and len(valor.strip()) > 1:
            assert valor not in errores[campo]


def test_dos_decimales_se_aceptan_sin_redondear() -> None:
    assert leer_estacion(_con(pos_x="99.99")).pos_x == Decimal("99.99")
    assert leer_estacion(_con(pos_x="0")).pos_x == Decimal("0")


def test_desafio_incompleto_se_puede_guardar() -> None:
    """Menos de 3 opciones o sin correcta: lo marca la completitud, no la validacion de campo."""
    datos = leer_estacion(
        _con(opcion_texto_3="", opcion_texto_2="", correcta="", opcion_orden_1="1")
    )
    assert datos.desafio is not None and len(datos.desafio.opciones) == 1
    assert not any(o.es_correcta for o in datos.desafio.opciones)


@pytest.mark.parametrize(
    ("valor", "prefijo", "esperado"),
    [("est-03", "EST", "EST-03"), (" ESP-14 ", "ESP", "ESP-14"), ("INS-01", "INS", "INS-01")],
)
def test_codigos_validos(valor: str, prefijo: str, esperado: str) -> None:
    assert leer_codigo({"codigo": valor}, prefijo, "Código") == esperado


@pytest.mark.parametrize("valor", ["EST-3", "EST-003", "ESP-03", "EST-٠٣", "", "EST-03\n"])
def test_codigos_invalidos(valor: str) -> None:
    if valor == "EST-03\n":  # el salto final se quita al normalizar: es valido
        assert leer_codigo({"codigo": valor}, "EST", "Código") == "EST-03"
        return
    errores = _errores(lambda d: leer_codigo(d, "EST", "Código"), {"codigo": valor})
    assert "EST-NN" in errores["codigo"]


def test_especie() -> None:
    datos = leer_especie(
        {
            "nombre_comun": "Coigüe",
            "nombre_cientifico": "Nothofagus dombeyi",
            "grupo": "flora",
            "estado_conservacion": " ",
            "descripcion": "a\r\nb",
            "lugar_observacion": "",
        }
    )
    assert (datos.estado_conservacion, datos.lugar_observacion, datos.descripcion) == (
        None,
        None,
        "a\nb",
    )
    errores = _errores(leer_especie, {"grupo": "hongo", "nombre_comun": "x" * 81})
    assert set(errores) == {"nombre_comun", "nombre_cientifico", "grupo", "descripcion"}


def test_insignia() -> None:
    datos = leer_insignia(
        {"nombre": "N", "descripcion": "D", "tipo_regla": "recorrido_completo", "umbral": "8"}
    )
    assert (datos.tipo_regla, datos.umbral) == ("recorrido_completo", 8)
    errores = _errores(
        leer_insignia, {"nombre": "N", "descripcion": "D", "tipo_regla": "otra", "umbral": "0"}
    )
    assert set(errores) == {"tipo_regla", "umbral"}
    assert "entre 1 y 32767" in errores["umbral"]


@pytest.mark.parametrize(("regla", "umbral"), [("rondas_superadas", 7), ("plumas_obtenidas", 21)])
def test_insignia_con_las_reglas_nuevas(regla: str, umbral: int) -> None:
    """Migracion 0012 (19-12-2026): el formulario del panel acepta y ofrece los dos tipos nuevos."""
    datos = leer_insignia(
        {"nombre": "N", "descripcion": "D", "tipo_regla": regla, "umbral": str(umbral)}
    )
    assert (datos.tipo_regla, datos.umbral) == (regla, umbral)
    assert regla in TIPOS_REGLA and ETIQUETAS_TIPO_REGLA[regla]


@pytest.mark.parametrize(
    ("regla", "umbral", "etiqueta"),
    [
        ("vuelo_perfecto", 1, "Vuelo perfecto"),
        ("racha_maxima", 10, "Racha máxima"),
        ("gran_travesia", 1, "Gran Travesía"),
    ],
)
def test_insignia_con_las_reglas_de_la_0013(regla: str, umbral: int, etiqueta: str) -> None:
    """Migracion 0013 (19-12-2026): el formulario del panel acepta y ofrece los tres tipos."""
    datos = leer_insignia(
        {"nombre": "N", "descripcion": "D", "tipo_regla": regla, "umbral": str(umbral)}
    )
    assert (datos.tipo_regla, datos.umbral) == (regla, umbral)
    assert regla in TIPOS_REGLA and ETIQUETAS_TIPO_REGLA[regla] == etiqueta
    errores = _errores(
        leer_insignia, {"nombre": "N", "descripcion": "D", "tipo_regla": regla, "umbral": "0"}
    )
    assert set(errores) == {"umbral"}


def test_los_tipos_de_regla_coinciden_en_todas_las_capas() -> None:
    """Panel, completitud, carga por archivo y CHECK de la base aceptan los mismos nueve tipos."""
    from typing import get_args

    from app.cargar_contenido import PaqueteInsignia
    from app.contenido_completitud import TIPOS_REGLA as TIPOS_COMPLETITUD
    from app.modelos import Insignia

    nueve = {
        "estaciones_visitadas",
        "recorrido_completo",
        "especies_descubiertas",
        "desafios_respondidos",
        "rondas_superadas",
        "plumas_obtenidas",
        "vuelo_perfecto",
        "racha_maxima",
        "gran_travesia",
    }
    assert set(TIPOS_REGLA) == set(TIPOS_COMPLETITUD) == set(ETIQUETAS_TIPO_REGLA) == nueve
    anotacion = PaqueteInsignia.model_fields["tipo_regla"].annotation
    assert set(get_args(anotacion)) == nueve
    check = next(
        str(c.sqltext)  # type: ignore[attr-defined]
        for c in Insignia.__table__.constraints
        if c.name is not None and str(c.name).endswith("tipo_regla")
    )
    assert all(f"'{t}'" in check for t in nueve)
