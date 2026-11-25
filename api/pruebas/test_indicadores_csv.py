"""CSV de indicadores para Excel con la configuracion regional de Chile (HU18, parte 6d).

«;» como separador, coma decimal, UTF-8 con BOM, CRLF, sin linea «sep=», solo codigos y
numeros, filas ocultas sin numeros y celda_segura en toda celda (inyeccion de formulas).
"""

import csv
import io
from datetime import UTC, datetime
from decimal import Decimal

import pytest

from app import servicio_indicadores
from app.servicio_indicadores import (
    AVISO_PROVISIONAL,
    COLUMNAS_CSV,
    Conteo,
    Crudo,
    Fila,
    Mes,
    Periodo,
    Publicable,
    celda_segura,
    filas_csv,
    filtrar,
    generar_csv,
    nombre_csv,
    suprimir,
)

NOV = Mes(2026, 11)
CERRADO = Periodo(Mes(2026, 10), Mes(2026, 10), provisional=False)


def _crudo() -> Crudo:
    return Crudo(
        sesiones=10,
        kpi01=Conteo(4, 10, 10),
        kpi04={"EST-01": Conteo(10, 10, 10), "EST-02": Conteo(7, 10, 10)},
        kpi05={
            "EST-01": Conteo(9, 10, 10),
            "EST-02": Conteo(3, 4, 4),
            "EST-03": Conteo(6, 6, 6),
            "EST-08": Conteo(0, 0, 0, con_desafio=False),
        },
        kpi05_total=Conteo(18, 20, 10),
    )


def _leer(contenido: bytes) -> list[list[str]]:
    assert contenido.startswith(b"\xef\xbb\xbf")
    texto = contenido.decode("utf-8-sig")
    return list(csv.reader(io.StringIO(texto, newline=""), delimiter=";"))


def test_formato_para_excel_en_chile() -> None:
    contenido = generar_csv(suprimir(_crudo(), CERRADO))
    assert contenido.startswith("﻿Indicador;Estación;".encode())  # BOM y luego encabezado
    assert b"sep=" not in contenido
    lineas = contenido.split(b"\r\n")
    assert lineas[-1] == b""  # CRLF tambien al final
    assert all(b"\n" not in linea and b"\r" not in linea for linea in lineas)
    filas = _leer(contenido)
    assert filas[0] == list(COLUMNAS_CSV)
    assert filas[0] == [
        "Indicador",
        "Estación",
        "Periodo desde",
        "Periodo hasta",
        "Numerador",
        "Denominador",
        "Porcentaje",
        "Estado",
    ]
    assert filas[1] == ["KPI-01", "Todas", "2026-10", "2026-10", "4", "10", "40,0", "Calculado"]
    assert ["KPI-04", "EST-02", "2026-10", "2026-10", "7", "10", "70,0", "Calculado"] in filas


def test_las_filas_ocultas_van_sin_numeros_y_con_su_estado() -> None:
    filas = _leer(generar_csv(suprimir(_crudo(), CERRADO)))
    por_estacion = {(f[0], f[1]): f for f in filas[1:]}
    # EST-02 (4 sesiones) se oculta y EST-03 (6) por complemento: la misma etiqueta.
    for estacion in ("EST-02", "EST-03"):
        assert por_estacion[("KPI-05", estacion)] == [
            "KPI-05",
            estacion,
            "2026-10",
            "2026-10",
            "",
            "",
            "",
            "Oculto (protección de datos)",
        ]
    assert por_estacion[("KPI-05", "EST-08")][4:] == ["", "", "", "Sin desafío"]
    assert por_estacion[("KPI-05", "Total")][4:] == ["18", "20", "90,0", "Calculado"]
    # Ningun numero de una fila oculta llega al archivo (ni el 3 ni el 4 de EST-02).
    assert all(f[4:7] == ["", "", ""] for f in filas[1:] if f[7].startswith("Oculto"))


def test_periodo_provisional_lo_dice_en_el_csv() -> None:
    provisional = Periodo(Mes(2026, 10), NOV, provisional=True)
    filas = _leer(generar_csv(suprimir(_crudo(), provisional)))
    assert filas[1] == ["Aviso", "", "2026-10", "2026-11", "", "", "", AVISO_PROVISIONAL]
    assert AVISO_PROVISIONAL == "Resultados provisionales"
    assert not any(f[0] == "Aviso" for f in _leer(generar_csv(suprimir(_crudo(), CERRADO))))


def test_el_csv_sale_del_mismo_resultado_que_la_pantalla() -> None:
    """Pantalla y CSV salen del mismo Publicable: mismas filas, mismo orden, mismos valores."""
    publicable = filtrar(suprimir(_crudo(), CERRADO), "EST-02")
    filas = _leer(generar_csv(publicable))[1:]
    assert [(f[0], f[1], f[7]) for f in filas] == [
        (p.indicador, p.estacion, p.etiqueta) for p in publicable.filas
    ]


def test_solo_codigos_y_numeros() -> None:
    """Las estaciones van por codigo; ninguna celda trae texto del contenido."""
    filas = _leer(generar_csv(suprimir(_crudo(), CERRADO)))
    permitidas = {"Todas", "Total", "EST-01", "EST-02", "EST-03", "EST-08"}
    assert {f[1] for f in filas[1:]} <= permitidas
    assert {f[0] for f in filas[1:]} <= {"KPI-01", "KPI-04", "KPI-05"}


@pytest.mark.parametrize(
    ("valor", "esperado"),
    [
        ("=1+1", "'=1+1"),
        ("+1", "'+1"),
        ("-1", "'-1"),
        ("@SUMA(A1)", "'@SUMA(A1)"),
        ("\t=1", "'\t=1"),
        ("\r=1", "'\r=1"),
        ("EST-01", "EST-01"),
        ("40,0", "40,0"),
        ("", ""),
        ("a=1", "a=1"),
    ],
)
def test_celda_segura(valor: str, esperado: str) -> None:
    assert celda_segura(valor) == esperado


def test_toda_celda_pasa_por_celda_segura(monkeypatch: pytest.MonkeyPatch) -> None:
    """Aunque hoy solo haya codigos y numeros validados: una celda peligrosa sale neutralizada."""
    peligrosa = Publicable(
        periodo=CERRADO,
        sesiones=10,
        filas=(Fila("=HIPERVINCULO(1)", "+EST", "calculado", 1, 2, Decimal("-50.0")),),
        codigos=(),
    )
    filas = filas_csv(peligrosa)
    assert filas[1][:2] == ["'=HIPERVINCULO(1)", "'+EST"]
    assert filas[1][6] == "'-50,0"
    for fila in _leer(generar_csv(peligrosa)):
        for celda in fila:
            assert not celda.startswith(servicio_indicadores.INICIO_PELIGROSO), celda


def test_nombre_del_archivo_en_hora_de_chile() -> None:
    ahora = datetime(2026, 11, 25, 12, 48, tzinfo=UTC)  # 09:48 en Chile
    assert nombre_csv(Periodo(NOV, NOV, True), ahora) == "indicadores_2026-11_20261125-0948.csv"
    assert (
        nombre_csv(Periodo(Mes(2026, 10), NOV, True), ahora)
        == "indicadores_2026-10_2026-11_20261125-0948.csv"
    )
    # 2026-12-01 01:30 UTC sigue siendo 30 de noviembre en Chile.
    tarde = datetime(2026, 12, 1, 1, 30, tzinfo=UTC)
    assert nombre_csv(Periodo(NOV, NOV, True), tarde).endswith("_20261130-2230.csv")
    assert nombre_csv(Periodo(NOV, NOV, True), ahora).isascii()
