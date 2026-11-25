"""Supresion de grupos menores de cinco (HU18, RNF09; funciones puras).

- Un grupo de 1 a 4 sesiones se oculta («Oculto (protección de datos)», sin numeros); con 0,
  «No calculable»; una estacion sin desafio, «Sin desafío» en KPI-05.
- KPI-05 (decision I1): si alguna fila esta oculta, el total tambien. El total es la unica cifra a
  la que suman las filas; oculto, ninguna resta despeja una fila oculta. Sin supresion
  complementaria de filas.
- El filtro por estacion solo elige filas ya suprimidas: nunca destapa una fila ni el total.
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

PERIODO = Periodo(Mes(2026, 10), provisional=False)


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
# KPI-05: una fila oculta oculta el total (decision I1; sin supresion complementaria)
# ---------------------------------------------------------------------------
def _cp16() -> Crudo:
    """Los conteos exactos de CP-16 (10 sesiones con la v3, test_panel_indicadores.py).

    S1-S4 visitan las 8 estaciones y responden los 7 desafios (S1 falla EST-02); S5-S7 visitan y
    responden EST-01 a EST-05; S8-S10, EST-01 y EST-02.
    """
    return _crudo(
        10,
        kpi01=(4, 10),
        kpi04={
            "EST-01": (10, 10),
            "EST-02": (10, 10),
            "EST-03": (7, 10),
            "EST-04": (7, 10),
            "EST-05": (7, 10),
            "EST-06": (4, 10),
            "EST-07": (4, 10),
            "EST-08": (4, 10),
        },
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


def numeradores_posibles(publicable: Publicable) -> dict[str, set[int]]:
    """Para cada fila oculta de KPI-05, los numeradores compatibles con TODO lo visible.

    Lo que sabe quien mira la pantalla (o el CSV):
    - Una fila oculta de KPI-05 es un grupo de 1 a UMBRAL_GRUPO - 1 respuestas (una por sesion).
    - Cota de KPI-04: nadie responde el desafio de una estacion sin visitarla, asi que el
      denominador de KPI-05 no supera las sesiones que visitaron la estacion (numerador de KPI-04,
      si se ve) ni las que la tienen en su version (denominador de KPI-04).
    - 0 <= numerador <= denominador.
    - Si el total de KPI-05 se ve: la suma de las filas ocultas es el total menos las visibles
      (numeradores y denominadores). Esa es la unica suma de la pantalla.
    - KPI-01 no relaciona estaciones con respuestas, y la homogeneidad (que las filas visibles
      tengan todas el mismo porcentaje) es una conjetura, no una ecuacion: no restringe nada.
    Devuelve, por fila oculta, el conjunto de numeradores posibles.
    """
    kpi04 = {f.estacion: f for f in publicable.de(KPI_04)}
    filas = {f.estacion: f for f in publicable.de(KPI_05) if f.estacion != TOTAL}
    total = next(f for f in publicable.de(KPI_05) if f.estacion == TOTAL)
    ocultas = sorted(c for c, f in filas.items() if f.estado == OCULTO)

    def opciones(codigo: str) -> list[tuple[int, int]]:
        tope = UMBRAL_GRUPO - 1
        visita = kpi04.get(codigo)
        if visita is not None and visita.numerador is not None:
            tope = min(tope, visita.numerador)
        if visita is not None and visita.denominador is not None:
            tope = min(tope, visita.denominador)
        return [(n, d) for d in range(1, tope + 1) for n in range(d + 1)]

    if total.estado != CALCULADO:  # sin la suma, cada fila es independiente
        return {c: {n for n, _d in opciones(c)} for c in ocultas}
    visibles = [f for f in filas.values() if f.estado == CALCULADO]
    resto_num = total.numerador - sum(f.numerador for f in visibles)  # type: ignore[operator]
    resto_den = total.denominador - sum(f.denominador for f in visibles)  # type: ignore[operator]

    def sumas(codigos: list[str]) -> set[tuple[int, int]]:
        """Pares (numerador, denominador) que pueden sumar esas filas juntas (programacion
        dinamica: a lo mas 7 filas de 1 a 4, sin enumerar todas las combinaciones)."""
        alcanzables = {(0, 0)}
        for c in codigos:
            alcanzables = {(n + a, d + b) for n, d in alcanzables for a, b in opciones(c)}
        return alcanzables

    return {
        c: {
            n
            for n, d in opciones(c)
            if (resto_num - n, resto_den - d) in sumas([o for o in ocultas if o != c])
        }
        for c in ocultas
    }


def test_cp16_est03_visible_est06_y_est07_ocultas_y_el_total_oculto() -> None:
    p = suprimir(_cp16(), PERIODO)
    assert _estados(p, KPI_05) == {
        "EST-01": CALCULADO,
        "EST-02": CALCULADO,
        "EST-03": CALCULADO,
        "EST-04": CALCULADO,
        "EST-05": CALCULADO,
        "EST-06": OCULTO,
        "EST-07": OCULTO,
        "EST-08": SIN_DESAFIO,
        TOTAL: OCULTO,
    }
    assert _fila(p, KPI_05, "EST-03") == Fila(KPI_05, "EST-03", CALCULADO, 7, 7, Decimal("100.0"))
    assert _fila(p, KPI_01, TODAS) == Fila(KPI_01, TODAS, CALCULADO, 4, 10, Decimal("40.0"))
    assert all(f.estado == CALCULADO for f in p.de(KPI_04))
    # La misma etiqueta para la fila pequena y para el total que oculta.
    assert _fila(p, KPI_05, TOTAL).etiqueta == _fila(p, KPI_05, "EST-06").etiqueta
    assert _fila(p, KPI_05, TOTAL) == Fila(KPI_05, TOTAL, OCULTO)


def test_cp16_nada_de_lo_visible_despeja_una_fila_oculta() -> None:
    """Con todo lo visible de CP-16 (KPI-01, KPI-04 y KPI-05), los numeradores de EST-06 y EST-07
    siguen indeterminados: caben de 0 a 4 aciertos (ni el 0 % ni el 100 % quedan forzados)."""
    posibles = numeradores_posibles(suprimir(_cp16(), PERIODO))
    assert posibles == {"EST-06": {0, 1, 2, 3, 4}, "EST-07": {0, 1, 2, 3, 4}}


def test_con_el_total_visible_la_resta_si_despejaria_una_fila() -> None:
    """Control de la prueba anterior: si el total de CP-16 se viera (la regla de antes, sin
    ocultarlo), la resta total - visibles despejaria EST-06 + EST-07 = 8 de 8: las dos al 100 %."""
    p = suprimir(_cp16(), PERIODO)
    con_total = replace(
        p,
        filas=tuple(
            Fila(KPI_05, TOTAL, CALCULADO, 48, 49, Decimal("98.0")) if f.estacion == TOTAL else f
            for f in p.filas
        ),
    )
    assert numeradores_posibles(con_total) == {"EST-06": {4}, "EST-07": {4}}


def test_una_fila_oculta_oculta_el_total() -> None:
    crudo = _crudo(
        12,
        kpi05={"EST-01": (9, 12, 12), "EST-02": (5, 6, 6), "EST-04": (1, 2, 2)},
        total=(15, 20, 12),
    )
    p = suprimir(crudo, PERIODO)
    assert _estados(p, KPI_05) == {
        "EST-01": CALCULADO,
        "EST-02": CALCULADO,  # sin supresion complementaria
        "EST-04": OCULTO,
        TOTAL: OCULTO,
    }


def test_sin_filas_ocultas_el_total_se_ve() -> None:
    crudo = _crudo(
        12,
        kpi05={"EST-01": (9, 12, 12), "EST-02": (5, 6, 6), "EST-03": (0, 0, 0), "EST-08": None},
        total=(14, 18, 12),
    )
    p = suprimir(crudo, PERIODO)
    assert _fila(p, KPI_05, TOTAL) == Fila(KPI_05, TOTAL, CALCULADO, 14, 18, Decimal("77.8"))
    assert _fila(p, KPI_05, "EST-03").estado == NO_CALCULABLE  # «No calculable» no oculta el total


def test_datos_de_desarrollo_todas_las_filas_ocultas_y_el_total_tambien() -> None:
    """Base de desarrollo (25-11-2026): filas de 3, 2, 1 y 2 sesiones; total de 5 sesiones."""
    crudo = _crudo(
        11,
        kpi05={"EST-01": (3, 3, 3), "EST-02": (2, 2, 2), "EST-03": (1, 1, 1), "EST-04": (2, 2, 2)},
        total=(8, 8, 5),
    )
    p = suprimir(crudo, PERIODO)
    assert all(f.estado == OCULTO for f in p.de(KPI_05))


def test_kpi04_y_kpi01_solo_tienen_supresion_primaria() -> None:
    """Sus filas no suman a nada visible: una fila oculta no oculta otras."""
    p = suprimir(_crudo(10, kpi04={"EST-01": (10, 10), "EST-09": (1, 3)}), PERIODO)
    assert _estados(p, KPI_04) == {"EST-01": CALCULADO, "EST-09": OCULTO}
    assert _fila(p, KPI_01, TODAS).estado == CALCULADO


CODIGOS_PROPIEDAD = [f"EST-0{n}" for n in range(1, 9)]  # EST-08 sin desafio
# Semillas que la revision encontro con violaciones bajo la regla anterior (complementaria).
SEMILLAS_FIJADAS = [177, 232, 294, 605, 774, 819]


def _generar(semilla: int) -> tuple[Crudo, dict[str, list[int]], dict[str, int]]:
    """Datos por sesion al azar: visitas y primeros intentos (solo en estaciones visitadas).

    Devuelve los conteos crudos, las sesiones que respondieron cada desafio y los aciertos
    verdaderos de cada estacion.
    """
    azar = random.Random(semilla)
    sesiones = azar.randint(0, 25)
    visitas: dict[int, set[str]] = {}
    respuestas: dict[int, dict[str, bool]] = {}
    for s in range(sesiones):
        probabilidad = azar.choice([0.1, 0.5, 0.9, 1.0])
        visitas[s] = {c for c in CODIGOS_PROPIEDAD if azar.random() < probabilidad}
        respuestas[s] = {
            c: azar.random() < 0.6
            for c in sorted(visitas[s])
            if c != "EST-08" and azar.random() < azar.choice([0.3, 0.8, 1.0])
        }
    por_codigo = {c: [s for s in respuestas if c in respuestas[s]] for c in CODIGOS_PROPIEDAD[:7]}
    aciertos = {c: sum(respuestas[s][c] for s in ss) for c, ss in por_codigo.items()}
    kpi05: dict[str, tuple[int, int, int] | None] = {
        c: (aciertos[c], len(ss), len(ss)) for c, ss in por_codigo.items()
    }
    kpi05["EST-08"] = None
    crudo = _crudo(
        sesiones,
        kpi01=(sum(len(v) == len(CODIGOS_PROPIEDAD) for v in visitas.values()), sesiones),
        kpi04={c: (sum(c in v for v in visitas.values()), sesiones) for c in CODIGOS_PROPIEDAD},
        kpi05=kpi05,
        total=(
            sum(sum(r.values()) for r in respuestas.values()),
            sum(len(r) for r in respuestas.values()),
            sum(1 for r in respuestas.values() if r),
        ),
    )
    return crudo, por_codigo, aciertos


def _violaciones(semilla: int) -> list[str]:
    """Las propiedades que no se cumplen con esa semilla (lista vacia si todas se cumplen)."""
    crudo, por_codigo, aciertos = _generar(semilla)
    p = suprimir(crudo, PERIODO)
    problemas = []
    # 1. Toda fila visible es un grupo de al menos UMBRAL_GRUPO sesiones (los tres indicadores).
    for f in p.filas:
        if f.estado != CALCULADO:
            continue
        if f.indicador == KPI_05 and f.estacion != TOTAL:
            grupo = len(por_codigo[f.estacion])
        elif f.indicador == KPI_05:
            grupo = crudo.kpi05_total.sesiones
        else:
            grupo = f.denominador or 0
        if grupo < UMBRAL_GRUPO:
            problemas.append(f"{f.indicador} {f.estacion} visible con {grupo} sesiones")
    filas05 = {f.estacion: f for f in p.de(KPI_05)}
    ocultas = [c for c, f in filas05.items() if c != TOTAL and f.estado == OCULTO]
    # 2. Si alguna fila de KPI-05 esta oculta, el total esta oculto.
    if ocultas and filas05[TOTAL].estado != OCULTO:
        problemas.append("hay filas de KPI-05 ocultas y el total se ve")
    # 3. Ninguna fila oculta se despeja con lo visible (KPI-01, KPI-04 y KPI-05), y el numerador
    #    verdadero esta entre los posibles (el modelo del atacante es correcto).
    posibles = numeradores_posibles(p)
    for c in ocultas:
        if len(posibles[c]) < 2:
            problemas.append(f"{c} se despeja: {sorted(posibles[c])}")
        if aciertos[c] not in posibles[c]:
            problemas.append(f"{c}: el modelo excluye el valor verdadero")
    return problemas


@pytest.mark.parametrize("semilla", SEMILLAS_FIJADAS)
def test_propiedades_en_las_semillas_fijadas(semilla: int) -> None:
    assert _violaciones(semilla) == []


def test_propiedades_en_dos_mil_semillas() -> None:
    """Propiedades 1 a 3 de _violaciones con las semillas 0 a 1999."""
    encontradas = {s: v for s in range(2000) if (v := _violaciones(s))}
    assert encontradas == {}


# ---------------------------------------------------------------------------
# Filtro por estacion
# ---------------------------------------------------------------------------
def test_el_filtro_no_destapa_el_total_oculto() -> None:
    """En la tabla completa EST-04 esta oculta y por eso el total; filtrar por EST-01 (visible)
    no vuelve a mostrar el total."""
    crudo = _crudo(
        12,
        kpi04={"EST-01": (12, 12), "EST-02": (6, 12), "EST-04": (2, 12)},
        kpi05={"EST-01": (9, 12, 12), "EST-02": (5, 6, 6), "EST-04": (1, 2, 2)},
        total=(15, 20, 12),
    )
    completo = suprimir(crudo, PERIODO)
    assert _fila(completo, KPI_05, TOTAL).estado == OCULTO

    filtrado = filtrar(completo, "EST-01")
    assert filtrado.estacion == "EST-01"
    assert [(f.indicador, f.estacion) for f in filtrado.filas] == [
        (KPI_01, TODAS),
        (KPI_04, "EST-01"),
        (KPI_05, "EST-01"),
        (KPI_05, TOTAL),
    ]
    assert _fila(filtrado, KPI_05, "EST-01").estado == CALCULADO
    assert _fila(filtrado, KPI_05, TOTAL).estado == OCULTO
    # Cada fila filtrada es exactamente la de la tabla completa.
    assert set(filtrado.filas) <= set(completo.filas)
    assert filtrar(completo, "EST-04").de(KPI_05) == (
        Fila(KPI_05, "EST-04", OCULTO),
        Fila(KPI_05, TOTAL, OCULTO),
    )
    assert filtrar(completo, None) is completo


def test_filtrar_por_una_estacion_que_no_esta_da_422() -> None:
    p = suprimir(_crudo(5, kpi04={"EST-01": (1, 5)}), PERIODO)
    with pytest.raises(ErrorIndicadores) as error:
        filtrar(p, "EST-09")
    assert (error.value.codigo, error.value.mensaje) == (422, MENSAJE_ESTACION)
    assert p.codigos == ("EST-01",)
