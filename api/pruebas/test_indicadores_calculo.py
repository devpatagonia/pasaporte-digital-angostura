"""Indicadores (HU18, parte 6d): periodo en hora de Chile y conteos agregados en SQL.

Cubre: validacion del mes (AAAA-MM, uno por consulta, sin futuro, solo digitos ASCII),
limites de cada mes en hora de Chile con los cambios de hora (2026-04-04 de 25 h y 2026-09-06 de
23 h), KPI-01, KPI-04 y KPI-05 con versiones distintas (RN01), primeros intentos (RN05), eventos
rechazados, sesiones borradas, el invariante de suma de periodos y el tiempo maximo de consulta.
La supresion de grupos menores de cinco se prueba en test_indicadores_supresion.py.
"""

import random
from collections.abc import Container, Iterator
from dataclasses import replace
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session

from app import servicio_indicadores
from app.cargar_contenido import cargar_archivo
from app.config import obtener_configuracion
from app.servicio_indicadores import (
    MENSAJE_ESTACION,
    MENSAJE_FORMATO_MES,
    MENSAJE_FUTURO,
    MENSAJE_TIEMPO,
    MENSAJE_UN_MES,
    Conteo,
    Crudo,
    ErrorIndicadores,
    Mes,
    Periodo,
    calcular_en_transaccion,
    id_entidad,
    leer_estacion,
    leer_periodo,
    rechazar_rango,
)
from pruebas.conftest import SesionPrueba
from pruebas.guardia_base import exigir_base_de_pruebas
from pruebas.indicadores_ayuda import CODIGOS_8, ESTACIONES_8, Datos, en_chile, periodo, vaciar

AHORA = datetime(2026, 11, 25, 12, 0, tzinfo=UTC)  # 09:00 del 25-11-2026 en Chile
NOV = Mes(2026, 11)


@pytest.fixture
def datos(bd: Session) -> Iterator[Datos]:
    vaciar(bd)
    yield Datos(bd)
    vaciar(bd)


# ---------------------------------------------------------------------------
# Periodo
# ---------------------------------------------------------------------------
def test_por_omision_es_el_mes_en_curso_y_es_provisional() -> None:
    p = leer_periodo(None, AHORA)
    assert (p.mes, p.provisional) == (NOV, True)
    assert p.texto() == "2026-11"
    assert leer_periodo("", AHORA) == p
    assert leer_periodo("2026-11", AHORA) == p


def test_un_mes_cerrado_no_es_provisional() -> None:
    p = leer_periodo("2026-03", AHORA)
    assert (p.mes, p.provisional, p.texto()) == (Mes(2026, 3), False, "2026-03")


def test_el_mes_en_curso_se_mide_en_hora_de_chile() -> None:
    # 2026-12-01 02:00 UTC todavia es 30 de noviembre en Chile (UTC-3): diciembre es futuro.
    assert leer_periodo(None, datetime(2026, 12, 1, 2, 0, tzinfo=UTC)).mes == NOV
    assert leer_periodo(None, datetime(2026, 12, 1, 3, 0, tzinfo=UTC)).mes == Mes(2026, 12)
    with pytest.raises(ErrorIndicadores):
        leer_periodo("2026-12", datetime(2026, 12, 1, 2, 0, tzinfo=UTC))


@pytest.mark.parametrize(
    ("mes", "mensaje"),
    [
        ("2026-12", MENSAJE_FUTURO),
        ("2027-01", MENSAJE_FUTURO),
        # Un rango ya no es un mes valido (decision I2).
        ("2026-10:2026-11", MENSAJE_FORMATO_MES),
        ("2026-10/2026-11", MENSAJE_FORMATO_MES),
        ("2026-13", MENSAJE_FORMATO_MES),
        ("2026-00", MENSAJE_FORMATO_MES),
        ("2026-1", MENSAJE_FORMATO_MES),
        ("26-11", MENSAJE_FORMATO_MES),
        ("1999-12", MENSAJE_FORMATO_MES),
        ("２０２６-11", MENSAJE_FORMATO_MES),  # digitos de ancho completo
        ("٢٠٢٦-11", MENSAJE_FORMATO_MES),  # digitos arabes
        ("2026-11\n", MENSAJE_FORMATO_MES),
        (" 2026-11", MENSAJE_FORMATO_MES),
        ("2026-11-01", MENSAJE_FORMATO_MES),
        ("2026/11", MENSAJE_FORMATO_MES),
        (["2026-11"], MENSAJE_FORMATO_MES),
    ],
)
def test_meses_invalidos_dan_422_en_espanol(mes: object, mensaje: str) -> None:
    with pytest.raises(ErrorIndicadores) as error:
        leer_periodo(mes, AHORA)
    assert (error.value.codigo, error.value.mensaje) == (422, mensaje)


@pytest.mark.parametrize("campos", [{"desde": "2026-10"}, {"hasta": "2026-11"}, {"mes", "desde"}])
def test_los_campos_de_rango_se_rechazan(campos: Container[str]) -> None:
    with pytest.raises(ErrorIndicadores) as error:
        rechazar_rango(campos)
    assert (error.value.codigo, error.value.mensaje) == (422, MENSAJE_UN_MES)
    rechazar_rango({"mes": "2026-10", "estacion": "EST-01"})  # sin rango: no hace nada


@pytest.mark.parametrize("valor", ["EST-1", "est-01", "EST-0１", "EST-01\n", "EST-001", "ESP-01"])
def test_estacion_invalida_da_422(valor: str) -> None:
    with pytest.raises(ErrorIndicadores) as error:
        leer_estacion(valor)
    assert (error.value.codigo, error.value.mensaje) == (422, MENSAJE_ESTACION)


def test_estacion_valida_y_id_entidad() -> None:
    assert leer_estacion("EST-03") == "EST-03"
    assert leer_estacion("") is None and leer_estacion(None) is None
    p = leer_periodo("2026-10", AHORA)
    assert id_entidad(p, None) == "2026-10"
    assert id_entidad(p, "EST-03") == "2026-10:EST-03"
    assert id_entidad(periodo(NOV), "EST-08") == "2026-11:EST-08"


def test_limites_de_cada_mes_en_hora_de_chile_con_cambios_de_hora() -> None:
    # Noviembre (UTC-3 todo el mes).
    assert periodo(NOV).inicio == datetime(2026, 11, 1, 3, tzinfo=UTC)
    assert periodo(NOV).fin == datetime(2026, 12, 1, 3, tzinfo=UTC)
    # Abril: empieza en verano (UTC-3) y termina en invierno (UTC-4); el 2026-04-04 dura 25 h.
    abril = periodo(Mes(2026, 4))
    assert abril.inicio == datetime(2026, 4, 1, 3, tzinfo=UTC)
    assert abril.fin == datetime(2026, 5, 1, 4, tzinfo=UTC)
    assert abril.fin - abril.inicio == timedelta(days=30, hours=1)
    # Septiembre: empieza en invierno y termina en verano; el 2026-09-06 dura 23 h.
    septiembre = periodo(Mes(2026, 9))
    assert septiembre.inicio == datetime(2026, 9, 1, 4, tzinfo=UTC)
    assert septiembre.fin == datetime(2026, 10, 1, 3, tzinfo=UTC)
    assert septiembre.fin - septiembre.inicio == timedelta(days=30, hours=-1)
    # Cambio de anio.
    diciembre = periodo(Mes(2026, 12))
    assert diciembre.fin == datetime(2027, 1, 1, 3, tzinfo=UTC)
    assert Mes(2026, 12).siguiente() == Mes(2027, 1)

    # Los dias de cambio de hora tienen 25 y 23 horas.
    def horas(a: datetime, b: datetime) -> timedelta:
        return b.astimezone(UTC) - a.astimezone(UTC)  # resta real, no de reloj de pared

    assert horas(en_chile(2026, 4, 4, 0), en_chile(2026, 4, 5, 0)) == timedelta(hours=25)
    assert horas(en_chile(2026, 9, 6, 0), en_chile(2026, 9, 7, 0)) == timedelta(hours=23)


@pytest.mark.parametrize(
    ("momento", "mes"),
    [
        (en_chile(2026, 11, 30, 23, 59, second=59, microsecond=999999), Mes(2026, 11)),
        (en_chile(2026, 12, 1, 0, 0), Mes(2026, 12)),
        (en_chile(2026, 3, 31, 23, 59, second=59), Mes(2026, 3)),
        (en_chile(2026, 4, 1, 0, 0), Mes(2026, 4)),
        # La hora 23 del 2026-04-04 se repite al volver al invierno: las dos son de abril.
        (en_chile(2026, 4, 4, 23, 30, fold=0), Mes(2026, 4)),
        (en_chile(2026, 4, 4, 23, 30, fold=1), Mes(2026, 4)),
        (en_chile(2026, 4, 30, 23, 59, second=59), Mes(2026, 4)),
        (en_chile(2026, 5, 1, 0, 0), Mes(2026, 5)),
        # El 2026-09-06 no tiene 00:00 (pasa de las 24:00 del 5 a la 01:00 del 6).
        (en_chile(2026, 9, 5, 23, 59, second=59), Mes(2026, 9)),
        (en_chile(2026, 9, 6, 1, 0), Mes(2026, 9)),
        (en_chile(2026, 8, 31, 23, 59, second=59), Mes(2026, 8)),
        (en_chile(2026, 9, 1, 0, 0), Mes(2026, 9)),
        (en_chile(2026, 9, 30, 23, 59, second=59), Mes(2026, 9)),
        (en_chile(2026, 10, 1, 0, 0), Mes(2026, 10)),
    ],
)
def test_cada_sesion_cae_en_su_mes_de_chile(datos: Datos, momento: datetime, mes: Mes) -> None:
    v = datos.version()
    datos.sesion(v, momento.astimezone(UTC))
    for candidato in (Mes(2026, 3), Mes(2026, 4), Mes(2026, 5), Mes(2026, 8), Mes(2026, 9)):
        esperado = 1 if candidato == mes else 0
        assert datos.calcular(periodo(candidato)).sesiones == esperado, candidato
    for candidato in (Mes(2026, 10), Mes(2026, 11), Mes(2026, 12)):
        assert datos.calcular(periodo(candidato)).sesiones == (1 if candidato == mes else 0)


# ---------------------------------------------------------------------------
# KPI-01, KPI-04 y KPI-05
# ---------------------------------------------------------------------------
def test_kpi01_exige_todas_las_estaciones_de_la_version_de_la_sesion(datos: Datos) -> None:
    v8 = datos.version()
    completa = datos.sesion(v8, en_chile(2026, 11, 10))
    datos.visitas(completa, CODIGOS_8)
    sin_guiada = datos.sesion(v8, en_chile(2026, 11, 10))
    datos.visitas(sin_guiada, CODIGOS_8[:7])  # falta EST-08 (guiada): no es recorrido completo
    datos.sesion(v8, en_chile(2026, 11, 10))  # sesion sin visitas: cuenta en el denominador
    # RN01: una version retirada de siete estaciones; su sesion completa las siete.
    v7 = datos.version(ESTACIONES_8[:7], estado="retirada")
    siete = datos.sesion(v7, en_chile(2026, 11, 11))
    datos.visitas(siete, CODIGOS_8[:7])

    crudo = datos.calcular(periodo(NOV))
    assert crudo.sesiones == 4
    assert crudo.kpi01 == Conteo(numerador=2, denominador=4, sesiones=4)


def test_kpi04_denominador_son_las_sesiones_cuya_version_tiene_la_estacion(datos: Datos) -> None:
    v8 = datos.version()
    v7 = datos.version(ESTACIONES_8[:7])  # sin EST-08; queda publicada
    a = datos.sesion(v8, en_chile(2026, 11, 3))
    b = datos.sesion(v8, en_chile(2026, 11, 3))
    c = datos.sesion(v7, en_chile(2026, 11, 3))
    datos.visitas(a, ["EST-01", "EST-08"])
    datos.visitas(b, ["EST-01"])
    datos.visitas(c, ["EST-01", "EST-02"])

    kpi04 = datos.calcular(periodo(NOV)).kpi04
    assert list(kpi04) == list(CODIGOS_8)
    assert kpi04["EST-01"] == Conteo(3, 3, 3)
    assert kpi04["EST-02"] == Conteo(1, 3, 3)
    assert kpi04["EST-03"] == Conteo(0, 3, 3)
    assert kpi04["EST-08"] == Conteo(1, 2, 2)  # la sesion de la v7 no tiene EST-08


def test_kpi05_cuenta_solo_primeros_intentos(datos: Datos) -> None:
    v = datos.version()
    a = datos.sesion(v, en_chile(2026, 11, 3))
    b = datos.sesion(v, en_chile(2026, 11, 3))
    datos.visitas(a, ["EST-01", "EST-02"])
    datos.visitas(b, ["EST-01"])
    # CP-07: mal y despues bien -> cuenta el primero (mal); el reintento es practica.
    datos.respuesta(a, "EST-01", correcta=False)
    datos.respuesta(a, "EST-01", correcta=True, primer=False)
    datos.respuesta(a, "EST-02", correcta=True)
    datos.respuesta(b, "EST-01", correcta=True)
    datos.respuesta(b, "EST-01", correcta=True, primer=False)

    crudo = datos.calcular(periodo(NOV))
    assert crudo.kpi05["EST-01"] == Conteo(numerador=1, denominador=2, sesiones=2)
    assert crudo.kpi05["EST-02"] == Conteo(numerador=1, denominador=1, sesiones=1)
    assert crudo.kpi05["EST-03"] == Conteo(0, 0, 0)
    assert crudo.kpi05["EST-08"] == Conteo(0, 0, 0, con_desafio=False)
    # El total se mide en respuestas (numerador y denominador) y su grupo en sesiones distintas.
    assert crudo.kpi05_total == Conteo(numerador=2, denominador=3, sesiones=2)


def test_periodo_vacio_lista_las_estaciones_vigentes_sin_conteos(datos: Datos) -> None:
    datos.version()
    crudo = datos.calcular(periodo(NOV))
    assert crudo.sesiones == 0
    assert crudo.kpi01 == Conteo(0, 0, 0)
    assert list(crudo.kpi04) == list(CODIGOS_8)
    assert all(c == Conteo(0, 0, 0) for c in crudo.kpi04.values())
    assert crudo.kpi05["EST-08"].con_desafio is False
    assert crudo.kpi05_total == Conteo(0, 0, 0)


def test_eventos_rechazados_y_sesiones_borradas_no_cuentan(datos: Datos) -> None:
    v = datos.version()
    a = datos.sesion(v, en_chile(2026, 11, 3))
    datos.visita(a, "EST-01")
    datos.rechazo(a, "EST-02")  # solo el evento rechazado, sin fila de visita
    borrada = datos.sesion(v, en_chile(2026, 11, 3))
    datos.visitas(borrada, CODIGOS_8)
    datos.respuesta(borrada, "EST-01", correcta=True)
    assert datos.calcular(periodo(NOV)).sesiones == 2

    datos.borrar_sesion(borrada)  # cascada de sesion_visita (HU14)
    crudo = datos.calcular(periodo(NOV))
    assert crudo.sesiones == 1
    assert crudo.kpi01 == Conteo(0, 1, 1)
    assert crudo.kpi04["EST-01"] == Conteo(1, 1, 1)
    assert crudo.kpi04["EST-02"] == Conteo(0, 1, 1)
    assert crudo.kpi05_total == Conteo(0, 0, 0)


def test_rn01_una_fila_de_otra_version_nunca_se_cuenta(datos: Datos) -> None:
    """El servicio de eventos nunca deja una visita a otra version; si existiera, no cuenta.

    Sin `e.id_version = ses.id_version` en las uniones, esta prueba falla.
    """
    otra = datos.version()
    propia = datos.version(ESTACIONES_8[:7])
    s = datos.sesion(propia, en_chile(2026, 11, 3))
    datos.visitas(s, CODIGOS_8[:7])
    datos.visita(s, "EST-08", id_version=otra)  # EST-08 de la otra version (salta RN01)
    datos.respuesta(s, "EST-01", correcta=True, id_version=otra)
    crudo = datos.calcular(periodo(NOV))
    assert crudo.kpi01 == Conteo(1, 1, 1)  # 7 de 7: la visita ajena no suma una octava
    assert crudo.kpi04["EST-01"] == Conteo(1, 1, 1)
    assert "EST-08" not in crudo.kpi04  # ni la version de la sesion ni la publicada la tienen
    assert crudo.kpi05["EST-01"] == Conteo(0, 0, 0)
    assert crudo.kpi05_total == Conteo(0, 0, 0)


def test_rn01_en_el_numerador_de_kpi04(datos: Datos) -> None:
    """M4: una visita a EST-01 de OTRA version no suma al numerador de KPI-04 de EST-01, aunque la
    version de la sesion tambien tiene EST-01.

    Sin `AND e.id_version = ses.id_version` en la union del numerador de KPI-04, falla.
    """
    otra = datos.version()
    propia = datos.version()  # tambien tiene EST-01 (codigo comun a las versiones)
    s = datos.sesion(propia, en_chile(2026, 11, 3))
    datos.visita(s, "EST-02")
    antes = datos.calcular(periodo(NOV)).kpi04["EST-01"]
    assert antes == Conteo(0, 1, 1)
    datos.visita(s, "EST-01", id_version=otra)  # EST-01 de la otra version (salta RN01)
    despues = datos.calcular(periodo(NOV))
    assert despues.kpi04["EST-01"] == antes
    assert despues.kpi01 == Conteo(0, 1, 1)


def test_por_la_api_solo_cuentan_los_eventos_aceptados(bd: Session, cliente: TestClient) -> None:
    """Flujo real: POST /sesiones y /eventos con la v3; rechazos RN02 y RN05 no cuentan."""
    vaciar(bd)
    try:
        numero = cargar_archivo(bd, Path(obtener_configuracion().ruta_contenido)).numero
        s = SesionPrueba(cliente, numero)
        r = s.enviar(
            [
                s.visita("EST-01"),
                s.visita("EST-01"),  # RN02: segunda visita, rechazada
                s.respuesta("EST-01", 1, primer=True),
                s.respuesta("EST-01", 2, primer=True),  # RN05: segundo primer intento, rechazado
                s.respuesta("EST-01", 2, primer=False),  # reintento: aceptado, no cuenta
                s.visita("EST-99"),  # estacion inexistente, rechazada
            ]
        )
        assert r.status_code == 200 and len(r.json()["rechazados"]) == 3, r.text
        bd.rollback()
        estados = dict(
            bd.execute(
                text(
                    "SELECT estado, count(*) FROM evento_sincronizacion "
                    "WHERE uuid_sesion = :u GROUP BY estado"
                ),
                {"u": s.uuid},
            ).all()
        )
        assert estados == {"aceptado": 3, "rechazado": 3}
        # Invariante: toda fila de visita o respuesta tiene su evento aceptado.
        sin_aceptar = bd.execute(
            text(
                "SELECT count(*) FROM (SELECT uuid_evento FROM visita_estacion UNION ALL "
                "SELECT uuid_evento FROM respuesta_desafio) d JOIN evento_sincronizacion e "
                "USING (uuid_evento) WHERE e.estado <> 'aceptado'"
            )
        ).scalar_one()
        assert sin_aceptar == 0
        # Sin depender de la hora real (M7): la sesion se registra en octubre de 2026.
        exigir_base_de_pruebas(bd)
        bd.execute(
            text("UPDATE sesion_visita SET creada_en = :c WHERE uuid_sesion = :u"),
            {"c": en_chile(2026, 10, 15), "u": s.uuid},
        )
        bd.commit()
        octubre = Mes(2026, 10)
        bd.rollback()  # la lectura de indicadores abre su propia transaccion
        crudo = calcular_en_transaccion(bd, Periodo(octubre, provisional=False))
        assert crudo.sesiones == 1
        assert crudo.kpi04["EST-01"] == Conteo(1, 1, 1)
        assert crudo.kpi05["EST-01"].denominador == 1
        assert crudo.kpi05_total.denominador == 1
    finally:
        vaciar(bd)


# ---------------------------------------------------------------------------
# Invariante: un periodo es la suma de sus partes (antes de suprimir)
# ---------------------------------------------------------------------------
CERO = Conteo(0, 0, 0, con_desafio=False)


def _sumar(a: Crudo, b: Crudo) -> Crudo:
    """Suma de conteos. Una estacion que falta en un mes (su version no tuvo sesiones) suma 0;
    «tiene desafio» es el de cualquiera de las versiones."""

    def mas(x: Conteo, y: Conteo) -> Conteo:
        return Conteo(
            x.numerador + y.numerador,
            x.denominador + y.denominador,
            x.sesiones + y.sesiones,
            x.con_desafio or y.con_desafio,
        )

    def unir(x: dict[str, Conteo], y: dict[str, Conteo]) -> dict[str, Conteo]:
        return {c: mas(x.get(c, CERO), y.get(c, CERO)) for c in x.keys() | y.keys()}

    return Crudo(
        sesiones=a.sesiones + b.sesiones,
        kpi01=mas(a.kpi01, b.kpi01),
        kpi04={c: replace(n, con_desafio=True) for c, n in unir(a.kpi04, b.kpi04).items()},
        kpi05=unir(a.kpi05, b.kpi05),
        kpi05_total=mas(a.kpi05_total, b.kpi05_total),
    )


@pytest.mark.parametrize("semilla", [7, 18, 2026])
def test_dos_meses_contiguos_suman_su_calculo_conjunto(datos: Datos, semilla: int) -> None:
    """Cada sesion pertenece a un solo mes: los conteos crudos de dos meses contiguos suman los de
    un calculo interno de ambos juntos (_calcular_entre; el panel consulta un mes a la vez).

    Incluye sesiones junto a los limites y en los dias de cambio de hora, dentro de los meses
    (2026-04-04 de 25 h en abril y 2026-09-06 de 23 h en septiembre).
    """
    azar = random.Random(semilla)
    versiones = [datos.version(), datos.version(ESTACIONES_8[:7], estado="publicada")]
    momentos = [
        en_chile(2026, 3, 31, 23, 59),
        en_chile(2026, 8, 31, 23, 59),
        en_chile(2026, 4, 1, 0, 0),
        en_chile(2026, 4, 4, 23, 30, fold=0),
        en_chile(2026, 4, 4, 23, 30, fold=1),
        en_chile(2026, 4, 30, 23, 59),
        en_chile(2026, 5, 1, 0, 1),
        en_chile(2026, 9, 6, 1, 0),
        en_chile(2026, 9, 30, 23, 59),
        en_chile(2026, 10, 1, 0, 0),
    ]
    momentos += [
        en_chile(2026, azar.choice([3, 4, 5, 8, 9, 10]), azar.randint(1, 28)) for _ in range(9)
    ]
    for momento in momentos:
        version = azar.choice(versiones)
        s = datos.sesion(version, momento.astimezone(UTC))
        tope = 8 if version == versiones[0] else 7
        codigos = azar.sample(CODIGOS_8[:tope], azar.randint(0, tope))
        datos.visitas(s, codigos)
        for codigo in codigos:
            if codigo != "EST-08" and azar.random() < 0.7:
                datos.respuesta(s, codigo, correcta=azar.random() < 0.6)

    for anio, primero in ((2026, 3), (2026, 4), (2026, 8), (2026, 9)):
        mes, siguiente = Mes(anio, primero), Mes(anio, primero + 1)
        suma = _sumar(datos.calcular(periodo(mes)), datos.calcular(periodo(siguiente)))
        assert datos.calcular_meses(mes, siguiente) == suma, (mes, siguiente)
    meses = [Mes(2026, m) for m in range(3, 11)]
    assert sum(datos.calcular(periodo(m)).sesiones for m in meses) == len(momentos)
    assert datos.calcular_meses(meses[0], meses[-1]).sesiones == len(momentos)


# ---------------------------------------------------------------------------
# Transaccion: REPEATABLE READ y tiempo maximo
# ---------------------------------------------------------------------------
def test_la_lectura_es_repeatable_read_con_tiempo_maximo(
    datos: Datos, monkeypatch: pytest.MonkeyPatch
) -> None:
    vistos: dict[str, str] = {}
    original = servicio_indicadores.calcular

    def espiar(bd: Session, p: Periodo) -> Crudo:
        vistos["aislamiento"] = bd.execute(text("SHOW transaction_isolation")).scalar_one()
        vistos["tiempo"] = bd.execute(text("SHOW statement_timeout")).scalar_one()
        return original(bd, p)

    monkeypatch.setattr(servicio_indicadores, "calcular", espiar)
    datos.calcular(periodo(NOV))
    assert vistos == {"aislamiento": "repeatable read", "tiempo": "10s"}


def test_una_consulta_lenta_se_corta_con_503(datos: Datos, monkeypatch: pytest.MonkeyPatch) -> None:
    def lenta(bd: Session, p: Periodo) -> Crudo:
        bd.execute(text("SELECT pg_sleep(2)"))
        raise AssertionError("no deberia terminar")

    monkeypatch.setattr(servicio_indicadores, "TIEMPO_MAXIMO", "100ms")
    monkeypatch.setattr(servicio_indicadores, "calcular", lenta)
    with pytest.raises(ErrorIndicadores) as error:
        datos.calcular(periodo(NOV))
    assert (error.value.codigo, error.value.mensaje) == (503, MENSAJE_TIEMPO)
    # La conexion queda usable y vuelve a su aislamiento por omision.
    datos.bd.rollback()
    assert datos.bd.execute(text("SHOW transaction_isolation")).scalar_one() == "read committed"


def test_no_se_mezcla_con_una_transaccion_abierta(datos: Datos) -> None:
    """Con una transaccion abierta el aislamiento se ignoraria: se niega sin deshacerla."""
    datos.bd.rollback()
    datos.bd.execute(text("SELECT 1"))
    assert datos.bd.in_transaction()
    with pytest.raises(RuntimeError):
        calcular_en_transaccion(datos.bd, periodo(NOV))
    assert datos.bd.in_transaction()  # la transaccion ajena sigue abierta
    datos.bd.rollback()
