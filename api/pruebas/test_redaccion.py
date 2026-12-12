"""Concordancia de numero en los mensajes que listan codigos (app/redaccion.py)."""

import pytest

from app.panel.formato import registrar_filtros
from app.redaccion import frase_estaciones, lista_codigos, segun_numero


@pytest.mark.parametrize(
    ("codigos", "esperado"),
    [
        (("EST-01",), "la estación EST-01"),
        (("EST-01", "EST-03"), "las estaciones EST-01, EST-03"),
        (["EST-01", "EST-03", "EST-05"], "las estaciones EST-01, EST-03, EST-05"),
    ],
)
def test_frase_estaciones_con_una_y_con_varias(codigos, esperado: str) -> None:
    assert frase_estaciones(codigos) == esperado


@pytest.mark.parametrize(("cantidad", "esperado"), [(0, "varias"), (1, "una"), (2, "varias")])
def test_segun_numero(cantidad: int, esperado: str) -> None:
    assert segun_numero(cantidad, "una", "varias") == esperado


def test_lista_codigos_respeta_el_orden_recibido() -> None:
    assert lista_codigos(["ESP-02", "ESP-01"]) == "ESP-02, ESP-01"
    assert lista_codigos(["ESP-01"]) == "ESP-01"


def test_los_filtros_del_panel_son_las_mismas_funciones() -> None:
    filtros: dict[str, object] = {}
    registrar_filtros(filtros)
    assert filtros["frase_estaciones"] is frase_estaciones
    assert filtros["segun_numero"] is segun_numero
