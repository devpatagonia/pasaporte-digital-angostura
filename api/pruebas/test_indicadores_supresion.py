"""Supresion de grupos menores de cinco y supresion complementaria (HU18, RNF09; funciones puras).

- Primaria: un grupo de 1 a 4 sesiones se oculta («Oculto (protección de datos)», sin numeros);
  con 0, «No calculable»; una estacion sin desafio, «Sin desafío» en KPI-05.
- Complementaria: KPI-05 es la unica tabla sumable (total - filas visibles = filas ocultas juntas),
  asi que la union de las filas ocultas debe ser un grupo de al menos cinco SESIONES.
- El filtro por estacion solo elige filas ya suprimidas: nunca destapa una fila oculta.
"""

import random
from dataclasses import replace
from decimal import Decimal

import pytest

from app.servicio_indicadores import (
    CALCULADO,
    ETIQUETAS_ESTADO,
    KPI_01,
    KPI_04,
    KPI_05,
    MENSAJE_ESTACION,
    NO_CALCULABLE,
    OCULTO,
    SIN_DESAFIO,
    TODAS,
    TOTAL,
    UMBRAL_GRUPO,
    Conteo,
    Crudo,
    ErrorIndicadores,
    Fila,
    Mes,
    Periodo,
    Publicable,
    filtrar,
    formato_porcentaje,
    porcentaje,
    suprimir,
)

PERIODO = Periodo(Mes(2026, 10), Mes(2026, 10), provisional=False)


def _crudo(
    sesiones: int,
    kpi01: tuple[int, int] | None = None,
    kpi04: dict[str, tuple[int, int]] | None = None,
    kpi05: dict[str, tuple[int, int, int] | None] | None = None,
    total: tuple[int, int, int] = (0, 0, 0),
) -> Crudo:
    """kpi05: codigo -> (numerador, denominador, sesiones), o None si no tiene desafio."""
    num01, den01 = kpi01 or (0, sesiones)
    return Crudo(
        sesiones=sesiones,
        kpi01=Conteo(num01, den01, den01),
        kpi04={c: Conteo(n, d, d) for c, (n, d) in (kpi04 or {}).items()},
        kpi05={
            c: Conteo(0, 0, 0, con_desafio=False) if v is None else Conteo(v[0], v[1], v[2])
            for c, v in (kpi05 or {}).items()
        },
        kpi05_total=Conteo(*total),
    )


def _fila(publicable: Publicable, indicador: str, estacion: str) -> Fila:
    return next(f for f in publicable.filas if (f.indicador, f.estacion) == (indicador, estacion))


def _estados(publicable: Publicable, indicador: str) -> dict[str, str]:
    return {f.estacion: f.estado for f in publicable.de(indicador)}


# ---------------------------------------------------------------------------
# Primaria
# ---------------------------------------------------------------------------
def test_el_umbral_es_cinco() -> None:
    assert UMBRAL_GRUPO == 5


@pytest.mark.parametrize(("sesiones", "estado"), [(4, OCULTO), (5, CALCULADO), (1, OCULTO)])
def test_grupos_de_cuatro_y_cinco_en_cada_indicador(sesiones: int, estado: str) -> None:
    crudo = _crudo(
        sesiones,
        kpi01=(1, sesiones),
        kpi04={"EST-01": (1, sesiones)},
        kpi05={"EST-01": (1, sesiones, sesiones)},
        total=(1, sesiones, sesiones),
    )
    p = suprimir(crudo, PERIODO)
    for indicador, estacion in ((KPI_01, TODAS), (KPI_04, "EST-01"), (KPI_05, "EST-01")):
        assert _fila(p, indicador, estacion).estado == estado, (indicador, estacion)
    assert _fila(p, KPI_05, TOTAL).estado == estado
    assert p.sesiones == (sesiones if estado == CALCULADO else None)


def test_el_total_de_kpi05_se_mide_en_sesiones_distintas() -> None:
    """Una sola sesion con siete respuestas: siete respuestas, pero un grupo de una sesion."""
    crudo = _crudo(20, kpi05={"EST-01": (5, 7, 7)}, total=(5, 7, 1))
    assert _fila(suprimir(crudo, PERIODO), KPI_05, TOTAL).estado == OCULTO


def test_una_fila_oculta_no_lleva_numeros_y_la_visible_si() -> None:
    p = suprimir(
        _crudo(10, kpi01=(4, 10), kpi04={"EST-01": (3, 10)}, kpi05={"EST-01": (2, 3, 3)}), PERIODO
    )
    assert _fila(p, KPI_01, TODAS) == Fila(KPI_01, TODAS, CALCULADO, 4, 10, Decimal("40.0"))
    oculta = _fila(p, KPI_05, "EST-01")
    assert oculta == Fila(KPI_05, "EST-01", OCULTO)
    assert (oculta.numerador, oculta.denominador, oculta.porcentaje) == (None, None, None)
    assert oculta.etiqueta == "Oculto (protección de datos)"


def test_denominador_cero_es_no_calculable_y_sin_desafio() -> None:
    p = suprimir(
        _crudo(0, kpi04={"EST-01": (0, 0)}, kpi05={"EST-01": (0, 0, 0), "EST-08": None}), PERIODO
    )
    assert _fila(p, KPI_01, TODAS).estado == NO_CALCULABLE
    assert _fila(p, KPI_04, "EST-01").estado == NO_CALCULABLE
    assert _fila(p, KPI_05, "EST-01").estado == NO_CALCULABLE
    assert _fila(p, KPI_05, "EST-08").estado == SIN_DESAFIO
    assert _fila(p, KPI_05, TOTAL).estado == NO_CALCULABLE
    assert p.sesiones == 0
    assert ETIQUETAS_ESTADO[NO_CALCULABLE] == "No calculable"
    assert ETIQUETAS_ESTADO[SIN_DESAFIO] == "Sin desafío"


@pytest.mark.parametrize(
    ("numerador", "denominador", "esperado", "texto"),
    [
        (1, 16, Decimal("6.3"), "6,3"),  # 6,25 -> 6,3 (ROUND_HALF_UP; el del banquero daria 6,2)
        (1, 8, Decimal("12.5"), "12,5"),
        (1, 6, Decimal("16.7"), "16,7"),
        (2, 3, Decimal("66.7"), "66,7"),
        (5, 5, Decimal("100.0"), "100,0"),
        (0, 7, Decimal("0.0"), "0,0"),
        (7, 8, Decimal("87.5"), "87,5"),
    ],
)
def test_porcentaje_con_un_decimal_y_coma(
    numerador: int, denominador: int, esperado: Decimal, texto: str
) -> None:
    assert porcentaje(numerador, denominador) == esperado
    assert formato_porcentaje(porcentaje(numerador, denominador)) == texto
    assert formato_porcentaje(None) == ""


# ---------------------------------------------------------------------------
# Complementaria (KPI-05)
# ---------------------------------------------------------------------------
def test_una_sola_fila_oculta_obliga_a_ocultar_otra() -> None:
    """Sin complementaria: total - visibles = la fila oculta (2 sesiones)."""
    crudo = _crudo(
        12,
        kpi05={
            "EST-01": (9, 12, 12),
            "EST-02": (5, 6, 6),
            "EST-03": (4, 6, 6),
            "EST-04": (1, 2, 2),
        },
        total=(19, 26, 12),
    )
    p = suprimir(crudo, PERIODO)
    # La visible de menor grupo (6 sesiones; empate por codigo: EST-02) tambien se oculta.
    assert _estados(p, KPI_05) == {
        "EST-01": CALCULADO,
        "EST-02": OCULTO,
        "EST-03": CALCULADO,
        "EST-04": OCULTO,
        TOTAL: CALCULADO,
    }
    # La misma etiqueta para la primaria y la complementaria (no delata cual es la pequena).
    assert _fila(p, KPI_05, "EST-02") == replace(_fila(p, KPI_05, "EST-04"), estacion="EST-02")


def test_dos_ocultas_de_las_mismas_sesiones_siguen_siendo_un_grupo_pequeno() -> None:
    """CP-16: EST-06 y EST-07 las responden las mismas 4 sesiones. Juntas suman 8 respuestas,
    pero son 4 sesiones: hay que ocultar otra fila (la visible de menor grupo, EST-03)."""
    crudo = _crudo(
        10,
        kpi05={
            "EST-01": (10, 10, 10),
            "EST-02": (9, 10, 10),
            "EST-03": (7, 7, 7),
            "EST-04": (7, 7, 7),
            "EST-05": (7, 7, 7),
            "EST-06": (4, 4, 4),
            "EST-07": (4, 4, 4),
            "EST-08": None,
        },
        total=(48, 49, 10),
    )
    p = suprimir(crudo, PERIODO)
    assert _estados(p, KPI_05) == {
        "EST-01": CALCULADO,
        "EST-02": CALCULADO,
        "EST-03": OCULTO,
        "EST-04": CALCULADO,
        "EST-05": CALCULADO,
        "EST-06": OCULTO,
        "EST-07": OCULTO,
        "EST-08": SIN_DESAFIO,
        TOTAL: CALCULADO,
    }


def test_si_todas_las_filas_estan_ocultas_el_total_es_su_union() -> None:
    """Datos de desarrollo (25-11-2026): filas de 3, 2, 1 y 2 sesiones y un total de 5 sesiones
    distintas. El total ES la union de las ocultas y es un grupo de 5: se muestra."""
    crudo = _crudo(
        11,
        kpi05={"EST-01": (3, 3, 3), "EST-02": (2, 2, 2), "EST-03": (1, 1, 1), "EST-04": (2, 2, 2)},
        total=(8, 8, 5),
    )
    p = suprimir(crudo, PERIODO)
    assert _fila(p, KPI_05, TOTAL) == Fila(KPI_05, TOTAL, CALCULADO, 8, 8, Decimal("100.0"))
    assert all(f.estado == OCULTO for f in p.de(KPI_05) if f.estacion != TOTAL)


def test_kpi04_y_kpi01_no_tienen_complementaria() -> None:
    """Sus filas no suman a nada visible: solo la primaria."""
    p = suprimir(_crudo(10, kpi04={"EST-01": (10, 10), "EST-09": (1, 3)}), PERIODO)
    assert _estados(p, KPI_04) == {"EST-01": CALCULADO, "EST-09": OCULTO}


@pytest.mark.parametrize("semilla", range(40))
def test_lo_visible_nunca_permite_despejar_un_grupo_de_menos_de_cinco(semilla: int) -> None:
    """Propiedad, con datos por sesion generados al azar (semilla fija):

    1. Toda fila visible es de 5 o mas sesiones.
    2. Si el total se ve, la union EXACTA de las sesiones de las filas ocultas (lo que se despeja
       restando las visibles al total) es 0 o al menos 5 sesiones.
    """
    azar = random.Random(semilla)
    codigos = [f"EST-0{n}" for n in range(1, 8)]
    sesiones = azar.randint(0, 25)
    respuestas = {  # sesion -> {codigo: correcta}
        s: {c: azar.random() < 0.6 for c in codigos if azar.random() < azar.choice([0.1, 0.5, 0.9])}
        for s in range(sesiones)
    }
    por_codigo = {c: [s for s in respuestas if c in respuestas[s]] for c in codigos}
    kpi05 = {
        c: (sum(respuestas[s][c] for s in ss), len(ss), len(ss)) for c, ss in por_codigo.items()
    }
    con_respuesta = [s for s in respuestas if respuestas[s]]
    total = (
        sum(sum(r.values()) for r in respuestas.values()),
        sum(len(r) for r in respuestas.values()),
        len(con_respuesta),
    )
    p = suprimir(_crudo(sesiones, kpi05=kpi05, total=total), PERIODO)

    filas = {f.estacion: f for f in p.de(KPI_05)}
    for c in codigos:
        if filas[c].estado == CALCULADO:
            assert len(por_codigo[c]) >= UMBRAL_GRUPO
    if filas[TOTAL].estado == CALCULADO:
        union = {s for c in codigos if filas[c].estado == OCULTO for s in por_codigo[c]}
        assert len(union) == 0 or len(union) >= UMBRAL_GRUPO, (semilla, len(union))


# ---------------------------------------------------------------------------
# Filtro por estacion
# ---------------------------------------------------------------------------
def test_el_filtro_no_destapa_una_fila_ocultada_por_complemento() -> None:
    crudo = _crudo(
        12,
        kpi04={"EST-01": (12, 12), "EST-02": (6, 12), "EST-04": (2, 12)},
        kpi05={"EST-01": (9, 12, 12), "EST-02": (5, 6, 6), "EST-04": (1, 2, 2)},
        total=(15, 20, 12),
    )
    completo = suprimir(crudo, PERIODO)
    assert _fila(completo, KPI_05, "EST-02").estado == OCULTO  # complementaria

    filtrado = filtrar(completo, "EST-02")
    assert filtrado.estacion == "EST-02"
    assert [(f.indicador, f.estacion) for f in filtrado.filas] == [
        (KPI_01, TODAS),
        (KPI_04, "EST-02"),
        (KPI_05, "EST-02"),
        (KPI_05, TOTAL),
    ]
    assert _fila(filtrado, KPI_05, "EST-02").estado == OCULTO
    # Cada fila filtrada es exactamente la de la tabla completa.
    assert set(filtrado.filas) <= set(completo.filas)
    assert filtrar(completo, None) is completo


def test_filtrar_por_una_estacion_que_no_esta_da_422() -> None:
    p = suprimir(_crudo(5, kpi04={"EST-01": (1, 5)}), PERIODO)
    with pytest.raises(ErrorIndicadores) as error:
        filtrar(p, "EST-09")
    assert (error.value.codigo, error.value.mensaje) == (422, MENSAJE_ESTACION)
    assert p.codigos == ("EST-01",)
